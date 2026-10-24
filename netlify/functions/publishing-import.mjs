import {loadCollection} from '../../server/zenith-collection.mjs';
import {getStore} from '@netlify/blobs';
import {settings,owner} from '../../server/auth.mjs';
import {mediaPackHandler} from '../../server/media-pack.mjs';
export default mediaPackHandler({settings,owner,loadCollection,env:n=>Netlify.env.get(n),getStore:name=>getStore({name,consistency:'strong',region:'eu-central-1'})});
export const config={path:'/api/publishing/import',rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:30}};
