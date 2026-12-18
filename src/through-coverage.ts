import clipping from './clip.ts';
import type { MultiPolygon, Pair, Polygon, Ring } from 'polygon-clipping';
import { LAYER } from './material-layers.ts';
import { patch, MATERIAL_TILE, MaterialField, type MaterialPatch } from './material-surface.ts';
import { infestationConfig as config } from './infestation-config.ts';

const TILE = MATERIAL_TILE;
const W = 390;
type Tile = { covered: MultiPolygon; solidArea: number; complete: boolean; patches: Set<MaterialPatch>; remaining?: MultiPolygon };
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
// Point queries use the final union, including interior islands. Buckets
// contain only edges that can cross a horizontal ray on this scanline.
// A speculative tile is a new object, so rejected previews cannot leak.
const scanlines=new WeakMap<Tile,Segment[][]>();
function voidAt(tile:Tile,x:number,y:number){
  if(tile.complete)return true;
  let rows=scanlines.get(tile);
  if(!rows){
    rows=[];
    for(const poly of tile.covered)for(const ring of poly)for(let i=1;i<ring.length;i++){
      const a=ring[i-1],b=ring[i];
      if(a[1]===b[1])continue;
      const edge={a,b};
      for(let j=Math.floor(Math.min(a[1],b[1])/2);j<=Math.floor(Math.max(a[1],b[1])/2);j++)
        (rows[j%TILE]??=[]).push(edge);
    }
    scanlines.set(tile,rows);
  }
  let inside=false;
  for(const {a,b} of rows[Math.floor(y/2)%TILE]??[]){
    if((a[1]>y)!==(b[1]>y)&&x<a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]))inside=!inside;
  }
  return inside;
}
type Part={
  rings:Polygon; edges:Outlet[]; segments:Segment[];
  seams:{key:string;from:number;to:number}[];
};
type Region={part:Part;mouth:Mouth;rings:Polygon};
function sameShape(a:Polygon,b:Polygon){
  return a===b||a.length===b.length&&a.every((ring,r)=>ring.length===b[r].length&&
    ring.every(([x,y],i)=>x===b[r][i][0]&&y===b[r][i][1]));
}
type Box=[number,number,number,number];
const boxes=new WeakMap<Polygon,Box>();
function box(poly:Polygon){
  let result=boxes.get(poly);
  if(!result){
    let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
    for(const [x,y] of poly[0]){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
    result=[l,t,r,b];boxes.set(poly,result);
  }
  return result;
}
const overlaps=([x,y,X,Y]:Box,[l,t,r,b]:Box)=>l<=X&&x<=r&&t<=Y&&y<=b;
const areaOf=([outer,...holes]:Polygon)=>area(outer)-holes.reduce((a,ring)=>a+area(ring),0);
// A minus the union of cuts equals successive differences. Keep the
// original order, including sub-grid slivers. Bound the simultaneous sweep
// of neighboring fragments before attempting any integer recovery.
export function subtractCuts(before:MultiPolygon,cuts:readonly Polygon[]){
  // Preserve the usual single operation unless a component is narrower
  // than the 1e-8 recovery grid. Never discard such a component.
  if(cuts.length<=8||!cuts.some(p=>{
    const [x,y,X,Y]=box(p);
    return X-x<1e-8||Y-y<1e-8;
  }))return cuts.length?clipping.difference(before,...cuts):before;
  let remaining=before;
  for(let i=0;i<cuts.length&&remaining.length;i+=8){
    remaining=clipping.difference(remaining,...cuts.slice(i,i+8));
  }
  return remaining;
}
const BIN=12;
const bin=(x:number,y:number)=>x+y*64;

function nearSegment({a,b}:Segment,x:number,y:number,r:number){
  const dx=b[0]-a[0],dy=b[1]-a[1];
  const k=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)));
  return (x-a[0]-dx*k)**2+(y-a[1]-dy*k)**2<r*r-1e-7;
}
export class ThroughCoverage {
  created=0;
  private boundaries=new Map<number,Segment[]>();
  private localOutlets=new Map<string,Outlet[]>();
  private changedTiles=new Set<string>();
  private changedBounds:Box[]=[];
  rebuiltMouths=0;
  private cuts=0;
  private extents=new WeakMap<Outlet,Segment>();
  private regions=new Map<string,Region[]>();
  mouthAt(x:number,y:number){
    return this.regions.get(key(Math.floor(x/TILE),Math.floor(y/TILE)))?.find(p=>includesPoint(p.rings,x,y))?.mouth;
  }
  mouths:Mouth[]=[];
  solidAt(x:number,y:number){
    return x>=0&&x<=W&&y>=0&&y<=this.height&&this.field.at(x,y)<LAYER.VOID;
  }
  private field: MaterialField;
  private tiles = new Map<string, Tile>();
  private grid:(Tile|undefined)[]=[];
  private outlets: Outlet[] = [];
  private lastEdges: Outlet[] = [];
  // Each cache belongs to a small area of lip positions. Invalidate every
  // area whose furthest possible clearance probe could reach a changed cut.
  private apertures=new Map<number,WeakMap<Outlet,number>>();
  private invalidateApertures(resized:boolean){
    if(resized||!this.tiles.size||this.complete){this.apertures.clear();return;}
    if(!this.apertures.size)return;
    const reach=config.minimumWidths[4]*4+1;
    for(const [x,y,X,Y] of this.changedBounds){
      for(let i=Math.floor((x-reach)/32);i<=Math.floor((X+reach)/32);i++)
        for(let j=Math.floor((y-reach)/32);j<=Math.floor((Y+reach)/32);j++)
          this.apertures.delete(bin(i,j));
      if(!this.apertures.size)return;
    }
  }
  private recent: CachedOutlet[] = [];
  private outletWeights: number[] = [];
  private height = 0;
  private columns = Math.ceil(W / TILE);
  private rows = 0;
  private solidArea = 0;
  private fullTiles = 0;
  private holes = 0;
  revision = 0;

  // The production default is incremental remaining-material geometry.
  // Explicit false is retained solely for isolated historical CPU comparisons.
  private readonly remainingExperiment:boolean;
  readonly experimentStats={differenceUpdates:0,fullSkips:0,fallbacks:0};
  constructor(field: MaterialField, remainingExperiment=true) {
    this.field = field;
    this.remainingExperiment=remainingExperiment;
  }

  get complete() { return this.rows > 0 && this.fullTiles === this.columns * this.rows; }
  get fraction() {
    if (this.complete) return 1;
    return this.tiles.size ? Math.max(0, Math.min(1 - Number.EPSILON, 1 - this.solidArea / (W * this.height))) : 0;
  }
  get count() { return this.holes; }

  // Pixel centers of a scissored material tile may extend fractionally
  // into its left/top neighbor. Only elide drawing after proving that
  // every intersected tile is void, including those neighboring strips.
  fullyOpen(x:number,y:number,X:number,Y:number){
    if(this.field.throughDirty.size||x<0||y<0||X>W||Y>this.height||x>X||y>Y)return false;
    for(let i=Math.floor(x/TILE);i<=Math.floor(X/TILE);i++)
      for(let j=Math.floor(y/TILE);j<=Math.floor(Y/TILE);j++)
        if(!this.tiles.get(key(i,j))?.complete)return false;
    return true;
  }

  sync(height: number) {
    this.update(height);
  }

  private update(height:number,trial?:MaterialPatch) {
    const changed = height !== this.height;
    const dirty = trial?new Set<string>():this.field.throughDirty;
    if(trial){
      const [x,y,X,Y]=trial.bounds;
      for(let i=Math.floor(x/TILE);i<=Math.floor(X/TILE);i++)
        for(let j=Math.floor(y/TILE);j<=Math.floor(Y/TILE);j++)dirty.add(key(i,j));
    }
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
    this.changedTiles.clear();this.changedBounds=[];
    for (const id of keys) {
      const [col, row] = id.split(':').map(Number);
      if (col < 0 || row < 0 || col >= this.columns || row >= this.rows) continue;
      const old = this.tiles.get(id);
      const patches = trial?[...old?.patches??[],trial]:[...this.field.inTile(id)].filter(p => this.field.sheets.through(p));
      if (!patches.length && !old) continue;
      if (old && patches.length === old.patches.size && patches.every(p => old.patches.has(p))) continue;
      const x = col * TILE, y = row * TILE, X = Math.min(W, x + TILE), Y = Math.min(height, y + TILE);
      const whole = (X - x) * (Y - y);

      const bounds = rectangle(x, y, X, Y);
      const next=new Set(patches);
      const grows = old && [...old.patches].every(p => next.has(p));
      const added=grows?patches.filter(p=>!old.patches.has(p)):patches;
      // A fully open tile can only stay open when every previous cut is still
      // present. Removal/replacement and resize require an exact rebuild with the bounded kernel.
      // Copy the record rather than mutating it: speculative widening shares
      // immutable tile records with the live coverage.
      if(this.remainingExperiment&&grows&&old.complete){
        this.tiles.set(id,{...old,patches:next,remaining:[]});
        this.experimentStats.fullSkips++;
        continue;
      }
      if(this.remainingExperiment&&grows){
        // Subtract newly accepted cuts from the surviving material, then
        // reconstruct the exact void for the existing mouth/outlet machinery.
        // Keep patch identity for replacement detection and safe fallback.
        let candidate: {remaining:MultiPolygon;covered:MultiPolygon}|undefined;
        try{
          const before=old.remaining??clipping.difference(bounds,old.covered);
          const remaining=subtractCuts(before,added.map(p=>polygon(p)));
          const covered=remaining.length?clipping.difference(bounds,remaining):[bounds];
          candidate={remaining,covered};
        }catch{
          // Rebuild exact coverage with the same bounded kernel. No candidate state was applied.
          this.experimentStats.fallbacks++;
        }
        if(candidate){
          const {remaining,covered}=candidate;
          this.experimentStats.differenceUpdates++;
          const unchanged=old.covered.length===covered.length&&old.covered.every((p,i)=>sameShape(p,covered[i]));
          if(unchanged){
            this.tiles.set(id,{...old,patches:next,remaining});
            continue;
          }
          for(const p of added)this.changedBounds.push(box(polygon(p)));
          const complete=!remaining.length,solidArea=remaining.reduce((sum,p)=>sum+areaOf(p),0);
          if(old.complete)this.fullTiles--;
          if(complete)this.fullTiles++;
          this.solidArea+=solidArea-old.solidArea;
          if(covered.length)this.tiles.set(id,{covered,solidArea,complete,patches:next,remaining});
          else this.tiles.delete(id);
          this.changedTiles.add(id);rebuilt=true;
          continue;
        }
      }
      const parts=added.map(p=>clipping.intersection(bounds,polygon(p))).filter(p=>p.length);
      if(grows&&!parts.length)continue;
      for(const p of added)this.changedBounds.push(box(polygon(p)));
      if(!grows&&old)for(const p of old.patches)if(!next.has(p))this.changedBounds.push(box(polygon(p)));
      // A cut cannot merge disconnected components whose boxes it never
      // touches. Keep their original coordinates and object identities.
      const untouched:MultiPolygon=[];
      if(grows){
        const extents=parts.flat().map(box),affected:MultiPolygon=[];
        for(const poly of old.covered){
          (extents.some(b=>overlaps(b,box(poly)))?affected:untouched).push(poly);
        }
        if(affected.length)parts.unshift(affected);
      }
      const delta=parts.length>1?clipping.union(parts[0],...parts.slice(1)):parts[0]??[];
      const covered=untouched.concat(delta);
      if (covered.length) {
        let solidArea=whole-covered.reduce((sum,p)=>sum+areaOf(p),0),complete=false;
        // Never grant completion on a rounded area. Prove the last sliver
        // is gone using the actual set difference, including inner islands.
        if(solidArea<1e-5){
          const remaining=clipping.difference(bounds,covered);
          complete=!remaining.length;solidArea=remaining.reduce((sum,p)=>sum+areaOf(p),0);
        }
        if(old?.complete)this.fullTiles--;
        if (complete) this.fullTiles++;
        this.solidArea += solidArea - (old?.solidArea ?? whole);
        this.tiles.set(id, { covered, solidArea, complete, patches: next });
      } else {
        if(old?.complete)this.fullTiles--;
        this.solidArea += whole - (old?.solidArea ?? whole);
        this.tiles.delete(id);
      }
      this.changedTiles.add(id);rebuilt = true;
    }
    dirty.clear();
    if (rebuilt) {
      if(changed)this.grid=[];
      for(const id of this.changedTiles){
        const [i,j]=id.split(':').map(Number);
        this.grid[i+j*this.columns]=this.tiles.get(id);
      }
      this.rebuildOutlets(changed);
      this.revision++;
    }
  }

  private inside(x: number, y: number) { return x > 0 && x < W && y > 0 && y < this.height; }
  private isVoid(x:number,y:number){
    if(!this.inside(x,y))return false;
    const tile=this.grid[Math.floor(x/TILE)+Math.floor(y/TILE)*this.columns];
    return tile?voidAt(tile,x,y):false;
  }

  private buildPart(rings:Polygon,col:number,row:number){
    const part:Part={rings,edges:[],segments:[],seams:[]};
    const left=col*TILE,top=row*TILE;
    for(const ring of rings)for(let i=1;i<ring.length;i++){
      const a=ring[i-1],b=ring[i];
      if(a[0]===b[0]&&(a[0]===left||a[0]===left+TILE)){
        part.seams.push({key:'x:'+key(a[0],row),from:Math.min(a[1],b[1]),to:Math.max(a[1],b[1])});
      }else if(a[1]===b[1]&&(a[1]===top||a[1]===top+TILE)){
        part.seams.push({key:'y:'+key(col,a[1]),from:Math.min(a[0],b[0]),to:Math.max(a[0],b[0])});
      }
      this.addOutlet(a,b,part);
    }
    return part;
  }

  private indexBoundary(s:Segment,visit:(key:number)=>void){
    const {a,b}=s;
    for(let i=Math.floor(Math.min(a[0],b[0])/BIN);i<=Math.floor(Math.max(a[0],b[0])/BIN);i++)
      for(let j=Math.floor(Math.min(a[1],b[1])/BIN);j<=Math.floor(Math.max(a[1],b[1])/BIN);j++){
        visit(bin(i,j));
      }
  }


  private rebuildOutlets(resized:boolean) {
    const previous=this.mouths;
    const prior=this.regions;
    this.regions=new Map();this.mouths=[];this.rebuiltMouths=0;
    this.localOutlets.clear();
    const probes=new Map<string,Mouth[]>();
    for(const m of previous){
      const p=m.edges[0];if(!p)continue;
      const id=key(Math.floor(p.x/TILE),Math.floor(p.y/TILE));
      const list=probes.get(id)??[];list.push(m);probes.set(id,list);
    }
    const owners:{tile:string,part:Part,old?:Mouth}[]=[];
    const parts:{members:number[],ids:number[]}[]=[];
    this.lastEdges = this.complete ? this.outlets : [];
    this.invalidateApertures(resized);
    // Boundary lists are immutable once shared. A trial or a real edit
    // replaces only bins touched by removed or newly built contours.
    const removed=new Set<Segment>(),added:Segment[]=[],retained=new Set<Part>();
    if(resized||this.complete||!this.tiles.size)this.boundaries=new Map();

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
      const local=prior.get(id);
      const adjacent=this.changedTiles.has(key(col-1,row))||this.changedTiles.has(key(col+1,row))||
        this.changedTiles.has(key(col,row-1))||this.changedTiles.has(key(col,row+1));
      const unchanged=!resized&&!this.changedTiles.has(id);
      for(const [index,rings] of tile.covered.entries()){
        const component=parents.length;
        parents.push(component);
        // Reuse untouched contours even inside a modified tile. Both sides of
        // an artificial seam must be re-probed when its neighbor changes.
        const cached=resized?undefined:unchanged?local?.[index]:local?.find(q=>sameShape(q.rings,rings));
        const reuse=cached&&!(cached.part.seams.length&&adjacent&&
          this.changedBounds.some(b=>overlaps(b,box(rings))));
        const part=reuse?cached.part:this.buildPart(rings,col,row);
        for(const seam of part.seams)join(seam.key,component,seam.from,seam.to);
        if(reuse)retained.add(part);
        else for(const s of part.segments)added.push(s);
        const ids=reuse?[cached.mouth.id]:(probes.get(id)??[])
          .filter(m=>includesPoint(rings,m.edges[0].x,m.edges[0].y)).map(m=>m.id);
        owners.push({tile:id,part,old:reuse?cached.mouth:undefined});
        parts.push({members:[component],ids});
        for(const p of part.edges)this.outlets.push(p);
      }
    }
    if(!resized)for(const regions of prior.values())for(const {part} of regions)
      if(!retained.has(part))for(const s of part.segments)removed.add(s);
    const touched=new Set<number>();
    const edit=(k:number)=>{
      if(touched.has(k))return;
      touched.add(k);
      const list=this.boundaries.get(k)?.filter(s=>!removed.has(s));
      if(list?.length)this.boundaries.set(k,list);else this.boundaries.delete(k);
    };
    for(const s of removed)this.indexBoundary(s,edit);
    for(const s of added)this.indexBoundary(s,k=>{
      edit(k);
      const list=this.boundaries.get(k);
      if(list)list.push(s);else this.boundaries.set(k,[s]);
    });
    const groups=new Map<number,typeof parts[number]>();
    parts.forEach((part,i)=>{
      const k=root(i),group=groups.get(k);
      if(group){group.members.push(i);for(const id of part.ids)group.ids.push(id);}
      else groups.set(k,part);
    });
    this.holes=groups.size;
    const used=resized?new Set(parts.flatMap(p=>p.ids)):undefined;
    const spare=resized?previous.filter(m=>!used!.has(m.id)):[];
    const byRoot=new Map<number,Mouth>();
    const changed:Mouth[]=[];
    const sizes=new Map<Mouth,number>();
    for(const regions of prior.values())for(const {mouth} of regions)sizes.set(mouth,(sizes.get(mouth)??0)+1);
    for(const [k,{members,ids}] of groups){
      const old=owners[members[0]].old;
      if(old&&sizes.get(old)===members.length&&members.every(i=>owners[i].old===old)){
        // Same connected component including every island. Preserve the lip,
        // grade and optional center witness without testing any disks again.
        this.mouths.push(old);byRoot.set(k,old);
        const witness=old.edges[old.edges.length-1];
        if(witness&&!this.extents.has(witness))this.outlets.push(witness);
        continue;
      }
      const edges=members.flatMap(i=>owners[i].part.edges);
      const id=ids.length?ids.reduce((a,b)=>Math.min(a,b)):spare.pop()?.id??++this.created;
      const m:Mouth={id,edges,level:0};
      for(const p of edges){
        for(let i=config.minimumWidths.length-1;i>=m.level;i--){
          if(this.admits(p,config.minimumWidths[i])){m.level=i+1;m.best=p;break;}
        }
        if(m.level===config.minimumWidths.length)break;
      }
      this.mouths.push(m);byRoot.set(k,m);changed.push(m);
    }
    this.rebuiltMouths=changed.length;
    owners.forEach(({tile,part},i)=>{
      const list=this.regions.get(tile)??[];
      list.push({part,rings:part.rings,mouth:byRoot.get(root(i))!});this.regions.set(tile,list);
    });
    // Split straight sides and jagged cuts can lose the midpoint that
    // proved clearance before. Re-project interior centers onto the new
    // physical boundary and verify the entire disk again.
    const oldById=new Map(previous.map(m=>[m.id,m]));
    for(const m of changed){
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
  }

  private ensureSampling(){
    if(this.outletWeights.length||!this.outlets.length)return;
    let length = 0;
    this.outletWeights = this.outlets.map(outlet =>{
      const k=key(Math.floor(outlet.x/TILE),Math.floor(outlet.y/TILE));
      const list=this.localOutlets.get(k);
      if(list)list.push(outlet);else this.localOutlets.set(k,[outlet]);
      return length+=outlet.length;
    });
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

  private addOutlet(a: Pair, b: Pair,part:Part) {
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
          if(!indexed){part.segments.push({a,b});indexed=true;}
          const p={ x: hx, y: hy, lipX:x, lipY:y, angle: Math.atan2(dx, -dy), length: length / pieces };
          this.extents.set(p,{a,b});part.edges.push(p);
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
    for(let i=Math.floor((x-r-1)/BIN);i<=Math.floor((x+r+1)/BIN);i++)
      for(let j=Math.floor((y-r-1)/BIN);j<=Math.floor((y+r+1)/BIN);j++)
        for(const s of this.boundaries.get(bin(i,j))??[])if(nearSegment(s,x,y,r))return false;
    return true;
  }

  // Keep the original flexible-body test for existing insects seeking refuge.
  private fits(p: Outlet, width: number) {
    if (this.fraction >= config.nestFrom) return true;
    const k=bin(Math.floor(p.x/32),Math.floor(p.y/32));
    let cache=this.apertures.get(k);
    if(!cache)this.apertures.set(k,cache=new WeakMap());
    let aperture=cache.get(p);
    if (aperture === undefined) {
      const nx = Math.cos(p.angle), ny = Math.sin(p.angle);
      // Every acceptable radius requires an uninterrupted center ray
      // up to that radius. Check its far half first to reject a wide
      // insect at a small hole without computing all smaller apertures.
      const need=Math.ceil(width/2);
      if(need>config.minimumWidths[4]*2)return false;
      for(let d=need;d>=Math.max(1,need-3);d--){
        if(!this.isVoid(p.x+nx*d,p.y+ny*d))return false;
      }
      aperture = 0;
      for (let d = 1; d <= config.minimumWidths[4] * 2; d++) {
        const x = p.x + nx*d, y = p.y + ny*d;
        if (!this.isVoid(x,y)) break;
        const r = d * config.escape.clearance;
        if (this.isVoid(x-ny*r,y+nx*r) && this.isVoid(x+ny*r,y-nx*r)
          && this.isVoid(x+nx*d,y+ny*d)) aperture = d*2;
        if (aperture >= config.minimumWidths[4]*1.5) break;
      }
      cache.set(p,aperture);
    }
    return aperture >= width;
  }

  private *nearby(x:number,y:number,r:number){
    this.ensureSampling();
    for(let i=Math.max(0,Math.floor((x-r)/TILE));i<=Math.min(this.columns-1,Math.floor((x+r)/TILE));i++)
      for(let j=Math.max(0,Math.floor((y-r)/TILE));j<=Math.min(this.rows-1,Math.floor((y+r)/TILE));j++){
        const list=this.localOutlets.get(key(i,j));if(list)yield* list;
      }
  }

  refuge(x: number, y: number, width: number, occupied: Outlet[], random: () => number,
    returning = false, original?: Outlet, approach = 0) {
    const c = config.escape, nest = this.fraction >= config.nestFrom;
    let chosen: Outlet | undefined, total = 0;
    // Keep contention checks local even
    // when many insects choose a refuge during the same explosion.
    const cell = config.outlet.minRepeatDistance;
    const occupiedCells = new Set<number>();
    const stride = Math.ceil(W/cell)+2;
    for (const q of occupied) {
      const id = Math.floor(q.x/cell)+stride*Math.floor(q.y/cell);
      for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) occupiedCells.add(id+i+j*stride);
    }
    const dense=this.outlets.length>=512&&!nest;
    if(dense&&!original){
      // Propose edges by length. Accept with the remaining factors of
      // the original weight divided by their maximum. This also avoids
      // walking 20k+ edges on successful returns. Fall through to exact
      // selection rather than give up on rare openings.
      this.ensureSampling();
      for(let k=0;k<64;k++){
        const p=this.byLength(random());
        const d=Math.hypot(p.x-x,p.y-y);
        if(!returning&&d>c.radius)continue;
        if(approach&&!this.inside(p.x+Math.cos(p.angle)*approach,p.y+Math.sin(p.angle)*approach))continue;
        const crowded=occupiedCells.has(Math.floor(p.x/cell)+stride*Math.floor(p.y/cell));
        const chance=(crowded?c.crowdPenalty:1)*(returning?1:(c.distanceBias/(d+c.distanceBias))**2);
        if(random()<chance&&this.fits(p,width))return this.fitOutlet(p,false,0,()=>.5);
      }
    }
    // Exponential race: independent -log(1-U)/weight keys give exactly
    // weight/sum(weight) on the admissible subset. Once a valid candidate
    // leads, slower keys need no clearance rays. Keep original-return
    // priority, and the deterministic small-scene reservoir sequence.
    let fastest=Infinity;
    for (const p of returning||nest?this.outlets:this.nearby(x,y,c.radius)) {
      const d = Math.hypot(x-p.x,y-p.y);
      if (!returning && !nest && d > c.radius) continue;
      if (approach) {
        const angle = p.angle;
        if (!this.inside(p.x+Math.cos(angle)*approach,p.y+Math.sin(angle)*approach)) continue;
      }
      if(original&&Math.hypot(original.x-p.x,original.y-p.y)<1&&this.fits(p,width)){chosen=p;break;}
      const crowded = occupiedCells.has(Math.floor(p.x/cell)+stride*Math.floor(p.y/cell));
      const weight = p.length * (crowded ? c.crowdPenalty : 1) /
        (returning ? 1 : (d+c.distanceBias)**2);
      if(dense){
        const time=-Math.log1p(-random())/weight;
        if((!chosen||time<fastest)&&this.fits(p,width)){chosen=p;fastest=time;}
        continue;
      }
      if(!this.fits(p,width))continue;
      total += weight;
      if (random()*total < weight) chosen = p;
    }
    if (chosen) return this.fitOutlet(chosen,nest,0,()=>.5);
  }

  validRefuge(target: Outlet, width: number) {
    for(const p of this.nearby(target.x,target.y,1))if(Math.hypot(target.x-p.x,target.y-p.y)<1 &&
      Math.cos(target.angle-p.angle)>.9999 && this.fits(p,width))return true;
    return false;
  }

  lastRefuge(random: () => number) {
    return this.lastEdges[Math.floor(random()*this.lastEdges.length)];
  }

  private byLength(u:number){
    const pick=this.outletWeights[this.outletWeights.length-1]*u;
    let lo=0,hi=this.outlets.length-1;
    while(lo<hi){
      const mid=(lo+hi)>>>1;
      if(pick<this.outletWeights[mid])hi=mid;else lo=mid+1;
    }
    return this.outlets[lo];
  }

  outlet(now: number, desiredSize: number, random: () => number, crossSection?:number, exactWidth?:number) {
    if (!this.outlets.length || this.complete) return;
    this.ensureSampling();
    this.recent = this.recent.filter(p => p.until > now);
    const nest = this.fraction >= config.nestFrom;
    let fallback: ReturnType<ThroughCoverage['fitOutlet']> | undefined;
    // Cumulative boundary lengths let even a large swarm sample from a
    // fragmented screen without visiting every outlet for every insect.
    for (let attempt = 0; attempt < config.outlet.samples; attempt++) {
      const p=this.byLength(random());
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
    if(this.field.throughDirty.size)this.sync(this.height);
    const preview=new ThroughCoverage(this.field,this.remainingExperiment);
    // Copy-on-write speculative geometry. Unaffected polygons and completed
    // mouths are immutable. A rejected cut cannot mutate the live indexes.
    preview.height=this.height;preview.rows=this.rows;preview.fullTiles=this.fullTiles;
    preview.solidArea=this.solidArea;preview.tiles=new Map(this.tiles);
    preview.grid=this.grid.slice();
    preview.apertures=new Map(this.apertures);
    preview.boundaries=new Map(this.boundaries);
    preview.regions=this.regions;preview.mouths=this.mouths;preview.holes=this.holes;
    preview.created=this.created;preview.extents=this.extents;
    const initial=this.fraction,cut=patch(String(this.cuts),LAYER.VOID,points);
    preview.update(this.height,cut);
    if(preview.count!==this.count)return false;
    const affected=preview.mouthAt(x,y);
    if(!affected||affected.level!==(final?target:target-1))return false;
    if(preview.fraction<=initial)return false;
    this.cuts++;
    const rim=config.growth.rim;
    const board=patch('rim'+cut.id,LAYER.BOARD,points.map(([u,v])=>[x+(u-x)*rim,y+(v-y)*rim]));
    this.field.commit('growth',[board,cut]);
    // Promote the already validated geometry, retaining this round's timers
    // and outlet history. No second union or second global trial needed.
    this.grid=preview.grid;this.tiles=preview.tiles;this.solidArea=preview.solidArea;this.fullTiles=preview.fullTiles;
    this.regions=preview.regions;this.mouths=preview.mouths;this.created=preview.created;
    this.boundaries=preview.boundaries;this.outlets=preview.outlets;this.outletWeights=preview.outletWeights;
    this.localOutlets=preview.localOutlets;this.apertures=preview.apertures;
    this.rebuiltMouths=preview.rebuiltMouths;
    this.field.throughDirty.clear();this.revision++;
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
