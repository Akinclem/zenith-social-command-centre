import {MEDIA_STORE} from './media-library.mjs';
export function mediaCatalog({settings,owner,env,getStore}){return async(req,context)=>{
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};let p;
 try{p=await owner(req,settings(env));}catch{return Response.json({error:'Sign in as owner'},{status:401,headers});}
 if(context?.deploy?.context!=='production')return Response.json({error:'Production only'},{status:403,headers});
 if(req.method!=='GET')return Response.json({error:'Method not allowed'},{status:405,headers});
 const requested=(new URL(req.url).searchParams.get('ids')||'').split(',').filter(Boolean);if(requested.length>10||requested.some(id=>!/^[a-f0-9]{64}$/.test(id)))return Response.json({error:'Invalid image references'},{status:400,headers});
 try{const store=getStore(MEDIA_STORE),items=await store.list({prefix:'asset/'}),assets=[];const keys=[...new Set([...items.blobs.slice(-300).map(({key})=>key),...requested.map(id=>'asset/'+id)])];const manifests=await Promise.all(keys.map(key=>store.get(key,{type:'json'})));for(const a of manifests){if(a?.owner===p.oid)assets.push(Object.fromEntries(['id','name','width','height','topic','slide'].filter(k=>a[k]!==undefined).map(k=>[k,a[k]])));}return Response.json({assets},{headers});}catch{return Response.json({error:'Media unavailable'},{status:503,headers});}
};}
