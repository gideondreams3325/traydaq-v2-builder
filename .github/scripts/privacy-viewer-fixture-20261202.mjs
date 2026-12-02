// Synthetic-only live proof. No genuine user identities, data, or media are read.
import {randomUUID,sign} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const ROOT='https://qpcsruhwqhniprakpoox.supabase.co',PROJECT='traydaq';
const PUBLIC_KEY='sb_publishable_jjFXZqPBWn4deM5AjFKnDw_YC0ZQvta';
const FIREBASE_KEY='AIzaSyAtKrXvXPo7BDSKtcc7eWhzB76I-ugOCxc';
const owner='tdqPrivacyProof_20261202_0abf4f4a_owner',viewer='tdqPrivacyProof_20261202_0abf4f4a_viewer';
const ids=Array.from({length:11},(_,i)=>'0abf4f4a-bc12-4c21-a98f-4f0ec449c'+(0x11+i).toString(16).padStart(3,'0'));
const store=ids[10], entries=ids.slice(0,6), music=ids.slice(6,8), services=ids.slice(8,10);
const secret=process.env.SUPABASE_SECRET_KEY||'',raw=process.env.FIREBASE_SERVICE_ACCOUNT_JSON||process.env.FIREBASE_RTD_SERVICE_ACCOUNT_JSON||'';
if(!secret.startsWith('sb_secret_')||!raw)throw Error('Missing configured synthetic test credentials');
const sa=JSON.parse(raw);
if(sa.project_id!==PROJECT||!sa.private_key||!sa.client_email)throw Error('Wrong Firebase project');
const {createClient}=createRequire(resolve('private-src/package.json'))('@supabase/supabase-js');
const db=createClient(ROOT,secret,{auth:{persistSession:false,autoRefreshToken:false}});
const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const now=Math.floor(Date.now()/1000),unsigned=b64({alg:'RS256',typ:'JWT'})+'.'+b64({iss:sa.client_email,scope:'https://www.googleapis.com/auth/identitytoolkit https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+300});
const jwt=unsigned+'.'+sign('RSA-SHA256',Buffer.from(unsigned),sa.private_key).toString('base64url');
const oauth=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:jwt}),signal:AbortSignal.timeout(15000)});
const admin=(await oauth.json()).access_token;
if(!oauth.ok||!admin)throw Error('Firebase Admin authentication failed');
const base='https://identitytoolkit.googleapis.com/v1/projects/traydaq/accounts';
const rt='https://traydaq-default-rtdb.firebaseio.com/memberBlocks/'+owner+'/'+viewer+'.json';
const email=uid=>uid.toLowerCase()+'@example.invalid';
const check=(x,msg='Fixture assertion failed')=>{if(!x)throw Error(msg)};
async function adminReq(url,body,method='POST'){
 const res=await fetch(url,{method,headers:{Authorization:'Bearer '+admin,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000)});
 const val=await res.json().catch(()=>null);
 if(!res.ok&&url===base+':lookup'&&val?.error?.message==='USER_NOT_FOUND')return {};
 check(res.ok,'Firebase provider HTTP '+res.status);
 return val;
}
const lookup=async uid=>(await adminReq(base+':lookup',{localId:[uid]})).users?.find(x=>x.localId===uid)||null;
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/RqsAAAAASUVORK5CYII=','base64');
const wav=Buffer.alloc(2044);wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
const pending='traydaq-native-creator-pending',musicBucket='traydaq-native-music-private';
const planned=[],accounts=[],assets=[],tokens={};
let phase='preflight',failure='',clean=true,dbOwned=false;
const pair=(a,b)=>a===0?'followers':'only_me';
const absent=async(bucket,path)=>{const i=path.lastIndexOf('/'),r=await db.storage.from(bucket).list(path.slice(0,i),{search:path.slice(i+1),limit:10});return !r.error&&!r.data.some(x=>x.name===path.slice(i+1));};
async function put(bucket,path,bytes,mime){check(await absent(bucket,path),'Fixture storage collision');assets.push([bucket,path]);const r=await db.storage.from(bucket).upload(path,bytes,{contentType:mime,cacheControl:'0',upsert:false});check(!r.error,'Private fixture upload failed');}
async function insert(table,row){const r=await db.from(table).insert(row);check(!r.error,'Fixture insert failed for '+table+(r.error?.code?' '+r.error.code:''));}
async function request(action,token,params={},media=false){
 const url=new URL(ROOT+'/functions/v1/firebase-native-content');url.searchParams.set('action',action);for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
 const r=await fetch(url,{headers:{apikey:PUBLIC_KEY,...(token?{Authorization:'Bearer '+token}:{}),...(media?{Range:'bytes=0-0'}:{})},signal:AbortSignal.timeout(20000),redirect:'error'});
 if(media){await r.body?.cancel();return {status:r.status,private:/no-store/.test(r.headers.get('cache-control')||'')};}
 const data=await r.json().catch(()=>({}));return {status:r.status,items:data.items||[]};
}
async function list(token,expected){
 for(const [action,wanted] of [['restricted-listings',expected.filter(x=>entries.includes(x))],['restricted-music-services',expected.filter(x=>!entries.includes(x))]]){
  const r=await request(action,token,{uid:owner});
  check(r.status===200&&r.items.map(x=>x.id).sort().join(',')===wanted.slice().sort().join(','),action+' returned unexpected access or HTTP '+r.status);
 }
}
async function media(token,visible){
 for(const p of planned){
  const r=await request('restricted-media',token,{id:p.id,asset:p.asset},true);
  check(visible.includes(p.id)?([200,206].includes(r.status)&&r.private):r.status===404,'Protected media access mismatch for '+p.kind+' HTTP '+r.status);
 }
}
async function erase(table,filters){
 let q=db.from(table).delete();for(const [key,val] of filters)q=Array.isArray(val)?q.in(key,val):q.eq(key,val);
 const r=await q;check(!r.error,'Fixture cleanup failed: '+table);
 let v=db.from(table).select('*',{head:true,count:'exact'});for(const [key,val] of filters)v=Array.isArray(val)?v.in(key,val):v.eq(key,val);
 const x=await v;check(!x.error&&x.count===0,'Fixture cleanup readback failed: '+table);
}
try{
 for(const uid of [owner,viewer]){
  check(!await lookup(uid),'Firebase fixture identity already exists');
  for(const table of ['v2_member_adult_attestations','v2_native_member_profiles']){
   const r=await db.from(table).select('firebase_uid',{head:true,count:'exact'}).eq('firebase_uid',uid);check(!r.error&&r.count===0,'Fixture identity database collision');
  }
 }
 for(const [table,values] of [['native_creator_entries',entries],['native_music_releases',music],['v2_entrepreneur_services',services],['native_seller_stores',[store]]]){
  const r=await db.from(table).select('id',{head:true,count:'exact'}).in('id',values);check(!r.error&&r.count===0,'Fixture row collision');
 }
 check(await adminReq(rt,undefined,'GET')===null,'Fixture block collision');
 dbOwned=true;
 phase='create synthetic Firebase identities';
 for(const uid of [owner,viewer]){
  const pass=randomUUID()+randomUUID();accounts.push(uid);
  const a=await adminReq(base+'?key='+encodeURIComponent(FIREBASE_KEY),{localId:uid,email:email(uid),password:pass,emailVerified:true,disabled:false,displayName:'TRAYDAQ privacy synthetic fixture'});
  check(a.localId===uid,'Firebase fixture creation mismatch');
  const acct=await lookup(uid);check(acct?.email===email(uid)&&acct.disabled!==true,'Fixture account verification failed');
  await insert('v2_member_adult_attestations',{firebase_uid:uid});
  await insert('v2_native_member_profiles',{firebase_uid:uid,display_name:'TRAYDAQ synthetic privacy QA'});
  const response=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+encodeURIComponent(FIREBASE_KEY),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:email(uid),password:pass,returnSecureToken:true}),signal:AbortSignal.timeout(15000)});
  const body=await response.json();check(response.ok&&body.localId===uid&&typeof body.idToken==='string','Synthetic Firebase sign-in failed');
  tokens[uid]=body.idToken;
 }
 phase='private synthetic rows and media';
 await insert('native_seller_stores',{id:store,firebase_uid:owner,store_name:'TRAYDAQ synthetic private QA',studio_details:{storeType:'entrepreneur',publicStore:false},status:'active'});
 for(let k=0;k<3;k++)for(let a=0;a<2;a++){
  const id=entries[k*2+a],kind=['Product','Vacancy','Event'][k],audience=pair(a),path=owner+'/'+id+'/0.png';
  await put(pending,path,png,'image/png');
  await insert('native_creator_entries',{id,firebase_uid:owner,author_email:email(owner),author_name:'TRAYDAQ synthetic QA',kind,title:'Synthetic private test',caption:'Disposable fixture',status:'approved',audience,stage_paths:[path],public_urls:[],studio_details:{},...(kind==='Product'?{store_id:store,price:1,stock_quantity:1}:{})});
  planned.push({id,kind,asset:'0',audience});
 }
 for(let a=0;a<2;a++){
  const id=music[a],audience=pair(a),audio=owner+'/'+id+'/master.wav',cover=owner+'/'+id+'/cover.png';
  await put(musicBucket,audio,wav,'audio/wav');await put(musicBucket,cover,png,'image/png');
  await insert('native_music_releases',{id,firebase_uid:owner,artist_name:'Synthetic QA',title:'Synthetic private audio',status:'approved',audience,audio_path:audio,audio_mime:'audio/wav',audio_bytes:wav.length,cover_path:cover,rights_declared:true,allow_download:false,reuse_allowed:false,preview_enabled:false});
  planned.push({id,kind:'Music',asset:'music-audio',audience},{id,kind:'Music',asset:'music-cover',audience});
 }
 for(let a=0;a<2;a++){
  const id=services[a],audience=pair(a),path=owner+'/'+id+'/service.png';
  await put(pending,path,png,'image/png');
  await insert('v2_entrepreneur_services',{id,store_id:store,owner_uid:owner,title:'Synthetic private service',category:'Other',description:'Synthetic disposable fixture',image_asset_key:path,image_url:null,active:true,audience});
  planned.push({id,kind:'Service',asset:'service-photo',audience});
 }
 phase='anonymous denial';
 for(const action of ['restricted-listings','restricted-music-services'])check((await request(action,null,{uid:owner})).status===401,'Anonymous list not denied');
 for(const p of planned)check((await request('restricted-media',null,{id:p.id,asset:p.asset},true)).status===401,'Anonymous media not denied');
 console.log('PASS: anonymous denial');
 phase='owner read';await list(tokens[owner],ids.slice(0,10));await media(tokens[owner],ids.slice(0,10));console.log('PASS: owner list and media for all five kinds');
 phase='non-follower denial';await list(tokens[viewer],[]);await media(tokens[viewer],[]);console.log('PASS: non-follower denied');
 phase='follower and only-me isolation';
 await insert('v2_native_profile_follows',{follower_uid:viewer,followed_uid:owner});
 const allowed=ids.slice(0,10).filter((_,i)=>i%2===0);await list(tokens[viewer],allowed);await media(tokens[viewer],allowed);console.log('PASS: followers-only access, only-me denied');
 phase='blocked follower denial';await adminReq(rt,true,'PUT');await list(tokens[viewer],[]);await media(tokens[viewer],[]);console.log('PASS: blocked follower denied across all five kinds');
}catch(e){failure=phase+': '+(e.message||'fixture failure');}
finally{
 if(dbOwned){
  const tasks=[
   ()=>erase('v2_member_activity_notices',[['recipient_uid',owner],['actor_uid',viewer]]),
   ()=>erase('v2_native_profile_follows',[['follower_uid',viewer],['followed_uid',owner]]),
   // The department audit is intentionally immutable. Preserve the six explicitly synthetic review records.
   ()=>erase('native_creator_entries',[['id',entries],['firebase_uid',owner]]),
   ()=>erase('native_music_releases',[['id',music],['firebase_uid',owner]]),
   ()=>erase('v2_entrepreneur_services',[['id',services],['owner_uid',owner]]),
   ()=>erase('native_seller_stores',[['id',store],['firebase_uid',owner]]),
   ()=>erase('v2_native_member_profiles',[['firebase_uid',[owner,viewer]]]),
   ()=>erase('v2_member_adult_attestations',[['firebase_uid',[owner,viewer]]])
  ];
  for(const task of tasks){try{await task()}catch(e){clean=false;console.log('Cleanup check failed: '+e.message)}}
  try{await adminReq(rt,undefined,'DELETE');check(await adminReq(rt,undefined,'GET')===null)}catch{clean=false}
  for(const [bucket,path] of assets.reverse()){try{check(!(await db.storage.from(bucket).remove([path])).error);check(await absent(bucket,path))}catch{clean=false}}
 }
 for(const uid of accounts){try{const a=await lookup(uid);if(a){check(a.email===email(uid));await adminReq(base+':delete',{localId:uid})}check(!await lookup(uid))}catch{clean=false}}
}
console.log('Synthetic content, media, profiles and accounts cleanup verified: '+clean);
console.log('Immutable synthetic review audit intentionally retained.');
if(failure)console.log('FAIL: '+failure);
if(failure||!clean)process.exitCode=1;
