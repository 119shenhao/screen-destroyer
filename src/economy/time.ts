import {protect} from './core.ts';
const interval=600000, lifetime=2*interval;
async function request(){
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),8000);
  try {
    const response=await fetch('https://idcenter.nbn369.com/api/time',{
      method:'GET',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal
    });
    if(!response.ok)throw Error('Time unavailable');
    return (await response.text()).trim();
  } finally {clearTimeout(timer);}
}
export function trustedTime(floor:number, persist:(ms:number)=>Promise<unknown>,
  fetchTime=request, mono=()=>performance.now()) {
  let base:undefined|(()=>{ms:number,tick:number}), high=protect(floor);
  let inflight:Promise<void>|undefined, retry=0, delay=15000, due=0;
  function now(){
    if(!base)return null;
    const {ms,tick}=base(), elapsed=mono()-tick;
    if(!Number.isFinite(elapsed)||elapsed<0||elapsed>=lifetime){base=undefined;return null;}
    return ms+Math.floor(elapsed);
  }
  function sync(){
    if(inflight)return inflight;
    const start=mono();
    if(start<retry)return Promise.resolve();
    inflight=Promise.resolve().then(fetchTime).then(async raw=>{
      const tick=mono(),ms=Number(raw);
      if(!/^[1-9]\d{12}$/.test(raw)||ms<high()||tick<start||tick-start>8000)
        throw Error('Invalid time');
      const anchor=Math.max(ms,now()??0);
      await persist(anchor);
      high=protect(anchor);base=protect({ms:anchor,tick});
      retry=0;delay=15000;due=tick+interval;
    }).catch(()=>{
      retry=due=mono()+delay;delay=Math.min(interval,delay*2);
    }).finally(()=>{inflight=undefined;});
    return inflight;
  }
  function start(doc:Document){
    let timer:ReturnType<typeof setTimeout>, stopped=false;
    function schedule(){
      clearTimeout(timer);
      if(stopped||doc.hidden)return;
      timer=setTimeout(()=>{if(!doc.hidden)void sync().then(schedule);},Math.max(0,due-mono()));
    }
    function visibility(){
      clearTimeout(timer);
      if(doc.hidden)return;
      if(now()===null)void sync().then(schedule);
      else {if(due<=mono())due=mono()+Math.min(interval,lifetime-(mono()-base!().tick));schedule();}
    }
    doc.addEventListener('visibilitychange',visibility);visibility();
    return ()=>{stopped=true;clearTimeout(timer);doc.removeEventListener('visibilitychange',visibility);};
  }
  return {now,sync,start};
}
