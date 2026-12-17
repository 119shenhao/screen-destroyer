import {isDeveloperBuild} from '../build-mode.ts';
import {profile} from '../profile.ts';
import {openWallet} from './core.ts';
import {trustedTime} from './time.ts';
type Bridge={
 testCommerce?:()=>boolean;
 supportOwner?:()=>Promise<string|null>;
 feedback?:(op:string,data:string)=>Promise<unknown>;
};
async function start(){
  const host=window as Window & {jsbridge_android?:Bridge,jsbridge_ios?:Bridge};
  const bridge=host.jsbridge_android??host.jsbridge_ios;
  const previewBuild=isDeveloperBuild();
  const testAdCooldown=previewBuild&&bridge?.testCommerce?.()===true;
  // Capabilities restrict external commerce, never select storage.
  const wallet=await openWallet(profile(undefined,bridge?.supportOwner),!bridge,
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
