import test from 'node:test';
import assert from 'node:assert/strict';
import {createImportedDraft,deleteTestDraft,listImportedDrafts,updateImportedDraft} from '../server/imported-drafts.mjs';
import {testDraftDeleteHandler} from '../server/test-draft-delete.mjs';
import {memoryStore} from './imported-drafts.test.mjs';
import seed from '../lib/seed.json' with {type:'json'};
const doc=()=>({...seed.find(x=>x.platform==='Instagram'),id:'ZDI-34caaa4c2a7b4d998c2c-IN',title:'Workflow test · ordered carousel',source:'Internal deployment smoke test.',status:'review',asset_ready:false});
test('only identified smoke tests are hidden while revisions remain recoverable',async()=>{
 const s=memoryStore(),d=doc();await createImportedDraft(s,'owner',d,'hash');
 await assert.rejects(()=>deleteTestDraft(s,'another',d.id,1));
 await deleteTestDraft(s,'owner',d.id,1);
 assert.deepEqual(await listImportedDrafts(s,'owner'),[]);assert.equal(s.values.size,2);
 await assert.rejects(()=>updateImportedDraft(s,'owner',d,1));
 await assert.rejects(()=>updateImportedDraft(s,'owner',d,2));
});
test('non-test, wrong metadata, approved and stale records cannot be deleted',async()=>{
 for(const changes of [{id:'ZDI-0123456789abcdef0123-IN'},{source:'Other'},{status:'approved'}]){
  const s=memoryStore(),d={...doc(),...changes};await createImportedDraft(s,'owner',d,'hash');let rev=1;
  if(changes.status==='approved'){const k=`owner/draft/${d.id}/0000000001`,row=s.values.get(k);row.document={...row.document,status:'approved',asset_ready:true};s.values.set(k,row);}
  await assert.rejects(()=>deleteTestDraft(s,'owner',d.id,rev));
 }
 const s=memoryStore(),d=doc();await createImportedDraft(s,'owner',d,'hash');await updateImportedDraft(s,'owner',{...d,caption:'Updated'},1);await assert.rejects(()=>deleteTestDraft(s,'owner',d.id,1));
});
test('endpoint requires owner, same origin, JSON and an exact request',async()=>{
 const s=memoryStore(),d=doc();await createImportedDraft(s,'owner',d,'hash');
 const make=(auth=true)=>testDraftDeleteHandler({settings:()=>({APP_ORIGIN:'https://example.test'}),owner:async()=>{if(!auth)throw Error();return {oid:'owner'};},env:()=>'',getStore:()=>s});
 const req=(origin,body)=>new Request('https://example.test/api/content/test-draft-delete',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
 const production={deploy:{context:'production'}};
 assert.equal((await make(false)(req('https://example.test',{id:d.id,revision:1}),production)).status,401);
 assert.equal((await make()(req('https://example.test',{id:d.id,revision:1}),{deploy:{context:'deploy-preview'}})).status,403);
 assert.equal((await make()(req('https://evil.test',{id:d.id,revision:1}),production)).status,403);
 assert.equal((await make()(req('https://example.test',{id:d.id,revision:1,extra:1}),production)).status,400);
 assert.equal((await make()(req('https://example.test',{id:d.id,revision:1}),production)).status,200);
});
