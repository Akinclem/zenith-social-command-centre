import {readFile,writeFile} from 'node:fs/promises';
const seed=JSON.parse(await readFile(new URL('../lib/seed.json',import.meta.url),'utf8'));
const oid=process.argv[2];if(!/^[0-9a-f-]{36}$/i.test(oid||''))throw new Error('Supply Clement’s verified Entra object ID, not an email or password.');
const literal=s=>"'"+s.replaceAll("'","''")+"'";
const lines=['-- Generated draft-only seed; ADMIN, dedicated Social DB only. Run once.',`insert into social_owner.social_config(singleton,owner_oid) values(1,${literal(oid)});`];
for(const item of seed){const doc=JSON.stringify({...item,status:'draft'}).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));const chunks=doc.match(/.{1,900}/gs);lines.push(`insert into social_owner.social_content(id,document) values(${literal(item.id)},${chunks.map(c=>'to_clob('+literal(c)+')').join('||')});`);}
lines.push('commit;');await writeFile(new URL('../database/oracle-seed.sql',import.meta.url),lines.join('\n'));console.log('Generated draft-only Oracle seed.');
