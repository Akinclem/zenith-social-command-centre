import {getStore} from '@netlify/blobs';
import {settings} from '../../server/auth.mjs';
import {dispatchMediaQueue} from '../../server/media-dispatch.mjs';
const env=n=>Netlify.env.get(n);
export default async(req,context)=>{
 if(context.deploy?.context!=='production')return;
 const c=settings(env),store=getStore({name:env('ORACLE_SECRET_STORE'),consistency:'strong',region:'eu-central-1'});
 await dispatchMediaQueue({c,store,context:context.deploy.context});
};
export const config={schedule:'* * * * *'};
