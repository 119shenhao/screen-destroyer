import {openWallet} from './core.ts';
import {trustedTime} from './time.ts';
import {nativeVault,previewVault} from './vault.ts';

async function start(){
  const host=window as Window & Parameters<typeof nativeVault>[0];
  const simulated=import.meta.env.DEV||import.meta.env.MODE==='developer-preview';
  if(!simulated&&!host.jsbridge_android&&!host.jsbridge_ios)return null;
  const wallet=await openWallet(simulated?await previewVault(indexedDB):nativeVault(host),simulated);
  const clock=trustedTime(wallet.snapshot().lastTime,wallet.checkpoint);
  const stop=clock.start(document);
  return {wallet,now:clock.now,stop,firstSync:document.hidden?Promise.resolve():clock.sync()};
}
// Ordinary play does not wait for the vault or time service.
export const economy=start().catch(()=>{
  console.warn('Protected wallet unavailable');
  return null;
});
