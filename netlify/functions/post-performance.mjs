import {getStore} from '@netlify/blobs';
import {settings,owner} from '../../server/auth.mjs';
import {postPerformance} from '../../server/post-performance.mjs';
export default postPerformance({settings,owner,env:n=>Netlify.env.get(n),getStore:name=>getStore({name,consistency:'strong',region:'eu-central-1'})});
export const config={path:'/api/social/performance',rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:30}};
