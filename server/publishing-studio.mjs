import {randomBytes} from 'node:crypto';
import {SignJWT,jwtVerify} from 'jose';
import {seal,unseal} from './meta-connection.mjs';
import {digest,londonInstant,approvalDigest} from './media-scheduling.mjs';
import {publicationHash} from './facebook-publisher.mjs';
import {MEDIA_STORE} from './media-library.mjs';
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const headers={'Cache-Control':'no-store','Referrer-Policy':'same-origin','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
const page=(body,status=200)=>new Response('<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Zenith publishing studio</title><style>body{font:17px system-ui;color:#14352c;background:#f6f8f6;max-width:1080px;margin:32px auto;padding:20px}section,article{background:white;border:1px solid #d5e1d8;padding:24px;margin:20px 0;border-radius:14px}h1{font-size:38px}p,pre{line-height:1.6}pre{white-space:pre-wrap}label{display:block;margin:14px 0}input,select,button{font:inherit;padding:10px;max-width:95%}button{background:#14352c;color:white;border:0;border-radius:6px;cursor:pointer}a{color:#176452}img{max-width:220px;border-radius:8px}.grid{display:flex;flex-wrap:wrap;gap:16px}.slide{max-width:240px}.muted{color:#566d62}.pill{background:#edf4ef;padding:8px;border-radius:8px}input[type=checkbox]{margin-right:10px}</style><a href="/">← Command Centre</a><h1>Content library & publishing</h1>'+body+'</html>',{status,headers});
const postForm=(action,label,extra='')=>'<form method="post"><input type="hidden" name="action" value="'+action+'">'+extra+'<button>'+label+'</button></form>';
export function publishingStudio({settings,owner,env,getStore,readItems,saveItem}){return async(req,context)=>{
 let c,p;try{c=settings(env);p=await owner(req,c);}catch{return page('<p>Sign in with your Zenith Microsoft owner account.</p><a href="/api/auth/login">Sign in</a>',401);}
 if(context?.deploy?.context!=='production')return page('<p>Publishing is available in production only.</p>',403);
 if(!['GET','POST'].includes(req.method))return page('Method not allowed',405);
 if(req.method==='POST'&&req.headers.get('origin')!==c.APP_ORIGIN)return page('Origin rejected',403);
 const store=getStore(env('ORACLE_SECRET_STORE')),media=getStore(MEDIA_STORE),key=new TextEncoder().encode(c.SESSION_SIGNING_KEY);
 const redirect=()=>new Response(null,{status:303,headers:{...headers,Location:c.APP_ORIGIN+'/api/publishing/studio'}});
 const getAssets=async ids=>{if(!ids.length||ids.length>10||new Set(ids).size!==ids.length)throw Error('Select one to ten distinct images');const assets=[];for(const id of ids){if(!/^[a-f0-9]{64}$/.test(id))throw Error('Invalid image');const a=await media.get('asset/'+id,{type:'json'});if(!a||a.owner!==p.oid||a.sha256!==id)throw Error('Image unavailable');assets.push(a);}return assets;};
 try{
 if(req.method==='POST'){
  if(!req.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'))return page('Unsupported form',415);
  const text=await req.text();if(Buffer.byteLength(text)>32768)return page('Form too large',413);const f=new URLSearchParams(text),action=f.get('action');
  if(action==='pause'||action==='enable'){
   if(action==='enable'&&f.get('confirm')!=='yes')return page('Confirm automatic publishing before enabling it.',400);
   await store.setJSON('scheduler-config',{enabled:action==='enable',owner:p.oid,updatedAt:new Date().toISOString()});return redirect();
  }
  if(action==='cancel'){const id=f.get('job');if(!/^[a-f0-9]{64}$/.test(id||''))return page('Invalid schedule',400);const envelope=await store.get('queue/'+id,{type:'json'});if(!envelope||unseal(envelope,c).owner!==p.oid)return page('Schedule not found',404);await store.setJSON('cancel/'+id,{owner:p.oid,at:new Date().toISOString()},{onlyIfNew:true});return redirect();}
  if(action==='review'){
   const rows=await readItems(p.oid),row=rows.find(r=>r.document.id===f.get('id'));
   if(!row||!['Facebook','Instagram'].includes(row.document.platform)||row.document.risk==='RED'||row.document.status==='blocked')return page('Choose an eligible Facebook or Instagram draft.',400);
   const ids=Array.from({length:10},(_,i)=>f.get('slide'+i)||'').filter(Boolean);let assets,scheduledAt;
   try{assets=await getAssets(ids);scheduledAt=londonInstant(f.get('date'),f.get('time'));if(Date.parse(scheduledAt)<Date.now()+60000||Date.parse(scheduledAt)>Date.now()+30*86400000)throw Error('Choose a time between one minute and thirty days from now.');if(row.document.caption.length>2200)throw Error('Keep the caption within 2,200 characters.');}catch(e){return page('<p>'+esc(e.message)+'</p><a href="/api/publishing/studio">Return to selection</a>',400);}
   const ticket=await new SignJWT({kind:'media-approval',oid:p.oid,id:row.document.id,revision:row.revision,sourceHash:publicationHash(row.document,row.revision),assets:ids,date:f.get('date'),time:f.get('time'),scheduledAt,nonce:randomBytes(24).toString('hex')}).setProtectedHeader({alg:'HS256'}).setIssuer(c.APP_ORIGIN).setAudience('zenith-media-approval').setIssuedAt().setExpirationTime('10m').sign(key);
   return page('<section><h2>Review '+esc(row.document.platform)+' post</h2><h3>'+esc(row.document.title)+'</h3><pre>'+esc(row.document.caption)+'</pre><p><b>'+esc(f.get('date'))+' at '+esc(f.get('time'))+' Europe/London</b></p><p>'+assets.length+' image'+(assets.length>1?'s, in this order. Instagram will use a carousel; Facebook will use a multi-image post.':'.')+'</p><div class="grid">'+assets.map((a,i)=>'<div class="slide"><p>Slide '+(i+1)+'</p><img src="/api/publishing/media?id='+a.id+'" alt="'+esc(a.name)+'"><p>'+esc(a.name)+'</p></div>').join('')+'</div><p class="muted">Check every slide, caption and company claim. The scheduler prepares media in advance and posts when due. Late approvals or platform processing can delay delivery. Edits require fresh approval.</p>'+postForm('approve','Approve and schedule','<input type="hidden" name="ticket" value="'+ticket+'"><label><input type="checkbox" name="confirm" value="yes" required>I approve this exact caption, these images in this order, and this posting time.</label>')+'</section>');
  }
  if(action==='approve'){
   if(f.get('confirm')!=='yes')return page('Confirmation required',400);
   let t;try{t=(await jwtVerify(f.get('ticket')||'',key,{algorithms:['HS256'],issuer:c.APP_ORIGIN,audience:'zenith-media-approval'})).payload;}catch{return page('Preview expired. Review the post again.',409);}
   if(t.kind!=='media-approval'||t.oid!==p.oid)return page('Invalid approval',403);
   const row=(await readItems(p.oid)).find(r=>r.document.id===t.id);
   if(!row||row.revision!==t.revision||publicationHash(row.document,row.revision)!==t.sourceHash||Date.parse(t.scheduledAt)<=Date.now())return page('The post changed or the time passed. Review it again.',409);
   const assets=await getAssets(t.assets);
   if(!(await store.setJSON('media-approval-used/'+digest(t.nonce),{at:new Date().toISOString()},{onlyIfNew:true})).modified)return page('Approval already used. Check the schedule.',409);
   let saved=row;
   if(row.document.date!==t.date||row.document.time!==t.time||row.document.asset_ready!==true){const edited={...row.document,date:t.date,time:t.time,asset_ready:true,status:'draft'};saved=await saveItem(p.oid,edited,row.revision);}
   // Preserve Oracle's JSON field order for the status-only approval write.
   const approved={...saved.document,status:'approved'};saved=await saveItem(p.oid,approved,saved.revision);
   if(saved.document.status!=='approved'||saved.document.asset_ready!==true||saved.document.date!==t.date||saved.document.time!==t.time||saved.document.caption!==row.document.caption)throw Error('Approval not saved');
   const job={owner:p.oid,document:saved.document,revision:saved.revision,assets,scheduledAt:t.scheduledAt,createdAt:new Date().toISOString()};job.hash=approvalDigest(job.document,job.revision,assets,job.scheduledAt);job.id=digest(job.hash);
   if(!(await store.setJSON('queue/'+job.id,seal(job,c),{onlyIfNew:true})).modified)return page('Schedule already exists.',409);return redirect();
  }
  return page('Unknown action',400);
 }
 const allAssets=await media.list({prefix:'asset/'}),assets=[];
 for(const {key} of allAssets.blobs.slice(-200)){const a=await media.get(key,{type:'json'});if(a?.owner===p.oid)assets.push(a);}
 const rows=(await readItems(p.oid)).filter(r=>['Facebook','Instagram'].includes(r.document.platform)),queued=await store.list({prefix:'queue/'}),jobs=[];
 for(const {key} of queued.blobs){const j=unseal(await store.get(key,{type:'json'}),c);if(j.owner!==p.oid)continue;const result=await store.get('result/'+j.id,{type:'json'}),cancel=await store.get('cancel/'+j.id,{type:'json'});jobs.push({...j,result,status:result?.status||(cancel?'cancelled':'approved and queued')});}
 const enabled=(await store.get('scheduler-config',{type:'json'}))?.enabled===true;
 const health=await store.get('scheduler-health',{type:'json'});
 const controls='<section><h2>Automatic publishing: '+(enabled?'enabled':'paused')+'</h2><p class="muted">Last scheduler check: '+(health?esc(new Date(health.at).toLocaleString('en-GB',{timeZone:'Europe/London'}))+' Europe/London · '+esc(health.status):'not recorded yet')+'</p><p>Only posts approved here with attached images enter the scheduler. It checks every minute. Keep a lead time of at least 30 minutes for carousels. Nothing unapproved is published.</p>'+(enabled?postForm('pause','Pause automatic publishing'):postForm('enable','Enable approved-post publishing','<label><input type="checkbox" name="confirm" value="yes" required>Publish approved posts automatically when due.</label>'))+'</section>';
 const upload='<section><h2>1. Add images</h2><form method="post" action="/api/publishing/media"><input type="hidden" name="action" value="import-banner"><button>Add existing Zenith brand banner</button></form><p>Use images created in ChatGPT or your Google tools, or company photographs you are authorised to use. Upload each carousel slide separately and give it a recognisable name. JPEG, PNG or WebP, up to 3 MB each. Images are fitted within a square canvas without cropping.</p><form method="post" enctype="multipart/form-data" action="/api/publishing/media"><label>Image name<input name="name" maxlength="120" required></label><label>Image file<input type="file" name="image" accept="image/jpeg,image/png,image/webp" required></label><button>Upload image</button></form><div class="grid">'+assets.map(a=>'<div class="slide"><img loading="lazy" src="/api/publishing/media?id='+a.id+'" alt="'+esc(a.name)+'"><p>'+esc(a.name)+'</p></div>').join('')+'</div></section>';
 const options='<option value="">No image</option>'+assets.map(a=>'<option value="'+a.id+'">'+esc(a.name)+'</option>').join('');
 const select='<section><h2>2. Prepare a post</h2><p>Edit the caption in the Command Centre first. Select slide order below, then review the exact post. A single image is also welcome. Video uploads are not available in this release.</p><form method="post"><input type="hidden" name="action" value="review"><label>Saved cloud draft<select name="id" required>'+rows.filter(r=>r.document.risk!=='RED'&&r.document.status!=='blocked').map(r=>'<option value="'+r.document.id+'">'+esc(r.document.platform+' · '+r.document.title+' · '+r.document.id)+'</option>').join('')+'</select></label><label>Date in London<input type="date" name="date" required></label><label>Time in London<input type="time" name="time" required></label>'+Array.from({length:10},(_,i)=>'<label>Slide '+(i+1)+'<select name="slide'+i+'"'+(i===0?' required':'')+'>'+options+'</select></label>').join('')+'<button>Preview caption and images</button></form></section>';
 const queue='<section><h2>3. Scheduled posts</h2>'+(jobs.length?jobs.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).map(j=>'<article><h3>'+esc(j.document.platform+' · '+j.document.title)+'</h3><p>'+esc(new Date(j.scheduledAt).toLocaleString('en-GB',{timeZone:'Europe/London'}))+' Europe/London · '+j.assets.length+' image(s)</p><p class="pill">'+esc(j.status)+'</p>'+(j.result?.postId?'<p>Platform post ID: '+esc(j.result.postId)+'</p>':'')+(!j.result&&j.status!=='cancelled'?postForm('cancel','Cancel this schedule','<input type="hidden" name="job" value="'+j.id+'">'):'')+'</article>').join(''):'<p>No posts scheduled yet.</p>')+'<p class="muted">A result requiring reconciliation is never retried automatically. Check the social profile before deciding what to do next.</p></section>';
 return page(controls+upload+select+queue);
 }catch(e){return page('<p>The operation could not complete. Check the saved schedule before trying again. No uncertain publishing attempt will be retried automatically.</p><a href="/api/publishing/studio">Review current status</a>',e?.errorNum===20002?409:503);}
};}
