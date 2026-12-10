// One stable, directional torn edge for both retained saw art and material depth.
// An elongated star-shaped polygon, not a capsule or rounded rectangle.
// Reuse the same seed at every depth so the nested edges cannot flicker.
export function sawKerf(x:number,y:number,angle:number,r:number,seed:number,stretch=1):[number,number][]{
 const cos=Math.cos(angle),sin=Math.sin(angle),points:[number,number][]=[];
 let state=(seed*4294967295)>>>0;
 for(let i=0;i<24;i++){
  state=(Math.imul(state,1664525)+1013904223)>>>0;
  const a=i*Math.PI/12,rough=.79+(state/4294967296)*.38;
  const u=Math.cos(a)*(r+3.8)*rough,v=Math.sin(a)*r*rough;
  points.push([x+u*cos-v*sin,(y+u*sin+v*cos)*stretch]);
 }
 return points;
}
