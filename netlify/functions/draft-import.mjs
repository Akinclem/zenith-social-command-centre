import {getStore} from '@netlify/blobs';
import {settings,owner} from '../../server/auth.mjs';
import {draftImportHandler} from '../../server/draft-import.mjs';
export default draftImportHandler({settings,owner,env:n=>Netlify.env.get(n),getStore:name=>getStore({name,consistency:'strong',region:'eu-central-1'})});
export const config={path:'/api/content/import',rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:30}};
