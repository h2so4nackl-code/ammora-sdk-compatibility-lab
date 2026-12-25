import {readdir,lstat,readFile} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {sha,treeIdentity,assertIdentity} from '../../lab/artifact-provenance.mjs';
export const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export async function inspect(root,pin){
 assertIdentity(await treeIdentity(root),{files:pin.files,bytes:pin.bytes,sha256:pin.sha256},'SDK file inventory');
 const files={};
 async function walk(d){for(const n of (await readdir(d)).sort()){const p=join(d,n),s=await lstat(p);if(s.isDirectory())await walk(p);else if(s.isFile())files[relative(root,p)]={bytes:s.size,sha256:sha(await readFile(p))};else throw Error('Unsupported file');}}
 await walk(root);
 const pkg=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
 if(pkg.name!=='@ammora-protocol/sdk'||pkg.version!==pin.version)throw Error('SDK package identity mismatch');
 const exports={};
 for(const [key,value] of Object.entries(pkg.exports)){
  if(!value||typeof value!=='object'||!['types','import'].every(k=>typeof value[k]==='string'&&value[k].startsWith('./dist/')&&files[value[k].slice(2)]))throw Error('Package export target missing');
  exports[key]={types:value.types,import:value.import};
 }
 return {version:pkg.version,license:pkg.license,dependencies:pkg.dependencies,exports,files};
}
export function delta(a,b){
 const changes=[];
 for(const key of [...new Set([...Object.keys(a),...Object.keys(b)])].sort()){
  const x=a[key],y=b[key];if(x===undefined)changes.push({key,status:'ADDED',after:y});
  else if(y===undefined)changes.push({key,status:'REMOVED',before:x});
  else if(stable(x)!==stable(y))changes.push({key,status:'CHANGED',before:x,after:y});
 }
 return changes;
}
export function inventoryReport(a,b){return {scope:'Installed SDK package file and entry-point identity, not vulnerability or license compliance audit',fileCounts:[Object.keys(a.files).length,Object.keys(b.files).length],files:delta(a.files,b.files),exports:delta(a.exports,b.exports),dependencies:delta(a.dependencies,b.dependencies),license:[a.license,b.license]};}
