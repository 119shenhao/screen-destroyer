export const PRODUCT_ID='com.hao.screendestroyer.unlockall';
export const FREE_TOOLS=new Set(['hammer','smg','bugs']);
export const PAID_TOOLS=new Set(['drill','saw','bomb','tesla','laser','flamethrower','freeze','acid','shotgun']);
export class WeaponAccess {
 private readonly session=new Set<string>();
 readonly native:boolean;
 owned:boolean;
 constructor(native:boolean,owned=false){this.native=native;this.owned=owned;}
 canUse(id:string){return !this.native||this.owned||FREE_TOOLS.has(id)||this.session.has(id);}
 reward(id:string){if(PAID_TOOLS.has(id))this.session.add(id);}
}
export function readPrice(result:unknown):string{
 if(!result||typeof result!=='object')return '';
 const products=(result as {products?:unknown}).products;
 if(!Array.isArray(products))return '';
 const item=products.find(p=>p?.productId===PRODUCT_ID);
 return typeof item?.localizedPrice==='string'?item.localizedPrice.trim():'';
}
