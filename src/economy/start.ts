import {profile} from '../profile.ts';
import {bounded} from '../save.ts';
import {openWallet} from './core.ts';
import {trustedTime} from './time.ts';
import {nativeVault,previewVault} from './vault.ts';

async function start(){
  const host=window as Window & Parameters<typeof nativeVault>[0];
  const previewBuild=import.meta.env.DEV||import.meta.env.MODE==='developer-preview';
  const testAdCooldown=previewBuild&&(host.jsbridge_android??host.jsbridge_ios)?.testCommerce?.()===true;
  const web=!host.jsbridge_android&&!host.jsbridge_ios;
  const simulated=previewBuild&&!testAdCooldown;

  const bridge=(host.jsbridge_android??host.jsbridge_ios) as {feedback?:(op:string,data:string)=>Promise<unknown>}|undefined;
  const legacy=web||simulated?
    {read:async()=>bounded(previewVault(indexedDB).then(v=>v.read()))}:nativeVault(host);
  const wallet=await openWallet(profile(legacy),simulated,
    async(payload,signature)=>(await bridge?.feedback?.('verify',JSON.stringify({payload,signature})))===true,testAdCooldown);
  const clock=trustedTime(wallet.snapshot().lastTime,wallet.checkpoint);
  const stop=clock.start(document);
  return {wallet,now:clock.now,stop,firstSync:document.hidden?Promise.resolve():clock.sync()};
}
// Ordinary play does not wait for the vault or time service.
export const economy=start().catch(()=>{
  console.warn('Protected wallet unavailable');
  return null;
});
