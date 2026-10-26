import test from 'node:test';import assert from 'node:assert/strict';import {mediaPreparationCheck} from '../server/media-preparation-check.mjs';import {metaConfig} from '../server/meta-connection.mjs';
test('private check creates one unpublished child only, with owner and origin guards',async()=>{
 const c={APP_ORIGIN:'https://example.test',SESSION_SIGNING_KEY:'secret',ENTRA_OWNER_OBJECT_ID:'owner'},j={id:'job',owner:'owner',document:{id:'ZSC-02-IN',status:'approved'},assets:Array.from({length:3},()=>({id:'a'.repeat(64)}))},conn={owner:'owner',page:metaConfig.pages[0],instagram:metaConfig.instagram,pageToken:'secret-token',permissions:['instagram_content_publish']};
 const v=new Map([['queue/job',j],['meta-connection.enc',conn]]),calls=[];const store={list:async()=>({blobs:[{key:'queue/job'}]}),get:async k=>v.get(k)??null,setJSON:async(k,x,o)=>{if(o?.onlyIfNew&&v.has(k))return {modified:false};v.set(k,x);return {modified:true};}};
 const h=mediaPreparationCheck({settings:()=>c,owner:async()=>({oid:'owner'}),env:k=>k==='META_APP_SECRET'?'private':'store',getStore:()=>store,unseal:x=>x,fetcher:async(u,o)=>{calls.push({u,o});return Response.json({id:'123'});}}),ctx={deploy:{context:'production'}};
 const req=origin=>new Request('https://example.test/api/publishing/media-check',{method:'POST',headers:{origin}});
 assert.equal((await h(req('https://evil.test'),ctx)).status,403);assert.equal(calls.length,0);
 const result=await h(req('https://example.test'),ctx);assert.equal(result.status,200);assert.match(await result.text(),/container-created/);assert.equal(calls.length,1);assert.match(calls[0].u,/\/media$/);assert.doesNotMatch(calls[0].u,/media_publish/);assert.equal(new URLSearchParams(calls[0].o.body).get('is_carousel_item'),'true');assert.equal(new URLSearchParams(calls[0].o.body).has('caption'),false);assert.doesNotMatch(JSON.stringify(v.get('media-check/20261026-job/result')),/secret-token/);
 assert.equal((await h(req('https://example.test'),ctx)).status,409);assert.equal(calls.length,1);
 assert.equal((await h(req('https://example.test'),{deploy:{context:'deploy-preview'}})).status,403);
});
