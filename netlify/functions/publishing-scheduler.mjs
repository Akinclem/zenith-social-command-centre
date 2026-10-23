import {getStore} from '@netlify/blobs';
import {settings} from '../../server/auth.mjs';
import {connection,readContent} from '../../server/oracle.mjs';
import {unseal} from '../../server/meta-connection.mjs';
import {runMediaQueue} from '../../server/media-worker.mjs';
const env=n=>Netlify.env.get(n);
export default async(req,context)=>{
 if(context.deploy?.context!=='production')return;
 const c=settings(env),store=getStore({name:env('ORACLE_SECRET_STORE'),consistency:'strong',region:'eu-central-1'});
 try{
  let result={status:'paused'};
  if((await store.get('scheduler-config',{type:'json'}))?.enabled===true){
   const envelope=await store.get('meta-connection.enc',{type:'json'});if(!envelope)throw Error('Connection unavailable');
   result=await runMediaQueue({c,store,connection:unseal(envelope,c),appSecret:env('META_APP_SECRET'),context:'production',readItems:async oid=>{const db=await connection(env);try{return await readContent(db,oid);}finally{await db.close();}}});
  }
  await store.setJSON('scheduler-health',{at:new Date().toISOString(),status:result.status});
 }catch{await store.setJSON('scheduler-health',{at:new Date().toISOString(),status:'check-required'});}
};
// UTC cadence every minute. Individual jobs use validated Europe/London instants.
export const config={schedule:'* * * * *'};
