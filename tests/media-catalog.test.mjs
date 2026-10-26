import test from 'node:test';
import assert from 'node:assert/strict';
import * as media from '../server/media-catalog.mjs';
const deps={settings:()=>({APP_ORIGIN:'https://example.com'}),owner:async()=>({oid:'owner'}),env:()=>'',getStore:()=>({list:async()=>({blobs:[{key:'asset/a'},{key:'asset/b'}]}),get:async k=>k==='asset/a'?{id:'a'.repeat(64),name:'Dignity',owner:'owner',topic:'02',slide:1,width:1080,height:1350}:{id:'b'.repeat(64),owner:'other'}})};
test('catalog returns only owner images and no private owner or connection metadata',async()=>{assert.equal(typeof media.mediaCatalog,'function');const r=await media.mediaCatalog(deps)(new Request('https://example.com/api/publishing/catalog'),{deploy:{context:'production'}});assert.equal(r.status,200);const data=await r.json();assert.equal(data.assets.length,1);assert.equal(data.assets[0].topic,'02');assert.equal(data.assets[0].height,1350);assert.equal(data.assets[0].owner,undefined);});
test('catalog rejects anonymous and preview requests before reading files',async()=>{assert.equal(typeof media.mediaCatalog,'function');const h=media.mediaCatalog({...deps,owner:async()=>{throw Error('no');}});assert.equal((await h(new Request('https://example.com/api/publishing/catalog'),{deploy:{context:'production'}})).status,401);});

test('explicit draft image references load even outside the paged library',async()=>{
 const id='c'.repeat(64);const handler=media.mediaCatalog({...deps,getStore:()=>({list:async()=>({blobs:[]}),get:async k=>k==='asset/'+id?{id,owner:'owner',name:'Older referenced slide'}:null})});
 const r=await handler(new Request('https://example.com/api/publishing/catalog?ids='+id),{deploy:{context:'production'}});assert.equal((await r.json()).assets[0].id,id);
 const bad=await handler(new Request('https://example.com/api/publishing/catalog?ids=../secret'),{deploy:{context:'production'}});assert.equal(bad.status,400);
});
