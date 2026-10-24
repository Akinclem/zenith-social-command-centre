import sharp from 'sharp';
import {digest,validMediaUrl} from './media-scheduling.mjs';
export const MEDIA_STORE='zenith-social-media-production';
export async function prepareImage(bytes){
 if(!Buffer.isBuffer(bytes)||bytes.length<8||bytes.length>3*1024*1024)throw Error('Choose a JPEG, PNG or WebP image up to 3 MB');
 const image=sharp(bytes,{limitInputPixels:40000000,failOn:'warning',animated:false});const m=await image.metadata();
 if(!['jpeg','png','webp'].includes(m.format)||(m.pages||1)>1)throw Error('Only still JPEG, PNG or WebP images are supported');
 const output=await image.autoOrient().flatten({background:'#ffffff'}).resize(1080,m.height>m.width?1350:1080,{fit:'contain',background:'#f8f5ee'}).jpeg({quality:88}).toBuffer();
 if(output.length>3*1024*1024)throw Error('Image is too large after preparation');return output;
}
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'};
export function mediaHandler({settings,owner,env,getStore,fetcher=fetch}){return async(req,context)=>{
 let c;try{c=settings(env);}catch{return new Response('Service unavailable',{status:503,headers});}
 if(context?.deploy?.context!=='production')return new Response('Production only',{status:403,headers});
 const u=new URL(req.url);let p;
 if(req.method!=='GET'||!validMediaUrl(u,c)){try{p=await owner(req,c);}catch{return new Response('Owner sign-in required',{status:401,headers});}}
 const store=getStore(MEDIA_STORE),id=u.searchParams.get('id');
 if(req.method==='GET'){
  if(!/^[a-f0-9]{64}$/.test(id||''))return new Response('Not found',{status:404,headers});
  const manifest=await store.get('asset/'+id,{type:'json'});if(!manifest||manifest.owner!==c.ENTRA_OWNER_OBJECT_ID)return new Response('Not found',{status:404,headers});
  const bytes=await store.get('image/'+id,{type:'arrayBuffer'});if(!bytes||digest(Buffer.from(bytes))!==id)return new Response('Image unavailable',{status:404,headers});
  return new Response(bytes,{headers:{...headers,'Content-Type':'image/jpeg','Content-Disposition':'inline; filename="zenith-'+id.slice(0,12)+'.jpg"'}});
 }
 if(req.method!=='POST')return new Response('Method not allowed',{status:405,headers});
 if(req.headers.get('origin')!==c.APP_ORIGIN)return new Response('Origin rejected',{status:403,headers});
 const bannerImport=req.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded');
 if(!bannerImport&&!req.headers.get('content-type')?.startsWith('multipart/form-data')||Number(req.headers.get('content-length')||0)>3500000)return new Response('Upload one image up to 3 MB',{status:413,headers});
 try{
  // Bound the streamed body as well as Content-Length, which clients can omit.
  const reader=req.body.getReader();let size=0;const parts=[];
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>3500000){await reader.cancel();return new Response('Upload one image up to 3 MB',{status:413,headers});}parts.push(value);}
  let file,name;
  if(bannerImport){if(size>1000||new URLSearchParams(Buffer.concat(parts).toString()).get('action')!=='import-banner')throw Error('Invalid import');const response=await fetcher(c.APP_ORIGIN+'/facebook-cover.png',{redirect:'error',signal:AbortSignal.timeout(8000)});if(!response.ok)throw Error('Banner unavailable');const reader=response.body.getReader(),chunks=[];let n=0;while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>3*1024*1024){await reader.cancel();throw Error('Banner too large');}chunks.push(value);}const bytes=Buffer.concat(chunks);file={arrayBuffer:async()=>bytes};name='Zenith existing brand banner';}
  else {const bounded=new Request(req.url,{method:'POST',headers:{'Content-Type':req.headers.get('content-type')},body:Buffer.concat(parts)});
  const form=await bounded.formData();file=form.get('image');name=String(form.get('name')||file?.name||'Zenith image');}
  if(!file||typeof file.arrayBuffer!=='function')throw Error('Image required');
  const bytes=await prepareImage(Buffer.from(await file.arrayBuffer())),id=digest(bytes);
  const dimensions=await sharp(bytes).metadata();
  const manifest={id,sha256:id,owner:p.oid,name:name.trim().slice(0,120),mime:'image/jpeg',width:dimensions.width,height:dimensions.height,bytes:bytes.length,createdAt:new Date().toISOString()};
  await store.set('image/'+id,bytes,{onlyIfNew:true});await store.setJSON('asset/'+id,manifest,{onlyIfNew:true});
  return new Response(null,{status:303,headers:{...headers,Location:c.APP_ORIGIN+'/api/publishing/studio?uploaded=1'}});
 }catch{return new Response('The image could not be uploaded. Use a still JPEG, PNG or WebP up to 3 MB and try again.',{status:400,headers});}
};}
