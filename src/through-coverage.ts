import clipping from './clip.ts';
import type { MultiPolygon, Pair, Polygon, Ring } from 'polygon-clipping';
import { LAYER } from './material-layers.ts';
import { patch, MATERIAL_TILE, MaterialField, type MaterialPatch } from './material-surface.ts';
import { infestationConfig as config } from './infestation-config.ts';

const TILE = MATERIAL_TILE;
const W = 390;
type Tile = { covered: MultiPolygon; solidArea: number; complete: boolean; patches: Set<MaterialPatch> };
// x/y are probes just inside the hole. The visible plane stays on the
// actual edge and always faces the void, including the final board islands.
export type Outlet = { x: number; y: number; angle: number; length: number;
  lipX?: number; lipY?: number; heading?: number };
type Seam = { from: number; to: number; component: number };
type CachedOutlet = Outlet & { until: number };
const geometry = new WeakMap<MaterialPatch, Polygon>();
const key = (x: number, y: number) => x + ':' + y;
const rectangle = (x: number, y: number, X: number, Y: number): Polygon =>
  [[[x, y], [X, y], [X, Y], [x, Y], [x, y]]];
const distance = (a: Pair, b: Pair) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function area(ring: Ring) {
  const [x, y] = ring[0];
  let sum = 0;
  for (let i = 1; i < ring.length - 1; i++) {
    sum += (ring[i][0] - x) * (ring[i + 1][1] - y) - (ring[i][1] - y) * (ring[i + 1][0] - x);
  }
  return Math.abs(sum) / 2;
}

function polygon(patch: MaterialPatch): Polygon {
  let p = geometry.get(patch);
  if (!p) {
    p = [[...patch.points, patch.points[0]]];
    geometry.set(patch, p);
  }
  return p;
}

// The shared material polygons are the authority. Clip their union against
// each dirty screen tile. A tile is finished only when its polygon difference
// is empty; a fractional sliver can never round up to a completed tile.
// Interior probes survive monotone widening. Locate them only in their
// own clipped tile, including holes in the polygon around intact islands.
function includesPoint(poly:Polygon,x:number,y:number){
  let inside=false;
  for(const ring of poly)for(let i=1;i<ring.length;i++){
    const [a,b]=ring[i-1],[c,d]=ring[i];
    if((b>y)!==(d>y)&&x<a+(y-b)*(c-a)/(d-b))inside=!inside;
  }
  return inside;
}
export type Mouth={id:number,edges:Outlet[],level:number,best?:Outlet};
type Segment={a:Pair,b:Pair};
function nearSegment({a,b}:Segment,x:number,y:number,r:number){
  const dx=b[0]-a[0],dy=b[1]-a[1];
  const k=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)));
  return (x-a[0]-dx*k)**2+(y-a[1]-dy*k)**2<r*r-1e-7;
}
export class ThroughCoverage {
  created=0;
  private boundaries=new Map<string,Segment[]>();
  private cuts=0;
  private extents=new WeakMap<Outlet,Segment>();
  private regions=new Map<string,{rings:Polygon,mouth:Mouth}[]>();
  mouthAt(x:number,y:number){
    return this.regions.get(key(Math.floor(x/TILE),Math.floor(y/TILE)))?.find(p=>includesPoint(p.rings,x,y))?.mouth;
  }
  mouths:Mouth[]=[];
  solidAt(x:number,y:number){
    return x>=0&&x<=W&&y>=0&&y<=this.height&&this.field.at(x,y)<LAYER.VOID;
  }
  private field: MaterialField;
  private tiles = new Map<string, Tile>();
  private outlets: Outlet[] = [];
  private lastEdges: Outlet[] = [];
  private apertures = new Map<Outlet, number>();
  private recent: CachedOutlet[] = [];
  private outletWeights: number[] = [];
  private height = 0;
  private columns = Math.ceil(W / TILE);
  private rows = 0;
  private solidArea = 0;
  private fullTiles = 0;
  private holes = 0;
  revision = 0;

  constructor(field: MaterialField) {
    this.field = field;
  }

  get complete() { return this.rows > 0 && this.fullTiles === this.columns * this.rows; }
  get fraction() {
    if (this.complete) return 1;
    return this.tiles.size ? Math.max(0, Math.min(1 - Number.EPSILON, 1 - this.solidArea / (W * this.height))) : 0;
  }
  get count() { return this.holes; }

  sync(height: number) {
    const changed = height !== this.height;
    const dirty = this.field.throughDirty;
    if (!changed && !dirty.size) return;
    if (changed) {
      this.height = height;
      this.rows = Math.ceil(height / TILE);
      this.solidArea = W * height;
      this.fullTiles = 0;
      this.tiles.clear();
      this.recent = [];
    }
    const keys = changed ? this.field.keys() : dirty;
    let rebuilt = changed;
    for (const id of keys) {
      const [col, row] = id.split(':').map(Number);
      if (col < 0 || row < 0 || col >= this.columns || row >= this.rows) continue;
      const patches = [...this.field.inTile(id)].filter(p => this.field.sheets.through(p));
      const old = this.tiles.get(id);
      if (!patches.length && !old) continue;
      if (old && patches.length === old.patches.size && patches.every(p => old.patches.has(p))) continue;
      const x = col * TILE, y = row * TILE, X = Math.min(W, x + TILE), Y = Math.min(height, y + TILE);
      const whole = (X - x) * (Y - y);
      if (old?.complete) this.fullTiles--;
      const bounds = rectangle(x, y, X, Y);
      const grows = old && [...old.patches].every(p => patches.includes(p));
      const parts = (grows ? patches.filter(p => !old.patches.has(p)) : patches)
        .map(p => clipping.intersection(bounds, polygon(p))).filter(p => p.length);
      if (grows) parts.unshift(old.covered);
      const covered = parts.length ? clipping.union(parts[0], ...parts.slice(1)) : [];
      if (covered.length) {
        const remaining = clipping.difference(bounds, covered);
        const solidArea = remaining.reduce((sum, [outer, ...holes]) =>
          sum + area(outer) - holes.reduce((a, ring) => a + area(ring), 0), 0);
        if (!remaining.length) this.fullTiles++;
        this.solidArea += solidArea - (old?.solidArea ?? whole);
        this.tiles.set(id, { covered, solidArea, complete: !remaining.length, patches: new Set(patches) });
      } else {
        this.solidArea += whole - (old?.solidArea ?? whole);
        this.tiles.delete(id);
      }
      rebuilt = true;
    }
    dirty.clear();
    if (rebuilt) {
      this.rebuildOutlets(changed);
      this.revision++;
    }
  }

  private inside(x: number, y: number) { return x > 0 && x < W && y > 0 && y < this.height; }
  private isVoid(x: number, y: number) { return this.inside(x, y) && this.field.at(x, y) === LAYER.VOID; }

  private rebuildOutlets(resized:boolean) {
    const previous=this.mouths;
    this.mouths=[];this.regions.clear();
    const probes=new Map<string,Mouth[]>();
    for(const m of previous){
      const p=m.edges[0];if(!p)continue;
      const id=key(Math.floor(p.x/TILE),Math.floor(p.y/TILE));
      const list=probes.get(id)??[];list.push(m);probes.set(id,list);
    }
    const owners:{tile:string,rings:Polygon}[]=[];
    const parts:{edges:Outlet[],ids:number[]}[]=[];
    this.lastEdges = this.complete ? this.outlets : [];
    this.apertures.clear();
    this.boundaries.clear();
    this.outlets = [];
    this.outletWeights = [];
    this.holes = 0;
    if (this.complete || !this.tiles.size) return;
    const parents: number[] = [];
    const root = (id: number) => {
      while (parents[id] !== id) {
        parents[id] = parents[parents[id]];
        id = parents[id];
      }
      return id;
    };
    const seams = new Map<string, Seam[]>();
    const join = (id: string, component: number, from: number, to: number) => {
      const neighbors = seams.get(id) ?? [];
      for (const neighbor of neighbors) {
        if (to > neighbor.from && from < neighbor.to) parents[root(component)] = root(neighbor.component);
      }
      neighbors.push({ from, to, component });
      seams.set(id, neighbors);
    };
    for (const [id, tile] of this.tiles) {
      const [col, row] = id.split(':').map(Number);
      const left = col * TILE, top = row * TILE, right = left + TILE, bottom = top + TILE;
      for (const rings of tile.covered) {
        const component = parents.length;
        parents.push(component);
        const ids=(probes.get(id)??[]).filter(m=>includesPoint(rings,m.edges[0].x,m.edges[0].y)).map(m=>m.id);
        const start=this.outlets.length;
        for (const ring of rings) for (let i = 1; i < ring.length; i++) {
          const a = ring[i - 1], b = ring[i];
          if (a[0] === b[0] && (a[0] === left || a[0] === right)) {
            join('x:' + key(a[0], row), component, Math.min(a[1], b[1]), Math.max(a[1], b[1]));
          } else if (a[1] === b[1] && (a[1] === top || a[1] === bottom)) {
            join('y:' + key(col, a[1]), component, Math.min(a[0], b[0]), Math.max(a[0], b[0]));
          }
          this.addOutlet(a, b);
        }
        owners.push({tile:id,rings});
        parts.push({edges:this.outlets.slice(start),ids});
      }
    }
    const groups=new Map<number,typeof parts[number]>();
    parts.forEach((part,i)=>{
      const k=root(i),group=groups.get(k)??{edges:[],ids:[]};
      group.edges.push(...part.edges);group.ids.push(...part.ids);groups.set(k,group);
    });
    this.holes=groups.size;
    const used=new Set(parts.flatMap(p=>p.ids));
    const spare=resized?previous.filter(m=>!used.has(m.id)):[];
    const byRoot=new Map<number,Mouth>();
    for(const [k,{edges,ids}] of groups){
      const id=ids.length?Math.min(...ids):spare.pop()?.id??++this.created;
      const m:Mouth={id,edges,level:0};
      for(const p of edges){
        for(let i=config.minimumWidths.length-1;i>=m.level;i--){
          if(this.admits(p,config.minimumWidths[i])){m.level=i+1;m.best=p;break;}
        }
        if(m.level===config.minimumWidths.length)break;
      }
      this.mouths.push(m);byRoot.set(k,m);
    }
    owners.forEach(({tile,rings},i)=>{
      const list=this.regions.get(tile)??[];
      list.push({rings,mouth:byRoot.get(root(i))!});this.regions.set(tile,list);
    });
    // Split straight sides and jagged cuts can lose the midpoint that
    // proved clearance before. Re-project interior centers onto the new
    // physical boundary and verify the entire disk again.
    const oldById=new Map(previous.map(m=>[m.id,m]));
    for(const m of this.mouths){
      if(m.level===config.minimumWidths.length||!m.edges.length)continue;
      const old=oldById.get(m.id);
      if(old?.best&&old.level>m.level){
        const r=config.minimumWidths[old.level-1]/2,p=old.best;
        this.checkCenter(m,p.lipX!+Math.cos(p.angle)*r,p.lipY!+Math.sin(p.angle)*r);
      }
      let l=W,r=0,t=this.height,b=0;
      for(const p of m.edges){
        const edge=this.extents.get(p);if(!edge)continue;
        for(const [x,y] of [edge.a,edge.b]){
          l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
        }
      }
      this.checkCenter(m,(l+r)/2,(t+b)/2);
    }
    let length = 0;
    this.outletWeights = this.outlets.map(outlet => length += outlet.length);
  }

  private checkCenter(m:Mouth,x:number,y:number){
    if(this.mouthAt(x,y)!==m)return;
    let radius=Infinity,X=0,Y=0;
    for(const edge of m.edges){
      const segment=this.extents.get(edge);if(!segment)continue;
      const {a,b}=segment,dx=b[0]-a[0],dy=b[1]-a[1];
      const k=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)));
      const u=a[0]+k*dx,v=a[1]+k*dy,d=Math.hypot(x-u,y-v);
      if(d<radius){radius=d;X=u;Y=v;}
    }
    if(!Number.isFinite(radius)||radius<1)return;
    const p={x:X+(x-X)*.35/radius,y:Y+(y-Y)*.35/radius,lipX:X,lipY:Y,
      angle:Math.atan2(y-Y,x-X),length:1};
    for(let i=config.minimumWidths.length-1;i>=m.level;i--){
      if(this.admits(p,config.minimumWidths[i])){
        m.level=i+1;m.best=p;m.edges.push(p);this.outlets.push(p);break;
      }
    }
  }

  private addOutlet(a: Pair, b: Pair) {
    const length = distance(a, b);
    if (!length) return;
    const dx = (b[0] - a[0]) / length, dy = (b[1] - a[1]) / length;
    // Clipping output has the open region on the left of every directed
    // edge, including rings around intact islands. Ignore artificial seams
    // and the outside edge by checking BOTH sides in the material field.
    let indexed=false;
    const pieces = Math.ceil(length / config.outlet.segmentLength);
    for (let i = 0; i < pieces; i++) {
      const u = (i + .5) / pieces;
      const x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u;
      for (let probe = Math.min(.35, length / 4); probe > 1e-8; probe /= 4) {
        const hx = x - dy * probe, hy = y + dx * probe;
        const sx = x + dy * probe, sy = y - dx * probe;
        if (this.isVoid(hx, hy) && this.inside(sx, sy) && !this.isVoid(sx, sy)) {
          if(!indexed){
            const id=key(Math.floor(hx/TILE),Math.floor(hy/TILE));
            const list=this.boundaries.get(id)??[];
            list.push({a,b});this.boundaries.set(id,list);indexed=true;
          }
          const p={ x: hx, y: hy, lipX:x, lipY:y, angle: Math.atan2(dx, -dy), length: length / pieces };
          this.extents.set(p,{a,b});this.outlets.push(p);
          break;
        }
      }
    }
  }

  // A disk tangent to the lip must clear every real boundary, including
  // interior islands. The probe fixes which side of the line is open.
  admits(p:Outlet,width:number){
    const r=width/2,x=(p.lipX??p.x)+Math.cos(p.angle)*r,y=(p.lipY??p.y)+Math.sin(p.angle)*r;
    if(x<r-1e-8||x>W-r+1e-8||y<r-1e-8||y>this.height-r+1e-8)return false;
    for(let i=Math.floor((x-r-1)/TILE);i<=Math.floor((x+r+1)/TILE);i++)
      for(let j=Math.floor((y-r-1)/TILE);j<=Math.floor((y+r+1)/TILE);j++)
        for(const s of this.boundaries.get(key(i,j))??[])if(nearSegment(s,x,y,r))return false;
    return true;
  }

  // Keep the original flexible-body test for existing insects seeking refuge.
  private fits(p: Outlet, width: number) {
    if (this.fraction >= config.nestFrom) return true;
    let aperture = this.apertures.get(p);
    if (aperture === undefined) {
      const nx = Math.cos(p.angle), ny = Math.sin(p.angle);
      aperture = 0;
      for (let d = 1; d <= config.minimumWidths[4] * 2; d++) {
        const x = p.x + nx*d, y = p.y + ny*d;
        if (!this.isVoid(x,y)) break;
        const r = d * config.escape.clearance;
        if (this.isVoid(x-ny*r,y+nx*r) && this.isVoid(x+ny*r,y-nx*r)
          && this.isVoid(x+nx*d,y+ny*d)) aperture = d*2;
        if (aperture >= config.minimumWidths[4]*1.5) break;
      }
      this.apertures.set(p, aperture);
    }
    return aperture >= width;
  }

  refuge(x: number, y: number, width: number, occupied: Outlet[], random: () => number,
    returning = false, original?: Outlet, approach = 0) {
    const c = config.escape, nest = this.fraction >= config.nestFrom;
    let chosen: Outlet | undefined, total = 0;
    // A single visit per candidate. Keep contention checks local even
    // when many insects choose a refuge during the same explosion.
    const cell = config.outlet.minRepeatDistance;
    const occupiedCells = new Set<number>();
    const stride = Math.ceil(W/cell)+2;
    for (const q of occupied) {
      const id = Math.floor(q.x/cell)+stride*Math.floor(q.y/cell);
      for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) occupiedCells.add(id+i+j*stride);
    }
    for (const p of this.outlets) {
      const d = Math.hypot(x-p.x,y-p.y);
      if (!returning && !nest && d > c.radius) continue;
      if (approach) {
        const angle = p.angle;
        if (!this.inside(p.x+Math.cos(angle)*approach,p.y+Math.sin(angle)*approach)) continue;
      }
      if (!this.fits(p,width)) continue;
      if (original && Math.hypot(original.x-p.x,original.y-p.y)<1) { chosen=p; break; }
      const crowded = occupiedCells.has(Math.floor(p.x/cell)+stride*Math.floor(p.y/cell));
      const weight = p.length * (crowded ? c.crowdPenalty : 1) /
        (returning ? 1 : (d+c.distanceBias)**2);
      total += weight;
      if (random()*total < weight) chosen = p;
    }
    if (chosen) return this.fitOutlet(chosen,nest,0,()=>.5);
  }

  validRefuge(target: Outlet, width: number) {
    return this.outlets.some(p => Math.hypot(target.x-p.x,target.y-p.y)<1 &&
      Math.cos(target.angle-p.angle)>.9999 && this.fits(p,width));
  }

  lastRefuge(random: () => number) {
    return this.lastEdges[Math.floor(random()*this.lastEdges.length)];
  }

  outlet(now: number, desiredSize: number, random: () => number, crossSection?:number, exactWidth?:number) {
    if (!this.outlets.length || this.complete) return;
    this.recent = this.recent.filter(p => p.until > now);
    const nest = this.fraction >= config.nestFrom;
    let fallback: ReturnType<ThroughCoverage['fitOutlet']> | undefined;
    // Cumulative boundary lengths let even a large swarm sample from a
    // fragmented screen without visiting every outlet for every insect.
    for (let attempt = 0; attempt < config.outlet.samples; attempt++) {
      const pick = this.outletWeights[this.outletWeights.length - 1] * random();
      let lo = 0, hi = this.outlets.length - 1;
      while (lo < hi) {
        const middle = (lo + hi) >>> 1;
        if (pick < this.outletWeights[middle]) hi = middle;
        else lo = middle + 1;
      }
      const p = this.outlets[lo];
      let allowed=desiredSize;
      if(!nest&&crossSection!==undefined){
        while(allowed>=0&&!this.admits(p,Math.max(config.minimumWidths[allowed],
          exactWidth??config.minimumWidths[allowed]*crossSection)))allowed--;
        if(exactWidth!==undefined&&allowed!==desiredSize)continue;
        if(allowed<0)continue;
      }
      const fit = this.fitOutlet(p, nest, allowed, random);
      if (!fallback || fit.size > fallback.size) fallback = fit;
      const repeated = this.recent.some(q => Math.hypot(p.x - q.x, p.y - q.y) < config.outlet.minRepeatDistance);
      if (fit.size === desiredSize && (!repeated || random() < config.outlet.recentPenalty)) {
        fallback = fit;
        break;
      }
    }
    if(exactWidth!==undefined&&!nest&&(!fallback||fallback.size<desiredSize)){
      const width=Math.max(config.minimumWidths[desiredSize],exactWidth);
      const m=this.mouths.find(m=>m.level>desiredSize&&m.best&&this.admits(m.best,width));
      if(m?.best)fallback=this.fitOutlet(m.best,false,desiredSize,random);
    }
    if (fallback) {
      this.recent.push({ ...fallback, until: now + config.outlet.recentSeconds });
      return fallback;
    }
  }

  // Trial cuts use only adjacent material tiles. Reject a merge or an
  // accidental two-level jump BEFORE any irreversible material write.
  widen(x:number,y:number,points:Pair[],target:number,final:boolean){
    const trial=new MaterialField(),preview=new ThroughCoverage(trial);
    const patches=new Set<MaterialPatch>();
    const col=Math.floor(x/TILE),row=Math.floor(y/TILE);
    for(let i=col-1;i<=col+1;i++)for(let j=row-1;j<=row+1;j++)
      for(const p of this.field.inTile(key(i,j)))if(this.field.sheets.through(p))patches.add(p);
    let n=0;
    for(const p of patches)trial.commit('local'+n++,[p]);
    preview.sync(this.height);
    const before=preview.count,initial=preview.fraction;
    const cut=patch(String(this.cuts),LAYER.VOID,points);
    trial.commit('growth',[cut]);preview.sync(this.height);
    if(preview.count!==before)return false;
    const affected=preview.mouthAt(x,y);
    if(!affected||affected.level!==(final?target:target-1))return false;
    if(preview.fraction<=initial)return false;
    this.cuts++;
    const rim=config.growth.rim;
    const board=patch('rim'+cut.id,LAYER.BOARD,points.map(([u,v])=>[x+(u-x)*rim,y+(v-y)*rim]));
    this.field.commit('growth',[board,cut]);this.sync(this.height);
    return true;
  }

  private fitOutlet(p: Outlet, nest: boolean, desiredSize: number, random: () => number) {
    let size = desiredSize;
    if (!nest) {
      while(size>0&&!this.admits(p,config.minimumWidths[size]))size--;
    }
    const angle = p.angle + (random() - .5) * config.outlet.aimSpread;
    // Near the physical screen edge, run tangentially/inward instead of
    // sending a new insect out of reach. The mouth itself stays in the hole.
    const X = Math.min(W - 1, Math.max(1, p.x + Math.cos(angle) * config.outlet.aimDistance));
    const Y = Math.min(this.height - 1, Math.max(1, p.y + Math.sin(angle) * config.outlet.aimDistance));
    return { ...p, heading: Math.atan2(Y - p.y, X - p.x), size };
  }
}
