export const isImportedId=id=>typeof id==='string'&&/^ZDI-[a-f0-9]{20}-(LI|FA|IN)$/.test(id);
export const isContentId=id=>typeof id==='string'&&(/^ZSC-\d{2}-(LI|FA|IN)$/.test(id)||isImportedId(id));
const platforms=['LinkedIn','Facebook','Instagram'];
export function validateContent(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Invalid content');
 const fields=['id','platform','title','caption','date','time','timezone','risk','status','asset_brief','source','pillar','funnel','approval_note','utm_campaign','utm_content'];
 for(const k of fields)if(typeof raw[k]!=='string')throw new Error('Missing '+k);
 if(!isContentId(raw.id)||!platforms.includes(raw.platform))throw new Error('Invalid identity');
 if(raw.id.split('-').at(-1)!==({LinkedIn:'LI',Facebook:'FA',Instagram:'IN'})[raw.platform])throw new Error('Platform mismatch');
 if(!raw.title.trim()||raw.title.length>200||!raw.caption.trim()||raw.caption.length>12000||raw.asset_brief.length>2000||raw.source.length>2000||['pillar','funnel','approval_note','utm_campaign','utm_content'].some(k=>raw[k].length>2000))throw new Error('Content length invalid');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(raw.date)||new Date(raw.date+'T00:00:00Z').toISOString().slice(0,10)!==raw.date||!/^([01]\d|2[0-3]):[0-5]\d$/.test(raw.time)||raw.timezone!=='Europe/London')throw new Error('Invalid schedule');
 if(!['GREEN','AMBER','RED'].includes(raw.risk)||!['draft','review','approved','blocked'].includes(raw.status)||typeof raw.asset_ready!=='boolean')throw new Error('Invalid review state');
 if(raw.status==='approved'&&(raw.risk==='RED'||(raw.platform==='Instagram'&&!raw.asset_ready)))throw new Error('Approval blocked');
 if(raw.asset_ids!==undefined&&(!Array.isArray(raw.asset_ids)||raw.asset_ids.length>10||new Set(raw.asset_ids).size!==raw.asset_ids.length||raw.asset_ids.some(id=>typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))))throw Error('Invalid ordered media');
 return Object.fromEntries([...fields,'asset_ready',...(raw.asset_ids===undefined?[]:['asset_ids'])].map(k=>[k,raw[k]]));
}
export function identityMatches(payload,config){return Boolean(config.tenant&&config.owner&&payload.tid===config.tenant&&payload.oid===config.owner);}
export function sameOrigin(req,origin){return req.headers.get('origin')===origin;}

