import {delta,stable} from '../v6/inventory.mjs';
export function paramType(p){
 if(typeof p?.type!=='string')throw Error('Invalid ABI parameter');
 if(!p.type.startsWith('tuple'))return p.type;
 if(!Array.isArray(p.components))throw Error('Missing tuple components');
 return '('+p.components.map(paramType).join(',')+')'+p.type.slice(5);
}
export function abiEntries(abi){
 const result={};
 for(const e of abi){
  if(!['function','event','error','constructor','fallback','receive'].includes(e.type))throw Error('Unknown ABI entry type');
  const signature=e.type+':'+(e.name??'')+'('+ (e.inputs??[]).map(paramType).join(',')+')';
  (result[signature]??=[]).push(e);
 }
 for(const entries of Object.values(result))entries.sort((a,b)=>stable(a).localeCompare(stable(b)));
 return result;
}
export function inventory(ns){
 const o={};
 for(const [n,v] of Object.entries(ns).sort(([a],[b])=>a.localeCompare(b))){
  if(Array.isArray(v)&&v.length&&v.every(x=>x&&typeof x==='object'&&['function','event','error','constructor','fallback','receive'].includes(x.type)))o[n]=abiEntries(v);
 }
 return o;
}
export function abiReport(a,b){
 const added=Object.keys(b).filter(k=>!Object.hasOwn(a,k)).sort(),removed=Object.keys(a).filter(k=>!Object.hasOwn(b,k)).sort();
 const changed=Object.keys(a).filter(k=>Object.hasOwn(b,k)).sort().map(k=>({export:k,entries:delta(a[k],b[k])})).filter(x=>x.entries.length);
 return {scope:'Root SDK exported nonempty ABI arrays; compare signatures and metadata, not onchain bytecode',counts:[Object.keys(a).length,Object.keys(b).length],added,removed,changed};
}
