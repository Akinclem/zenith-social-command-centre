import {getStore} from '@netlify/blobs';
import {settings} from '../../server/auth.mjs';
import {connection,readContent} from '../../server/oracle.mjs';
import {unseal} from '../../server/meta-connection.mjs';
import {runMediaQueue} from '../../server/media-worker.mjs';
import {mediaBackground,runMediaBatch} from '../../server/media-dispatch.mjs';
const env=n=>Netlify.env.get(n);
export default async(req,context)=>{
 if(context.deploy?.context!=='production')return;
 const c=settings(env),store=getStore({name:env('ORACLE_SECRET_STORE'),consistency:'strong',region:'eu-central-1'});
 return mediaBackground({c,store,run:async()=>{
  const envelope=await store.get('meta-connection.enc',{type:'json'});if(!envelope)throw Error('Connection unavailable');
  return runMediaBatch(()=>runMediaQueue({c,store,connection:unseal(envelope,c),appSecret:env('META_APP_SECRET'),context:'production',writeTimeoutMs:60000,budgetMs:120000,readItems:async oid=>{const db=await connection(env);try{return await readContent(db,oid);}finally{await db.close();}}}));
 }})(req,context.deploy.context);
};
