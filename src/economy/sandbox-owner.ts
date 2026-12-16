// Test harness only. No import from either production entry point.
import {openWallet,type Vault} from './core.ts';
import {uuid} from './grant.ts';
export async function deriveSandboxOwner(openid:string){
 if(!uuid.test(openid)&&!/^(?:[a-f0-9]{32}|[a-f0-9]{64})$/.test(openid))throw Error('Invalid identity');
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('sd.payment.owner.v1:'+openid))).slice(0,16);
 bytes[6]=64|(bytes[6]&15);bytes[8]=128|(bytes[8]&63);
 return Array.from(bytes,(b,i)=>([4,6,8,10].includes(i)?'-':'')+b.toString(16).padStart(2,'0')).join('');
}
export async function sandboxWallet(store:Vault,identity:()=>Promise<string>){
 // Only seed an empty test vault. Existing owners, pending orders and legacy
 // saves are opened unchanged. CAS prevents a raced first write.
 const vault:Vault={read:()=>store.read(),async replace(revision,text){
  if(revision===0){
   const record=JSON.parse(text);
   if(record.orders?.length||record.owner)throw Error('Unexpected history');
   record.owner=await deriveSandboxOwner(await identity());
   text=JSON.stringify(record);
  }
  await store.replace(revision,text);
 }};
 if(await store.read()===null)await openWallet(vault);
 return openWallet(store);
}
