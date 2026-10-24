import {getStore} from '@netlify/blobs';
import {settings,owner} from '../../server/auth.mjs';
import {mediaCatalog} from '../../server/media-catalog.mjs';
export default mediaCatalog({settings,owner,env:n=>Netlify.env.get(n),getStore:name=>getStore({name,consistency:'strong',region:'eu-central-1'})});
export const config={path:'/api/publishing/catalog',rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:60}};
