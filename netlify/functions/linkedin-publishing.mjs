import {getStore} from '@netlify/blobs';
import {settings,owner} from '../../server/auth.mjs';
import {connection,readContent,writeContent} from '../../server/oracle.mjs';
import {publishingHandler} from '../../server/linkedin-publishing.mjs';
const env=n=>Netlify.env.get(n);
async function dbCall(fn){const db=await connection(env);try{return await fn(db);}finally{await db.close();}}
export default publishingHandler({settings,owner,env,getStore:name=>getStore({name,consistency:'strong',region:'eu-central-1'}),readItems:oid=>dbCall(db=>readContent(db,oid)),saveItem:(oid,item,revision)=>dbCall(db=>writeContent(db,oid,item,revision))});
export const config={path:'/api/publishing/linkedin',rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:60}};
