import {getStore} from '@netlify/blobs';
import {settings,owner} from '../../server/auth.mjs';
import {unseal} from '../../server/meta-connection.mjs';
import {publishingDiagnostics} from '../../server/publishing-diagnostics.mjs';
export default publishingDiagnostics({settings,owner,unseal,env:n=>Netlify.env.get(n),getStore:name=>getStore({name,consistency:'strong',region:'eu-central-1'})});
export const config={path:'/api/publishing/diagnostics',rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:30}};
