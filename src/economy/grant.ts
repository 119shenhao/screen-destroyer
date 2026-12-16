export const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export type Binding={wallet_id:string,wallet_token:string};
export type Grant={v:1,result_type:'redemption',status:'issued',feedback_id:string,grant_id:string,coins:number,rubies:number,kid:string,signature:string};
export type Verify=(payload:string,signature:string)=>Promise<boolean>;
export type Journal=Binding & {version:1,ids:string[]};
export function validJournal(j:Journal){
 return j&&j.version===1&&uuid.test(j.wallet_id)&&/^[0-9a-f]{64}$/.test(j.wallet_token)&&
   Array.isArray(j.ids)&&j.ids.every(id=>typeof id==='string'&&uuid.test(id))&&new Set(j.ids).size===j.ids.length;
}
export function signedPayload(g:Grant,openid:string,wallet:string){
 if(g.v!==1||g.result_type!=='redemption'||g.status!=='issued'||typeof g.kid!=='string'||!/^(test|production)-[0-9]+$/.test(g.kid)||
   !uuid.test(g.feedback_id)||!uuid.test(g.grant_id)||!uuid.test(wallet)||!/^([a-f0-9]{32}|[a-f0-9]{64})$/.test(openid)&&!uuid.test(openid)||
   ![g.coins,g.rubies].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000)||g.coins+g.rubies===0)throw Error('Invalid grant');
 return ['v1',g.kid.split('-')[0],g.kid,g.feedback_id,g.grant_id,openid,wallet,g.coins,g.rubies].join('|');
}
