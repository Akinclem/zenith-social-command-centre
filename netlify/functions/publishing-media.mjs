import {getStore} from '@netlify/blobs';
import {settings,owner} from '../../server/auth.mjs';
import {mediaHandler} from '../../server/media-library.mjs';
const env=n=>Netlify.env.get(n);
export default mediaHandler({settings,owner,env,getStore:name=>getStore({name,consistency:'strong',region:'eu-central-1'})});
export const config={path:'/api/publishing/media',rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:180}};
