import {getStore} from '@netlify/blobs';
import {settings,owner} from '../../server/auth.mjs';
import {connection,readContent,writeContent} from '../../server/oracle.mjs';
import {publishingStudio} from '../../server/publishing-studio.mjs';
const env=n=>Netlify.env.get(n);
async function dbCall(action){const db=await connection(env);try{return await action(db);}finally{await db.close();}}
export default publishingStudio({settings,owner,env,getStore:name=>getStore({name,consistency:'strong',region:'eu-central-1'}),readItems:oid=>dbCall(db=>readContent(db,oid)),saveItem:(oid,item,revision)=>dbCall(db=>writeContent(db,oid,item,revision))});
export const config={path:'/api/publishing/studio',rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:30}};
