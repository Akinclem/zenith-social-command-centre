import {getStore} from '@netlify/blobs';
import {settings,owner} from '../../server/auth.mjs';
import {connection,readContent} from '../../server/oracle.mjs';
import {postPerformance} from '../../server/post-performance.mjs';
const env=n=>Netlify.env.get(n);
export default postPerformance({settings,owner,env,readItems:async oid=>{const db=await connection(env);try{return await readContent(db,oid);}finally{await db.close();}},getStore:name=>getStore({name,consistency:'strong',region:'eu-central-1'})});
export const config={path:'/api/social/performance',rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:30}};
