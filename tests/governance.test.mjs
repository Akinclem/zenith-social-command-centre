import test from 'node:test';
import assert from 'node:assert/strict';
import {fingerprint,publishingGate,MockPublisher} from '../lib/governance.mjs';
const ready={oauth_ready:true,publishing_tested:true};
function item(){const i={caption:'Approved company update',platform:'Instagram',asset_id:'a',risk:'AMBER',asset_ready:true,scheduled_at:'2026-10-26T18:00:00Z'};i.approved_hash=fingerprint(i);return i;}
test('editing an approved caption invalidates publication',()=>{const i=item();i.caption='Changed claim';assert.equal(publishingGate(i,ready,false).allowed,false);});
test('RED remains blocked even with approval and connected platform',()=>{const i=item();i.risk='RED';i.approved_hash=fingerprint(i);assert.equal(publishingGate(i,ready,false).allowed,false);});
test('stop blocks a fully prepared publication',()=>assert.equal(publishingGate(item(),ready,true).allowed,false));
test('an untested connection cannot publish',()=>assert.equal(publishingGate(item(),{oauth_ready:true},false).allowed,false));
test('Instagram missing visual is blocked',()=>{const i=item();i.asset_ready=false;assert.equal(publishingGate(i,ready,false).allowed,false);});
test('valid approved version passes only after all gates',()=>assert.equal(publishingGate(item(),ready,false).allowed,true));
test('concurrent retry with same idempotency key produces one mock post',async()=>{const p=new MockPublisher();const results=await Promise.all(Array.from({length:20},()=>p.publish({idempotency_key:'one',caption:'same'})));assert.equal(p.posts.size,1);assert.equal(new Set(results.map(r=>r.id)).size,1);});
