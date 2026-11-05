import {decrypt,channelId} from './youtube-connection.mjs';
import {createHmac} from 'node:crypto';
import {unseal,metaConfig} from './meta-connection.mjs';
import {loadLinkedIn,connectionSummary,linkedinApi} from './linkedin-connection.mjs';
const count=n=>Number.isSafeInteger(n)&&n>=0?n:null;
const sum=values=>values.every(n=>n!==null)?values.reduce((a,b)=>a+b,0):null;
function safeUrl(value){try{const u=new URL(value);return u.protocol==='https:'&&['facebook.com','www.facebook.com','instagram.com','www.instagram.com'].includes(u.hostname)&&!u.search&&!u.username&&!u.password?u.href:null;}catch{return null;}}
export function postPerformance({settings,owner,env,getStore,fetcher=fetch}){return async(req,context)=>{
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};const json=(body,status=200)=>Response.json(body,{status,headers});let c,p;
 try{c=settings(env);p=await owner(req,c);}catch{return json({error:'Sign in to view performance'},401);}
 if(context?.deploy?.context!=='production')return json({error:'Production only'},403);
 if(req.method!=='GET')return json({error:'Method not allowed'},405);
 try{
  const stored=await getStore(env('ORACLE_SECRET_STORE')).get('meta-connection.enc',{type:'json'});if(!stored)return json({error:'Connect Meta to view performance'},409);
  const connection=unseal(stored,c);
  if(connection.owner!==p.oid||!metaConfig.pages.includes(connection.page)||connection.instagram!==metaConfig.instagram||!connection.pageToken||!env('META_APP_SECRET'))throw Error('Connection unavailable');
  const api=async(path,fields)=>{const u=new URL('https://graph.facebook.com/'+metaConfig.version+'/'+path);u.search=new URLSearchParams({fields,limit:'25',appsecret_proof:createHmac('sha256',env('META_APP_SECRET')).update(connection.pageToken).digest('hex')}).toString();const r=await fetcher(u,{method:'GET',headers:{Authorization:'Bearer '+connection.pageToken},redirect:'error',signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('Metrics unavailable');const data=await r.json();if(data.error||!Array.isArray(data.data))throw Error('Metrics unavailable');return {items:data.data.slice(0,25),hasMore:!!data.paging?.next};};
  const read=async(name,path,fields,basic)=>{try{let data;try{data=await api(path,fields);}catch{data=await api(path,basic);if(name==='Facebook'&&data.items.length){const metrics=await Promise.all(['reactions.limit(0).summary(true)','comments.limit(0).summary(true)','shares'].map(async field=>{try{return (await api(path,'id,'+field)).items;}catch{return [];}}));for(const partial of metrics)for(const row of partial){const existing=data.items.find(x=>x.id===row.id);if(existing)for(const key of ['reactions','comments','shares'])if(row[key]!==undefined)existing[key]=row[key];}}}const recent=data.items.map(x=>({id:String(x.id),caption:String(x.message||x.caption||'Company update').slice(0,180),at:x.created_time||x.timestamp||null,url:safeUrl(x.permalink_url||x.permalink),reactions:count(name==='Facebook'?x.reactions?.summary?.total_count:x.like_count),comments:count(name==='Facebook'?x.comments?.summary?.total_count:x.comments_count),shares:count(x.shares?.count)}));return {name,status:'live',posts:recent.length,reactions:sum(recent.map(x=>x.reactions)),comments:sum(recent.map(x=>x.comments)),shares:name==='Facebook'?sum(recent.map(x=>x.shares)):null,hasMore:data.hasMore,recent};}catch{return {name,status:'unavailable',posts:null,reactions:null,comments:null,shares:null,recent:[]};}};
  const platforms=await Promise.all([
   read('Facebook',connection.page+'/published_posts','id,message,created_time,permalink_url,reactions.limit(0).summary(true),comments.limit(0).summary(true),shares','id,message,created_time,permalink_url'),
   read('Instagram',connection.instagram+'/media','id,caption,timestamp,permalink,like_count,comments_count','id,caption,timestamp,permalink')
  ]);
  let linked={name:'LinkedIn',status:'not-connected',posts:null,reactions:null,comments:null,shares:null,recent:[]};
  try{const conn=await loadLinkedIn(getStore(env('ORACLE_SECRET_STORE')),'linkedin-token.enc',c,p.oid);if(connectionSummary(conn).authorised){const data=await linkedinApi(conn.token,fetcher)('/posts?q=author&author='+encodeURIComponent(conn.organization)+'&count=25&sortBy=LAST_MODIFIED');if(!Array.isArray(data.elements))throw Error();const recent=data.elements.filter(x=>x.author===conn.organization&&x.lifecycleState==='PUBLISHED').map(x=>({id:x.id,caption:String(x.commentary||'Company update').slice(0,180),at:Number.isFinite(x.publishedAt)?new Date(x.publishedAt).toISOString():null,url:/^urn:li:(share|ugcPost):\d+$/.test(x.id||'')?'https://www.linkedin.com/feed/update/'+encodeURIComponent(x.id)+'/':null,reactions:null,comments:null,shares:null}));linked={...linked,status:'live',posts:recent.length,recent};}}catch{}
  platforms.push(linked);
  let youtubeStatus='not-connected';
  try{const stored=await getStore(env('ORACLE_SECRET_STORE')).get('youtube-token.enc',{type:'json'});if(stored){const token=decrypt(stored,c);if(token.owner===p.oid&&token.channel===channelId&&token.refresh)youtubeStatus='connected';}}catch{}
  for(const [name,status] of [['TikTok','not-connected'],['YouTube',youtubeStatus]])platforms.push({name,status,posts:null,reactions:null,comments:null,shares:null,recent:[]});
  return json({fetchedAt:new Date().toISOString(),scope:'Latest 25 posts per channel',platforms});
 }catch{return json({error:'Performance connection unavailable'},503);}
};}
