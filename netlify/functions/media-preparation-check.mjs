import {getStore} from '@netlify/blobs';import {settings,owner} from '../../server/auth.mjs';import {unseal} from '../../server/meta-connection.mjs';import {mediaPreparationCheck} from '../../server/media-preparation-check.mjs';
export default mediaPreparationCheck({settings,owner,unseal,env:n=>Netlify.env.get(n),getStore:name=>getStore({name,consistency:'strong',region:'eu-central-1'})});
export const config={path:'/api/publishing/media-check',rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:10}};
