import type {Vault} from './core.ts';

type Host={jsbridge_ios?:{testCommerce?:()=>boolean,supportOwner?:()=>Promise<string|null>,storage(op:string,key:string,value:string):Promise<unknown>},
  jsbridge_android?:{testCommerce?:()=>boolean,supportOwner?:()=>Promise<string|null>,economy?(revision:string,value:string):string|Promise<string>}};
export function nativeVault(host:Host):Vault {
  async function exchange(revision:number,value=''){
    const key=String(revision);
    const response=host.jsbridge_android?await host.jsbridge_android.economy?.(key,value):
      await host.jsbridge_ios?.storage('economy',key,value);
    if(typeof response!=='string'||!response)throw Error('Secure storage unavailable');
    return response;
  }
  return {
    sandboxOwner:host.jsbridge_android?.supportOwner??host.jsbridge_ios?.supportOwner,
    async read(){const data=await exchange(-1);return data==='new'?null:data;},
    async replace(rev,data){if(await exchange(rev,data)!=='ok')throw Error('Commit rejected');}
  };
}

// Independent browser preview. A single IndexedDB transaction compares and swaps the
// key and authenticated ciphertext together. No fallback from a failed native call.
export async function previewVault(factory:IDBFactory):Promise<Vault>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
    const r=factory.open('sd-preview-coins-v1',1);
    r.onupgradeneeded=()=>{const store=r.result.createObjectStore('vault');store.add('new','wallet');};
    r.onsuccess=()=>resolve(r.result);
    r.onerror=r.onblocked=()=>reject(Error('Preview storage unavailable'));
  });
  type Box={key:CryptoKey,revision:number,iv:Uint8Array<ArrayBuffer>,data:ArrayBuffer};
  function exchange(expected?:number,next?:Box){
    return new Promise<Box|'new'>((resolve,reject)=>{
      const tx=db.transaction('vault',next?'readwrite':'readonly'),store=tx.objectStore('vault');
      const r=store.get('wallet');
      r.onsuccess=()=>{
        if(!r.result||(next&&(r.result==='new'?0:r.result.revision)!==expected)){tx.abort();return;}
        if(next)store.put(next,'wallet');
      };
      tx.onabort=()=>reject(Error('Missing or conflicting wallet'));
      tx.oncomplete=()=>resolve(r.result);
    });
  }
  let key:CryptoKey;
  return {
    async read(){
      const box=await exchange();
      if(box==='new'){
        key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
        return null;
      }
      const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:box.iv},box.key,box.data);
      const record=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
      if(JSON.parse(record).revision!==box.revision)throw Error('Revision mismatch');
      key=box.key;return record;
    },
    async replace(expected,record){
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(record));
      await exchange(expected,{key,revision:expected+1,iv,data});
    }
  };
}
