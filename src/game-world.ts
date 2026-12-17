import {HoleGrowth,prepareBody} from './hole-growth.ts';
import type {Bug} from './bugs.ts';
import {HoleAssist} from './hole-assist.ts';
import {selectSpecies,roach,type Species,type BirthSource} from './creatures.ts';
import { gameClock } from './game-clock.ts';
import { Infestation, chooseBand, chooseSize } from './infestation.ts';
import { infestationConfig } from './infestation-config.ts';
import type { BroodChild } from './bug-brood.ts';
import type { ThroughCoverage } from './through-coverage.ts';

type Point = { x: number; y: number };
type Brood = { children: readonly BroodChild[]; palette: number; x:number; y:number; parentSize:number };
type Ports = {
  coverage: Pick<ThroughCoverage, 'fraction' | 'complete' | 'count' | 'outlet'>;
  width: number; height: number;
  population: {total: number; hidden: number};
  pendingBroodLanding?: boolean;
  open(x: number, y: number, radius: number): void;
  admit?(b:Bug,x:number,y:number,angle:number,heading?:number):void;
  burstBrood(children:readonly BroodChild[],palette:number,x:number,y:number,parentSize:number):number;
  emerge(x: number, y: number, angle: number, band: number, palette?: number, species?:Species,source?:BirthSource, heading?:number): void;
};
export const ScreenDestructionRules = {
  firstHole: (round: Infestation, holes: number, full: boolean) =>
    round.state === 'initial' && !holes && !full ? infestationConfig.first.holeRadius : 0,
  manual: (round: Infestation) => round.manualAllowed,
  complete: (round: Infestation) => round.state === 'complete',
  brood: true,
};
export type WorldEvent = {type: 'reset' | 'completed'; generation: number; kills: number};

export class GameWorld {
  readonly growth=new HoleGrowth();
  readonly assist=new HoleAssist();
  readonly round: Infestation;
  readonly clock: typeof gameClock;
  readonly rules: typeof ScreenDestructionRules;
  readonly random: () => number;
  generation = 1;
  kills = 0;
  broodEvents = 0;
  private first?: Point;
  private fatalities = 0;
  private broods: Brood[] = [];
  private completed = false;

  constructor(random = () => Math.random(), clock = gameClock, rules = ScreenDestructionRules) {
    this.random = random;
    this.clock = clock;
    this.assist.reset(clock.now()/1000);
    this.rules = rules;
    this.round = new Infestation(random);
  }

  guard<T extends unknown[]>(run: (...args: T) => void) {
    const generation = this.generation;
    return (...args: T) => { if (this.generation === generation) run(...args); };
  }

  death = (x: number, y: number) => {
    this.first ??= {x,y};
    this.fatalities++;
  };
  brood = (children: readonly BroodChild[], palette: number,x:number,y:number,parentSize:number) => {
    if (this.rules.brood) this.broods.push({children,palette,x,y,parentSize});
  };
  get manualAllowed() { return this.rules.manual(this.round); }

  reset(): WorldEvent {
    this.generation++;
    this.round.reset();
    this.growth.reset();
    this.assist.reset(this.clock.now()/1000);
    this.first = undefined;
    this.broods.length = this.fatalities = this.kills = this.broodEvents = 0;
    this.completed = false;
    return { type: 'reset', generation: this.generation, kills: 0 };
  }

  // Same-frame weapon geometry and landing events are final before settlement.
  settle(t: number, ports: Ports): WorldEvent | undefined {
    const {coverage, width, height, population} = ports;
    if (this.clock.paused || !width || !height || this.completed) return;
    const {round, random} = this;
    this.kills += this.fatalities;
    const radius = this.rules.firstHole(round, coverage.count, coverage.complete);
    if (this.first && radius) ports.open(this.first.x/width, this.first.y/height, radius);
    this.first = undefined;
    this.fatalities = 0;
    const fraction = coverage.fraction;
    round.sync(t, fraction, coverage.count, coverage.complete);
    // Automatic hole births stop in cleanup; death broods remain independent.
    // Settle offspring before checking for zero living bugs.
    let burstBorn=0;
    if(round.manualAllowed)for(const b of this.broods){
      const count=ports.burstBrood(b.children,b.palette,b.x,b.y,b.parentSize);
      if(count>0){this.broodEvents++;round.recordBrood(count);burstBorn+=count;}
    }
    this.broods.length = 0;
    const pendingLanding = round.state === 'cleanup' && ports.pendingBroodLanding ? 1 : 0;
    round.advance(t, population.total+burstBorn+pendingLanding, birth => {
      const desired=birth.band??(birth.kind==='first'||birth.kind==='rescue'?0:chooseBand(chooseSize(fraction,random),random));
      const selected=selectSpecies(birth.kind,fraction,random);
      for(let band=desired;band>=(birth.band??0);band--){
        for(const def of selected===roach?[roach]:[selected,roach]){
          const {bug,span}=prepareBody(band,def,birth.palette);
          const exit=coverage.outlet(t,band,random,def.width*def.flex,span);
          if(!exit)continue;
          const x=(exit.lipX??exit.x)*width/390,y=(exit.lipY??exit.y)*width/390;
          bug.birth=birth.kind;
          if(ports.admit)ports.admit(bug,x,y,exit.angle,exit.heading);
          else ports.emerge(x,y,exit.angle,band,birth.palette,def,birth.kind,exit.heading);
          return true;
        }
      }
      return false;
    }, population.total - population.hidden+burstBorn);
    if (this.rules.complete(round)) {
      this.completed = true;
      return {type:'completed',generation:this.generation,kills:this.kills};
    }
  }
}
