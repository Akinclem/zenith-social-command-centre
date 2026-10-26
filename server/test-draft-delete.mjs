import {deleteTestDraft,DRAFT_STORE} from './imported-drafts.mjs';
import {sameOrigin} from './validation.mjs';
export function testDraftDeleteHandler({settings,owner,env,getStore}){return async (req,context)=>{
 const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 let config,person;
 try{config=settings(env);person=await owner(req,config);}catch{return json({error:'Owner sign-in required'},401);}
 if(context?.deploy?.context!=='production')return json({error:'Production only'},403);
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 if(!sameOrigin(req,config.APP_ORIGIN))return json({error:'Origin rejected'},403);
 if(!req.headers.get('content-type')?.startsWith('application/json'))return json({error:'JSON required'},415);
 let body;
 try{const raw=await req.text();if(Buffer.byteLength(raw)>1000)throw Error();body=JSON.parse(raw);if(!body||Object.keys(body).sort().join(',')!=='id,revision')throw Error();}catch{return json({error:'Invalid request'},400);}
 try{return json(await deleteTestDraft(getStore(DRAFT_STORE),person.oid,body.id,body.revision));}
 catch(e){if(e.errorNum===20002)return json({error:'Draft changed elsewhere. Reload before trying again.'},409);return json({error:'Test draft could not be removed.'},400);}
};}
