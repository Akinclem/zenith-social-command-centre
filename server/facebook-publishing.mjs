import {isContentId} from './validation.mjs';
// Authenticated manual publishing workflow.
import {randomBytes,createHash,createHmac} from 'node:crypto';
import {SignJWT,jwtVerify} from 'jose';
import {validateContent} from './validation.mjs';
import {seal,unseal,metaConfig} from './meta-connection.mjs';
import {publicationHash,publishFacebookOnce} from './facebook-publisher.mjs';
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const headers={'Cache-Control':'no-store','Referrer-Policy':'same-origin','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
const html=(body,status=200)=>new Response('<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Zenith Facebook publishing</title><style>body{font:18px system-ui;color:#14352c;max-width:800px;margin:40px auto;padding:24px}p,pre{line-height:1.6}pre{white-space:pre-wrap;background:#f1f6f3;padding:20px}button{padding:14px;margin:20px 0}li{margin:14px 0}</style><h1>Facebook publishing</h1>'+body+'<p><a href="/">Return to Command Centre</a></p></html>',{status,headers});
const reviewable=row=>row&&row.document.platform==='Facebook'&&row.document.risk!=='RED'&&Number.isSafeInteger(row.revision)&&row.revision>0;
export function facebookPublishingHandler({settings,owner,env,getStore,readItems,saveItem,fetcher=fetch}){return async(req,context)=>{
 let c,p;try{c=settings(env);p=await owner(req,c);}catch{return html('<p>Owner sign-in required.</p><a href="/api/auth/login">Sign in</a>',401);}
 if(context?.deploy?.context!=='production')return html('<p>Publishing is unavailable in this deploy context.</p>',403);
 if(!['GET','POST'].includes(req.method))return html('<p>Method not allowed.</p>',405);
 if(req.method==='POST'&&req.headers.get('origin')!==c.APP_ORIGIN)return html('<p>Origin rejected.</p>',403);
 const enabled=env('MANUAL_FACEBOOK_PUBLISHING')==='manual';
 if(req.method==='POST'&&!enabled)return html('<p>Manual publishing is paused.</p>',503);
 const key=new TextEncoder().encode(c.SESSION_SIGNING_KEY);
 let ticket;
 if(req.method==='POST'){
  if(!req.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'))return html('<p>Form submission required.</p>',415);
  try{const raw=await req.text();if(Buffer.byteLength(raw)>32000)throw Error();const form=new URLSearchParams(raw);if(form.get('confirm')!=='publish')throw Error();ticket=(await jwtVerify(form.get('ticket')||'',key,{algorithms:['HS256'],issuer:c.APP_ORIGIN,audience:'zenith-facebook-publication'})).payload;if(ticket.kind!=='facebook-publication'||ticket.oid!==p.oid||typeof ticket.nonce!=='string'||(!isContentId(ticket.id)||!ticket.id.endsWith('-FA')))throw Error();}catch{return html('<p>Confirmation is missing, expired or invalid. Review the current draft again.</p>',400);}
 }
 try{
  const rows=await readItems(p.oid),id=ticket?.id||new URL(req.url).searchParams.get('id');
  if(!id)return html('<p>Review one current Oracle draft for immediate publication as a Facebook text post. Each post requires a separate confirmation. Automatic scheduling remains paused.</p><p>Manual publishing: '+(enabled?'available':'paused')+'</p><ul>'+rows.filter(reviewable).map(r=>'<li><a href="?id='+esc(r.document.id)+'">'+esc(r.document.title)+'</a> · '+esc(r.document.status)+'</li>').join('')+'</ul>');
  const row=rows.find(x=>x.document.id===id);if(!reviewable(row))return html('<p>This content is unavailable or blocked from Facebook publication.</p>',409);
  const approved=validateContent({...row.document,status:'approved'}),expectedRevision=row.revision+1,hash=publicationHash(approved,expectedRevision);
  if(req.method==='GET'){
   const signed=await new SignJWT({kind:'facebook-publication',oid:p.oid,id,revision:row.revision,hash,nonce:randomBytes(24).toString('base64url')}).setProtectedHeader({alg:'HS256'}).setIssuer(c.APP_ORIGIN).setAudience('zenith-facebook-publication').setIssuedAt().setExpirationTime('10m').sign(key);
   return html('<h2>'+esc(approved.title)+'</h2><p>Target: Zenith Assure Care Group Limited, Facebook Page '+metaConfig.pages[0]+'. Format: text only; no image will be attached.</p><pre>'+esc(approved.caption)+'</pre><p>This confirmation expires in 10 minutes. It publishes immediately, not at the proposed calendar time. On submission, this exact snapshot is approved and dispatch begins. Later draft edits cannot cancel a submitted dispatch.</p><form method="post"><input type="hidden" name="ticket" value="'+esc(signed)+'"><label><input type="checkbox" name="confirm" value="publish" required> I approve this exact caption for a public Facebook text post now.</label><br><button'+(enabled?'':' disabled')+'>Approve and publish this text post now</button></form><p>'+(enabled?'Only the signed-in owner may submit this action.':'Manual publishing remains paused.')+'</p>');
  }
  if(ticket.revision!==row.revision||ticket.hash!==hash)return html('<p>The draft changed. Nothing was published. Review the current version again.</p>',409);
  const store=getStore(env('ORACLE_SECRET_STORE'));
  const used=await store.setJSON('facebook-confirmation/'+createHash('sha256').update(ticket.nonce).digest('hex'),{usedAt:new Date().toISOString()},{onlyIfNew:true});
  if(used?.modified!==true)return html('<p>This confirmation has already been used. Nothing was retried.</p>',409);
  const connection=unseal(await store.get('meta-connection.enc',{type:'json'}),c);
  if(connection.owner!==p.oid||connection.page!==metaConfig.pages[0]||connection.instagram!==metaConfig.instagram||!connection.permissions?.includes('pages_manage_posts'))throw Error('Connection mismatch');
  const proof=createHmac('sha256',env('META_APP_SECRET')).update(connection.pageToken).digest('hex');
  const checkUrl=new URL('https://graph.facebook.com/'+metaConfig.version+'/'+connection.page);checkUrl.search=new URLSearchParams({fields:'id,instagram_business_account{id}',appsecret_proof:proof}).toString();
  const check=await fetcher(checkUrl,{headers:{Authorization:'Bearer '+connection.pageToken},redirect:'error',signal:AbortSignal.timeout(15000)});if(!check.ok)throw Error('Connection unavailable');const checked=await check.json();if(checked.id!==connection.page||checked.instagram_business_account?.id!==metaConfig.instagram)throw Error('Asset mismatch');
  connection.verifiedAt=new Date().toISOString();
  // Only the status changes. The existing Oracle package commits the approval
  // and its audit snapshot atomically, with optimistic revision protection.
  // Oracle's existing approval guard compares JSON text after removing status.
  // Preserve the server-loaded field order for this status-only write. The
  // confirmation hash still uses validateContent's canonical field order.
  const approvalWrite=Object.fromEntries(Object.keys(row.document).filter(k=>Object.hasOwn(approved,k)).map(k=>[k,approved[k]]));
  const saved=await saveItem(p.oid,approvalWrite,row.revision);
  if(saved.document.status!=='approved'||publicationHash(saved.document,saved.revision)!==hash)throw Error('Approval was not saved as confirmed');
  const approval=await store.setJSON('facebook-approval/'+createHash('sha256').update(ticket.nonce).digest('hex'),seal({owner:p.oid,document:saved.document,revision:saved.revision,hash,approvedAt:new Date().toISOString()},c),{onlyIfNew:true});if(approval?.modified!==true)throw Error('Approval record unavailable');
  const result=await publishFacebookOnce({document:saved.document,revision:saved.revision,approvedHash:hash,confirmationHash:ticket.hash,connection,ownerOid:p.oid,enabled:true,stopped:false,context:'production',appSecret:env('META_APP_SECRET')},{store,fetcher});
  if(result.status==='published')return html('<p>Meta accepted the Facebook post. Post ID: <b>'+esc(result.postId)+'</b>.</p><p>The approval was audited in Oracle and a private publication receipt was saved. Open the Facebook Page to independently check the result.</p><a href="https://www.facebook.com/'+esc(result.postId)+'">View Facebook post</a>');
  return html('<p>Publication status: <b>'+esc(result.status)+'</b>.</p><p>Do not retry or delete the attempt record. Check the Facebook Page and receipt before any further action.</p>',409);
 }catch(e){if(e?.errorNum===20002)return html('<p>The draft changed during approval. Nothing was published. Review again.</p>',409);return html('<p>The workflow could not complete. Do not retry automatically. Check the Page and private publication records first; a network or storage failure can leave the outcome uncertain.</p>',502);}
};}
