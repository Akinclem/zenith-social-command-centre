import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import * as lib from '../server/media-library.mjs';
test('uploads are decoded, bounded, stripped and normalised to a consistent carousel canvas',async()=>{
 assert.equal(typeof lib.prepareImage,'function');
 const source=await sharp({create:{width:300,height:500,channels:4,background:'#14352c'}}).png().toBuffer();
 const output=await lib.prepareImage(source);const metadata=await sharp(output).metadata();
 assert.equal(metadata.format,'jpeg');assert.equal(metadata.width,1080);assert.equal(metadata.height,1350);assert.equal(metadata.exif,undefined);
 await assert.rejects(lib.prepareImage(Buffer.from('<svg><script>bad</script></svg>')));
 await assert.rejects(lib.prepareImage(Buffer.alloc(3*1024*1024+1)));
});
test('anonymous and preview uploads cannot write files',async()=>{
 assert.equal(typeof lib.mediaHandler,'function');let writes=0;const deps={settings:()=>({APP_ORIGIN:'https://example.com'}),owner:async()=>{throw Error('no');},env:()=>'',getStore:()=>({set:async()=>{writes++;}})};
 const handler=lib.mediaHandler(deps),r=await handler(new Request('https://example.com/api/publishing/media',{method:'POST'}),{deploy:{context:'production'}});assert.equal(r.status,401);assert.equal(writes,0);
 const other=lib.mediaHandler({...deps,owner:async()=>({oid:'owner'})});assert.equal((await other(new Request('https://example.com/api/publishing/media',{method:'POST'}),{deploy:{context:'deploy-preview'}})).status,403);assert.equal(writes,0);
});
test('existing public Zenith banner can be imported without accepting arbitrary external URLs',async()=>{
 const bytes=await sharp({create:{width:100,height:100,channels:3,background:'#14352c'}}).png().toBuffer(),values=new Map(),calls=[];
 const h=lib.mediaHandler({settings:()=>({APP_ORIGIN:'https://example.com',ENTRA_OWNER_OBJECT_ID:'owner'}),owner:async()=>({oid:'owner'}),env:()=>'',getStore:()=>({set:async(k,v)=>{values.set(k,v);return {modified:true};},setJSON:async(k,v)=>{values.set(k,v);return {modified:true};}}),fetcher:async u=>{calls.push(String(u));return new Response(bytes);}});
 const response=await h(new Request('https://example.com/api/publishing/media',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/x-www-form-urlencoded'},body:'action=import-banner&url=https://evil.example'}),{deploy:{context:'production'}});
 assert.equal(response.status,303);assert.deepEqual(calls,['https://example.com/facebook-cover.png']);assert.equal(values.size,2);
});
test('portrait assets retain a 4:5 canvas instead of being padded into a square',async()=>{const source=await sharp({create:{width:800,height:1000,channels:3,background:'#14352c'}}).png().toBuffer();const m=await sharp(await lib.prepareImage(source)).metadata();assert.equal(m.width,1080);assert.equal(m.height,1350);});
