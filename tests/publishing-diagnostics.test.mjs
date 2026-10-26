import test from 'node:test';import assert from 'node:assert/strict';
import {publishingDiagnostics} from '../server/publishing-diagnostics.mjs';
import {digest} from '../server/media-scheduling.mjs';import {metaConfig} from '../server/meta-connection.mjs';
test('diagnostics are owner-only, production-only and show phases without secrets',async()=>{
 const owner='owner',id='ZSC-01-FA',job={id:'job1',owner,document:{id,title:'Welcome',platform:'Facebook',caption:'PRIVATE CAPTION'},assets:[{id:'private asset'}],scheduledAt:'2026-10-26T13:00:00Z',createdAt:'2026-10-26T11:00:00Z'};
 const key='facebook-publication/'+digest([owner,metaConfig.pages[0],id]);
 const values=new Map([['queue/job1',job],[key,{job:'older'}],['cancel/older',{}],['result/job1',{status:'duplicate-blocked'}],['phase/job1/image-0/claim',{}]]);
 const store={list:async()=>({blobs:[{key:'queue/job1'}]}),get:async key=>values.get(key)??null};
 const handler=publishingDiagnostics({settings:()=>({}),owner:async()=>({oid:owner}),env:()=>'',getStore:()=>store,unseal:x=>x});
 const req=new Request('https://example.test/api/publishing/diagnostics');
 assert.equal((await handler(req,{deploy:{context:'deploy-preview'}})).status,403);
 const response=await handler(req,{deploy:{context:'production'}});assert.equal(response.status,200);let data=await response.json();
 assert.equal(data.jobs[0].globalClaim,'another-job');assert.equal(data.jobs[0].priorJobCancelled,true);assert.equal(data.jobs[0].phases[0].state,'claim-without-receipt');assert.doesNotMatch(JSON.stringify(data),/PRIVATE CAPTION|private asset/);
 const deny=publishingDiagnostics({settings:()=>({}),owner:async()=>{throw Error();}});assert.equal((await deny(req,{deploy:{context:'production'}})).status,401);
});
