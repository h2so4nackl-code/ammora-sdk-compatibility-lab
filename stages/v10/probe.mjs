import {readFile,realpath} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {packageInventory,assertIdentity,sha} from '../../lab/artifact-provenance.mjs';
import {inspect,inventoryReport} from '../v6/inventory.mjs';
import {inventory,abiReport} from '../v7/abi.mjs';
import {importAudit} from '../v8/impact.mjs';
import {controls,compareBehavior} from '../v9/behavior.mjs';
const kit=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const pins=JSON.parse(await readFile(join(kit,'pins.json'),'utf8'));
if(process.version!==pins.node||process.platform!==pins.platform||process.arch!==pins.arch)throw Error('Host mismatch');
if(process.argv.length!==4)throw Error('Require both exact profiles');
const profiles=[];
for(const [i,id] of ['043','044'].entries()){
 const modules=await realpath(process.argv[i+2]),pin=pins.profiles[id],lockBuffer=await readFile(join(kit,'profiles/package-lock-sdk'+id+'.json'));
 if(sha(lockBuffer)!==pin.lockSha256)throw Error('Lock mismatch');
 const lock=JSON.parse(lockBuffer);
 assertIdentity(await packageInventory(modules,lock),pin.installed,'Pre-probe package identity');
 const root=join(modules,'@ammora-protocol/sdk'),files=await inspect(root,pin.installed.packages['@ammora-protocol/sdk']);
 const namespaces={},loaded={};
 for(const [key,entry] of Object.entries(files.exports)){
  loaded[key]=await import(pathToFileURL(join(root,entry.import)));
  namespaces[key]=Object.fromEntries(Object.keys(loaded[key]).sort().map(k=>[k,typeof loaded[key][k]]));
 }
 const ts=createRequire(join(modules,'typescript/package.json'))('typescript');
 const abi=inventory(loaded['.']),behavior=controls(loaded['.']);
 profiles.push({id,modules,lock,pin,ts,files,namespaces,abi,behavior});
}
const [a,b]=profiles;
const impact=await importAudit(join(kit,'consumer'),a.ts,[a.namespaces,b.namespaces]);
for(const p of profiles)assertIdentity(await packageInventory(p.modules,p.lock),p.pin.installed,'Post-probe package identity');
console.log(JSON.stringify({version:'10.0.0',sourceRevision:pins.upstreamRevision,v6:inventoryReport(a.files,b.files),v7:abiReport(a.abi,b.abi),v8:impact,v9:compareBehavior(a.behavior,b.behavior),witnesses:profiles.map(p=>({id:p.id,files:p.files,abi:p.abi,namespaces:p.namespaces,behavior:p.behavior}))},null,2));
