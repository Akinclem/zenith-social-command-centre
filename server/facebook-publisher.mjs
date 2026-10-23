// Used only by the authenticated, individually confirmed manual Facebook workflow.
import {createHash,createHmac} from 'node:crypto';
import {validateContent} from './validation.mjs';
import {metaConfig} from './meta-connection.mjs';

export function publicationHash(document,revision){
 if(!Number.isSafeInteger(revision)||revision<1)throw Error('Invalid content revision');
 return createHash('sha256').update(JSON.stringify([validateContent(document),revision])).digest('hex');
}

// The future authenticated caller must load document/revision and approval from
// server storage, never trust a client-supplied approval hash or connection.
// The explicit confirmation must bind to the same frozen content revision.
export async function publishFacebookOnce({document,revision,approvedHash,confirmationHash,connection,ownerOid,enabled=false,stopped=true,context,appSecret},{store,fetcher=fetch}){
 if(enabled!==true||stopped!==false||context!=='production')throw Error('Publishing paused');
 const item=validateContent(document),hash=publicationHash(item,revision);
 if(item.platform!=='Facebook'||item.status!=='approved'||item.risk==='RED'||approvedHash!==hash||confirmationHash!==hash)throw Error('Current content requires owner approval and confirmation');
 const checked=Date.parse(connection?.verifiedAt),now=Date.now();
 if(!ownerOid||connection?.owner!==ownerOid||connection.page!==metaConfig.pages[0]||connection.instagram!==metaConfig.instagram||!connection.pageToken||!connection.permissions?.includes('pages_manage_posts')||!Number.isFinite(checked)||now-checked>15*60*1000||checked-now>60*1000||!appSecret)throw Error('Zenith publishing connection requires verification');
 // A permanent create-only claim stops automatic reposts, including after an
 // ambiguous timeout. Never remove it automatically. Reconcile with Meta first.
 const claimKey='facebook-publication/'+createHash('sha256').update(JSON.stringify([ownerOid,connection.page,item.id])).digest('hex');
 const claim={contentId:item.id,revision,hash,page:connection.page,claimedAt:new Date(now).toISOString()};
 const reserved=await store.setJSON(claimKey,claim,{onlyIfNew:true});
 if(reserved?.modified!==true)return {status:'duplicate-blocked',contentId:item.id};
 try{
  const body=new URLSearchParams({message:item.caption,published:'true',appsecret_proof:createHmac('sha256',appSecret).update(connection.pageToken).digest('hex')});
  const response=await fetcher('https://graph.facebook.com/'+metaConfig.version+'/'+connection.page+'/feed',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+connection.pageToken,'Content-Type':'application/x-www-form-urlencoded'},body,signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('Meta publication outcome requires review');
  const result=await response.json();
  if(result.error||typeof result.id!=='string'||!new RegExp('^'+connection.page+'_\\d+$').test(result.id))throw Error('Unexpected Meta publication result');
  const receipt={...claim,postId:result.id,publishedAt:new Date().toISOString()};
  const saved=await store.setJSON(claimKey+'/receipt',receipt,{onlyIfNew:true});
  if(saved?.modified!==true)throw Error('Publication receipt was not saved');
  return {status:'published',contentId:item.id,postId:result.id};
 }catch{
  // Do not return raw API errors, URLs, tokens or credentials. A failure may
  // occur after Meta accepted the post, so retries must remain blocked.
  return {status:'reconciliation-required',contentId:item.id};
 }
}
