import {createHmac} from 'node:crypto';
import {metaConfig,unseal} from './meta-connection.mjs';
export async function reconcileInstagram({store,job,c,connection,appSecret,fetcher=fetch}){
 if(job.document.platform!=='Instagram'||connection.owner!==job.owner||connection.instagram!==metaConfig.instagram||connection.page!==metaConfig.pages[0]||!connection.pageToken||!appSecret)throw Error('Instagram connection unavailable');
 const prior=await store.get('reconciled/'+job.id,{type:'json'});if(prior)return prior;
 const [result,claim,carousel]=await Promise.all([store.get('result/'+job.id,{type:'json'}),store.get('phase/'+job.id+'/publish/claim',{type:'json'}),store.get('phase/'+job.id+'/carousel',{type:'json'})]);
 if(result?.status!=='reconciliation-required'||!claim||claim.recovery||!/^\d+$/.test(carousel?.id||''))throw Error('Job requires a different recovery check');
 const api=async(path,fields)=>{const u=new URL('https://graph.facebook.com/'+metaConfig.version+'/'+path);u.search=new URLSearchParams({fields,limit:'25',appsecret_proof:createHmac('sha256',appSecret).update(connection.pageToken).digest('hex')});const r=await fetcher(u,{method:'GET',headers:{Authorization:'Bearer '+connection.pageToken},redirect:'error',signal:AbortSignal.timeout(10000)});const d=await r.json();if(!r.ok||d.error)throw Error('Instagram verification unavailable');return d;};
 if((await api(carousel.id,'status_code')).status_code!=='PUBLISHED')throw Error('Saved carousel is not confirmed published');
 const list=await api(connection.instagram+'/media','id,caption,media_type,timestamp,permalink,children{id}');
 const due=Date.parse(job.scheduledAt),matches=(list.data||[]).filter(m=>/^\d+$/.test(m.id||'')&&m.caption===job.document.caption&&m.media_type==='CAROUSEL_ALBUM'&&m.children?.data?.length===job.assets.length&&Date.parse(m.timestamp)>=due-30*60000&&Date.parse(m.timestamp)<=due+6*3600000&&/^https:\/\/www\.instagram\.com\/p\/[A-Za-z0-9_-]+\/$/.test(m.permalink||''));
 if(matches.length!==1)throw Error('No unique published post matches this approval');
 const receipt={status:'published',postId:matches[0].id,permalink:matches[0].permalink,verifiedAt:new Date().toISOString(),method:'published-container-and-exact-caption',originalStatus:result.status};
 if(!(await store.setJSON('reconciled/'+job.id,receipt,{onlyIfNew:true})).modified)return await store.get('reconciled/'+job.id,{type:'json'});
 return receipt;
}
export function publishingReconciliation({settings,owner,env,getStore,fetcher}){return async(req,context)=>{
 const headers={'Cache-Control':'no-store','Referrer-Policy':'same-origin','Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
 const page=(s,status=200)=>new Response('<!doctype html><html lang="en"><title>Reconcile Instagram delivery</title><h1>Reconcile Instagram delivery</h1>'+s+'<p><a href="/api/publishing/studio">Back to publishing studio</a></p></html>',{status,headers});
 let c,p;try{c=settings(env);p=await owner(req,c);}catch{return page('Owner sign-in required.',401);}
 if(context?.deploy?.context!=='production')return page('Production only.',403);
 const id=new URL(req.url).searchParams.get('job');if(!/^[a-f0-9]{64}$/.test(id||''))return page('Invalid job.',400);
 if(req.method==='GET')return page('<p>Verify the saved Instagram carousel and match its public post. This only records a verified delivery receipt. It does not publish or retry a post.</p><form method="post"><button>Verify and reconcile existing post</button></form>');
 if(req.method!=='POST')return page('Method not allowed.',405);if(req.headers.get('origin')!==c.APP_ORIGIN)return page('Origin rejected.',403);
 try{const store=getStore(env('ORACLE_SECRET_STORE')),envelope=await store.get('queue/'+id,{type:'json'});if(!envelope)return page('Job unavailable.',404);const job=unseal(envelope,c);if(job.owner!==p.oid||job.id!==id)return page('Job unavailable.',404);const connection=unseal(await store.get('meta-connection.enc',{type:'json'}),c);const r=await reconcileInstagram({store,job,c,connection,appSecret:env('META_APP_SECRET'),fetcher});return page('<p>Published post verified and reconciled. No new post was created.</p><p>Post ID: '+r.postId+'</p><a href="'+r.permalink+'">View Instagram post</a>');}catch{return page('Could not verify a unique existing publication. No post was created or retried. Inspect the delivery diagnostics.',409);}
};}
