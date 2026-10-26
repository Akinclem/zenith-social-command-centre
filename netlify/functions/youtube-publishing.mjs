import {getStore} from '@netlify/blobs';
import {settings,owner} from '../../server/auth.mjs';
import {youtubePublishing} from '../../server/youtube-publishing.mjs';
export default youtubePublishing({settings,owner,env:n=>Netlify.env.get(n),getStore:name=>getStore({name,consistency:'strong',region:'eu-central-1'})});
export const config={path:'/api/publishing/youtube',rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:180}};
