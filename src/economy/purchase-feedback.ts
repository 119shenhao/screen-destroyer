import {orderKey,type Order} from './orders.ts';
export type Balances={balance:number;rubies:number};
export function purchaseBalanceAt(from:Balances,to:Balances,elapsed:number):Balances{
 const t=Math.min(1,Math.max(0,elapsed/500));
 return {balance:Math.floor(from.balance+(to.balance-from.balance)*t),rubies:Math.floor(from.rubies+(to.rubies-from.rubies)*t)};
}
// Only a newly persisted purchase credit, never a repeated callback, grant, ad or refund.
export function newlyCredited(prior:ReadonlyMap<string,string>,orders:readonly Order[]){
 return orders.filter(o=>prior.get(orderKey(o))==='pending'&&o.state==='credited');
}

// The wallet only changes adPaid after an earned ad is durably credited.
export function newlyRewardedAd(prior:string|undefined,current:string|undefined,from:Balances,to:Balances){
 return !!current&&current!==prior&&to.balance>from.balance;
}
