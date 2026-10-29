import {getStore} from '@netlify/blobs';
import {settings} from '../../server/auth.mjs';
import {connection,readContent} from '../../server/oracle.mjs';
import {MEDIA_STORE} from '../../server/media-library.mjs';
import {runLinkedInQueue} from '../../server/linkedin-publishing.mjs';
export default async(req,context)=>{if(context?.deploy?.context!=='production')return new Response('Production only',{status:403});const env=n=>Netlify.env.get(n),c=settings(env),get=name=>getStore({name,consistency:'strong',region:'eu-central-1'});await runLinkedInQueue({c,store:get(env('ORACLE_SECRET_STORE')),media:get(MEDIA_STORE),readItems:async oid=>{const db=await connection(env);try{return await readContent(db,oid);}finally{await db.close();}}});return new Response('LinkedIn queue checked');};
export const config={schedule:'* * * * *'};
