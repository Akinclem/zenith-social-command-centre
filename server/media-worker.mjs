import {createHmac} from 'node:crypto';
import {unseal,metaConfig} from './meta-connection.mjs';
import {approvalDigest,digest,mediaUrl} from './media-scheduling.mjs';
// Bounded parallel reads prevent historical/future hash-prefix entries starving due jobs.
// This is a read snapshot only. Every public write still rechecks live approval and locks.
export async function readMediaJobs(store,c,owner,validate=false){
 const entries=await store.list({prefix:'queue/'}),jobs=new Array(entries.blobs.length);let next=0;
 await Promise.all(Array.from({length:Math.min(16,entries.blobs.length)},async()=>{
  for(;;){const i=next++;if(i>=entries.blobs.length)return;const {key}=entries.blobs[i];
   const j=unseal(await store.get(key,{type:'json'}),c);if(j.owner!==owner)continue;
   if(validate&&(j.id!==key.slice(6)||j.id!==digest(j.hash)))throw Error('Invalid queue owner');
   const [result,cancel,reconciled]=await Promise.all([store.get('result/'+j.id,{type:'json'}),store.get('cancel/'+j.id,{type:'json'}),store.get('reconciled/'+j.id,{type:'json'})]);
   jobs[i]={...j,result:reconciled||result,cancel};
  }
 }));return jobs.filter(Boolean);
}
// Immutable approval files and create-only attempt/receipt files. No counters,
// mutable job state or automatic retries of uncertain external writes.
export async function runMediaQueue({c,store,connection,appSecret,context,readItems,fetcher=fetch,now=Date.now(),writeTimeoutMs=10000,budgetMs=22000}){
 if(context!=='production'||(await store.get('scheduler-config',{type:'json'}))?.enabled!==true)return {status:'paused'};
 const finish=async(j,status,extra={})=>{await store.setJSON('result/'+j.id,{status,contentId:j.document.id,at:new Date(now).toISOString(),...extra},{onlyIfNew:true});return {status};};
 const deadline=Date.now()+budgetMs;const jobs=(await readMediaJobs(store,c,c.ENTRA_OWNER_OBJECT_ID,true)).filter(j=>!j.result&&!j.cancel).sort((a,b)=>Date.parse(a.scheduledAt)-Date.parse(b.scheduledAt)||a.id.localeCompare(b.id));let rows;
 for(const j of jobs){
  if(Date.now()>deadline)return {status:'continuing'};
  if(Date.parse(j.scheduledAt)>now+30*60000)continue;
  try{if(j.hash!==approvalDigest(j.document,j.revision,j.assets,j.scheduledAt)||j.document.status!=='approved'||j.document.risk==='RED'||!['Facebook','Instagram'].includes(j.document.platform)||(j.assets.length>0&&!j.document.asset_ready)||j.assets.some(a=>!/^[a-f0-9]{64}$/.test(a.id)||a.sha256!==a.id))return await finish(j,'approval-invalidated');}catch{return await finish(j,'approval-invalidated');}
  rows??=await readItems(j.owner);const current=rows.find(r=>r.document.id===j.document.id);
  if(!current||approvalDigest(current.document,current.revision,j.assets,j.scheduledAt)!==j.hash)return await finish(j,'approval-invalidated');
  if(now-Date.parse(j.scheduledAt)>6*3600000)return await finish(j,'expired');
  if(connection?.owner!==j.owner||connection.page!==metaConfig.pages[0]||connection.instagram!==metaConfig.instagram||!connection.pageToken||!appSecret||!['pages_manage_posts','instagram_content_publish'].every(s=>connection.permissions?.includes(s)))throw Error('Connection needs owner verification');
  const isFB=j.document.platform==='Facebook',target=isFB?connection.page:connection.instagram;
  if(Date.parse(j.scheduledAt)>now){let ready=true;for(let i=0;i<j.assets.length;i++)if(!await store.get('phase/'+j.id+'/image-'+i,{type:'json'}))ready=false;if(!isFB&&j.assets.length>1&&!await store.get('phase/'+j.id+'/carousel',{type:'json'}))ready=false;if(ready)continue;}
  const claimKey=isFB?'facebook-publication/'+digest([j.owner,connection.page,j.document.id]):'instagram-publication/'+digest([j.owner,connection.instagram,j.document.id]);
  const existing=await store.get(claimKey,{type:'json'});
  if(existing&&existing.job!==j.id){
   let allowed=false;
   if(j.recoveryOf===existing.job){
    const oldEnvelope=await store.get('queue/'+j.recoveryOf,{type:'json'});
    const old=oldEnvelope?unseal(oldEnvelope,c):null;
    const record=await store.get('recovery/'+j.recoveryOf,{type:'json'});
    const lock=await store.get('phase/'+j.recoveryOf+'/publish/claim',{type:'json'});
    const result=await store.get('result/'+j.recoveryOf,{type:'json'});
    const receipt=await store.get('phase/'+j.recoveryOf+'/publish',{type:'json'});
    allowed=!!old&&old.owner===j.owner&&old.document.id===j.document.id&&old.document.platform===j.document.platform&&!old.recoveryOf&&record?.job===j.id&&lock?.recovery===j.id&&result?.status==='reconciliation-required'&&!receipt;
   }
   if(!allowed)return await finish(j,'duplicate-blocked');
  }
  const api=async(path,params={},method='GET')=>{
   const proof=createHmac('sha256',appSecret).update(connection.pageToken).digest('hex');const url=new URL('https://graph.facebook.com/'+metaConfig.version+'/'+path);
   const body=new URLSearchParams({...params,appsecret_proof:proof});if(method==='GET')url.search=body.toString();
   // Media preparation and final publication can both outlast five seconds.
   // Preserve durable claims: a timeout never permits an automatic write retry.
   const writeRequest=method==='POST';
   const r=await fetcher(url,{method,headers:{Authorization:'Bearer '+connection.pageToken,...(method==='POST'?{'Content-Type':'application/x-www-form-urlencoded'}:{})},...(method==='POST'?{body}:{}),redirect:'error',signal:AbortSignal.timeout(writeRequest?writeTimeoutMs:5000)});
   const data=await r.json().catch(()=>null);
   if(!r.ok||data?.error){const error=Object.assign(new Error('Meta request needs review'),{category:'meta-rejected',httpStatus:r.status});if(Number.isSafeInteger(data?.error?.code))error.metaCode=data.error.code;if(Number.isSafeInteger(data?.error?.error_subcode))error.metaSubcode=data.error.error_subcode;throw error;}
   if(!data)throw Error('Meta response unavailable');return data;
  };
  // Live asset check on every phase. Read failures leave the queue untouched.
  const check=await api(connection.page,{fields:'id,instagram_business_account{id}'});
  if(check.id!==connection.page||check.instagram_business_account?.id!==connection.instagram)throw Error('Wrong publishing assets');
  if(!existing){const reserved=await store.setJSON(claimKey,{job:j.id,contentId:j.document.id,claimedAt:new Date(now).toISOString()},{onlyIfNew:true});if(!reserved.modified)return {status:'busy'};}
  const postOnce=async(phase,path,params)=>{
   const key='phase/'+j.id+'/'+phase,receipt=await store.get(key,{type:'json'});if(receipt)return receipt;
   const claimed=await store.setJSON(key+'/claim',{at:now},{onlyIfNew:true});
   if(!claimed.modified){const old=await store.get(key+'/claim',{type:'json'});if(now-old.at>120000)await finish(j,'reconciliation-required');return null;}
   try{const result=await api(path,params,'POST');if(!/^\d+(?:_\d+)?$/.test(result.id||''))throw Error('Invalid Meta response');const receipt={id:result.id,at:new Date(now).toISOString()};if(!(await store.setJSON(key,receipt,{onlyIfNew:true})).modified)throw Error('Receipt unavailable');return receipt;}catch(e){const failure={phase,category:e?.category==='meta-rejected'?'meta-rejected':e?.name==='TimeoutError'||e?.name==='AbortError'?'timeout':'uncertain'};for(const field of ['httpStatus','metaCode','metaSubcode'])if(Number.isSafeInteger(e?.[field]))failure[field]=e[field];await finish(j,'reconciliation-required',{failure});return null;}
  };
  const ids=[];
  for(let i=0;i<j.assets.length;i++){
   const phase='image-'+i,receipt=await store.get('phase/'+j.id+'/'+phase,{type:'json'});
   if(!receipt){await postOnce(phase,target+(isFB?'/photos':'/media'),isFB?{url:mediaUrl(j.assets[i].id,c,now+72*3600000),published:'false'}:{image_url:mediaUrl(j.assets[i].id,c,now+72*3600000),...(j.assets.length>1?{is_carousel_item:'true'}:{caption:j.document.caption})});return {status:'preparing'};}
   ids.push(receipt.id);
  }
  let container=ids[0];
  if(!isFB&&ids.length>1){const receipt=await store.get('phase/'+j.id+'/carousel',{type:'json'});if(!receipt){await postOnce('carousel',target+'/media',{media_type:'CAROUSEL',children:ids.join(','),caption:j.document.caption});return {status:'preparing'};}container=receipt.id;}
  if(Date.parse(j.scheduledAt)>now)continue;
  if(!isFB){const status=await api(container,{fields:'status_code'});if(status.status_code==='PUBLISHED')return await finish(j,'reconciliation-required');if(['ERROR','EXPIRED'].includes(status.status_code))return await finish(j,'media-failed');if(status.status_code!=='FINISHED')return {status:'processing'};}
  // Re-check cancellation and Oracle immediately before the public write.
  if(await store.get('cancel/'+j.id,{type:'json'})||(await store.get('scheduler-config',{type:'json'}))?.enabled!==true)return {status:'paused'};
  const fresh=(await readItems(j.owner)).find(r=>r.document.id===j.document.id);
  if(!fresh||approvalDigest(fresh.document,fresh.revision,j.assets,j.scheduledAt)!==j.hash)return await finish(j,'approval-invalidated');
  const result=await postOnce('publish',target+(isFB?'/feed':'/media_publish'),isFB?{message:j.document.caption,published:'true',...Object.fromEntries(ids.map((id,i)=>['attached_media['+i+']',JSON.stringify({media_fbid:id})]))}:{creation_id:container});
  if(result)return await finish(j,'published',{postId:result.id,platform:j.document.platform});
  return {status:'review-required'};
 }
 return {status:'idle'};
}

