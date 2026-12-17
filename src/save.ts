// Logical save = independent versioned records. All dependent asset changes share one record.
export type Row={token:string,value:string|null};
type Request={op:'get'}|{op:'set',token:string,value:string}|{op:'remove',token:string};
export type Store=(key:string,q:Request)=>Promise<Row>;
type Bridge={storageProtocol?:()=>number,kv?:(key:string,request:string)=>unknown};
export function checked(raw:unknown):Row{
 const row=raw as Row;
 if(!row||typeof row.token!=='string'||(row.value!==null&&(typeof row.value!=='string'||!row.token)))throw Error('Invalid storage reply');
 return row;
}
export function nativeStore(bridge:Bridge):Store{
 return async(key,q)=>{
  const reply=await bridge.kv?.(key,JSON.stringify(q));
  return checked(typeof reply==='string'?JSON.parse(reply):reply);
 };
}
const bytes=new TextEncoder();
type Block={token:string,secret:CryptoKey,iv:Uint8Array<ArrayBuffer>,data:ArrayBuffer};
async function seal(key:string,q:Exclude<Request,{op:'get'}>):Promise<Block>{
 const token=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
 const secret=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bytes.encode(key+':'+token)},secret,
  bytes.encode(JSON.stringify(q.op==='remove'?null:q.value)));
 return {token,secret,iv,data};
}
async function unseal(key:string,b:Block){
 const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:b.iv,additionalData:bytes.encode(key+':'+b.token)},b.secret,b.data);
 return checked({token:b.token,value:JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data))});
}
export async function browserStore(factory:IDBFactory):Promise<Store>{
 const db=await new Promise<IDBDatabase>((resolve,reject)=>{
  const r=factory.open('sd-release',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('records');
  r.onerror=r.onblocked=()=>reject(Error('Cannot open storage'));
  r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();resolve(r.result);};
 });
 return async(key,q)=>{
  const next=q.op==='get'?null:await seal(key,q);
  const [token,a,b]=await new Promise<[string|undefined,Block,Block]>((resolve,reject)=>{
   const tx=db.transaction('records',next?'readwrite':'readonly'),s=tx.objectStore('records');
   const marker=s.get('head:'+key),first=s.get('a:'+key),second=s.get('b:'+key);
   second.onsuccess=()=>{
    if(!next||q.op==='get')return;
    if((marker.result??'')!==q.token||(!q.token&&(first.result!==undefined||second.result!==undefined))){tx.abort();return;}
    try{s.put(next.token,'head:'+key);s.put(next,'a:'+key);s.put(next,'b:'+key);}catch{tx.abort();}
   };
   tx.onabort=()=>reject(Error('Transaction aborted'));
   tx.oncomplete=()=>resolve(next?[next.token,next,next]:[marker.result,first.result,second.result]);
  });
  if(token===undefined&&a===undefined&&b===undefined)return {token:'',value:null};
  for(const block of [a,b])if(token&&block?.token===token){
   try{return await unseal(key,block);}catch{/* only accept the same committed generation */}
  }
  throw Error('Save integrity failure');
 };
}
export function bounded<T>(operation:Promise<T>,ms=9000):Promise<T>{
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Storage timeout')),ms);
  operation.then(x=>{clearTimeout(timer);resolve(x);},e=>{clearTimeout(timer);reject(e);});
 });
}
let backend:Promise<Store>|undefined;
export const storage:Store=async(key,q)=>{
 const host=window as unknown as {jsbridge_android?:Bridge,jsbridge_ios?:Bridge};
 const bridge=host.jsbridge_android??host.jsbridge_ios;
 if(!bridge&&(navigator.userAgent.includes('SDNative/1')||location.protocol==='hungame:'||location.hostname==='appassets.androidplatform.net'))
  throw Error('Missing native bridge');
 if(bridge&&bridge.storageProtocol?.()!==1)throw Error('Update native storage bridge');
 if(!backend)backend=bridge?Promise.resolve(nativeStore(bridge)):browserStore(indexedDB);
 return bounded(backend.then(call=>call(key,q)));
};

type Document=Record<string,unknown>;
type Upgrade=(copy:Document)=>void;
// Append one transformation per released schema; never change the physical keys.
const upgrades:readonly Upgrade[]=[];
export function migrate(input:string,validate:(s:Document)=>void,steps:readonly Upgrade[]=upgrades){
 const s=JSON.parse(input);
 if(!s||typeof s!=='object'||Array.isArray(s))throw Error('Invalid save');
 const version=s.schemaVersion;
 if(!Number.isSafeInteger(version)||version<1||version>steps.length+1)throw Error('Unsupported schema');
 if(!Number.isSafeInteger(s.revision)||s.revision<1)throw Error('Invalid revision');
 for(let i=version;i<=steps.length;i++){
  steps[i-1](s);
  s.schemaVersion=i+1;
 }
 validate(s);
 return JSON.stringify(s);
}
export function record(store:Store,key:string,validate:(s:Document)=>void,steps:readonly Upgrade[]=upgrades){
 let tail=Promise.resolve(),current:Row|undefined;
 function serial<T>(work:()=>Promise<T>){
  const result=tail.then(work);
  tail=result.then(()=>{},()=>{});
  return result;
 }
 async function commit(token:string,value:string){
  current=undefined;
  const row=await store(key,{op:'set',token,value});
  if(!row.token||row.token===token||row.value!==value)throw Error('Unconfirmed commit');
  current=row;
 }
 async function read(){
  current=undefined;
  const row=await store(key,{op:'get'});
  if(row.value===null&&row.token)throw Error('Protected record removed');
  const raw=row.value;
  if(raw===null){current=row;return null;}
  const value=migrate(raw,validate,steps);
  if(JSON.parse(raw).schemaVersion!==steps.length+1){
   await commit(row.token,value);
   const check=await store(key,{op:'get'});
   if(check.value!==value||check.token!==currentToken()){current=undefined;throw Error('Migration verification failed');}
  }else current=row;
  return value;
 }
 function currentToken(){return current?.token;}
 return {
  read:()=>serial(read),
  replace:(revision:number,raw:string)=>serial(async()=>{
   if(!current||(current.value===null?0:JSON.parse(current.value).revision)!==revision)throw Error('Stale revision');
   const value=migrate(raw,validate,steps);
   if(JSON.parse(value).revision!==revision+1)throw Error('Invalid revision');
   await commit(current.token,value);
  })
 };
}
