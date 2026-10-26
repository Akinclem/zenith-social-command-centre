import {getStore} from '@netlify/blobs';
import {settings} from '../../server/auth.mjs';
import {runYoutubeQueue} from '../../server/youtube-publishing.mjs';
export default async(req,context)=>{
 if(context.deploy?.context!=='production')return;
 const env=n=>Netlify.env.get(n),c=settings(env),store=getStore({name:env('ORACLE_SECRET_STORE'),consistency:'strong',region:'eu-central-1'});
 try{const result=await runYoutubeQueue({store,c});await store.setJSON('youtube-worker-health',{...result,at:new Date().toISOString()});}
 catch{await store.setJSON('youtube-worker-health',{status:'check-required',at:new Date().toISOString()});}
};
export const config={schedule:'* * * * *'};
