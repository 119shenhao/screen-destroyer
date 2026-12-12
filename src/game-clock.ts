// Monotonic simulation clock: wall time spent in landscape is excluded.
export class GameClock {
 private pausedAt:number|undefined;
 private excluded=0;
 private reasons=new Set<string>();
 get paused(){return this.pausedAt!==undefined;}
 now(real=performance.now()){return (this.pausedAt??real)-this.excluded;}
 pause(real=performance.now(),reason='portrait'){this.reasons.add(reason);if(this.pausedAt===undefined)this.pausedAt=real;}
 resume(real=performance.now(),reason='portrait'){this.reasons.delete(reason);if(this.pausedAt!==undefined&&!this.reasons.size){this.excluded+=Math.max(0,real-this.pausedAt);this.pausedAt=undefined;}}
}
export const gameClock=new GameClock();
export function gameTime(){return gameClock.now()/1000;}
export function portraitBlocked(w:number,h:number){return w>h;}
export function tabletPortrait(w:number,h:number){return w>=600&&h>=w;}
