import {getStore} from '@netlify/blobs';
import {settings,owner} from '../../server/auth.mjs';
import {publishingReconciliation} from '../../server/publishing-reconciliation.mjs';
export default publishingReconciliation({settings,owner,env:n=>Netlify.env.get(n),getStore:name=>getStore({name,consistency:'strong',region:'eu-central-1'})});
export const config={path:'/api/publishing/reconcile',rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:10}};
