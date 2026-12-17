import { infestationConfig as config } from './infestation-config.ts';

const stages = [...config.stages].reverse();
const sizes = [...config.sizes].reverse();

type Stage = typeof config.stages[number];
type Range = readonly [number, number];
type Birth = { id:number; retry?:number; due: number; kind: 'first' | 'rescue' | 'ordinary' | 'wave'; band?: number; palette?: number };
export type InfestationState = 'initial' | 'infested' | 'cleanup' | 'complete';

export class Infestation {
  state: InfestationState = 'initial';
  private random: () => number;
  private serial=0;
  private queue: Birth[] = [];
  private stage?: Stage;
  private regularDue = Infinity;
  private waveDue = Infinity;
  private rate = 1;
  private needsFirst = true;
  private completionEligible = false;
  private lastRescue = Infinity;
  waveCount = 0;
  born = 0;
  broodBorn = 0;

  constructor(random = Math.random) {
    this.random = random;
  }

  get pending() { return this.queue.length; }
  get broodPending() { return 0; }
  get manualAllowed() { return this.state !== 'complete'; }
  get active() { return this.state === 'infested'; }

  reset() {
    this.state = 'initial';
    this.queue = [];
    this.stage = undefined;
    this.regularDue = this.waveDue = this.lastRescue = Infinity;
    this.rate = 1;
    this.needsFirst = true;
    this.completionEligible = false;
    this.waveCount = this.born = this.broodBorn = 0;
  }

  private sample([min, max]: Range) { return min + (max - min) * this.random(); }
  private count([min, max]: Range) { return min + Math.floor((max - min + 1) * this.random()); }

  private reserve(due: number, kind: Birth['kind'], count: number, duration = 0) {
    for (let i = 0; i < count; i++) {
      this.queue.push({ id:++this.serial,due: due + duration * i / Math.max(1, count - 1), kind });
    }
  }

  // Surface offspring are already registered by GameWorld, not queued here.
  recordBrood(count:number) { this.born+=count;this.broodBorn+=count; }

  sync(now: number, progress: number, holes: number, fullyBreached: boolean) {
    if (this.state === 'complete') return;
    this.completionEligible = fullyBreached || progress >= config.cleanupFrom;
    if (this.state === 'cleanup') return;
    if (this.completionEligible) {
      this.state = 'cleanup';
      this.queue = [];
      this.regularDue = this.waveDue = this.lastRescue = Infinity;
      return;
    }
    if (holes === 0) return;
    if (this.needsFirst) {
      this.needsFirst = false;
      this.state = 'infested';
      this.reserve(now + this.sample(config.first.delay), 'first', this.count(config.first.count));
    }
    const stage = stages.find(entry => progress >= entry.from)!;
    const rate = Math.min(config.holeRate.max, 1 + config.holeRate.perExtraHole * (holes - 1));
    if (this.stage !== stage || rate > this.rate) {
      const old = this.stage;
      const changed = old !== stage;
      this.rate = Math.max(this.rate, rate);
      const due = now + this.sample(stage.interval) / this.rate;
      // Shorten long timers immediately when the screen opens up. Preserve a
      // timer already due sooner and leave an in-flight wave's reservations alone.
      this.regularDue = Math.min(this.regularDue, due);
      if (changed && 'wave' in stage) {
        this.waveDue = Math.min(this.waveDue, now + this.sample(stage.wave.interval));
      } else if (!('wave' in stage)) {
        this.waveDue = Infinity;
      }
      this.stage = stage;
    }
  }

  advance(now: number, living: number, spawn: (birth: Birth) => boolean, exposed = living) {
    if (this.state === 'cleanup' && this.completionEligible && living === 0) this.state = 'complete';
    if (!this.active || !this.stage) return;
    const stage = this.stage;

    // A hidden tab uses a paused game clock. A long rendering stall can at
    // most release the existing reservations, never accrue historical rounds.
    if (now >= this.regularDue) {
      this.regularDue = now + this.sample(stage.interval) / this.rate;
      const slots = stage.waterline - living - this.pending;
      if (slots > 0 && !this.queue.some(b => b.kind === 'first')) {
        this.reserve(now, 'ordinary', Math.min(slots, this.count(stage.count)));
      }
    }
    if ('wave' in stage && now >= this.waveDue && !this.queue.some(b => b.kind === 'wave')) {
      const duration = this.sample(config.waveDuration);
      this.waveDue = now + this.sample(stage.wave.interval);
      this.reserve(now, 'wave', this.count(stage.wave.count), duration);
      this.waveCount++;
    }
    if (exposed === 0) {
      if (this.lastRescue === Infinity) this.lastRescue = now + this.sample(config.rescue.delay);
      if (!this.queue.some(b => b.due <= now + config.rescue.delay[1])) {
        this.reserve(Math.max(now, this.lastRescue), 'rescue', this.count(config.rescue.count));
      }
    } else {
      this.lastRescue = Infinity;
    }

    const waiting: Birth[] = [];
    for (const birth of this.queue) {
      if (birth.due>now || (birth.retry??0)>now) waiting.push(birth);
      else if(!spawn(birth)){
        // Re-query geometry after contention. First/rescue retain priority.
        if(now-birth.due<3||birth.kind==='first'||birth.kind==='rescue'){
          birth.retry=now+.1;
          waiting.push(birth);
        }
      }
      else {
        this.born++;
      }
    }
    this.queue = waiting;
  }
}

export function chooseSize(progress: number, random: () => number) {
  const { weights } = sizes.find(entry => progress >= entry.from)!;
  const weight = random();
  return weight < weights[0] ? 0 : weight < weights[0] + weights[1] ? 1 : 2;
}

export function chooseBand(size: number, random: () => number) {
  const bands: readonly number[] = config.sizeBands[size];
  return bands[Math.floor(random() * bands.length)];
}
