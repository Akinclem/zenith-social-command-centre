import {getStore} from '@netlify/blobs';
import {settings,owner} from '../../server/auth.mjs';
import {youtubeHandler} from '../../server/youtube-connection.mjs';
export default youtubeHandler({settings,owner,env:n=>Netlify.env.get(n),getStore:name=>getStore({name,consistency:'strong',region:'eu-central-1'})});
export const config={path:'/api/social/youtube/:action',rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:20}};
