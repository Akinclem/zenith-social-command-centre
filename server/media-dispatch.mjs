import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
const signature=(c,time,nonce)=>createHmac('sha256',c.SESSION_SIGNING_KEY).update('zenith-media-background-v1\n'+time+'\n'+nonce).digest('hex');
// The minute scheduler only dispatches. Slow Meta media preparation runs outside
// its 30-second limit, with durable per-phase locks retained by runMediaQueue.
export async function dispatchMediaQueue({c,store,context,fetcher=fetch}){
 if(context!=='production'||(await store.get('scheduler-config',{type:'json'}))?.enabled!==true)return {status:'paused'};
 const time=String(Date.now()),nonce=randomBytes(24).toString('hex');let status='dispatch-failed';
 try{const response=await fetcher(new URL('/.netlify/functions/publishing-background',c.APP_ORIGIN),{method:'POST',redirect:'error',headers:{authorization:'Bearer '+signature(c,time,nonce),'x-zenith-dispatch-time':time,'x-zenith-dispatch-id':nonce},signal:AbortSignal.timeout(5000)});if(response.status===202)status='dispatched';}catch{}
 await store.setJSON('scheduler-dispatch-health',{at:new Date().toISOString(),status});return {status};
}
export function mediaBackground({c,store,run}){return async(req,context)=>{
 if(context!=='production'||req.method!=='POST')return new Response(null,{status:403});
 const time=req.headers.get('x-zenith-dispatch-time')||'',nonce=req.headers.get('x-zenith-dispatch-id')||'',auth=req.headers.get('authorization')||'';
 if(!/^\d{13}$/.test(time)||Math.abs(Date.now()-Number(time))>120000||! /^[a-f0-9]{48}$/.test(nonce))return new Response(null,{status:403});
 const expected='Bearer '+signature(c,time,nonce);if(auth.length!==expected.length||!timingSafeEqual(Buffer.from(auth),Buffer.from(expected)))return new Response(null,{status:403});
 if(!(await store.setJSON('media-dispatch/'+nonce,{at:new Date().toISOString()},{onlyIfNew:true})).modified)return new Response(null,{status:409});
 try{const result=(await store.get('scheduler-config',{type:'json'}))?.enabled===true?await run():{status:'paused'};await store.setJSON('scheduler-health',{at:new Date().toISOString(),status:result.status});}catch{await store.setJSON('scheduler-health',{at:new Date().toISOString(),status:'check-required'});}
 return new Response(null,{status:200});
};}
// Drain a bounded amount of due work per dispatch. Uncertain/busy external writes
// stop the batch; the worker's immutable locks remain the authority for each phase.
export async function runMediaBatch(run){
 const deadline=Date.now()+90000;let result={status:'idle'};
 for(let step=0;step<12;step++){
  result=await run();
  if(!['preparing','published','expired','approval-invalidated','duplicate-blocked'].includes(result.status)||Date.now()>=deadline)break;
 }
 return result;
}
