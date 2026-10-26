import {createHmac} from 'node:crypto';
import {metaConfig} from './meta-connection.mjs';
import {mediaUrl} from './media-scheduling.mjs';
// One owner-only check of a previously approved image. It creates one private
// carousel-item container, never a carousel or a public post. A durable claim
// prevents automatic or accidental repeat attempts if the response is lost.
export function mediaPreparationCheck({settings,owner,env,getStore,unseal,fetcher=fetch}){return async(req,context)=>{
 const headers={'Cache-Control':'no-store','Content-Type':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
 const page=(body,status=200)=>new Response('<!doctype html><html lang="en"><meta charset="utf-8"><title>Private media check</title><h1>Private Instagram image check</h1>'+body+'</html>',{status,headers});
 let c,p;try{c=settings(env);p=await owner(req,c);}catch{return page('Owner sign-in required.',401);}
 if(context?.deploy?.context!=='production')return page('Production only.',403);
 if(req.method==='GET')return page('<p>Test one approved image as an unpublished Instagram carousel item. This does not create a carousel, schedule a post or publish anything.</p><form method="post"><button>Run private image check</button></form><p><a href="/api/publishing/studio">Back to studio</a></p>');
 if(req.method!=='POST')return page('Method not allowed.',405);
 if(req.headers.get('origin')!==c.APP_ORIGIN)return page('Origin rejected.',403);
 const store=getStore(env('ORACLE_SECRET_STORE'));
 try{
  const entries=await store.list({prefix:'queue/'});let selected;
  for(const {key} of entries.blobs){const j=unseal(await store.get(key,{type:'json'}),c);if(j.owner===p.oid&&j.document?.id==='ZSC-02-IN'&&j.document.status==='approved'&&j.assets?.length===3&&!await store.get('cancel/'+j.id,{type:'json'})&&!await store.get('result/'+j.id,{type:'json'})){if(selected)throw Error('Multiple candidates');selected=j;}}
  if(!selected)return page('The approved test image is unavailable.',409);
  const raw=await store.get('meta-connection.enc',{type:'json'}),connection=unseal(raw,c),secret=env('META_APP_SECRET');
  if(connection?.owner!==p.oid||connection.page!==metaConfig.pages[0]||connection.instagram!==metaConfig.instagram||!connection.pageToken||!secret||!connection.permissions?.includes('instagram_content_publish'))throw Error('Connection not ready');
  const claim='media-check/20261026-'+selected.id;if(!(await store.setJSON(claim,{at:new Date().toISOString()},{onlyIfNew:true})).modified)return page('This check has already been attempted. Inspect its saved result before trying again.',409);
  let result;
  try{
   const proof=createHmac('sha256',secret).update(connection.pageToken).digest('hex');
   const body=new URLSearchParams({image_url:mediaUrl(selected.assets[0].id,c),is_carousel_item:'true',appsecret_proof:proof});
   const response=await fetcher('https://graph.facebook.com/'+metaConfig.version+'/'+connection.instagram+'/media',{method:'POST',headers:{Authorization:'Bearer '+connection.pageToken,'Content-Type':'application/x-www-form-urlencoded'},body,redirect:'error',signal:AbortSignal.timeout(10000)});
   const data=await response.json().catch(()=>null);
   if(response.ok&&/^\d+$/.test(data?.id||''))result={status:'container-created',httpStatus:response.status};
   else result={status:'meta-rejected',httpStatus:response.status,...Number.isSafeInteger(data?.error?.code)?{metaCode:data.error.code}:{},...Number.isSafeInteger(data?.error?.error_subcode)?{metaSubcode:data.error.error_subcode}:{}};
  }catch(e){result={status:e?.name==='TimeoutError'||e?.name==='AbortError'?'timeout':'uncertain'};}
  await store.setJSON(claim+'/result',result,{onlyIfNew:true});
  return page('<p>Result: '+JSON.stringify(result).replace(/[<>&]/g,'')+'</p><p>No public post was created by this check.</p><a href="/api/publishing/studio">Back to studio</a>');
 }catch{return page('The check could not be completed. No public post was created.',503);}
};}
