import {getStore} from '@netlify/blobs';
import {settings,owner} from '../../server/auth.mjs';
import {connection,readContent,writeContent} from '../../server/oracle.mjs';
import {facebookPublishingHandler} from '../../server/facebook-publishing.mjs';
const env=n=>Netlify.env.get(n);
async function withDatabase(action){const db=await connection(env);try{return await action(db);}finally{await db.close();}}
export default facebookPublishingHandler({settings,owner,env,getStore:name=>getStore({name,consistency:'strong',region:'eu-central-1'}),readItems:oid=>withDatabase(db=>readContent(db,oid)),saveItem:(oid,item,revision)=>withDatabase(db=>writeContent(db,oid,item,revision))});
export const config={path:'/api/publishing/facebook',rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:20}};
