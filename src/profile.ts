import {record,storage,type Store} from './save.ts';
import {validateProfile,type Vault} from './economy/core.ts';
import type {Port} from './feedback-queue.ts';

export function profile(legacy:Pick<Vault,'read'|'sandboxOwner'>,store:Store=storage):Vault{
 return {...record(store,'profile',legacy.read,validateProfile),sandboxOwner:legacy.sandboxOwner};
}

export function savedPort(port:Port,store:Store=storage):Port{
 const outbox=record(store,'outbox',async()=>{
  const raw=await port('-1','');
  if(typeof raw!=='string')throw Error('Queue unavailable');
  return raw==='new'?null:raw;
 },s=>{
  if(s.version!==1||!Number.isSafeInteger(s.revision)||Number(s.revision)<1||!Array.isArray(s.items)||
   !s.items.every(item=>typeof item?.data?.feedback_id==='string'&&typeof item.data.message==='string'))
    throw Error('Queue damaged');
 });
 return async(op,value)=>{
  if(op==='-1')return (await outbox.read())??'new';
  if(!/^\d+$/.test(op))return port(op,value);
  await outbox.replace(Number(op),value!);
  return 'ok';
 };
}
