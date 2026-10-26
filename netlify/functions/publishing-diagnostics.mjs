import {getStore} from '@netlify/blobs';
import {settings,owner} from '../../server/auth.mjs';
import {unseal} from '../../server/meta-connection.mjs';
import {publishingDiagnostics} from '../../server/publishing-diagnostics.mjs';
import {connection,readContent} from '../../server/oracle.mjs';
const env=n=>Netlify.env.get(n);
const readItems=async oid=>{const db=await connection(env);try{return await readContent(db,oid);}finally{await db.close();}};
export default publishingDiagnostics({settings,owner,unseal,env,readItems,getStore:name=>getStore({name,consistency:'strong',region:'eu-central-1'})});
export const config={path:'/api/publishing/diagnostics',rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:30}};
