/** Compare the SDK runtime surface used by a public examples checkout. Never loads wallet keys. */
import ts from "typescript";
import { readdir, readFile, realpath } from "node:fs/promises";
import { join, relative, resolve, isAbsolute, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
const ROOT="@ammora-protocol/sdk";
const trackedMethods=[["AmmoraV4LaunchCurveClient","inspectExactInputAtBlock"]];
async function* walk(dir){for(const e of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){if(e.isSymbolicLink()||e.name==="node_modules"||e.name.startsWith("."))continue;const p=join(dir,e.name);if(e.isDirectory())yield* walk(p);else if(e.name.endsWith(".ts")&&!e.name.endsWith(".baseline.ts")&&!e.name.endsWith(".d.ts"))yield p;}}
export function namedImports(text,file){
 const ast=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
 const out=[];
 for(const node of ast.statements){
  if(!ts.isImportDeclaration(node)||!ts.isStringLiteral(node.moduleSpecifier))continue;
  const module=node.moduleSpecifier.text;
  if(module!==ROOT&&!module.startsWith(ROOT+"/"))continue;
  const cl=node.importClause;
  if(!cl||cl.isTypeOnly)continue;
  if(cl.name)out.push({module,name:"default",file});
  if(cl.namedBindings&&ts.isNamedImports(cl.namedBindings))
   for(const el of cl.namedBindings.elements)if(!el.isTypeOnly)out.push({module,name:(el.propertyName??el.name).text,file});
 }
 return out;
}
async function loadPackage(dir,modules){
 const root=await realpath(join(dir,"node_modules",ROOT));
 const pkg=JSON.parse(await readFile(join(root,"package.json"),"utf8"));
 if(pkg.name!==ROOT)throw Error("Not an Ammora SDK package");
 const loaded={};const artifact={};
 for(const m of modules){
  const key=m===ROOT?".":"."+m.slice(ROOT.length);
  const target=pkg.exports?.[key]?.import;
  if(typeof target!=="string"||!target.startsWith("./dist/"))throw Error("Missing published ESM entry: "+m);
  const abs=await realpath(resolve(root,target));
  const rel=relative(root,abs);if(!rel||rel===".."||rel.startsWith(".."+sep)||isAbsolute(rel))throw Error("Package entry escapes SDK directory");
  const content=await readFile(abs);
  artifact[m]={relativePath:relative(root,abs),sha256:createHash("sha256").update(content).digest("hex")};
  loaded[m]=await import(pathToFileURL(abs).href);
 }
 return {version:pkg.version,artifact,loaded};
}
export function compare(uses,baseline,candidate,methods=trackedMethods){
 const missing=[],alreadyMissing=[],typeChanges=[];
 const groups=new Map();
 for(const u of uses){const key=u.module+"#"+u.name;const v=groups.get(key)??{module:u.module,name:u.name,files:[]};if(!v.files.includes(u.file))v.files.push(u.file);groups.set(key,v);}
 for(const v of groups.values()){
  const a=typeof baseline[v.module]?.[v.name],b=typeof candidate[v.module]?.[v.name];
  if(a==="undefined")alreadyMissing.push({...v,baselineType:a,candidateType:b});
  else if(b==="undefined")missing.push({...v,baselineType:a,candidateType:b});
  else if(a!==b)typeChanges.push({...v,baselineType:a,candidateType:b});
 }
 const methodResults=methods.map(([className,name])=>({className,name,baselineType:typeof baseline[ROOT]?.[className]?.prototype?.[name],candidateType:typeof candidate[ROOT]?.[className]?.prototype?.[name]}));
 return {distinctRuntimeImports:groups.size,missing,alreadyMissing,typeChanges,methodResults,compatibleAtCheckedSurface:missing.length===0&&alreadyMissing.length===0&&typeChanges.length===0&&methodResults.every(x=>x.baselineType===x.candidateType&&x.baselineType==="function")};
}
export async function inspect(examples,baselineDir,candidateDir){
 const uses=[];let files=0;for(const dir of ["src","extensions","tests"]){for await(const f of walk(join(examples,dir))){files++;uses.push(...namedImports(await readFile(f,"utf8"),relative(examples,f)));}}
 const modules=[...new Set([ROOT,...uses.map(x=>x.module)])].sort();
 const a=await loadPackage(baselineDir,modules),b=await loadPackage(candidateDir,modules);
 return {schemaVersion:1,scope:"Runtime named imports and selected prototype methods; not an audit or complete API/behavior/typecheck. Type-only imports, dynamic usage and unlisted methods are excluded.",files,baselineVersion:a.version,candidateVersion:b.version,baselineArtifacts:a.artifact,candidateArtifacts:b.artifact,...compare(uses,a.loaded,b.loaded)};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);
 if(args.length!==3){console.error("Usage: node lab/release-gate.mjs EXAMPLES BASELINE_INSTALL CANDIDATE_INSTALL");process.exitCode=2;}
 else try {const result=await inspect(...args);console.log(JSON.stringify(result,null,2));if(!result.compatibleAtCheckedSurface)process.exitCode=1;}catch(e){console.error(e.message);process.exitCode=2;}
}
