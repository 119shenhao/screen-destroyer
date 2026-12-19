import {renderSize} from './resolution.ts';

export type Crop={x:number,y:number,z:number};
export const center=():Crop=>({x:.5,y:.5,z:1});
export const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
export function layout(image:{width:number,height:number},crop:Crop,w:number,h:number){
 const target=renderSize(w,h,'detail');
 const scale=Math.max(w/image.width,h/image.height)*clamp(crop.z,1,4);
 const width=image.width*scale,height=image.height*scale;
 const x=clamp(crop.x*width-w/2,0,width-w),y=clamp(crop.y*height-h/2,0,height-h);
 const quality=1/(scale*target.ratio);
 return {width,height,x,y,target,quality,scale};
}
export function bake(image:HTMLCanvasElement,crop:Crop,w:number,h:number){
 const {target,x,y,scale}=layout(image,crop,w,h);
 const cv=document.createElement('canvas');
 cv.width=target.width;cv.height=target.height;
 const ctx=cv.getContext('2d')!;
 ctx.imageSmoothingQuality='high';
 ctx.drawImage(image,x/scale,y/scale,w/scale,h/scale,0,0,cv.width,cv.height);
 return cv;
}
