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
 return {c,values,deps,asset,req,change:()=>{row={document:{...row.document,caption:'Edited after preview'},revision:2};},run:data=>studio.publishingStudio(deps)(req(data),{deploy:{context:'production'}})};
}
test('missing media cannot receive a publish approval ticket',async()=>{assert.equal(typeof studio.publishingStudio,'function');const f=fixture();const r=await f.run({action:'review',id:'ZSC-01-IN',date:'2026-11-01',time:'13:00'});assert.equal(r.status,400);assert.equal([...f.values.keys()].filter(k=>k.startsWith('queue/')).length,0);});
test('approved exact caption, ordered media and London time are saved as an immutable queue job',async()=>{const f=fixture();const preview=await f.run({action:'review',id:'ZSC-01-IN',date:'2026-11-01',time:'13:00',slide0:f.asset.id});assert.equal(preview.status,200);const text=await preview.text(),ticket=text.match(/name="ticket" value="([^"]+)"/)[1];assert.equal((await f.run({action:'approve',ticket,confirm:'yes'})).status,303);const key=[...f.values.keys()].find(k=>k.startsWith('queue/'));assert.ok(key);const job=unseal(f.values.get(key),f.c);assert.equal(job.document.status,'approved');assert.equal(job.document.asset_ready,true);assert.equal(job.scheduledAt,'2026-11-01T13:00:00.000Z');assert.equal(job.assets[0].id,f.asset.id);assert.equal(f.values.get('scheduler-config'),undefined);assert.equal((await f.run({action:'approve',ticket,confirm:'yes'})).status,409);});
test('a changed caption invalidates an earlier media approval preview',async()=>{const f=fixture();const r=await f.run({action:'review',id:'ZSC-01-IN',date:'2026-11-01',time:'13:00',slide0:f.asset.id});const ticket=(await r.text()).match(/name="ticket" value="([^"]+)"/)[1];f.change();assert.equal((await f.run({action:'approve',ticket,confirm:'yes'})).status,409);assert.equal([...f.values.keys()].some(k=>k.startsWith('queue/')),false);});
