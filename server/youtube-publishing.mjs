import {randomUUID,createHash} from 'node:crypto';
import {encrypt,decrypt,channelId,matchChannel} from './youtube-connection.mjs';
import {testClip} from './youtube-test-clip.mjs';
import {londonInstant} from './media-scheduling.mjs';
export const CHUNK=3*1024*1024,MAX=256*1024*1024;
const root='/api/publishing/youtube',prefix='youtube-videos/';
const hash=b=>createHash('sha256').update(b).digest('hex');
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY'};
const json=(data,status=200)=>Response.json(data,{status,headers});
function page(body,status=200){return new Response(`<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>YouTube publishing | Zenith</title><link rel="stylesheet" href="/youtube-publishing.css"><script src="/youtube-publishing.js" defer></script><main><a href="/">Command Centre</a> · <a href="${root}">YouTube publishing</a> · <a href="/api/social/youtube/status">Connection</a><h1>YouTube publishing</h1>${body}</main></html>`,{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; media-src 'self' blob:; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});}
const redirect=id=>new Response(null,{status:303,headers:{...headers,Location:root+'?id='+id}});
export function metadata(f,now=Date.now()){
 const title=String(f.get('title')||'').trim(),description=String(f.get('description')||'').trim(),mode=f.get('mode');
 if(!title||title.length>100||/[<>]/.test(title)||description.length>5000||/[<>]/.test(description))throw Error('Use a title of 1–100 characters and a description of at most 5,000 characters, without angle brackets.');
 if(!['private','scheduled'].includes(mode)||!['yes','no'].includes(f.get('kids'))||!['yes','no'].includes(f.get('synthetic')))throw Error('Choose visibility, audience and altered-content disclosure.');
 const publishAt=mode==='scheduled'?londonInstant(String(f.get('date')),String(f.get('time'))):null;
 if(publishAt&&Date.parse(publishAt)<now+3*3600000)throw Error('Schedule at least three hours ahead to allow upload and processing.');
 return {title,description,mode,publishAt,kids:f.get('kids')==='yes',synthetic:f.get('synthetic')==='yes'};
}
export const approvalHash=j=>hash(JSON.stringify([j.id,j.owner,j.size,j.chunks,j.meta,channelId]));
export async function videoAccess(store,c,fetcher=fetch){
 const load=async name=>{const v=await store.get(name,{type:'json'});if(!v)throw Error('Reconnect YouTube.');const x=decrypt(v,c);if(x.owner!==c.ENTRA_OWNER_OBJECT_ID)throw Error('Owner mismatch');return x;};
 const client=await load('youtube-client.enc'),connection=await load('youtube-token.enc');if(connection.channel!==channelId)throw Error('Channel mismatch');
 const r=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:client.id,client_secret:client.secret,refresh_token:connection.refresh,grant_type:'refresh_token'})});
 const d=await r.json();if(!r.ok||!d.access_token)throw Error('Reconnect YouTube.');return d.access_token;
}
export function youtubePublishing({settings,owner,env,getStore,fetcher=fetch}){return async(req,context)=>{
 let c,p;try{c=settings(env);p=await owner(req,c);}catch{return page('<p>Sign in with your Zenith Microsoft owner account.</p><a href="/api/auth/login">Sign in</a>',401);}
 if(context?.deploy?.context!=='production')return page('<p>Use the live Command Centre.</p>',403);
 if(!['GET','POST'].includes(req.method))return json({error:'Method not allowed'},405);
 if(req.method==='POST'&&req.headers.get('origin')!==c.APP_ORIGIN)return json({error:'Origin rejected'},403);
 const store=getStore(env('ORACLE_SECRET_STORE')),url=new URL(req.url),action=url.searchParams.get('action'),id=url.searchParams.get('id');
 const load=async()=>{if(!/^[a-f0-9-]{36}$/.test(id||''))throw Error('Choose a video.');const envelope=await store.get(prefix+id+'/draft',{type:'json'});if(!envelope)throw Error('Video not found.');const j=decrypt(envelope,c);if(j.owner!==p.oid)throw Error('Owner mismatch');return j;};
 try{
  if(action==='prepare-test'&&req.method==='POST'){
   const j={id:randomUUID(),owner:p.oid,size:testClip.length,name:'Private regular-workflow test.mp4',createdAt:new Date().toISOString()},base=prefix+j.id+'/';
   await store.setJSON(base+'draft',encrypt(j,c));await store.set(base+'chunk/0',testClip,{onlyIfNew:true});
   const item={sha:hash(testClip),size:testClip.length};await store.setJSON(base+'chunk/0/hash',item,{onlyIfNew:true});await store.setJSON(base+'manifest',encrypt({...j,chunks:[item]},c),{onlyIfNew:true});
   return redirect(j.id);
  }
  if(action==='create'&&req.method==='POST'){
   const f=await req.formData(),size=Number(f.get('size'));if(!Number.isSafeInteger(size)||size<12||size>MAX||f.get('type')!=='video/mp4')return json({error:'Choose an MP4 video up to 256 MiB.'},400);
   const j={id:randomUUID(),owner:p.oid,size,name:String(f.get('name')||'video.mp4').slice(0,200),createdAt:new Date().toISOString()};
   await store.setJSON(prefix+j.id+'/draft',encrypt(j,c));return json({id:j.id,chunkSize:CHUNK});
  }
  if(action==='chunk'&&req.method==='POST'){
   const j=await load(),index=url.searchParams.has('index')?Number(url.searchParams.get('index')):NaN,total=Math.ceil(j.size/CHUNK);
   if(!Number.isInteger(index)||index<0||index>=total)return json({error:'Invalid chunk'},400);
   if(await store.get(prefix+j.id+'/manifest',{type:'json'}))return json({error:'Upload already sealed'},409);
   const bytes=Buffer.from(await req.arrayBuffer()),expected=Math.min(CHUNK,j.size-index*CHUNK);
   if(bytes.length!==expected||index===0&&bytes.subarray(4,8).toString()!=='ftyp')return json({error:'Invalid MP4 chunk'},400);
   const sha=hash(bytes),key=prefix+j.id+'/chunk/'+index;
   const saved=await store.set(key,bytes,{onlyIfNew:true});
   if(!saved.modified){const existing=await store.get(key,{type:'arrayBuffer'});if(!existing||hash(Buffer.from(existing))!==sha)return json({error:'Chunk conflict'},409);}
   await store.setJSON(key+'/hash',{sha,size:bytes.length},{onlyIfNew:true});return json({index,sha});
  }
  if(action==='seal'&&req.method==='POST'){
   const j=await load(),chunks=[];for(let n=0;n<Math.ceil(j.size/CHUNK);n++){const item=await store.get(prefix+j.id+'/chunk/'+n+'/hash',{type:'json'});if(!item)throw Error('Upload incomplete. Select the file again to start a new upload.');chunks.push(item);}
   await store.setJSON(prefix+j.id+'/manifest',encrypt({...j,chunks},c),{onlyIfNew:true});return json({url:root+'?id='+j.id});
  }
  if(action==='preview'&&req.method==='GET'){
   const j=await load(),range=req.headers.get('range');let start=0,end=Math.min(j.size-1,CHUNK-1);
   if(range){const m=/^bytes=(\d+)-(\d*)$/.exec(range);if(!m)return new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+j.size}});start=Number(m[1]);end=Math.min(m[2]?Number(m[2]):start+CHUNK-1,start+CHUNK-1,j.size-1);}
   if(start> end||start>=j.size)return new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+j.size}});
   const parts=[];for(let n=Math.floor(start/CHUNK);n<=Math.floor(end/CHUNK);n++){const b=await store.get(prefix+j.id+'/chunk/'+n,{type:'arrayBuffer'});if(!b)throw Error('Upload incomplete.');parts.push(Buffer.from(b).subarray(Math.max(0,start-n*CHUNK),Math.min(CHUNK,end-n*CHUNK+1)));}
   return new Response(Buffer.concat(parts),{status:206,headers:{...headers,'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Range':`bytes ${start}-${end}/${j.size}`,'Content-Length':String(end-start+1)}});
  }
  if(action==='review'&&req.method==='POST'){
   const j=await load(),manifest=await store.get(prefix+j.id+'/manifest',{type:'json'});if(!manifest)throw Error('Finish uploading first.');
   if(await store.get(prefix+j.id+'/approved',{type:'json'}))throw Error('This video was already approved. Use YouTube Studio to change an accepted schedule.');
   const f=await req.formData(),snapshot={...decrypt(manifest,c),meta:metadata(f)};snapshot.digest=approvalHash(snapshot);
   await store.setJSON(prefix+j.id+'/review/'+snapshot.digest,encrypt(snapshot,c),{onlyIfNew:true});
   return page(`<section><h2>Review exact submission</h2><video controls preload="metadata" src="${root}?action=preview&id=${j.id}"></video><h3>${esc(snapshot.meta.title)}</h3><pre>${esc(snapshot.meta.description)}</pre><p><b>${snapshot.meta.mode==='private'?'Private upload only':'Public publication: '+esc(new Date(snapshot.meta.publishAt).toLocaleString('en-GB',{timeZone:'Europe/London'}))+' Europe/London'}</b></p><p>Made for children: ${snapshot.meta.kids?'Yes':'No'} · Realistic altered or synthetic content: ${snapshot.meta.synthetic?'Yes':'No'}</p><p>Channel: @zenithassurecaregroup. Subscriber notifications are off. Once the upload starts, manage changes or cancellation in YouTube Studio. The Command Centre cannot cancel a schedule already accepted by YouTube.</p><form method="post" action="${root}?action=approve&id=${j.id}"><input type="hidden" name="digest" value="${snapshot.digest}"><label><input type="checkbox" name="approve" value="yes" required> I have watched this exact video, checked rights and any care recipient consent, and approve the title, description, audience and visibility above.</label><button>Approve ${snapshot.meta.mode==='private'?'private upload':'public schedule'}</button></form><a href="${root}?id=${j.id}">Back to edit before approval</a></section>`);
  }
  if(action==='approve'&&req.method==='POST'){
   const j=await load(),f=await req.formData(),digest=String(f.get('digest')||'');if(f.get('approve')!=='yes'||!/^\w{64}$/.test(digest))throw Error('Approve the exact review first.');
   const envelope=await store.get(prefix+j.id+'/review/'+digest,{type:'json'});if(!envelope)throw Error('Review missing.');const snapshot=decrypt(envelope,c);
   if(snapshot.owner!==p.oid||approvalHash(snapshot)!==digest)throw Error('Review changed.');
   if(snapshot.meta.publishAt&&Date.parse(snapshot.meta.publishAt)<Date.now()+3*3600000)throw Error('Choose a new time at least three hours ahead.');
   const result=await store.setJSON(prefix+j.id+'/approved',encrypt({...snapshot,approvedAt:new Date().toISOString()},c),{onlyIfNew:true});if(!result.modified)return redirect(j.id);
   return redirect(j.id);
  }
  if(action==='cancel'&&req.method==='POST'){
   const j=await load();const result=await store.set(prefix+j.id+'/start-or-cancel','cancelled',{onlyIfNew:true});
   if(!result.modified)return page('<p>Upload has already started or this video was cancelled. Open YouTube Studio to change or cancel any accepted schedule.</p><a href="https://studio.youtube.com/channel/'+channelId+'/videos">Open YouTube Studio</a>',409);
   return redirect(j.id);
  }
  if(id){
   const j=await load(),ready=await store.get(prefix+j.id+'/manifest',{type:'json'}),approved=await store.get(prefix+j.id+'/approved',{type:'json'}),state=await store.get(prefix+j.id+'/state',{type:'json'}),lock=await store.get(prefix+j.id+'/start-or-cancel');
   const s=state?decrypt(state,c):{},a=approved?decrypt(approved,c):null;
   return page(`<section><h2>${esc(a?.meta.title||j.name)}</h2><p>${esc(s.status||(lock==='cancelled'?'cancelled':a?'Approved, waiting for upload':ready?'Ready for review':'Upload incomplete'))}</p>${s.error?`<p>${esc(s.error)}</p>`:''}${s.videoId?`<p><a class="button" href="https://studio.youtube.com/video/${esc(s.videoId)}/edit">Manage video and schedule in YouTube Studio</a></p><p>Visibility: ${esc(s.privacy)}. Processing: ${esc(s.processing||'checking')}. ${s.publishAt?'YouTube publish time: '+esc(s.publishAt):''}</p>`:''}${a?`<h3>Approved details</h3><pre>${esc(a.meta.description)}</pre><p>${a.meta.mode==='private'?'Private only':'Public at '+esc(new Date(a.meta.publishAt).toLocaleString('en-GB',{timeZone:'Europe/London'}))+' Europe/London'}</p>`:''}${ready?`<video controls preload="metadata" src="${root}?action=preview&id=${j.id}"></video>`:''}${ready&&!a&&lock!=='cancelled'?`<form method="post" action="${root}?action=review&id=${j.id}"><label>Title<input name="title" maxlength="100" value="${j.name==='Private regular-workflow test.mp4'?'Zenith private regular upload workflow test':''}" required></label><label>Description<textarea name="description" maxlength="5000" rows="7"></textarea></label><label>Audience<select name="kids" required><option value="">Choose</option><option value="no">Not made for children</option><option value="yes">Made for children</option></select></label><label>Realistic altered or synthetic content<select name="synthetic" required><option value="">Choose</option><option value="no">No</option><option value="yes">Yes</option></select></label><label>Visibility<select name="mode" id="mode"><option value="private">Private upload</option><option value="scheduled">Schedule public publication</option></select></label><fieldset id="schedule"><legend>Europe/London time, at least three hours ahead</legend><label>Date<input type="date" name="date"></label><label>Time<input type="time" name="time"></label></fieldset><button>Review video and publication details</button></form>`:''}${!s.videoId&&lock!=='cancelled'?`<form method="post" action="${root}?action=cancel&id=${j.id}"><button class="secondary">Cancel before upload starts</button></form>`:''}<p><a href="${root}?id=${j.id}">Refresh delivery status</a></p></section>`);
  }
  const entries=await store.list({prefix}),ids=entries.blobs.filter(x=>x.key.endsWith('/draft')).map(x=>x.key.split('/')[1]),items=[];
  for(const vid of ids.slice(-100).reverse()){const d=decrypt(await store.get(prefix+vid+'/draft',{type:'json'}),c);if(d.owner===p.oid)items.push(`<li><a href="${root}?id=${vid}">${esc(d.name)}</a> · ${esc(d.createdAt)}</li>`);}
  const health=await store.get('youtube-worker-health',{type:'json'});
  return page(`<section><h2>Upload a video</h2><p>MP4, up to 256 MiB. Keep this page open until upload completes. Videos remain private until you approve a public schedule. Choose a time at least three hours ahead.</p><form id="upload"><label>Video<input type="file" id="file" accept="video/mp4,.mp4" required></label><video id="local-preview" controls hidden></video><button id="upload-button">Upload for review</button><p id="progress" role="status"></p></form></section><details><summary>Technical connection test</summary><p>Prepare a ten-second silent colour card, then review and approve a private upload through this same delivery workflow.</p><form method="post" action="${root}?action=prepare-test"><button>Prepare private workflow test</button></form></details><section><h2>Your videos</h2><ul>${items.join('')||'<li>No videos uploaded yet.</li>'}</ul><p>Upload worker: ${esc(health?.status||'Awaiting first run')} ${esc(health?.at||'')}</p><p>YouTube publishes accepted schedules even if the Command Centre is offline. Change or cancel an accepted schedule in <a href="https://studio.youtube.com/channel/${channelId}/videos">YouTube Studio</a>. If Google authorisation expires, reconnect from Connection.</p></section>`);
 }catch(e){return action&&['create','chunk','seal'].includes(action)?json({error:e.message||'Check required'},400):page(`<p>${esc(e.message||'Check required')}</p><a href="${root}">Back to YouTube publishing</a>`,400);}
};}

export async function runYoutubeQueue({store,c,fetcher=fetch,now=Date.now,limitMs=18000}){
 const began=now(),lease='youtube-worker-tick/'+Math.floor(began/60000);
 // A new cron tick starts on a minute boundary; finish before the following one.
 limitMs=Math.min(limitMs,Math.max(0,55000-began%60000));
 if(limitMs<10000)return {status:'waiting-next-minute'};
 if(!(await store.set(lease,'claimed',{onlyIfNew:true})).modified)return {status:'already-running'};
 const entries=await store.list({prefix}),jobs=entries.blobs.filter(x=>x.key.endsWith('/approved')).sort((a,b)=>a.key.localeCompare(b.key));let token;
 const access=async()=>token||=(await videoAccess(store,c,fetcher));
 const call=async(url,init={})=>fetcher(url,{...init,redirect:'manual',signal:AbortSignal.timeout(8000),headers:{...init.headers,Authorization:'Bearer '+await access()}});
 const save=(key,s)=>store.setJSON(key,encrypt(s,c));
 let handled=0;
 for(const entry of jobs){
  if(now()-began>limitMs)break;
  const j=decrypt(await store.get(entry.key,{type:'json'}),c),base=prefix+j.id+'/',stateKey=base+'state';
  if(j.owner!==c.ENTRA_OWNER_OBJECT_ID||j.digest!==approvalHash(j))continue;
  let sEnvelope=await store.get(stateKey,{type:'json'}),s=sEnvelope?decrypt(sEnvelope,c):{};
  if(['verified-private','published','failed','check-required','cancelled'].includes(s.status))continue;
  const lock=await store.get(base+'start-or-cancel');if(lock==='cancelled')continue;
  try{
   if(s.videoId){
    const r=await call('https://www.googleapis.com/youtube/v3/videos?part=snippet,status,processingDetails&id='+s.videoId);if(!r.ok)throw Error('Could not check YouTube. Reconnect if needed.');const v=(await r.json()).items?.[0];if(!v||v.snippet?.channelId!==channelId)throw Error('Video missing from the approved channel.');
    s={...s,privacy:v.status.privacyStatus,processing:v.status.uploadStatus,publishAt:v.status.publishAt||null,checkedAt:new Date(now()).toISOString()};
    if(['failed','rejected','deleted'].includes(v.status.uploadStatus))s.status='failed';
    else if(v.status.privacyStatus==='public')s.status='published';
    else if(j.meta.mode==='private'&&v.status.uploadStatus==='processed')s.status='verified-private';
    else if(j.meta.publishAt&&now()>Date.parse(j.meta.publishAt)+10*60000){s.status='check-required';s.error='Scheduled time passed but video is not public. Check YouTube Studio.';}
    else if(j.meta.publishAt&&v.status.uploadStatus==='processed'&&(!v.status.publishAt||Date.parse(v.status.publishAt)!==Date.parse(j.meta.publishAt))){s.status='check-required';s.error='YouTube has not retained the approved publish time. Check the video in Studio.';}
    else s.status=v.status.publishAt?'scheduled-in-youtube':'private-processing';
    await save(stateKey,s);handled++;continue;
   }
   if(!s.session){
    if(lock)continue; // A claimed initiation with no saved session is never repeated.
    if(j.meta.publishAt&&Date.parse(j.meta.publishAt)<now()+30*60000){await save(stateKey,{status:'check-required',error:'Schedule too close or missed. No upload started. Create a new submission.'});continue;}
    const cr=await call('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true');if(!cr.ok)throw Error('Channel access failed.');matchChannel(await cr.json());
    if(!(await store.set(base+'start-or-cancel','started',{onlyIfNew:true})).modified)continue;
    s={status:'starting-upload'};await save(stateKey,s);
    const status={privacyStatus:'private',selfDeclaredMadeForKids:j.meta.kids,containsSyntheticMedia:j.meta.synthetic};if(j.meta.publishAt)status.publishAt=j.meta.publishAt;
    const r=await call('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status&notifySubscribers=false',{method:'POST',headers:{'Content-Type':'application/json','X-Upload-Content-Type':'video/mp4','X-Upload-Content-Length':String(j.size)},body:JSON.stringify({snippet:{title:j.meta.title,description:j.meta.description,categoryId:'22'},status})});
    if(!r.ok){await save(stateKey,{status:'check-required',error:'YouTube rejected upload initiation. Inspect Studio and connection. No automatic retry.'});continue;}
    const u=new URL(r.headers.get('location'));if(u.origin!=='https://www.googleapis.com'||u.pathname!=='/upload/youtube/v3/videos')throw Error('Invalid upload session.');s={status:'uploading',session:u.href};await save(stateKey,s);
   }
   // Query Google for the accepted offset before every chunk. This safely reconciles interrupted transfers.
   while(now()-began<limitMs){
    if(j.meta.publishAt&&Date.parse(j.meta.publishAt)<now()+10*60000){s.status='check-required';s.error='Upload paused because the publication time is too close. Inspect Studio.';await save(stateKey,s);break;}
    const r=await call(s.session,{method:'PUT',headers:{'Content-Length':'0','Content-Range':'bytes */'+j.size}});
    if(r.ok){const v=await r.json();if(!/^[A-Za-z0-9_-]{11}$/.test(v.id)||v.snippet?.channelId!==channelId)throw Error('Upload receipt mismatch.');s={status:'uploaded-checking',videoId:v.id,privacy:v.status?.privacyStatus,publishAt:v.status?.publishAt||null};await save(stateKey,s);break;}
    if(r.status!==308)throw Error('Upload session needs checking in YouTube Studio.');
    const range=r.headers.get('range'),offset=range?Number(/^bytes=0-(\d+)$/.exec(range)?.[1])+1:0;
    if(!Number.isSafeInteger(offset)||offset<0||offset>=j.size||offset%CHUNK!==0)throw Error('Unexpected upload offset.');
    const index=offset/CHUNK,b=await store.get(base+'chunk/'+index,{type:'arrayBuffer'});if(!b||hash(Buffer.from(b))!==j.chunks[index]?.sha||b.byteLength!==j.chunks[index]?.size)throw Error('Stored video integrity check failed.');
    const put=await call(s.session,{method:'PUT',headers:{'Content-Type':'video/mp4','Content-Length':String(b.byteLength),'Content-Range':`bytes ${offset}-${offset+b.byteLength-1}/${j.size}`},body:b});
    if(put.ok){const v=await put.json();if(!/^[A-Za-z0-9_-]{11}$/.test(v.id)||v.snippet?.channelId!==channelId)throw Error('Upload receipt mismatch.');s={status:'uploaded-checking',videoId:v.id,privacy:v.status?.privacyStatus,publishAt:v.status?.publishAt||null};await save(stateKey,s);break;}
    if(put.status!==308)throw Error('Transfer interrupted. The next run will check Google’s accepted offset.');
    s.status='uploading';s.bytes=offset+b.byteLength;await save(stateKey,s);
   }
   handled++;
  }catch(e){await save(stateKey,{...s,status:/integrity|mismatch|offset|session needs/.test(e.message)?'check-required':s.session?'uploading':s.videoId?'uploaded-checking':s.status==='starting-upload'?'check-required':'waiting-for-connection',error:(e.message||'Check required')+(/^[A-Z_0-9]+$/.test(e.cause?.code||'')?' ('+e.cause.code+')':e.cause?.message==='unexpected redirect'?' (upload continuation response)':''),checkedAt:new Date(now()).toISOString()});}
 }
 return {status:'running',handled};
}
