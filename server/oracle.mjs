import {DRAFT_STORE,listImportedDrafts,updateImportedDraft} from './imported-drafts.mjs';
import {isImportedId} from './validation.mjs';
const importedStore=()=>getStore({name:DRAFT_STORE,consistency:'strong',region:'eu-central-1'});
import oracledb from 'oracledb';
import {getStore} from '@netlify/blobs';
let poolPromise;
export async function connection(env){
 if(!poolPromise)poolPromise=(async()=>{
  for(const n of ['ORACLE_USER','ORACLE_PASSWORD','ORACLE_CONNECT_STRING','ORACLE_WALLET_PASSWORD','ORACLE_SECRET_STORE'])if(!env(n))throw new Error('Oracle is not configured');
  const store=getStore({name:env('ORACLE_SECRET_STORE'),consistency:'strong',region:'eu-central-1'});
  const wallet=await store.get('oracle-ewallet.pem');
  if(!wallet||!wallet.includes('BEGIN'))throw new Error('Oracle wallet unavailable');
  return oracledb.createPool({user:env('ORACLE_USER'),password:env('ORACLE_PASSWORD'),connectString:env('ORACLE_CONNECT_STRING'),walletContent:wallet,walletPassword:env('ORACLE_WALLET_PASSWORD'),poolMin:0,poolMax:1,poolIncrement:1,poolTimeout:60,queueTimeout:10000,sslServerDNMatch:true});
 })().catch(e=>{poolPromise=undefined;throw e;});
 const c=await(await poolPromise).getConnection();c.callTimeout=15000;return c;
}
export async function readContent(c,oid){const r=await c.execute('begin social_owner.social_api.read_content(:owner, :result); end;',{owner:oid,result:{dir:oracledb.BIND_OUT,type:oracledb.CLOB}});const lob=r.outBinds.result;try{return [...JSON.parse(await lob.getData()),...await listImportedDrafts(importedStore(),oid)];}finally{await lob.close();}}
export async function writeContent(c,oid,item,revision){if(isImportedId(item.id))return updateImportedDraft(importedStore(),oid,item,revision);const r=await c.execute('begin social_owner.social_api.write_content(:owner,:id,:document,:expected,:next_revision,:saved); end;',{owner:oid,id:item.id,document:{val:JSON.stringify(item),type:oracledb.CLOB},expected:revision,next_revision:{dir:oracledb.BIND_OUT,type:oracledb.NUMBER},saved:{dir:oracledb.BIND_OUT,type:oracledb.CLOB}},{autoCommit:false});const lob=r.outBinds.saved;try{const document=JSON.parse(await lob.getData());await c.commit();return {document,revision:r.outBinds.next_revision};}catch(e){await c.rollback();throw e;}finally{await lob.close();}}
