// Test harness only. No import from either production entry point.
import {openWallet,type Vault} from '../src/economy/core.ts';
import {uuid} from '../src/economy/grant.ts';
export async function deriveSandboxOwner(openid:string){
 if(!uuid.test(openid)&&!/^(?:[a-f0-9]{32}|[a-f0-9]{64})$/.test(openid))throw Error('Invalid identity');
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('sd.payment.owner.v1:'+openid))).slice(0,16);
 bytes[6]=64|(bytes[6]&15);bytes[8]=128|(bytes[8]&63);
 return Array.from(bytes,(b,i)=>([4,6,8,10].includes(i)?'-':'')+b.toString(16).padStart(2,'0')).join('');
}
export async function withOwnerSeed(store:Vault,identity:()=>Promise<string>){
 return openWallet({read:()=>store.read(),replace:(n,value)=>store.replace(n,value),
  ownerSeed:async()=>deriveSandboxOwner(await identity())});
}
