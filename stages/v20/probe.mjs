import {readReferenceV10} from '../v10/reference.mjs';
import {readFile,realpath} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {packageInventory,assertIdentity,sha,treeIdentity} from '../../lab/artifact-provenance.mjs';
import {delta} from '../v6/inventory.mjs';
import * as a from './analysis.mjs';
const kit=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const pins=JSON.parse(await readFile(join(kit,'pins.json'),'utf8'));
if(process.version!==pins.node||process.platform!==pins.platform||process.arch!==pins.arch||process.argv.length!==4)throw Error('Host or profile mismatch');
assertIdentity(await treeIdentity(join(kit,'consumer')),pins.consumer,'Consumer source');
const prior=JSON.parse(await readReferenceV10(kit));
const diagnostics=JSON.parse(await readFile(join(kit,'evidence/upgrade/upgrade-report.json'))).candidateCompile.diagnostics;
const symbols=['simulateAmmoraV4TerminalRecoveryAtBlock','verifyGiwaSepoliaAutoRouteFeeVaultAtBlock','inspectExactInputAtBlock'];
const profiles=[];
for(const [i,id] of ['043','044'].entries()){
 const modules=await realpath(process.argv[i+2]),pin=pins.profiles[id],bytes=await readFile(join(kit,'profiles/package-lock-sdk'+id+'.json'));
 if(sha(bytes)!==pin.lockSha256)throw Error('Lock mismatch');
 const lock=JSON.parse(bytes);assertIdentity(await packageInventory(modules,lock),pin.installed,'Pre-probe identity');
 const root=join(modules,'@ammora-protocol/sdk'),w=prior.witnesses[i],req=createRequire(join(modules,'typescript/package.json')),ts=req('typescript'),viem=req('viem');
 const deps=await a.dependencies(modules,lock),notices=await a.notices(modules,a.keys(deps.nodes));
 const decl=a.declarationSurface(ts,root,w.files.exports);
 const wire=a.wireInventory(w.abi,s=>viem.keccak256(viem.stringToHex(s))),codec=a.codec(viem,w.abi);
 const ns={};for(const [key,e] of Object.entries(w.files.exports)){const lib=await import(pathToFileURL(join(root,e.import)));ns[key]=Object.fromEntries(a.keys(lib).map(k=>[k,typeof lib[k]]));}
 assertIdentity(await packageInventory(modules,lock),pin.installed,'Post-probe identity');
 profiles.push({id,deps,notices,decl,wire,codec,ns,ts});
}
const [x,y]=profiles;
const result={version:'20.0.0',sourceRevision:pins.upstreamRevision,
 dependencies:{profiles:profiles.map(p=>p.deps),delta:delta(Object.fromEntries(x.deps.edges.map(e=>[[e.from,e.kind,e.to].join('|'),e])),Object.fromEntries(y.deps.edges.map(e=>[[e.from,e.kind,e.to].join('|'),e])))},
 notices:{profiles:profiles.map(p=>p.notices),delta:delta(x.notices,y.notices)},
 runtime:a.runtime(x.ns,y.ns),
 wire:{counts:profiles.map(p=>Object.values(p.wire).reduce((n,e)=>n+Object.keys(e).length,0)),delta:delta(x.wire,y.wire)},
 diagnostics:a.diagnosticMap(diagnostics,symbols),
 references:await a.references(join(kit,'consumer'),x.ts,symbols),
 declarations:{counts:profiles.map(p=>Object.fromEntries(Object.entries(p.decl).map(([k,v])=>[k,Object.keys(v).length]))),delta:a.runtime(x.decl,y.decl)},
 codec:{profiles:profiles.map(p=>p.codec),delta:delta(Object.fromEntries(x.codec.map(e=>[e.abi+'|'+e.signature,e])),Object.fromEntries(y.codec.map(e=>[e.abi+'|'+e.signature,e])))}
};
result.review=a.review(result);
console.log(JSON.stringify(result,null,2));
