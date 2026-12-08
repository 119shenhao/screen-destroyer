// Shared dead-display silhouette for the shader and the glass cutout.
// Coordinates are in the same 390-wide logical screen space.
export const BLOT_Y_SCALE=1.08;
export function blotRadius(angle:number,strength:number,seed:number){
 const spread=21+(strength-3)*2.8;
 return spread*(1+.22*Math.sin(angle*3+seed)+.14*Math.sin(angle*7+seed*2)+.08*Math.sin(angle*13+seed));
}
export const blotGLSL=`
float blotEdge(vec2 q,float n,float seed){
 float a=atan(q.y,q.x);
 float spread=21.+(n-3.)*2.8;
 float shape=spread*(1.+.22*sin(a*3.+seed)+.14*sin(a*7.+seed*2.)+.08*sin(a*13.+seed));
 return length(q*vec2(1.,1.08))-shape;
}
`;
