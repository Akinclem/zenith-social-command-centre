import { createHash } from 'node:crypto';
export function fingerprint(item) {
  return createHash('sha256').update(JSON.stringify([item.caption,item.platform,item.asset_id,item.risk])).digest('hex');
}
export function publishingGate(item, capability, stopped = true) {
  const reasons=[];
  if(stopped) reasons.push('Emergency stop is active');
  if(item.risk==='RED') reasons.push('RED content cannot be published');
  if(!item.approved_hash || item.approved_hash!==fingerprint(item)) reasons.push('Current version needs owner approval');
  if(!item.asset_ready && item.platform==='Instagram') reasons.push('Instagram needs an approved visual');
  if(!capability?.oauth_ready || !capability?.publishing_tested) reasons.push('Platform connection has not passed its publishing test');
  if(!item.scheduled_at || !Number.isFinite(Date.parse(item.scheduled_at))) reasons.push('A valid publication time is required');
  return {allowed:reasons.length===0,reasons};
}
export class MockPublisher {
  constructor(){ this.posts=new Map(); }
  async publish(job){
    if(!this.posts.has(job.idempotency_key))this.posts.set(job.idempotency_key,{id:'mock-'+this.posts.size,caption:job.caption});
    return this.posts.get(job.idempotency_key);
  }
}
