import {digest,approvalDigest} from './media-scheduling.mjs';
import {metaConfig} from './meta-connection.mjs';

// Read-only evidence for the authenticated owner. Never expose tokens, captions,
// signed URLs, encrypted records, or permit a retry through this endpoint.
export function publishingDiagnostics({settings,owner,env,getStore,unseal,readItems}){return async(req,context)=>{
 const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 let c,p;try{c=settings(env);p=await owner(req,c);}catch{return json({error:'Owner sign-in required'},401);}
 if(context?.deploy?.context!=='production')return json({error:'Production only'},403);
 if(req.method!=='GET')return json({error:'Method not allowed'},405);
 try{
  const store=getStore(env('ORACLE_SECRET_STORE')),entries=await store.list({prefix:'queue/'}),jobs=[];let rows=null;try{if(readItems)rows=await readItems(p.oid);}catch{rows=null;}
  const u=new URL(req.url),offset=Math.max(0,Number.parseInt(u.searchParams.get('offset')||'0',10)||0),limit=Math.max(1,Math.min(20,Number.parseInt(u.searchParams.get('limit')||'10',10)||10));
  const selected=entries.blobs.slice().sort((a,b)=>a.key.localeCompare(b.key)).slice(offset,offset+limit);
  await Promise.all(selected.map(async({key})=>{
   const job=unseal(await store.get(key,{type:'json'}),c);if(job.owner!==p.oid)return;
   const [originalResult,cancel,reconciled]=await Promise.all([store.get('result/'+job.id,{type:'json'}),store.get('cancel/'+job.id,{type:'json'}),store.get('reconciled/'+job.id,{type:'json'})]);const result=reconciled||originalResult;
   const isFB=job.document.platform==='Facebook';const target=isFB?metaConfig.pages[0]:metaConfig.instagram;
   const globalKey=(isFB?'facebook-publication/':'instagram-publication/')+digest([p.oid,target,job.document.id]);
   const [global,directReceipt]=await Promise.all([store.get(globalKey,{type:'json'}),store.get(globalKey+'/receipt',{type:'json'})]);
   const priorJob=global?.job&&global.job!==job.id?global.job:null;
   const priorCancel=priorJob?await store.get('cancel/'+priorJob,{type:'json'}):null;
   const priorResult=priorJob?await store.get('result/'+priorJob,{type:'json'}):null;
   const phaseNames=[...job.assets.map((_,i)=>'image-'+i),...(!isFB&&job.assets.length>1?['carousel']:[]),'publish'];
   const phases=await Promise.all(phaseNames.map(async phase=>{const k='phase/'+job.id+'/'+phase;const [receipt,claim]=await Promise.all([store.get(k,{type:'json'}),store.get(k+'/claim',{type:'json'})]);return {phase,state:receipt?'receipt-recorded':claim?.recovery?'recovery-locked':claim?'claim-without-receipt':'not-attempted',receiptId:receipt?.id??null};}));
   const f=result?.failure;const failure=f&&phaseNames.includes(f.phase)&&['meta-rejected','timeout','uncertain'].includes(f.category)?{phase:f.phase,category:f.category,...Object.fromEntries(['httpStatus','metaCode','metaSubcode'].filter(k=>Number.isSafeInteger(f[k])).map(k=>[k,f[k]]))}:null;
   let currentApprovalMatches=null;if(rows){const row=rows.find(r=>r.document.id===job.document.id);try{currentApprovalMatches=!!row&&approvalDigest(row.document,row.revision,job.assets,job.scheduledAt)===job.hash;}catch{currentApprovalMatches=false;}}
   jobs.push({id:job.id,contentId:job.document.id,title:job.document.title,platform:job.document.platform,scheduledAt:job.scheduledAt,createdAt:job.createdAt,status:result?.status??(cancel?'cancelled':'queued'),resultAt:result?.at??null,currentApprovalMatches,globalClaim:!global?'none':global.job===job.id?'this-job':global.job?'another-job':'direct-publication',priorJobCancelled:!!priorCancel,priorJobResult:priorResult?.status??null,directReceiptRecorded:!!directReceipt,failure,phases});
  }));
  return json({jobs:jobs.sort((a,b)=>a.id.localeCompare(b.id)),total:entries.blobs.length,offset,nextOffset:offset+limit<entries.blobs.length?offset+limit:null});
 }catch{return json({error:'Diagnostics unavailable'},503);}
};}
