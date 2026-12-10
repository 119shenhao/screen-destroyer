export type DamageRegion={x:number;y:number;w:number;h:number;keys:string[]};
// Never include an undirtied tile in a region. At most three neighboring tiles
// per job; bounded even if a stroke dirties the entire screen in one input.
export function takeDamageRegion(dirty:Set<string>,tile:number,width:number,height:number):DamageRegion|undefined{
 for(const key of dirty){
  const [a,b]=key.split(':').map(Number),x=a*tile,y=b*tile;
  if(x>=width||y>=height||x+tile<=0||y+tile<=0){dirty.delete(key);continue;}
  const keys=[key];let right=a;
  while(keys.length<3&&(right+1)*tile<width&&dirty.has((right+1)+':'+b)){right++;keys.push(right+':'+b);}
  for(const k of keys)dirty.delete(k);
  return {x,y,w:keys.length*tile,h:tile,keys};
 }
}
