import {bounded,storage,type Store} from './save.ts';

// A single replaceable asset. Its presence selects the custom background.
// Keep the image out of settings and wallet reads, including their backups.
const key='wallpaper-v1';
const jpeg='data:image/jpeg;base64,';
export function wallpaperAsset(store:Store=storage){
 let token:string|undefined;
 async function read(){
  const row=await store(key,{op:'get'});
  token=row.token;
  return row.value?.startsWith(jpeg)?row.value:null;
 }
 async function replace(value:string|null){
  if(value!==null&&!value.startsWith(jpeg))throw Error('Invalid wallpaper');
  if(token===undefined)await read();
  const expected=token!;
  const row=await store(key,value===null?{op:'remove',token:expected}:{op:'set',token:expected,value});
  if(!row.token||row.token===expected||row.value!==value)throw Error('Wallpaper write unconfirmed');
  token=row.token;
 }
 return {read,replace};
}

export async function decodeWallpaper(url:string){
 const image=new Image();
 image.src=url;
 try{
  await bounded(image.decode(),8000);
  const w=image.naturalWidth,h=image.naturalHeight;
  if(!w||!h)throw Error('Invalid image');
  const scale=Math.min(1,2048/Math.max(w,h));
  const cv=document.createElement('canvas');
  cv.width=Math.max(1,Math.round(w*scale));
  cv.height=Math.max(1,Math.round(h*scale));
  const ctx=cv.getContext('2d')!;
  ctx.fillStyle='#101923';
  ctx.fillRect(0,0,cv.width,cv.height);
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,0,0,cv.width,cv.height);
  return cv;
 }finally{image.removeAttribute('src');}
}

export function encodeWallpaper(cv:HTMLCanvasElement){
 return new Promise<string>((resolve,reject)=>{
  cv.toBlob(blob=>{
   if(!blob){reject(Error('Wallpaper encoding failed'));return;}
   const reader=new FileReader();
   reader.onerror=reader.onabort=()=>reject(Error('Wallpaper read failed'));
   reader.onload=()=>resolve(String(reader.result));
   reader.readAsDataURL(blob);
  },'image/jpeg',.9);
 });
}
