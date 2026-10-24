import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {validateContent} from './validation.mjs';
export const digest=value=>createHash('sha256').update(typeof value==='string'||Buffer.isBuffer(value)?value:JSON.stringify(value)).digest('hex');
export function londonInstant(date,time){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('Choose a valid date and time');
 const base=Date.parse(date+'T'+time+':00Z');if(!Number.isFinite(base))throw Error('Invalid time');
 const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const matches=[base-3600000,base].filter(t=>fmt.format(new Date(t))===date+' '+time);
 if(matches.length!==1)throw Error('This London time is missing or ambiguous because the clocks change. Choose another time.');
 return new Date(matches[0]).toISOString();
}
export function approvalDigest(document,revision,assets,scheduledAt){
 if(!Number.isSafeInteger(revision)||revision<1||!Array.isArray(assets)||(assets.length<1&&document.platform!=='Facebook')||assets.length>10||new Set(assets.map(a=>a.id)).size!==assets.length||!Number.isFinite(Date.parse(scheduledAt)))throw Error('A post needs one to ten distinct approved images');
 return digest([validateContent(document),revision,assets.map(a=>[a.id,a.sha256]),scheduledAt]);
}
function signature(id,expires,c){return createHmac('sha256',c.SESSION_SIGNING_KEY).update('zenith-media-v1\0'+id+'\0'+expires).digest('hex');}
export function mediaUrl(id,c,expires=Date.now()+72*3600000){const u=new URL('/api/publishing/media',c.APP_ORIGIN);u.search=new URLSearchParams({id,expires:String(expires),signature:signature(id,expires,c)}).toString();return u.href;}
export function validMediaUrl(u,c,now=Date.now()){
 const id=u.searchParams.get('id'),expires=u.searchParams.get('expires'),sig=u.searchParams.get('signature');
 if(!/^[a-f0-9]{64}$/.test(id||'')||!/^\d{1,16}$/.test(expires||'')||Number(expires)<now||Number(expires)>now+73*3600000||!/^[a-f0-9]{64}$/.test(sig||''))return false;
 return timingSafeEqual(Buffer.from(sig,'hex'),Buffer.from(signature(id,expires,c),'hex'));
}
