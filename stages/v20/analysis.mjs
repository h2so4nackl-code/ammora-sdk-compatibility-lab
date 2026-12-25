import {readFile,readdir,lstat} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {sha,lockInventory} from '../../lab/artifact-provenance.mjs';
import {delta} from '../v6/inventory.mjs';
const sort = a=>[...a].sort();
export const keys=o=>sort(Object.keys(o));
// v11: installed dependency closure on pinned platform; range recorded, not independently resolved.
export async function dependencies(modules,lock){
 const installed=lockInventory(lock), nodes={},edges=[];
 for(const n of keys(installed)){
  const p=JSON.parse(await readFile(join(modules,n,'package.json'),'utf8'));
  if(p.name!==n||p.version!==installed[n].version)throw Error('Dependency identity changed');
  nodes[n]=p.version;
  for(const [kind,obj] of [['required',p.dependencies],['optional',p.optionalDependencies],['peer',p.peerDependencies]])for(const child of keys(obj??{})){
   if(kind==='required'&&Object.hasOwn(p.optionalDependencies??{},child))continue;
   const target=installed[child]?.version??null;
   if(kind==='required'&&!target)throw Error('Missing required dependency '+n+' '+child);
   edges.push({from:n,to:child,kind,range:obj[child],installed:target});
  }
 }
 return {nodes,edges};
}
// v12: declared license and physical notice text identities, no compliance conclusion.
export async function notices(modules,names){
 const result={};
 for(const n of sort(names)){
  const dir=join(modules,n),p=JSON.parse(await readFile(join(dir,'package.json'),'utf8')),files={};
  for(const f of sort(await readdir(dir)))if(/^(?:licen[cs]e|copying|notice|third.party.notices)(?:[._-].*)?$/i.test(f)){
   const path=join(dir,f),s=await lstat(path);
   if(!s.isFile()||s.isSymbolicLink())throw Error('Invalid notice file');
   files[f]={bytes:s.size,sha256:sha(await readFile(path))};
  }
  result[n]={declared:p.license??null,files};
 }
 return result;
}
// v13: whole runtime surface, per-entry-point counts and changed types.
export function runtime(a,b){
 return sort(new Set([...keys(a),...keys(b)])).map(key=>({key,counts:[keys(a[key]??{}).length,keys(b[key]??{}).length],changes:delta(a[key]??{},b[key]??{})}));
}
// v14: deterministic ABI signature wire identity, no deployed bytecode assertions.
export function wireInventory(abi,hash){
 const result={};
 for(const name of keys(abi)){
  result[name]={};
  for(const sig of keys(abi[name])){
   const pos=sig.indexOf(':'),kind=sig.slice(0,pos);
   if(!['function','event','error'].includes(kind))continue;
   const canonical=sig.slice(pos+1),h=hash(canonical);
   if(!/^0x[0-9a-f]{64}$/.test(h))throw Error('Invalid signature hash');
   result[name][sig]={wire:kind==='event'?h:h.slice(0,10),occurrences:abi[name][sig].length};
  }
 }
 return result;
}
// v15: compiler diagnostics grouped only by known witnessed symbol, unmatched retained.
export function diagnosticMap(diagnostics,witnesses){
 const groups={}, unmatched=[];
 for(const d of diagnostics){
  const found=witnesses.filter(x=>new RegExp('(^|[^A-Za-z0-9_$])'+x+'([^A-Za-z0-9_$]|$)').test(d.message));
  if(found.length!==1){unmatched.push(d);continue;}
  (groups[found[0]]??=[]).push(d);
 }
 return {groups,unmatched,total:diagnostics.length};
}
// v16: source AST identifier and string literal locations, not inferred call graph.
export async function references(root,ts,symbols){
 const rows=[];
 async function walk(dir){for(const x of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
  const path=join(dir,x.name);if(x.isDirectory())await walk(path);else if(x.isFile()&&/\.(?:ts|mts|cts|tsx)$/.test(x.name)){
   const source=ts.createSourceFile(path,await readFile(path,'utf8'),ts.ScriptTarget.Latest,true);
   const visit=node=>{if((ts.isIdentifier(node)||ts.isStringLiteral(node))&&symbols.includes(node.text)){
    const pos=source.getLineAndCharacterOfPosition(node.getStart(source));
    rows.push({file:relative(root,path),symbol:node.text,line:pos.line+1,column:pos.character+1,kind:ts.isIdentifier(node)?'identifier':'string'});
   }ts.forEachChild(node,visit);};visit(source);
  }
 }}
 await walk(root);return rows;
}
// v17: cross-check exported TypeScript declaration surfaces via compiler module symbol tables.
export function declarationSurface(ts,root,exports){
 const files=keys(exports).map(k=>join(root,exports[k].types)),p=ts.createProgram(files,{target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.NodeNext,moduleResolution:ts.ModuleResolutionKind.NodeNext,skipLibCheck:true,noEmit:true}),checker=p.getTypeChecker(),result={};
 for(const [i,key] of keys(exports).entries()){
  const source=p.getSourceFile(files[i]),sym=source&&checker.getSymbolAtLocation(source);
  if(!sym)throw Error('No module symbol '+key);
  result[key]=Object.fromEntries(checker.getExportsOfModule(sym).map(s=>{
   let resolved=s.flags&ts.SymbolFlags.Alias?checker.getAliasedSymbol(s):s;
   return [s.name,Boolean(resolved.flags&ts.SymbolFlags.Value)?'value':'type-or-namespace'];
  }).sort(([a],[b])=>a.localeCompare(b)));
 }
 return result;
}
// v18: explicit pure codec fixture with getter call encoding and decode only.
export function codec(v,abi){
 const names=['getSegments','getState','owner','totalSupply','balanceOf','decimals'];
 const rows=[];
 for(const [name,entries] of Object.entries(abi))for(const [sig,items] of Object.entries(entries)){
  if(!sig.startsWith('function:')||items.length!==1)continue;
  const item=items[0];if(!names.includes(item.name)||!['view','pure'].includes(item.stateMutability))continue;
  if((item.inputs??[]).some(x=>x.type!=='address'))continue;
  const args=(item.inputs??[]).map(()=> '0x0000000000000000000000000000000000000001');
  const data=v.encodeFunctionData({abi:[item],functionName:item.name,args});
  const decoded=v.decodeFunctionData({abi:[item],data});
  if(decoded.functionName!==item.name||JSON.stringify(decoded.args??[])!==JSON.stringify(args))throw Error('Codec roundtrip mismatch');
  rows.push({abi:name,signature:sig,data,roundtrip:true});
 }
 return rows.sort((a,b)=>(a.abi+a.signature).localeCompare(b.abi+b.signature));
}
// v19: review matrix derived from actual observed checks, contrast missing evidence from positive controls.
export function review(report){
 return [
  {group:'dependency',status:report.dependencies.delta.length?'REVIEW':'MATCH_CHECKED',count:report.dependencies.delta.length},
  {group:'license-metadata',status:report.notices.delta.length?'REVIEW':'MATCH_CHECKED',count:report.notices.delta.length},
  {group:'runtime-export',status:report.runtime.some(x=>x.changes.some(c=>c.status==='REMOVED'||c.status==='CHANGED'))?'BLOCK':'MATCH_CHECKED',count:report.runtime.reduce((n,x)=>n+x.changes.length,0)},
  {group:'abi-wire',status:report.wire.delta.length?'REVIEW':'MATCH_CHECKED',count:report.wire.delta.length},
  {group:'compile',status:report.diagnostics.total?'BLOCK':'MATCH_CHECKED',count:report.diagnostics.total},
  {group:'source-reference',status:'OBSERVED_ONLY',count:report.references.length},
  {group:'declarations',status:report.declarations.delta.some(x=>x.changes.length)?'REVIEW':'MATCH_CHECKED',count:report.declarations.delta.reduce((n,x)=>n+x.changes.length,0)},
  {group:'codec',status:report.codec.delta.length?'REVIEW':'MATCH_CHECKED',count:report.codec.delta.length},
  {group:'onchain-bytecode',status:'NOT_CHECKED',count:0},
  {group:'signing-or-funds',status:'NOT_CHECKED',count:0}
 ];
}
export function csv(rows){return 'group,status,count\n'+rows.map(r=>[r.group,r.status,r.count].map(x=>{if(!/^[a-zA-Z0-9_-]+$/.test(String(x)))throw Error('Unsafe CSV field');return x}).join(',')).join('\n')+'\n';}
