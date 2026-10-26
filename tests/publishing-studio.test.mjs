import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as studio from '../server/publishing-studio.mjs';
import {unseal} from '../server/meta-connection.mjs';
const seed=JSON.parse(await readFile(new URL('../lib/seed.json',import.meta.url)));
function fixture(){
 const c={APP_ORIGIN:'https://example.com',ENTRA_OWNER_OBJECT_ID:'owner',SESSION_SIGNING_KEY:'fixture-signing-key'.repeat(4)},values=new Map();let row={document:seed.find(d=>d.platform==='Instagram'),revision:1};
 const store={get:async k=>values.get(k)??null,setJSON:async(k,v,o={})=>{if(o.onlyIfNew&&values.has(k))return {modified:false};values.set(k,v);return {modified:true};},list:async({prefix})=>({blobs:[...values.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))})};
 const asset={id:'a'.repeat(64),sha256:'a'.repeat(64),owner:'owner',name:'Slide one'};values.set('asset/'+asset.id,asset);
 const deps={settings:()=>c,owner:async()=>({oid:'owner'}),env:n=>n==='ORACLE_SECRET_STORE'?'private':undefined,getStore:()=>store,readItems:async()=>[row],saveItem:async(oid,doc,revision)=>{assert.equal(revision,row.revision);row={document:doc,revision:revision+1};return row;}};
 const req=data=>new Request('https://example.com/api/publishing/studio',{method:'POST',headers:{Origin:c.APP_ORIGIN,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(data)});
 return {c,values,deps,asset,req,setDocument:document=>{row={document,revision:1};},change:()=>{row={document:{...row.document,caption:'Edited after preview'},revision:2};},run:data=>studio.publishingStudio(deps)(req(data),{deploy:{context:'production'}})};
}
test('missing media cannot receive a publish approval ticket',async()=>{assert.equal(typeof studio.publishingStudio,'function');const f=fixture();const r=await f.run({action:'review',id:'ZSC-01-IN',date:'2026-11-01',time:'13:00'});assert.equal(r.status,400);assert.equal([...f.values.keys()].filter(k=>k.startsWith('queue/')).length,0);});
test('approved exact caption, ordered media and London time are saved as an immutable queue job',async()=>{const f=fixture();const preview=await f.run({action:'review',id:'ZSC-01-IN',date:'2026-11-01',time:'13:00',slide0:f.asset.id});assert.equal(preview.status,200);const text=await preview.text(),ticket=text.match(/name="ticket" value="([^"]+)"/)[1];assert.equal((await f.run({action:'approve',ticket,confirm:'yes'})).status,303);const key=[...f.values.keys()].find(k=>k.startsWith('queue/'));assert.ok(key);const job=unseal(f.values.get(key),f.c);assert.equal(job.document.status,'approved');assert.equal(job.document.asset_ready,true);assert.equal(job.scheduledAt,'2026-11-01T13:00:00.000Z');assert.equal(job.assets[0].id,f.asset.id);assert.equal(f.values.get('scheduler-config'),undefined);assert.equal((await f.run({action:'approve',ticket,confirm:'yes'})).status,409);});
test('a changed caption invalidates an earlier media approval preview',async()=>{const f=fixture();const r=await f.run({action:'review',id:'ZSC-01-IN',date:'2026-11-01',time:'13:00',slide0:f.asset.id});const ticket=(await r.text()).match(/name="ticket" value="([^"]+)"/)[1];f.change();assert.equal((await f.run({action:'approve',ticket,confirm:'yes'})).status,409);assert.equal([...f.values.keys()].some(k=>k.startsWith('queue/')),false);});
test('approval forms preserve same-origin request provenance for the strict Origin gate',async()=>{const f=fixture();const response=await studio.publishingStudio(f.deps)(new Request('https://example.com/api/publishing/studio'),{deploy:{context:'production'}});assert.equal(response.status,200);assert.equal(response.headers.get('Referrer-Policy'),'same-origin');});
test('media review renders a platform feed rather than a loose caption and attachment list',async()=>{const f=fixture();const response=await f.run({action:'review',id:'ZSC-01-IN',date:'2026-11-01',time:'13:00',slide0:f.asset.id});assert.equal(response.status,200);const html=await response.text();assert.ok(html.includes('aria-label="Instagram post preview"'));assert.ok(html.includes('Expand the caption'));
});
test('library starts independent image reads together rather than serialising them',async()=>{const f=fixture();for(let i=1;i<4;i++){const id=String(i).repeat(64);f.values.set('asset/'+id,{...f.asset,id,sha256:id});}let active=0,max=0;const base=f.deps.getStore;f.deps.getStore=()=>{const s=base();return {...s,get:async(k,o)=>{if(k.startsWith('asset/')){active++;max=Math.max(max,active);await new Promise(r=>setTimeout(r,5));active--;}return s.get(k,o);}};};const r=await studio.publishingStudio(f.deps)(new Request('https://example.com/api/publishing/studio'),{deploy:{context:'production'}});assert.equal(r.status,200);assert.ok(max>=4,'independent manifests should overlap');});

test('imported carousel preserves exact order and needs a separate explicit publishing approval',async()=>{
 const f=fixture(),a=f.asset.id,b='b'.repeat(64),id='ZDI-0123456789abcdef0123-IN';f.values.set('asset/'+b,{...f.asset,id:b,sha256:b,name:'Slide two'});
 const document={...seed.find(d=>d.platform==='Instagram'),id,status:'review',asset_ready:false,asset_ids:[b,a]};f.setDocument(document);
 const r=await studio.publishingStudio(f.deps)(new Request('https://example.com/api/publishing/studio?draft='+id),{deploy:{context:'production'}});const html=await r.text();assert.equal(r.status,200);assert.match(html,new RegExp('name="slide0"[^]*?value="'+b+'"[^>]*selected'));
 assert.equal([...f.values.keys()].some(k=>k.startsWith('queue/')),false);
 const preview=await f.run({action:'review',id,date:'2026-11-01',time:'13:00',slide0:b,slide1:a});assert.equal(preview.status,200);assert.equal([...f.values.keys()].some(k=>k.startsWith('queue/')),false);
 const ticket=(await preview.text()).match(/name="ticket" value="([^"]+)"/)[1];assert.equal((await f.run({action:'approve',ticket,confirm:'yes'})).status,303);
 const key=[...f.values.keys()].find(k=>k.startsWith('queue/'));assert.deepEqual(unseal(f.values.get(key),f.c).assets.map(a=>a.id),[b,a]);
});
