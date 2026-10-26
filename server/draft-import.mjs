import {createHash,randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {prepareImage,MEDIA_STORE} from './media-library.mjs';
import {createImportedDraft,DRAFT_STORE} from './imported-drafts.mjs';
import {validateContent} from './validation.mjs';
const hash=x=>createHash('sha256').update(typeof x==='string'||Buffer.isBuffer(x)?x:JSON.stringify(x)).digest('hex');
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const headers={'Cache-Control':'no-store','Referrer-Policy':'same-origin','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'};
const page=(body,status=200)=>new Response('<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Import drafts | Zenith</title><link rel="stylesheet" href="/publishing-studio.css"><script defer src="/draft-import.js"></script><header class="studio-header"><a class="studio-brand" href="/"><img src="/zenith-icon.png" alt="Zenith logo"><span>ZENITH<small>SOCIAL COMMAND CENTRE</small></span></a><nav><a class="button secondary" href="/?view=content">Content studio</a><a class="button secondary" href="/?view=approvals">Awaiting review</a></nav></header><main><div class="studio-title"><div><small>CONTENT WORKSPACE</small><h1>Create &amp; import drafts</h1></div></div><section><h2>Drafts for your review</h2><p>Importing does not schedule or publish any post. Dates and times are proposals for the calendar. Your separate publishing approval is required.</p></section>'+body+'</main></html>',{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
async function boundedBody(req){let n=0;const chunks=[],reader=req.body?.getReader();if(!reader)throw Error('Empty package');for(;;){const {value,done}=await reader.read();if(done)break;n+=value.length;if(n>3500000){await reader.cancel();throw Object.assign(Error('Package exceeds 3.5 MB. Split it into smaller packages.'),{status:413});}chunks.push(value);}return Buffer.concat(chunks).toString('utf8');}
export async function prepareDraftPack(pack,owner,media){
 if(pack?.version!==1||typeof pack.package_id!=='string'||!pack.package_id.trim()||pack.package_id.length>120||!Array.isArray(pack.items)||!pack.items.length||pack.items.length>20)throw Error('Use a version 1 package with package_id and one to twenty items.');
 const seen=new Set(),prepared=[],images=new Map();
 for(const raw of pack.items){
  if(!raw||typeof raw.key!=='string'||!raw.key.trim()||raw.key.length>120||!['Facebook','Instagram','LinkedIn'].includes(raw.platform))throw Error('Each item needs a unique key and supported platform.');
  const identity=JSON.stringify([pack.package_id,raw.key,raw.platform]);if(seen.has(identity))throw Error('Duplicate item key and platform');seen.add(identity);
  const slides=raw.slides??[];if(!Array.isArray(slides)||slides.length>10)throw Error('Use at most ten slides.');
  const ids=[];
  for(const slide of slides){
   let id;
   if(typeof slide==='string'){
    if(!/^[a-f0-9]{64}$/.test(slide))throw Error('Invalid image reference');
    const a=await media.get('asset/'+slide,{type:'json'});if(a?.owner!==owner||a.id!==slide||a.sha256!==slide)throw Error('Image unavailable for this owner');id=slide;
   }else{
    if(!slide||typeof slide.name!=='string'||!slide.name.trim()||slide.name.length>120||typeof slide.data!=='string'||slide.data.length>4200000||! /^[A-Za-z0-9+/]+={0,2}$/.test(slide.data))throw Error('Each new slide needs a name and base64 image data.');
    const bytes=await prepareImage(Buffer.from(slide.data,'base64'));id=hash(bytes);const dimensions=await sharp(bytes).metadata();
    const old=await media.get('asset/'+id,{type:'json'});if(old&&old.owner!==owner)throw Error('Image ownership conflict');
    images.set(id,{bytes,manifest:{id,sha256:id,owner,name:slide.name,mime:'image/jpeg',width:dimensions.width,height:dimensions.height,bytes:bytes.length,createdAt:new Date().toISOString()}});
   }
   ids.push(id);
  }
  if(new Set(ids).size!==ids.length)throw Error('Slides must be distinct and ordered.');
  const suffix={Facebook:'FA',Instagram:'IN',LinkedIn:'LI'}[raw.platform];
  const document=validateContent({id:'ZDI-'+hash(identity).slice(0,20)+'-'+suffix,platform:raw.platform,title:raw.title,caption:raw.caption,date:raw.date,time:raw.time,timezone:'Europe/London',risk:raw.risk??'AMBER',status:'review',asset_ready:false,asset_ids:ids,...Object.fromEntries(['asset_brief','source','pillar','funnel','utm_campaign','utm_content'].map(k=>[k,raw[k]??''])),approval_note:'Imported for owner review. Proposed time only.'});
  prepared.push({document,importHash:hash(document)});
 }
 return {items:prepared,images:[...images.values()]};
}
export function draftImportHandler({settings,owner,env,getStore}){return async(req,context)=>{
 let c,p;const json=(v,status=200)=>Response.json(v,{status,headers});
 try{c=settings(env);p=await owner(req,c);}catch{return json({error:'Owner sign-in required'},401);}
 if(context?.deploy?.context!=='production')return json({error:'Production only'},403);
 if(!['GET','POST'].includes(req.method))return json({error:'Method not allowed'},405);
 const media=getStore(MEDIA_STORE);
 if(req.method==='GET'){
  try{const entries=await media.list({prefix:'asset/'}),assets=(await Promise.all(entries.blobs.slice(-300).map(({key})=>media.get(key,{type:'json'})))).filter(a=>a?.owner===p.oid),today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   return page('<section><h2>New draft</h2><form method="post"><input type="hidden" name="action" value="new"><input type="hidden" name="manual_key" value="'+randomUUID()+'"><label>Title<input name="title" maxlength="200" required></label><label>Platform<select name="platform"><option>Facebook</option><option>Instagram</option><option>LinkedIn</option></select></label><label>Caption<textarea name="caption" rows="6" maxlength="12000" required></textarea></label><label>Sources / evidence<textarea name="source" maxlength="2000" rows="2"></textarea></label><div class="field-pair"><label>Proposed date<input name="date" type="date" value="'+esc(today)+'" required></label><label>Proposed UK time<input name="time" type="time" value="08:00" required></label></div><details><summary>Attach carousel slides in order</summary>'+Array.from({length:10},(_,i)=>'<label>Slide '+(i+1)+'<select name="slide'+i+'"><option value="">No image</option>'+assets.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+'</option>').join('')+'</select></label>').join('')+'</details><button>Create draft for review</button></form></section><section><h2>Import content package</h2><p>Up to 20 captions per package. Existing drafts are preserved. Use the same package ID and item keys when retrying an import.</p><form method="post"><label>Choose JSON package<input type="file" accept="application/json,.json" id="package-file"></label><label>Package JSON<textarea name="pack" id="package-json" rows="8" required placeholder="Paste a prepared content package"></textarea></label><p id="package-message" role="status"></p><button>Import as awaiting review</button></form><a class="button secondary" href="/draft-import-example.json" download>Download example package</a></section>');
  }catch{return json({error:'Draft import page unavailable. Try again.'},503);}
 }
 if(req.headers.get('origin')!==c.APP_ORIGIN)return json({error:'Origin rejected'},403);
 let isForm=false,prepared;
 try{
  const type=req.headers.get('content-type')||'';isForm=type.startsWith('application/x-www-form-urlencoded');if(!isForm&&!type.startsWith('application/json'))return json({error:'JSON or form required'},415);
  const text=await boundedBody(req);let pack;
  if(isForm){const f=new URLSearchParams(text);if(f.get('action')==='new'){if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(f.get('manual_key')||''))throw Error('Reopen the new draft form before submitting.');pack={version:1,package_id:'manual-'+f.get('manual_key'),items:[{key:'draft',platform:f.get('platform'),title:f.get('title'),caption:f.get('caption'),date:f.get('date'),time:f.get('time'),source:f.get('source')||'',slides:Array.from({length:10},(_,i)=>f.get('slide'+i)).filter(Boolean)}]};}else pack=JSON.parse(f.get('pack')||'null');}else pack=JSON.parse(text);
  prepared=await prepareDraftPack(pack,p.oid,media);
  // Preflight every identity before writing anything. Existing owner edits remain untouched.
  const drafts=getStore(DRAFT_STORE);
  for(const {document,importHash} of prepared.items){const old=await drafts.get(p.oid+'/draft/'+document.id+'/0000000001',{type:'json'});if(old&&(old.owner!==p.oid||old.importHash!==importHash))return json({error:'Import key already exists with different content. Use a new item key for a new draft.'},409);}
 }catch(e){return isForm?page('<section><h2>Import not completed</h2><p>'+esc(e.message||'Invalid package')+'</p><a class="button" href="/api/content/import">Return to importer</a></section>',e.status||400):json({error:e.message||'Invalid package'},e.status||400);}
 const results=[];
 try{
  for(const a of prepared.images){await media.set('image/'+a.manifest.id,a.bytes,{onlyIfNew:true});await media.setJSON('asset/'+a.manifest.id,a.manifest,{onlyIfNew:true});}
  for(const a of prepared.items)results.push(await createImportedDraft(getStore(DRAFT_STORE),p.oid,a.document,a.importHash));
 }catch(e){return json({error:'Import interrupted. Retry the same package safely; completed drafts will be skipped.',results},e.errorNum===20002?409:503);}
 const created=results.filter(r=>r.created).length,skipped=results.length-created;
 return isForm?page('<section><h2>Draft import complete</h2><p>'+created+' created · '+skipped+' already imported.</p><p>Awaiting review. No posts were scheduled or published.</p><a class="button" href="/?view=approvals">Review imported drafts</a><a class="button secondary" href="/api/content/import">Import more</a></section>'):json({created,skipped,results,status:'review',publicationScheduled:false});
};}
