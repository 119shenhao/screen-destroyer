// Platform dispatch modeled on Doctor Baby AppBridge. Promise API for both native platforms.
type StorageBridge={getKeyValue(k:string):string|null;setKeyValue(k:string,v:string):boolean;deleteKeyValue(k:string):boolean;readFile(k:string):string|null;writeFile(k:string,v:string):boolean;deleteFile(k:string):boolean;vibrate(ms:number):void};
type IOSBridge={storage(op:string,key:string,value?:string):Promise<string|boolean|null>;vibrate(ms:number):void};
const w=window as Window & {jsbridge_android?:StorageBridge;jsbridge_ios?:IOSBridge};
const validate=(key:string,file=false)=>{if(!key||key.length>120||(file&&!/^[A-Za-z0-9_-][A-Za-z0-9._-]{0,119}$/.test(key)))throw new Error('Invalid storage key');};
async function storage(op:keyof Omit<StorageBridge,'vibrate'>,key:string,value?:string):Promise<string|boolean|null>{
 const file=op.endsWith('File');validate(key,file);
 if(w.jsbridge_android){const b=w.jsbridge_android;switch(op){case 'getKeyValue':return b.getKeyValue(key);case 'setKeyValue':return b.setKeyValue(key,value!);case 'deleteKeyValue':return b.deleteKeyValue(key);case 'readFile':return b.readFile(key);case 'writeFile':return b.writeFile(key,value!);case 'deleteFile':return b.deleteFile(key);}}
 if(w.jsbridge_ios)return w.jsbridge_ios.storage(op,key,value);
 const k='screen-destroyer:'+ (file?'file:':'kv:')+key;
 if(op==='getKeyValue'||op==='readFile')return localStorage.getItem(k);
 if(op==='deleteKeyValue'||op==='deleteFile'){const had=localStorage.getItem(k)!==null;localStorage.removeItem(k);return file?had:true;}
 localStorage.setItem(k,value!);return true;
}
export const AppBridge={
 get platform(){return w.jsbridge_android?'android':w.jsbridge_ios?'ios':'browser';},
 async getKeyValue(k:string){return await storage('getKeyValue',k) as string|null;},
 async setKeyValue(k:string,v:string){return await storage('setKeyValue',k,String(v))===true;},
 async deleteKeyValue(k:string){return await storage('deleteKeyValue',k)===true;},
 async readFile(k:string){return await storage('readFile',k) as string|null;},
 async writeFile(k:string,v:string){return await storage('writeFile',k,String(v))===true;},
 async deleteFile(k:string){return await storage('deleteFile',k)===true;},
 vibrate(ms:number){try{if(w.jsbridge_android?.vibrate)w.jsbridge_android.vibrate(ms);else if(w.jsbridge_ios)w.jsbridge_ios.vibrate(ms);else navigator.vibrate?.(ms);}catch{}}
};
