import test from 'node:test';import assert from 'node:assert/strict';
import {publishingDiagnostics} from '../server/publishing-diagnostics.mjs';
import {digest,approvalDigest} from '../server/media-scheduling.mjs';import {metaConfig} from '../server/meta-connection.mjs';import seed from '../lib/seed.json' with {type:'json'};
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
test('diagnostics flag when a queued approval no longer matches the current draft',async()=>{
 const d={...seed.find(x=>x.platform==='Instagram'),asset_ready:true,status:'approved'},assets=[{id:'a'.repeat(64),sha256:'a'.repeat(64)}],time='2026-10-27T18:00:00Z';const job={id:'j',owner:'owner',document:d,revision:1,assets,scheduledAt:time,hash:approvalDigest(d,1,assets,time)};
 const store={list:async()=>({blobs:[{key:'queue/j'}]}),get:async k=>k==='queue/j'?job:null};let current={document:d,revision:1};const h=publishingDiagnostics({settings:()=>({}),owner:async()=>({oid:'owner'}),env:()=>'',getStore:()=>store,unseal:x=>x,readItems:async()=>[current]});const req=new Request('https://example.test/'),ctx={deploy:{context:'production'}};
 assert.equal((await (await h(req,ctx)).json()).jobs[0].currentApprovalMatches,true);current={document:{...d,caption:'Changed'},revision:2};assert.equal((await (await h(req,ctx)).json()).jobs[0].currentApprovalMatches,false);
});
test('independent diagnostics reads overlap to avoid queue-size timeouts',async()=>{let active=0,max=0;const job={id:'j',owner:'owner',document:{id:'ZSC-01-IN',title:'Welcome',platform:'Instagram'},assets:[{}, {}, {}]};const store={list:async()=>({blobs:[{key:'queue/j'}]}),get:async k=>{active++;max=Math.max(max,active);await new Promise(r=>setTimeout(r,1));active--;return k==='queue/j'?job:null;}};const h=publishingDiagnostics({settings:()=>({}),owner:async()=>({oid:'owner'}),env:()=>'',getStore:()=>store,unseal:x=>x});assert.equal((await h(new Request('https://example.test/'),{deploy:{context:'production'}})).status,200);assert.ok(max>1);});
test('diagnostics bound expensive phase reads and expose stable pagination and job IDs',async()=>{const values=new Map(Array.from({length:25},(_,i)=>['queue/j'+String(i).padStart(2,'0'),{id:'j'+i,owner:'owner',document:{id:'ZSC-01-IN',title:'Welcome',platform:'Instagram'},assets:[]} ]));let reads=0;const store={list:async()=>({blobs:[...values.keys()].map(key=>({key}))}),get:async key=>{reads++;return values.get(key)||null;}};const h=publishingDiagnostics({settings:()=>({}),owner:async()=>({oid:'owner'}),env:()=>'',getStore:()=>store,unseal:x=>x});const data=await(await h(new Request('https://example.test/?offset=10&limit=5'),{deploy:{context:'production'}})).json();assert.equal(data.jobs.length,5);assert.equal(data.total,25);assert.equal(data.nextOffset,15);assert.ok(data.jobs.every(j=>typeof j.id==='string'));assert.ok(reads<100);});
