import {getStore} from '@netlify/blobs';
import {settings,owner} from '../../server/auth.mjs';
import {walletHandler} from '../../server/wallet-upload.mjs';
export default walletHandler({getSettings:settings,getOwner:owner,env:n=>Netlify.env.get(n),getWalletStore:name=>getStore({name,consistency:'strong',region:'eu-central-1'})});
export const config={path:'/api/setup/wallet',rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:10}};
