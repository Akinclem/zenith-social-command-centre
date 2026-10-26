import {validateContent,isImportedId} from './validation.mjs';
export const DRAFT_STORE='zenith-imported-drafts';
const conflict=()=>Object.assign(new Error('Draft revision or import key conflict. Reload drafts before retrying.'),{errorNum:20002});
function prefix(owner){if(!/^[\w-]{1,64}$/.test(owner))throw Error('Invalid owner');return owner+'/draft/';}
const revisionKey=(owner,id,revision)=>prefix(owner)+id+'/'+String(revision).padStart(10,'0');
export async function listImportedDrafts(store,owner){
 const start=prefix(owner),entries=await store.list({prefix:start}),latest=new Map();
 for(const {key} of entries.blobs){const [id,rev]=key.slice(start.length).split('/');if(!isImportedId(id)||!/^\d{10}$/.test(rev||''))continue;const revision=Number(rev);if(!latest.has(id)||revision>latest.get(id).revision)latest.set(id,{key,revision});}
 const rows=await Promise.all([...latest.values()].map(async({key})=>store.get(key,{type:'json'})));
 return rows.filter(r=>r?.owner===owner&&!r.deleted).map(r=>({document:validateContent(r.document),revision:r.revision}));
}
export async function createImportedDraft(store,owner,document,importHash){
 if(!isImportedId(document.id))throw Error('Imported identity required');
 const item=validateContent({...document,status:'review',asset_ready:false}),record={owner,document:item,revision:1,importHash,recordedAt:new Date().toISOString()};
 const key=revisionKey(owner,item.id,1),result=await store.setJSON(key,record,{onlyIfNew:true});
 if(!result.modified){const existing=await store.get(key,{type:'json'});if(existing?.owner!==owner||existing.importHash!==importHash)throw conflict();}
 return {id:item.id,created:result.modified===true};
}
export async function updateImportedDraft(store,owner,document,revision){
 if(!isImportedId(document.id)||!Number.isSafeInteger(revision)||revision<1||revision>=9999999999)throw Error('Invalid revision');
 const item=validateContent(document),old=await store.get(revisionKey(owner,item.id,revision),{type:'json'});
 if(!old||old.owner!==owner||old.deleted)throw conflict();
 if(item.platform!==old.document.platform)throw Error('Identity immutable');
 const comparable=d=>Object.fromEntries(Object.entries(d).filter(([k])=>k!=='status').sort(([a],[b])=>a.localeCompare(b)));
 if(JSON.stringify(comparable(item))!==JSON.stringify(comparable(old.document)))item.status='draft';
 const row={...old,document:item,revision:revision+1,recordedAt:new Date().toISOString()};
 if(!(await store.setJSON(revisionKey(owner,item.id,row.revision),row,{onlyIfNew:true})).modified)throw conflict();
 return {document:item,revision:row.revision};
}
// Only the two explicitly identified deployment smoke tests can be removed.
// A new immutable revision retains the original document for recovery and audit.
export async function deleteTestDraft(store,owner,id,revision){
 if(!isImportedId(id)||!Number.isSafeInteger(revision)||revision<1||revision>=9999999999)throw Error('Invalid draft or revision');
 const old=await store.get(revisionKey(owner,id,revision),{type:'json'});
 if(!old||old.owner!==owner||old.deleted)throw conflict();
 const d=validateContent(old.document);
 const allowed=(id==='ZDI-34caaa4c2a7b4d998c2c-IN'&&d.title==='Workflow test · ordered carousel'&&d.platform==='Instagram')||(id==='ZDI-aa0cc19d6fe234415b23-FA'&&d.title==='Workflow test · text draft'&&d.platform==='Facebook');
 if(!allowed||d.source!=='Internal deployment smoke test.'||!['review','draft'].includes(d.status))throw Error('Only the identified test drafts can be removed');
 const row={...old,revision:revision+1,deleted:true,deletedAt:new Date().toISOString(),recordedAt:new Date().toISOString()};
 if(!(await store.setJSON(revisionKey(owner,id,row.revision),row,{onlyIfNew:true})).modified)throw conflict();
 return {id,revision:row.revision,deleted:true};
}

