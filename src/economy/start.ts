import {openWallet} from './core.ts';
import {trustedTime} from './time.ts';
import {nativeVault,previewVault} from './vault.ts';

// Only an explicitly capable native development shell may opt a preview into real SDKs.
export function nativeCommerceAllowed(previewBuild:boolean,bridge:{testCommerce?:()=>boolean}|undefined){
  if(!bridge)return false;
  if(!previewBuild)return true;
  try{return bridge.testCommerce?.()===true;}catch{return false;}
}

async function start(){
  const host=window as Window & Parameters<typeof nativeVault>[0];
  const previewBuild=import.meta.env.DEV||import.meta.env.MODE==='developer-preview';
  const simulated=previewBuild&&!nativeCommerceAllowed(previewBuild,host.jsbridge_android??host.jsbridge_ios);
  if(!simulated&&!host.jsbridge_android&&!host.jsbridge_ios)return null;
  const bridge=(host.jsbridge_android??host.jsbridge_ios) as {feedback?:(op:string,data:string)=>Promise<unknown>}|undefined;
  const wallet=await openWallet(simulated?await previewVault(indexedDB):nativeVault(host),simulated,
    async(payload,signature)=>(await bridge?.feedback?.('verify',JSON.stringify({payload,signature})))===true);
  const clock=trustedTime(wallet.snapshot().lastTime,wallet.checkpoint);
  const stop=clock.start(document);
  return {wallet,now:clock.now,stop,firstSync:document.hidden?Promise.resolve():clock.sync()};
}
// Ordinary play does not wait for the vault or time service.
export const economy=start().catch(()=>{
  console.warn('Protected wallet unavailable');
  return null;
});
