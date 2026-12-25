import {createHash} from "node:crypto";
const sha=(text:string)=>createHash("sha256").update(text,"utf8").digest("hex");
export function encodePayload(input:unknown):string {return JSON.stringify(input,(_,v)=>typeof v==="bigint"?{"$bigint":v.toString()}:v);}
export function envelope(data:unknown){const payload=encodePayload(data);return {schemaVersion:1,sha256:sha(payload),payload};}
export function readEnvelope(text:string){
 if(Buffer.byteLength(text,"utf8")>8*1024*1024)throw Error("Snapshot exceeds 8 MiB");
 const env=JSON.parse(text);
 if(!env||Object.keys(env).sort().join(",")!=="payload,schemaVersion,sha256"||env.schemaVersion!==1||typeof env.payload!=="string"||typeof env.sha256!=="string"||sha(env.payload)!==env.sha256)throw Error("Snapshot envelope integrity mismatch");
 const data=JSON.parse(env.payload,(key,v)=>{
  if(key==="__proto__"||key==="constructor"||key==="prototype")throw Error("Unsafe snapshot property");
  if(v&&typeof v==="object"&&!Array.isArray(v)&&Object.hasOwn(v,"$bigint")){
   if(Object.keys(v).length!==1||typeof v.$bigint!=="string"||! /^(0|[1-9]\d{0,99}|-[1-9]\d{0,99})$/.test(v.$bigint))throw Error("Invalid bigint tag");
   return BigInt(v.$bigint);
  }
  return v;
 });return {digest:env.sha256,data};
}
export function validateCapture(data:any,expected:{chainId:number;registry:string;slot:string}){
 const isHash=(x:unknown)=>typeof x==="string"&&/^0x[0-9a-f]{64}$/i.test(x);
 if(!data||data.schemaVersion!==1||data.chainId!==expected.chainId||typeof data.registry!=="string"||data.registry.toLowerCase()!==expected.registry.toLowerCase()||data.slot!==expected.slot)throw Error("Capture does not match expected chain/registry/slot");
 if(typeof data.blockNumber!=="bigint"||data.blockNumber<=0n||!isHash(data.blockHash)||typeof data.nextConfigId!=="bigint"||data.nextConfigId<=0n||!Array.isArray(data.ids)||!Array.isArray(data.records)||data.ids.length<1||data.ids.length>24||data.ids.length!==data.records.length)throw Error("Invalid capture metadata or coverage");
 const ids=new Set<string>();
 for(let i=0;i<data.ids.length;i++){
  const id=data.ids[i],r=data.records[i];if(typeof id!=="bigint"||id<=0n||ids.has(id.toString())||r?.id!==id)throw Error("Duplicate or mismatched Config identity");ids.add(id.toString());
  if(r.kind==="read-error"){if(typeof r.reason!=="string")throw Error("Invalid read error");continue}
  if(r.kind==="not-registered"){if(id<data.nextConfigId)throw Error("Registered ID misclassified");continue}
  if(r.kind!=="snapshot"||id>=data.nextConfigId||r.snapshot?.configId!==id||!isHash(r.snapshot?.configHash)||typeof r.snapshot?.enabled!=="boolean"||!r.snapshot.config||!Array.isArray(r.snapshot.segments))throw Error("Invalid captured Config");
 }
 return data;
}
