import {getStore} from '@netlify/blobs';
import {settings,owner} from '../../server/auth.mjs';
import {testDraftDeleteHandler} from '../../server/test-draft-delete.mjs';
export default testDraftDeleteHandler({settings,owner,env:n=>Netlify.env.get(n),getStore:name=>getStore({name,consistency:'strong',region:'eu-central-1'})});
export const config={path:'/api/content/test-draft-delete',rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:30}};
