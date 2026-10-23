import {randomBytes,createHash,createCipheriv,createDecipheriv,createHmac} from 'node:crypto';
import {SignJWT,jwtVerify} from 'jose';
import {cookie} from './auth.mjs';

export const metaConfig={app:'3187522401446858',login:'1793559031561645',version:'v26.0',pages:['1430787916778734','61595635653622'],instagram:'17841419758235190'};
export const requiredPermissions=['business_management','pages_show_list','pages_read_engagement','pages_manage_posts','instagram_basic','instagram_content_publish'];
const flowCookie='__Host-zenith-meta-flow';
const tokenKey='meta-connection.enc';
const key=c=>createHash('sha256').update('zenith-meta-token-v1\0'+c.SESSION_SIGNING_KEY).digest();
export function seal(data,c){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(c),iv);cipher.setAAD(Buffer.from('zenith-social-meta-v1'));const ciphertext=Buffer.concat([cipher.update(JSON.stringify(data),'utf8'),cipher.final()]);return {version:1,iv:iv.toString('base64url'),tag:cipher.getAuthTag().toString('base64url'),data:ciphertext.toString('base64url')};}
export function unseal(envelope,c){if(envelope?.version!==1)throw Error('Invalid connection');const decipher=createDecipheriv('aes-256-gcm',key(c),Buffer.from(envelope.iv,'base64url'));decipher.setAAD(Buffer.from('zenith-social-meta-v1'));decipher.setAuthTag(Buffer.from(envelope.tag,'base64url'));return JSON.parse(Buffer.concat([decipher.update(Buffer.from(envelope.data,'base64url')),decipher.final()]).toString('utf8'));}
export function choosePage(pages){const matches=pages.filter(p=>metaConfig.pages.includes(p.id)&&p.instagram_business_account?.id===metaConfig.instagram);if(matches.length!==1||!matches[0].access_token)throw Error('Zenith assets not authorised');return matches[0];}
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY'};
const json=(data,status=200)=>Response.json(data,{status,headers});
const escape=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
function html(body,status=200){return new Response('<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Zenith Meta connection</title><style>body{font:18px system-ui;max-width:720px;margin:48px auto;padding:24px;color:#14352c}p{line-height:1.5}button{padding:12px;margin:12px 0}li{margin:10px 0}</style><h1>Facebook and Instagram connection</h1>'+body+'<p><a href="/">Return to Command Centre</a></p></html>',{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://www.facebook.com; base-uri 'none'; frame-ancestors 'none'"}});}
export async function startMeta(c,p){const state=randomBytes(32).toString('base64url');const token=await new SignJWT({kind:'meta-flow',state,oid:p.oid}).setProtectedHeader({alg:'HS256'}).setIssuer(c.APP_ORIGIN).setAudience('zenith-meta-oauth').setIssuedAt().setExpirationTime('10m').sign(new TextEncoder().encode(c.SESSION_SIGNING_KEY));const u=new URL('https://www.facebook.com/'+metaConfig.version+'/dialog/oauth');u.search=new URLSearchParams({client_id:metaConfig.app,config_id:metaConfig.login,redirect_uri:c.APP_ORIGIN+'/api/social/meta/callback',response_type:'code',override_default_response_type:'true',state}).toString();return new Response(null,{status:303,headers:{...headers,Location:u.href,'Set-Cookie':cookie(flowCookie,token,600)}});}
export async function verifyFlow(req,c,p){const u=new URL(req.url);const cookies=Object.fromEntries((req.headers.get('cookie')||'').split(';').map(x=>x.trim().split(/=(.*)/s)).filter(x=>x.length>=2));const {payload}=await jwtVerify(cookies[flowCookie]||'',new TextEncoder().encode(c.SESSION_SIGNING_KEY),{algorithms:['HS256'],issuer:c.APP_ORIGIN,audience:'zenith-meta-oauth'});if(payload.kind!=='meta-flow'||payload.oid!==p.oid||payload.state!==u.searchParams.get('state')||!u.searchParams.get('code')||u.searchParams.has('error'))throw Error('Invalid authorisation');return {code:u.searchParams.get('code'),state:payload.state};}
export function metaHandler({settings,owner,env,getStore,fetcher=fetch}){return async(req,context)=>{
 let c,p;try{c=settings(env);p=await owner(req,c);}catch{return html('<p>Sign in with your Zenith Microsoft owner account first.</p><a href="/api/auth/login">Sign in</a>',401);}
 if(context?.deploy?.context!=='production')return json({error:'Connection is limited to the staging production context'},403);
 const action=new URL(req.url).pathname.split('/').pop();
 if(!['GET','POST'].includes(req.method))return json({error:'Method not allowed'},405);
 if(req.method==='POST'&&req.headers.get('origin')!==c.APP_ORIGIN)return json({error:'Origin rejected'},403);
 if(!env('META_APP_SECRET')||!env('ORACLE_SECRET_STORE'))return html('<p>The Meta app secret or private storage setting is missing.</p>',503);
 const store=getStore(env('ORACLE_SECRET_STORE'));let step=action,assetDetails='';
 const api=async(path,token,params={})=>{const url=new URL('https://graph.facebook.com/'+metaConfig.version+'/'+path);const proof=createHmac('sha256',env('META_APP_SECRET')).update(token).digest('hex');url.search=new URLSearchParams({...params,appsecret_proof:proof}).toString();const r=await fetcher(url,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Meta request failed');const data=await r.json();if(data.error)throw Error('Meta request failed');return data;};
 try{
 if(action==='start'&&req.method==='POST')return await startMeta(c,p);
 if(action==='callback'&&req.method==='GET'){
  step='authorisation-state';
  const flow=await verifyFlow(req,c,p);
  step='one-time-authorisation';
  const used=await store.set('meta-oauth-used-'+createHash('sha256').update(flow.state).digest('hex'),'used',{onlyIfNew:true});if(!used.modified)throw Error('Authorisation already used');
  step='code-exchange';
  const tokenUrl=new URL('https://graph.facebook.com/'+metaConfig.version+'/oauth/access_token');tokenUrl.search=new URLSearchParams({client_id:metaConfig.app,client_secret:env('META_APP_SECRET'),redirect_uri:c.APP_ORIGIN+'/api/social/meta/callback',code:flow.code}).toString();
  const exchange=await fetcher(tokenUrl,{signal:AbortSignal.timeout(15000)});if(!exchange.ok)throw Error('Token exchange failed');let tokens=await exchange.json();if(!tokens.access_token)throw Error('Missing token');
  step='token-extension';
  const longUrl=new URL('https://graph.facebook.com/'+metaConfig.version+'/oauth/access_token');longUrl.search=new URLSearchParams({grant_type:'fb_exchange_token',client_id:metaConfig.app,client_secret:env('META_APP_SECRET'),fb_exchange_token:tokens.access_token}).toString();
  const longResponse=await fetcher(longUrl,{signal:AbortSignal.timeout(15000)});if(!longResponse.ok)throw Error('Token extension failed');tokens=await longResponse.json();if(!tokens.access_token)throw Error('Missing extended token');
  step='permission-check';
  const grants=await api('me/permissions',tokens.access_token);if(!requiredPermissions.every(n=>grants.data?.some(g=>g.permission===n&&g.status==='granted')))throw Error('Required permission missing');
  step='page-list';
  let accounts=await api('me/accounts',tokens.access_token,{fields:'id,name,access_token,instagram_business_account{id,username},tasks',limit:'100'});
  if(!accounts.data?.length){step='portfolio-page-list';accounts=await api('1428142576198147/owned_pages',tokens.access_token,{fields:'id,name,access_token,instagram_business_account{id,username}',limit:'100'});}
  assetDetails='<p>Accounts returned by Meta:</p><ul>'+(accounts.data||[]).map(a=>'<li>'+escape(a.name||'Unnamed Page')+'; Page ID '+escape(a.id||'none')+'; Instagram ID '+escape(a.instagram_business_account?.id||'none')+'; Instagram username '+escape(a.instagram_business_account?.username||'none')+'</li>').join('')+'</ul>';
  step='zenith-asset-match';
  const page=choosePage(accounts.data||[]);
  step='page-verification';
  const verified=await api(page.id,page.access_token,{fields:'id,name,instagram_business_account{id,username}'});if(verified.id!==page.id||verified.instagram_business_account?.id!==metaConfig.instagram)throw Error('Asset verification failed');
  step='encrypted-storage';
  await store.setJSON(tokenKey,seal({owner:p.oid,page:page.id,pageName:page.name,instagram:metaConfig.instagram,username:verified.instagram_business_account.username||'zenithassurecaregroup',pageToken:page.access_token,permissions:requiredPermissions,connectedAt:new Date().toISOString()},c));
  return new Response(null,{status:303,headers:{...headers,Location:c.APP_ORIGIN+'/api/social/meta/status','Set-Cookie':cookie(flowCookie,'',0)}});
 }
 if(action==='summary'&&req.method==='GET'){
  const stored=await store.get(tokenKey,{type:'json'});
  if(!stored)return json({authorised:false,publishingEnabled:false});
  const data=unseal(stored,c);
  if(data.owner!==p.oid||!metaConfig.pages.includes(data.page)||data.instagram!==metaConfig.instagram||!requiredPermissions.every(n=>data.permissions?.includes(n)))throw Error('Connection mismatch');
  return json({authorised:true,pageName:data.pageName,username:data.username,connectedAt:data.connectedAt,verifiedAt:data.verifiedAt||null,publishingEnabled:false});
 }
 if(action==='status'&&req.method==='GET'){
  const stored=await store.get(tokenKey,{type:'json'});let info='<p>Facebook and Instagram are not yet authorised for the Command Centre.</p>';
  if(stored){const data=unseal(stored,c);if(data.owner!==p.oid)throw Error('Owner mismatch');info='<p>Authorisation saved for <b>'+escape(data.pageName)+'</b> and Instagram <b>@'+escape(data.username)+'</b>.</p><p>Publishing permissions were granted. Publishing remains paused; a live post has not been tested.</p><p>Last connection: '+escape(data.connectedAt)+'</p><form method="post" action="/api/social/meta/verify"><button>Verify live API access</button></form>';}
  return html(info+'<form method="post" action="/api/social/meta/start"><button>Authorise Facebook and Instagram</button></form><p>Select only Zenith’s Facebook Page and Instagram account in Meta. Tokens are stored encrypted and never shown here.</p>');
 }
 if(action==='verify'&&req.method==='POST'){
  step='connection-decryption';
  const data=unseal(await store.get(tokenKey,{type:'json'}),c);if(data.owner!==p.oid)throw Error('Owner mismatch');step='page-live-read';const page=await api(data.page,data.pageToken,{fields:'id,name,instagram_business_account{id,username}'});if(page.id!==data.page||page.instagram_business_account?.id!==metaConfig.instagram)throw Error('Asset mismatch');step='instagram-live-read';const ig=await api(metaConfig.instagram,data.pageToken,{fields:'id,username'});if(ig.id!==metaConfig.instagram)throw Error('Instagram mismatch');step='verification-storage';await store.setJSON(tokenKey,seal({...data,verifiedAt:new Date().toISOString()},c));return html('<p>Live API reads passed for Zenith’s Facebook Page and Instagram account.</p><p>Both account IDs match the configured Zenith assets. Publishing remains paused.</p><a href="/api/social/meta/status">Connection details</a>');
 }
 return json({error:'Not found'},404);
 }catch(e){const diagnostic=e?.code==='ERR_JWT_EXPIRED'?'authorisation-expired':step;return html('<p>Connection check: <b>'+escape(diagnostic)+'</b>.</p>'+assetDetails+'<p>The Meta connection could not be completed or verified. The app may need additional permissions, asset selection or renewed authorisation. No token or secret is displayed.</p><a href="/api/social/meta/status">Return to connection setup</a>',502);}
};}
