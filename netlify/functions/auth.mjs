import {settings,owner,login,callback,logoutCookie} from '../../server/auth.mjs';
import {sameOrigin} from '../../server/validation.mjs';
const env=n=>Netlify.env.get(n);
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export default async function(req){
 const action=new URL(req.url).pathname.split('/').pop();
 let c;try{c=settings(env);}catch{return json({configured:false,error:'Owner sign-in is not configured'},503);}
 try{
  if(action==='login'&&req.method==='GET')return await login(c);
  if(action==='callback'&&req.method==='GET')return await callback(req,c);
  if(action==='session'&&req.method==='GET'){const p=await owner(req,c);return json({configured:true,email:p.email});}
  if(action==='logout'&&req.method==='POST'){if(!sameOrigin(req,c.APP_ORIGIN))return json({error:'Origin rejected'},403);return new Response(null,{status:204,headers:{'Set-Cookie':logoutCookie(),'Cache-Control':'no-store'}});}
  return json({error:'Not found'},404);
 }catch{return json({error:'Sign-in failed or expired. Use the authorised owner account.'},401);}
}
export const config={path:'/api/auth/:action',rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:30}};
