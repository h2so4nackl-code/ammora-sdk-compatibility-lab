import {createHash} from "node:crypto";
import {lstat,readdir,readFile,realpath} from "node:fs/promises";
import {join,relative,sep} from "node:path";
export const sha=data=>createHash("sha256").update(data).digest("hex");
const normalized=p=>p.split(sep).join("/");
const sorted=(a,b)=>a<b?-1:a>b?1:0;
/** Complete file identity: paths, sizes and SHA-256, no links or special files. */
export async function treeIdentity(root){
 const entries=[];
 async function walk(d){
  for(const name of (await readdir(d)).sort(sorted)){
   const path=join(d,name),stat=await lstat(path);
   if(stat.isSymbolicLink())throw Error("Symlink in governed tree: "+normalized(relative(root,path)));
   if(stat.isDirectory())await walk(path);
   else if(stat.isFile())entries.push([normalized(relative(root,path)),stat.size,sha(await readFile(path))]);
   else throw Error("Special file in governed tree: "+normalized(relative(root,path)));
  }
 }
 await walk(root);
 entries.sort((a,b)=>sorted(a[0],b[0]));
 return {files:entries.length,bytes:entries.reduce((n,x)=>n+x[1],0),sha256:sha(JSON.stringify(entries))};
}
function allowed(platform,list){return !list||(!list.includes("!"+platform)&&(list.includes(platform)||list.every(x=>x.startsWith("!"))));}
export function lockInventory(lock,platform=process.platform,arch=process.arch){
 if(lock.lockfileVersion!==3||!lock.packages?.[""])throw Error("Expected npm lockfile v3");
 const out={};
 for(const [key,value] of Object.entries(lock.packages)){
  if(!key)continue;
  if(!/^node_modules\/(?:@[a-zA-Z0-9._-]+\/)?[a-zA-Z0-9._-]+$/.test(key)||key.includes("..")||typeof value.version!=="string"||!/^sha512-[A-Za-z0-9+/]+={0,2}$/.test(value.integrity??""))throw Error("Unsupported package lock entry");
  if(!allowed(platform,value.os)||!allowed(arch,value.cpu)){if(!value.optional)throw Error("Required package incompatible with host");continue;}
  out[key.slice("node_modules/".length)]={version:value.version,integrity:value.integrity};
 }
 return out;
}
/** Inspect exact fixture installs; .bin and npm-generated bookkeeping are not loaded by the runner. */
export async function packageInventory(modules,lock){
 const root=await realpath(modules),expected=lockInventory(lock),actual=[];
 for(const n of (await readdir(root)).sort(sorted)){
  if(n===".bin"||n===".package-lock.json")continue;
  const path=join(root,n),s=await lstat(path);
  if(!s.isDirectory()||s.isSymbolicLink())throw Error("Unexpected entry in node_modules: "+n);
  if(n.startsWith("@"))for(const child of (await readdir(path)).sort(sorted))actual.push(n+"/"+child);
  else actual.push(n);
 }
 const names=Object.keys(expected).sort(sorted);
 if(JSON.stringify(actual.sort(sorted))!==JSON.stringify(names))throw Error("Installed package coverage differs from locked platform inventory");
 const packages={};
 for(const name of names){
  const path=join(root,name),s=await lstat(path);
  if(!s.isDirectory()||s.isSymbolicLink())throw Error("Package root must be a physical directory: "+name);
  const pkg=JSON.parse(await readFile(join(path,"package.json"),"utf8"));
  if(pkg.name!==name||pkg.version!==expected[name].version)throw Error("Installed package identity mismatch: "+name);
  packages[name]={...expected[name],...await treeIdentity(path)};
 }
 return {platform:process.platform,arch:process.arch,packageCount:names.length,packages,sha256:sha(JSON.stringify(packages))};
}
export function assertIdentity(actual,expected,label){
 if(!expected||JSON.stringify(actual)!==JSON.stringify(expected))throw Error(label+" differs from pinned artifact witness");
}
