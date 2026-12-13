// Center-cover the uploaded image without changing its aspect ratio. The canvas
// clips the excess outside the viewport in backing-store pixels.
export function photoBounds(width:number,height:number,imageWidth:number,imageHeight:number){
 if(![width,height,imageWidth,imageHeight].every(n=>Number.isFinite(n)&&n>0))throw new RangeError('Invalid photo dimensions');
 const scale=Math.max(width/imageWidth,height/imageHeight);
 const w=imageWidth*scale,h=imageHeight*scale;
 return {x:(width-w)/2,y:(height-h)/2,width:w,height:h};
}
export function paintPhoto(c:CanvasRenderingContext2D,image:HTMLCanvasElement,width:number,height:number){
 const box=photoBounds(width,height,image.width,image.height);
 c.save();
 try{
  c.setTransform(1,0,0,1,0,0);
  c.globalAlpha=1;c.globalCompositeOperation='source-over';
  c.fillStyle='#101923';c.fillRect(0,0,width,height);
  c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
  c.drawImage(image,box.x,box.y,box.width,box.height);
 }finally{c.restore();}
}
export function photoTexture(image:HTMLCanvasElement,width:number,height:number){
 const cv=document.createElement('canvas');cv.width=width;cv.height=height;
 paintPhoto(cv.getContext('2d')!,image,width,height);
 return cv;
}
