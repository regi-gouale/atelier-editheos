/** Provider-neutral private storage contract. Authorization must precede every operation.
 * No public ACL, provider activation or purge policy is supplied by this interface. */
export interface PrivateStorageConfig {endpoint:string;region:string;bucket:string;accessKeyId:string;secretAccessKey:string}
export interface PrivateObject {spaceId:string;objectId:string;contentType:'application/json'|'application/pdf';bytes:Uint8Array}
export interface PrivateStorage {
 put(object:PrivateObject,mutationId:string):Promise<{key:string;sha256:string}>;
 download(spaceId:string,objectId:string):Promise<Uint8Array>;
}
export function validateStorageConfig(c:PrivateStorageConfig){
 const url=new URL(c.endpoint);if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||!c.region||!c.bucket||!c.accessKeyId||!c.secretAccessKey)throw new Error('PRIVATE_STORAGE_CONFIGURATION');
 return {...c,endpoint:url.origin};
}
/** Local test double only; explicitly not a persistence or S3 provider implementation. */
export class MemoryPrivateStorage implements PrivateStorage {
 private objects=new Map<string,Uint8Array>();private receipts=new Map<string,{key:string;sha256:string}>();
 async put(o:PrivateObject,mutationId:string){const key=`${o.spaceId}/${o.objectId}`;const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(o.bytes)))).map(v=>v.toString(16).padStart(2,'0')).join('');const receiptKey=`${o.spaceId}/${mutationId}`,old=this.receipts.get(receiptKey);if(old){if(old.key!==key||old.sha256!==sha256)throw new Error('MUTATION_CONFLICT');return old;}const result={key,sha256};this.objects.set(key,o.bytes.slice());this.receipts.set(receiptKey,result);return result;}
 async download(spaceId:string,objectId:string){const value=this.objects.get(`${spaceId}/${objectId}`);if(!value)throw new Error('NOT_FOUND');return value.slice();}
}
