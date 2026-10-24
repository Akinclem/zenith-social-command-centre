import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as media from '../server/media-scheduling.mjs';
const seed=JSON.parse(await readFile(new URL('../lib/seed.json',import.meta.url)));
test('London scheduling handles BST and GMT and rejects ambiguous or missing local times',()=>{
 assert.equal(typeof media.londonInstant,'function');
 assert.equal(media.londonInstant('2026-10-24','13:00'),'2026-10-24T12:00:00.000Z');
 assert.equal(media.londonInstant('2026-10-26','13:00'),'2026-10-26T13:00:00.000Z');
 assert.throws(()=>media.londonInstant('2026-10-25','01:30'));
 assert.throws(()=>media.londonInstant('2027-03-28','01:30'));
});
test('approval binds ordered media, file digest, caption, revision and actual posting time',()=>{
 assert.equal(typeof media.approvalDigest,'function');
 const d=seed.find(x=>x.platform==='Instagram'),a=[{id:'a',sha256:'1'},{id:'b',sha256:'2'}];
 const hash=media.approvalDigest(d,3,a,'2026-10-26T13:00:00.000Z');
 for(const args of [[{...d,caption:'Changed'},3,a,'2026-10-26T13:00:00.000Z'],[d,4,a,'2026-10-26T13:00:00.000Z'],[d,3,[...a].reverse(),'2026-10-26T13:00:00.000Z'],[d,3,[a[0],{...a[1],sha256:'3'}],'2026-10-26T13:00:00.000Z'],[d,3,a,'2026-10-26T14:00:00.000Z']])assert.notEqual(media.approvalDigest(...args),hash);
 assert.throws(()=>media.approvalDigest(d,3,[],'2026-10-26T13:00:00.000Z'));
});
test('media delivery signatures reject tampering and expiration',()=>{
 assert.equal(typeof media.mediaUrl,'function');const c={APP_ORIGIN:'https://example.com',SESSION_SIGNING_KEY:'fixture-key'};
 const url=new URL(media.mediaUrl('a'.repeat(64),c,1000));
 assert.equal(media.validMediaUrl(url,c,999),true);
 assert.equal(media.validMediaUrl(url,c,1001),false);
 url.searchParams.set('id','b'.repeat(64));assert.equal(media.validMediaUrl(url,c,999),false);
});
test('explicitly text-led Facebook approvals bind an empty media selection; Instagram still requires media',()=>{const facebook=seed.find(x=>x.platform==='Facebook');assert.doesNotThrow(()=>media.approvalDigest(facebook,3,[],'2026-11-01T13:00:00.000Z'));assert.throws(()=>media.approvalDigest(seed.find(x=>x.platform==='Instagram'),3,[],'2026-11-01T13:00:00.000Z'));});
