// Retire the failed RAF token before trying to wake the game. Persistent
// failures stop after two retries. NEW remains usable and never runs silently.
export class FrameGuard{
 failures=0;
 last='';
 private consecutive=0;
 reset(){this.consecutive=0;}
 run(step:()=>void,recover:(retry:boolean,error:unknown)=>void){
  try{step();this.reset();}
  catch(error){
   this.failures++;
   this.last=String(error).slice(0,160);
   recover(++this.consecutive<=2,error);
  }
 }
}
