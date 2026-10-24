import sharp from 'sharp';
import {prepareImage,MEDIA_STORE} from './media-library.mjs';
import {digest} from './media-scheduling.mjs';
export function mediaPackHandler({settings,owner,env,getStore,loadCollection}){return async(req,context)=>{
 const headers={'Cache-Control':'no-store','Referrer-Policy':'same-origin','X-Content-Type-Options':'nosniff'};let c,p;
 try{c=settings(env);p=await owner(req,c);}catch{return new Response('Owner sign-in required',{status:401,headers});}
 if(context?.deploy?.context!=='production'||req.headers.get('origin')!==c.APP_ORIGIN)return new Response('Origin rejected',{status:403,headers});
 if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'))return new Response('Use the content-pack import form',{status:415,headers});
 try{
  const reader=req.body.getReader(),chunks=[];let size=0;while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>3500000){await reader.cancel();return new Response('Import a smaller content pack',{status:413,headers});}chunks.push(value);}
  const form=new URLSearchParams(Buffer.concat(chunks).toString()),curated=form.get('collection')==='zenith-launch-v1',pack=curated&&loadCollection?await loadCollection():JSON.parse(form.get('pack')||'null');
  if(pack?.version!==1||!Array.isArray(pack.assets)||!pack.assets.length||pack.assets.length>(curated?42:6))throw Error('Invalid pack');
  const prepared=[];
  for(const a of pack.assets){
   if(typeof a.name!=='string'||!a.name.trim()||a.name.length>120||!/^\d{2}$/.test(a.topic)||!Number.isSafeInteger(a.slide)||a.slide<1||a.slide>10||typeof a.data!=='string'||!/^[A-Za-z0-9+/]+={0,2}$/.test(a.data)||a.data.length>4200000)throw Error('Invalid asset');
   const bytes=await prepareImage(Buffer.from(a.data,'base64')),id=digest(bytes),dimensions=await sharp(bytes).metadata();
   prepared.push({bytes,manifest:{id,sha256:id,owner:p.oid,name:a.name,topic:a.topic,slide:a.slide,mime:'image/jpeg',width:dimensions.width,height:dimensions.height,bytes:bytes.length,createdAt:new Date().toISOString()}});
  }
  const store=getStore(MEDIA_STORE);for(let i=0;i<prepared.length;i+=6){await Promise.all(prepared.slice(i,i+6).map(async a=>{await store.set('image/'+a.manifest.id,a.bytes,{onlyIfNew:true});await store.setJSON('asset/'+a.manifest.id,a.manifest,{onlyIfNew:true});}));}
  return new Response(null,{status:303,headers:{...headers,Location:c.APP_ORIGIN+'/api/publishing/studio?imported='+prepared.length}});
 }catch{return new Response('The content pack could not be imported. Check the pack and try again. Existing files are preserved.',{status:400,headers});}
};}
