import {createPrivateKey, X509Certificate} from 'node:crypto';

const limit = 65536;
export async function boundedWallet(req) {
 const reader = req.body?.getReader();
 if (!reader) throw new Error('Empty wallet');
 const chunks=[]; let size=0;
 try { while(true) { const {done,value}=await reader.read(); if(done)break; size+=value.byteLength; if(size>limit)throw new Error('Wallet too large'); chunks.push(Buffer.from(value)); } }
 catch(e){await reader.cancel();throw e;}
 return Buffer.concat(chunks).toString('utf8');
}
export function validateWallet(pem,password) {
 if(Buffer.byteLength(pem)>limit || !password)throw new Error('Invalid wallet');
 const encrypted=pem.match(/-----BEGIN ENCRYPTED PRIVATE KEY-----[\s\S]+?-----END ENCRYPTED PRIVATE KEY-----/g);
 const certificates=pem.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g);
 if(encrypted?.length!==1 || !certificates?.length || /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/.test(pem))throw new Error('Encrypted PEM wallet required');
 const privateKey=createPrivateKey({key:encrypted[0],passphrase:password});
 if(!certificates.map(c=>new X509Certificate(c)).some(c=>c.checkPrivateKey(privateKey)))throw new Error('Wallet certificate mismatch');
 return pem;
}
const json=(body,status)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const page=`<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Zenith Oracle wallet setup</title><style>body{font:18px system-ui;max-width:650px;margin:60px auto;padding:24px;color:#14352c}label,button{display:block;margin:24px 0}button{padding:12px}p{line-height:1.5}</style><h1>Connect the Oracle wallet</h1><p>Choose <b>ewallet.pem</b> from the extracted instance wallet you downloaded. The encrypted file is sent directly to this project's private storage. It is never displayed here.</p><p>Your wallet password is already stored separately. This upload can create the wallet once; it cannot replace or download a saved wallet.</p><form><label>Encrypted wallet file <input required type="file" accept=".pem" name="wallet"></label><button>Upload encrypted wallet</button></form><p role="status"></p><a href="/">Return to Command Centre</a><script>document.querySelector('form').addEventListener('submit',async e=>{e.preventDefault();const b=e.target.querySelector('button'),s=document.querySelector('[role=status]'),f=e.target.wallet.files[0];if(!f||f.name!=='ewallet.pem'||f.size>65536){s.textContent='Choose the ewallet.pem file, up to 64 KB.';return;}b.disabled=true;try{const r=await fetch(location.pathname,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:f});const d=await r.json();s.textContent=d.message||d.error;if(r.ok)e.target.remove();else b.disabled=false;}catch{s.textContent='Upload could not be confirmed. Reopen this page to check before retrying.';b.disabled=false;}});</script></html>`;

export function walletHandler({getSettings,getOwner,getWalletStore,env,validate=validateWallet}) {
 return async(req,context)=>{
  let c;try{c=getSettings(env);}catch{return json({error:'Owner authentication unavailable'},503);}
  try{await getOwner(req,c);}catch{return json({error:'Owner sign-in required'},401);}
  if(context?.deploy?.context!=='production')return json({error:'Wallet setup is limited to the staging production context'},403);
  if(!['GET','POST'].includes(req.method))return json({error:'Method not allowed'},405);
  if(req.method==='POST' && req.headers.get('origin')!==c.APP_ORIGIN)return json({error:'Origin rejected'},403);
  if(req.method==='POST' && req.headers.get('content-type')!=='application/octet-stream')return json({error:'PEM file upload required'},415);
  if(!env('ORACLE_WALLET_PASSWORD')||!env('ORACLE_SECRET_STORE'))return json({error:'Wallet settings are missing'},503);
  let store;try{store=getWalletStore(env('ORACLE_SECRET_STORE'));if(await store.getMetadata('oracle-ewallet.pem'))return json({message:'An encrypted wallet is already stored. Upload is closed.'},req.method==='GET'?200:409);}catch{return json({error:'Private wallet storage unavailable'},503);}
  if(req.method==='GET')return new Response(page,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer', 'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
  let pem;try{pem=validate(await boundedWallet(req),env('ORACLE_WALLET_PASSWORD'));}catch{return json({error:'The encrypted PEM file and saved wallet password could not be validated. Check both privately.'},400);}
  try{const r=await store.set('oracle-ewallet.pem',pem,{onlyIfNew:true,metadata:{purpose:'Oracle mTLS encrypted instance wallet'}});return r.modified?json({message:'Encrypted wallet stored. Return to Command Centre to test the database connection.'},201):json({error:'A wallet is already stored. Upload is closed.'},409);}catch{return json({error:'Wallet upload could not be confirmed. Reopen setup to check before retrying.'},503);}
 };
}
