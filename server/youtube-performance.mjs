import {decrypt,channelId} from './youtube-connection.mjs';
import {videoAccess} from './youtube-publishing.mjs';
const number=value=>typeof value==='string'&&/^\d+$/.test(value)&&Number.isSafeInteger(Number(value))?Number(value):null;
const total=values=>values.every(v=>v!==null)?values.reduce((a,b)=>a+b,0):null;
export async function youtubePerformance({store,c,oid,fetcher=fetch}){
 const empty={name:'YouTube',status:'not-connected',posts:null,reactions:null,comments:null,shares:null,views:null,subscribers:null,recent:[]};
 try{const saved=await store.get('youtube-token.enc',{type:'json'});if(!saved)return empty;const token=decrypt(saved,c);if(token.owner!==oid||token.channel!==channelId||!token.refresh)return empty;}catch{return empty;}
 try{
  const token=await videoAccess(store,c,fetcher);
  const api=async(path,params)=>{const u=new URL('https://www.googleapis.com/youtube/v3/'+path);u.search=new URLSearchParams(params).toString();const r=await fetcher(u,{method:'GET',headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('YouTube read failed');const d=await r.json();if(d.error||!Array.isArray(d.items))throw Error('YouTube response unavailable');return d;};
  const data=await api('channels',{part:'statistics,contentDetails',mine:'true'}),channel=data.items.find(x=>x.id===channelId);if(data.items.length!==1||!channel)throw Error('Channel mismatch');
  const posts=number(channel.statistics?.videoCount),subscribers=channel.statistics?.hiddenSubscriberCount?null:number(channel.statistics?.subscriberCount),uploads=channel.contentDetails?.relatedPlaylists?.uploads;if(!uploads)throw Error('Uploads playlist unavailable');
  const list=await api('playlistItems',{part:'contentDetails',playlistId:uploads,maxResults:'50'}),ids=list.items.map(x=>x.contentDetails?.videoId).filter(id=>/^[A-Za-z0-9_-]{11}$/.test(id||''));
  const videos=ids.length?(await api('videos',{part:'snippet,status,statistics',id:ids.join(',')})).items:[];
  const recent=videos.filter(v=>v.snippet?.channelId===channelId&&v.status?.privacyStatus==='public').map(v=>({id:v.id,caption:String(v.snippet.title||'Company video'),at:v.snippet.publishedAt||null,url:'https://www.youtube.com/watch?v='+v.id,reactions:number(v.statistics?.likeCount),comments:number(v.statistics?.commentCount),shares:null,views:number(v.statistics?.viewCount)})).sort((a,b)=>(b.at||'').localeCompare(a.at||''));
  return {...empty,status:'live',posts,subscribers,views:total(recent.map(v=>v.views)),reactions:total(recent.map(v=>v.reactions)),comments:total(recent.map(v=>v.comments)),channelViews:number(channel.statistics?.viewCount),hasMore:false,metricsHasMore:!!list.nextPageToken,metricsScope:'Latest 50 uploads, public videos only',recent};
 }catch{return {...empty,status:'unavailable'};}
}
