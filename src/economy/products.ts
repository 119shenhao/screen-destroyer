import {catalog} from './core.ts';
export function prices(data:unknown){
 const map=new Map<string,string>(),rows=(data as {products?:unknown})?.products;
 if(!Array.isArray(rows))return map;
 for(const {productId} of catalog().packs.filter(p=>p.active)){
  const matches=rows.filter(p=>p?.productId===productId);
  const label=matches[0]?.localizedPrice;
  if(matches.length===1&&typeof label==='string'&&label.trim())map.set(productId,label.trim());
 }
 return map;
}
