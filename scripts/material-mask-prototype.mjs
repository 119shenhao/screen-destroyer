// Isolated raster experiment. NOT imported by the game. Run with Node 22.
class RasterMaterialMask {
  constructor(width,height,scale=3,tile=64){
    if(![width,height,scale,tile].every(Number.isSafeInteger)||Math.min(width,height,scale,tile)<=0)throw Error("invalid mask dimensions");
    this.width=width;this.height=height;this.scale=scale;this.tile=tile;
    this.w=width*scale;this.h=height*scale;
    this.cols=Math.ceil(width/tile);this.rows=Math.ceil(height/tile);
    this.data=new Uint8Array(this.w*this.h);
    this.dirty=new Uint8Array(this.cols*this.rows);
    this.through=0;
  }
  stamp(p){
    if(![2,3,4,5].includes(p.depth)||p.points.length<3||p.points.some(q=>q.length!==2||!q.every(Number.isFinite)))throw Error("invalid patch");
    const bits=p.clearLCD?1:((1<<(p.depth-1))-1)|(p.depth===2?32:0);
    const points=p.points,s=this.scale;
    let minY=Infinity,maxY=-Infinity;
    for(const [,y] of points){minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
    const lo=Math.max(0,Math.ceil(minY*s-.5)),hi=Math.min(this.h,Math.ceil(maxY*s-.5));
    const xs=[];let changes=0;
    for(let row=lo;row<hi;row++){
      const y=(row+.5)/s;xs.length=0;
      for(let i=0,j=points.length-1;i<points.length;j=i++){
        const [a,b]=points[j],[c,d]=points[i];
        if((b>y)!==(d>y))xs.push(a+(c-a)*(y-b)/(d-b));
      }
      xs.sort((a,b)=>a-b);
      for(let i=0;i+1<xs.length;i+=2){
        const from=Math.max(0,Math.ceil(xs[i]*s-.5)),to=Math.min(this.w,Math.ceil(xs[i+1]*s-.5));
        const offset=row*this.w,ty=Math.floor(row/(this.tile*s))*this.cols;
        for(let col=from;col<to;col++){
          const k=offset+col,old=this.data[k],next=old|bits;
          if(old===next)continue;
          this.data[k]=next;changes++;
          if((old&15)!==15&&(next&15)===15)this.through++;
          this.dirty[ty+Math.floor(col/(this.tile*s))]=1;
        }
      }
    }
    return changes;
  }
  sample(x,y){
    if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>=this.width||y>=this.height)return 0;
    return this.data[Math.floor(y*this.scale)*this.w+Math.floor(x*this.scale)];
  }
  depth(x,y){const m=this.sample(x,y)&15;return !(m&1)?0:!(m&2)?2:!(m&4)?3:!(m&8)?4:5;}
  get fraction(){return this.through/this.data.length;}
  get byteLength(){return this.data.byteLength+this.dirty.byteLength;}
  takeDirty(){
    const result=[];
    for(let k=0;k<this.dirty.length;k++)if(this.dirty[k]){
      const x=(k%this.cols)*this.tile*this.scale,y=Math.floor(k/this.cols)*this.tile*this.scale;
      result.push({x,y,w:Math.min(this.tile*this.scale,this.w-x),h:Math.min(this.tile*this.scale,this.h-y)});
    }
    this.dirty.fill(0);return result;
  }
  reset(){this.data.fill(0);this.dirty.fill(1);this.through=0;}
}

function rect(id,depth,x,y,w,h,clearLCD=false){return {id,depth,clearLCD,points:[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]};}

function fixture(shots){
  let seed=0x12345678;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const volleys=[];
  for(let i=0;i<shots;i++){
    const x=195+(rnd()-.5)*100,y=420+(rnd()-.5)*100,batch=[];
    for(let p=0;p<8;p++){
      const cx=x+(rnd()-.5)*24,cy=y+(rnd()-.5)*24,depth=2+Math.floor(rnd()*4),r=[13,10.5,8.5,5.2][depth-2];
      const points=Array.from({length:20},(_,j)=>{const a=j*Math.PI/10,rr=r*(.83+rnd()*.31);return [cx+Math.cos(a)*rr,cy+Math.sin(a)*rr*.92];});
      batch.push({id:`${i}:${p}`,depth,points});
    }
    volleys.push(batch);
  }
  return volleys;
}

function selfTest(){
  const eq=(a,b,msg)=>{if(a!==b)throw Error(`${msg}: ${a} !== ${b}`);};
  const m=new RasterMaterialMask(10,10,3,4);
  eq(m.stamp(rect("a",2,0,0,4,4,true)),144,"glass pixels");
  eq(m.sample(1,1),1,"intact LCD behind glass");
  eq(m.stamp(rect("b",2,0,0,4,4)),144,"LCD damage");
  eq(m.sample(1,1),33,"damaged LCD");
  m.stamp(rect("c",3,1,1,2,2));eq(m.depth(1,1),3,"backlight");
  m.stamp(rect("d",4,1,1,2,2));eq(m.depth(1,1),4,"board");
  const cut=rect("e",5,1,1,2,2);
  eq(m.stamp(cut),36,"through");eq(m.through,36,"through count");
  eq(m.stamp(cut),0,"idempotent");eq(m.through,36,"no double count");
  m.stamp(rect("f",2,1,1,2,2));eq(m.depth(1,1),5,"no healing");
  eq(m.takeDirty().length,1,"dirty tile");eq(m.takeDirty().length,0,"drained");
  const bytes=m.byteLength;m.stamp(rect("g",5,-3,-3,30,30));eq(m.through,900,"screen clipped");
  eq(m.byteLength,bytes,"fixed allocation");eq(m.sample(-1,0),0,"outside");
  m.reset();eq(m.through,0,"reset");eq(m.takeDirty().length,9,"reset dirties all");
  const thin=new RasterMaterialMask(1,1,3);
  thin.stamp(rect("sliver",5,0,0,.99,1));eq(thin.fraction,1,"known subpixel false completion");
  const a=new RasterMaterialMask(390,844),b=new RasterMaterialMask(390,844);
  const patches=fixture(30).flat();
  for(const p of patches)a.stamp(p);
  for(const p of patches.slice().reverse())b.stamp(p);
  eq(a.through,b.through,"order-independent count");
  for(let i=0;i<a.data.length;i++)eq(a.data[i],b.data[i],"order-independent mask");
  return {checks:"pass",knownLimitation:"center sampling can miss a 0.01 logical-pixel surviving strip"};
}

function now(){return typeof performance!=="undefined"?performance.now():Date.now();}

function stats(times){const sorted=times.slice().sort((a,b)=>a-b);return {totalMs:times.reduce((a,b)=>a+b,0),p95Ms:sorted[Math.max(0,Math.ceil(sorted.length*.95)-1)],maxMs:sorted.at(-1)};}

function rasterRun(volleys){
  const m=new RasterMaterialMask(390,844),times=[];
  for(const batch of volleys){
    const start=now();
    for(const p of batch)m.stamp(p);
    m.takeDirty();times.push(now()-start);
  }
  return {mask:m,summary:{shots:volleys.length,patches:volleys.length*8,bytes:m.byteLength,throughFraction:m.fraction,...stats(times)}};
}

async function compare(volleys,mask){
  const {MaterialField,patch}=await import("../src/material-surface.ts");
  const {ThroughCoverage}=await import("../src/through-coverage.ts");
  const f=new MaterialField(),coverage=new ThroughCoverage(f),times=[];
  for(const batch of volleys){
    const start=now();
    f.commit("prototype",batch.map(p=>({...patch(p.id,p.depth,p.points),clearLCD:p.clearLCD})));
    coverage.sync(844);times.push(now()-start);
  }
  let mismatch=0,probes=0;
  for(let y=0;y<844;y+=3)for(let x=0;x<390;x+=3){
    const a=x+1/6,b=y+1/6;probes++;if(f.at(a,b)!==mask.depth(a,b))mismatch++;
  }
  return {patches:f.count,throughFraction:coverage.fraction,probeMismatches:mismatch,probes,...stats(times)};
}

export {RasterMaterialMask,fixture,selfTest,rasterRun,compare};
if(typeof process!=='undefined'&&process.argv[1]&&new URL(import.meta.url).pathname.endsWith('/material-mask-prototype.mjs')&&process.argv[1].endsWith('/material-mask-prototype.mjs')){
console.log(JSON.stringify({selfTest:selfTest()}));
for(const shots of [20,100,300]){
 const volleys=fixture(shots),result=rasterRun(volleys);
 console.log(JSON.stringify({raster:result.summary,...(process.argv.includes("--compare")?{polygon:await compare(volleys,result.mask)}:{})}));
}

}
