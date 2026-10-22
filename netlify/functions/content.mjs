import {settings,owner} from '../../server/auth.mjs';
import {validateContent,sameOrigin} from '../../server/validation.mjs';
import {connection,readContent,writeContent} from '../../server/oracle.mjs';
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export default async function(req){
 const env=n=>Netlify.env.get(n);let c,p,db;
 try{c=settings(env);}catch{return json({error:'Cloud workspace is not configured'},503);}
 try{p=await owner(req,c);}catch{return json({error:'Owner sign-in required'},401);}
 if(!['GET','PUT'].includes(req.method))return json({error:'Method not allowed'},405);
 let item,revision;
 if(req.method==='PUT'){
  if(!sameOrigin(req,c.APP_ORIGIN))return json({error:'Origin rejected'},403);
  if(!req.headers.get('content-type')?.startsWith('application/json'))return json({error:'JSON required'},415);
  try{const raw=await req.text();if(Buffer.byteLength(raw)>32000)return json({error:'Content too large'},413);const body=JSON.parse(raw);item=validateContent(body.document);revision=body.revision;if(!Number.isSafeInteger(revision)||revision<1)throw new Error();}catch{return json({error:'Invalid content or revision'},400);}
 }
 try{db=await connection(env);return json(req.method==='GET'?{items:await readContent(db,p.oid)}:await writeContent(db,p.oid,item,revision));}
 catch(e){if(e.errorNum===20002)return json({error:'Draft changed elsewhere. Reload cloud content before saving.'},409);return json({error:'Oracle workspace unavailable. Your local draft has not been overwritten.'},503);}
 finally{if(db)await db.close();}
}
export const config={path:'/api/content',rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:90}};
