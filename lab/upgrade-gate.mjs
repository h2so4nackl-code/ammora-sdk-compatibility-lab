import { readFile, readdir, realpath, mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve, relative, join, isAbsolute, sep } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
const SDK="@ammora-protocol/sdk";
const HEX64=/^[a-f0-9]{64}$/;
export function sha(data){return createHash("sha256").update(data).digest("hex");}
function norm(path){return path.split(sep).join("/");}
function within(root,path){const r=relative(root,path);return r!==""&&r!==".."&&!r.startsWith(".."+sep)&&!isAbsolute(r);}
function local(root,path){return within(root,path)?norm(relative(root,path)):"<external>";}
function safeText(message,roots){let m=String(message);for(const root of roots.filter(Boolean).sort((a,b)=>b.length-a.length)){m=m.split(root).join("<profile>");m=m.split(norm(root)).join("<profile>");}return m;}
async function* walk(dir,base){for(const e of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){if(e.name==="node_modules"||e.name.startsWith("."))continue;const p=join(dir,e.name);if(e.isSymbolicLink())throw Error("Symlink in consumer source: "+local(base,p));if(e.isDirectory())yield* walk(p,base);else if(/\.(ts|tsx|mts|cts|json)$/.test(e.name))yield p;}}
export async function sourceIdentity(root){const files=[];for(const dir of ["src","extensions","tests"]){for await(const path of walk(join(root,dir),root))files.push([norm(relative(root,path)),sha(await readFile(path))]);}for(const n of ["tsconfig.json"])files.push([n,sha(await readFile(join(root,n)))]);files.sort((a,b)=>a[0].localeCompare(b[0],"en"));return {fileCount:files.length,sha256:sha(JSON.stringify(files)),files};}
function sdkEntry(lock){const l=lock.packages?.["node_modules/"+SDK];if(!l||typeof l.version!=="string"||typeof l.integrity!=="string"||!l.integrity.startsWith("sha512-"))throw Error("Exact SDK lock entry unavailable");return l;}
export async function profile(root){
 const sourceRoot=await realpath(root),pkg=JSON.parse(await readFile(join(sourceRoot,"package.json"),"utf8"));
 const lockBytes=await readFile(join(sourceRoot,"package-lock.json"));
 const locked=sdkEntry(JSON.parse(lockBytes)),require=createRequire(join(sourceRoot,"package.json"));
 const sdkRoot=await realpath(join(sourceRoot,"node_modules",SDK));
 const sdkPkg=JSON.parse(await readFile(join(sdkRoot,"package.json"),"utf8"));
 if(sdkPkg.version!==locked.version||pkg.dependencies?.[SDK]!==locked.version)throw Error("SDK installed, locked and declared versions differ");
 const tsPath=require.resolve("typescript"),ts=require(tsPath);
 const lock=JSON.parse(lockBytes),compiler=lock.packages?.["node_modules/typescript"];
 if(compiler?.version!==ts.version)throw Error("TypeScript installed version differs from lock");
 const deps=Object.entries(lock.packages??{}).filter(([k])=>k&&k!=="node_modules/"+SDK).map(([k,v])=>[k,v.version??null,v.integrity??null]).sort((a,b)=>a[0].localeCompare(b[0],"en"));
 return {root:sourceRoot,ts,info:{sdkVersion:sdkPkg.version,sdkIntegrity:locked.integrity,lockSha256:sha(lockBytes),compilerVersion:ts.version,compilerSha256:sha(await readFile(tsPath)),nonSdkLockSha256:sha(JSON.stringify(deps)),source:await sourceIdentity(sourceRoot)}};
}
export function normalizedDiagnostic(ts,d,root,allRoots){
 let file="<global>",line=null,column=null;
 if(d.file){file=local(root,d.file.fileName);if(d.start!==undefined){const p=d.file.getLineAndCharacterOfPosition(d.start);line=p.line+1;column=p.character+1;}}
 return {code:d.code,category:ts.DiagnosticCategory[d.category],file,line,column,message:safeText(ts.flattenDiagnosticMessageText(d.messageText,"\n"),allRoots)};
}
export function compileProfile(p,roots=[]){
 const {ts,root}=p;const path=join(root,"tsconfig.json");
 const read=ts.readConfigFile(path,ts.sys.readFile);
 if(read.error)return {status:"setup-error",diagnostics:[normalizedDiagnostic(ts,read.error,root,roots)]};
 const parsed=ts.parseJsonConfigFileContent(read.config,ts.sys,root,{noEmit:true},path);
 const errors=parsed.errors.filter(d=>d.category===ts.DiagnosticCategory.Error);
 if(errors.length)return {status:"setup-error",diagnostics:errors.map(d=>normalizedDiagnostic(ts,d,root,roots))};
 const opts={...parsed.options,noEmit:true,incremental:false,composite:false,tsBuildInfoFile:undefined};
 const program=ts.createProgram({rootNames:parsed.fileNames,options:opts,projectReferences:parsed.projectReferences});
 const diagnostics=ts.getPreEmitDiagnostics(program).filter(d=>d.category===ts.DiagnosticCategory.Error).map(d=>normalizedDiagnostic(ts,d,root,roots));
 diagnostics.sort((a,b)=>key(a).localeCompare(key(b),"en"));
 return {status:diagnostics.length?"errors":"pass",diagnostics,rootFiles:parsed.fileNames.length};
}
export function key(d){return JSON.stringify([d.code,d.category,d.file,d.line,d.column,d.message]);}
export function diffDiagnostics(a,b){
 const previous=new Map(),next=new Map();
 for(const x of a)previous.set(key(x),x);for(const x of b)next.set(key(x),x);
 return {introduced:[...next].filter(([k])=>!previous.has(k)).map(([,v])=>v),resolved:[...previous].filter(([k])=>!next.has(k)).map(([,v])=>v),shared:[...next].filter(([k])=>previous.has(k)).map(([,v])=>v)};
}
export function decide(a,b,baseCompile,candidateCompile,surface){
 const blockers=[];
 if(a.source.sha256!==b.source.sha256)blockers.push("consumer source differs");
 if(a.compilerVersion!==b.compilerVersion||a.compilerSha256!==b.compilerSha256)blockers.push("compiler differs");
 if(a.nonSdkLockSha256!==b.nonSdkLockSha256)blockers.push("other dependency locks differ");
 if(baseCompile.status!=="pass")blockers.push("baseline not clean");
 if(candidateCompile.status==="setup-error")blockers.push("candidate setup error");
 if(!surface||surface.baselineVersion!==a.sdkVersion||surface.candidateVersion!==b.sdkVersion)blockers.push("runtime surface check missing or mismatched");
 if(blockers.length)return {status:"INCONCLUSIVE",blockers};
 return {status:candidateCompile.status==="pass"&&surface.compatibleAtCheckedSurface?"PASS_CHECKED_SCOPE":"BLOCK_UPGRADE",blockers:[]};
}
function stripFiles(p){const {files,...source}=p.source;return {...p,source};}
export function markdown(report){
 const esc=s=>String(s).replace(/[<>]/g,c=>c==="<"?"&lt;":"&gt;");
 const lines=["# Ammora SDK upgrade gate","","**"+report.decision.status+"**","", "Baseline: "+report.baseline.sdkVersion+" · Candidate: "+report.candidate.sdkVersion,"","Consumer source: "+report.baseline.source.sha256,"","TypeScript: "+report.baseline.compilerVersion+"","", "Baseline type errors: "+report.baseCompile.diagnostics.length+" · Candidate: "+report.candidateCompile.diagnostics.length,"","## Newly introduced diagnostics",""];
 for(const d of report.diff.introduced)lines.push("- TS"+d.code+" "+esc(d.file)+":"+d.line+" — "+esc(d.message).split("\n")[0]);
 if(!report.diff.introduced.length)lines.push("None observed.");
 lines.push("","## Runtime surface","");
 for(const m of report.surface.missing)lines.push("- Missing export: `"+m.name+"` ("+m.files.map(esc).join(", ")+")");
 for(const m of report.surface.methodResults.filter(x=>x.baselineType!==x.candidateType))lines.push("- Method changed: `"+m.className+"."+m.name+"` — "+m.baselineType+" → "+m.candidateType);
 if(report.decision.blockers.length)lines.push("","## Inconclusive blockers",...report.decision.blockers.map(x=>"- "+x));
 lines.push("","Scope: static consumer typecheck, runtime export/method presence, exact source and dependency-lock comparison. No SDK behavioral-equivalence, supply-chain security, on-chain execution or deployment claims.","");
 return lines.join("\n");
}
export async function run(baseDir,candidateDir,surfaceFile){
 const [a,b]=await Promise.all([profile(baseDir),profile(candidateDir)]);
 const roots=[a.root,b.root,await realpath(join(a.root,"node_modules")),await realpath(join(b.root,"node_modules"))];
 const baseCompile=compileProfile(a,roots),candidateCompile=compileProfile(b,roots);
 const surface=typeof surfaceFile==="string"?JSON.parse(await readFile(surfaceFile,"utf8")):surfaceFile;
 // Require the runtime witness to match the actual physical package entry files.
 for(const [p,artifacts] of [[a,surface.baselineArtifacts],[b,surface.candidateArtifacts]]){
  if(!artifacts||Object.keys(artifacts).length===0)throw Error("No runtime artifact witness");
  for(const entry of Object.values(artifacts)){
   const sdk=await realpath(join(p.root,"node_modules",SDK));
   const path=await realpath(join(sdk,entry.relativePath));
   if(!within(sdk,path)||!HEX64.test(entry.sha256)||sha(await readFile(path))!==entry.sha256)throw Error("Runtime artifact witness mismatch");
  }
 }
 const decision=decide(a.info,b.info,baseCompile,candidateCompile,surface);
 return {schemaVersion:2,scope:"Static consumer compilation and checked runtime surface, locally installed pinned profiles; no signing or network activity.",decision,baseline:stripFiles(a.info),candidate:stripFiles(b.info),baseCompile,candidateCompile,diff:diffDiagnostics(baseCompile.diagnostics,candidateCompile.diagnostics),surface,sourceManifest:a.info.source.files};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);
 if(args.length!==4){console.error("Usage: node upgrade-gate.mjs BASELINE_CHECKOUT CANDIDATE_CHECKOUT RUNTIME_JSON NEW_OUTPUT_DIR");process.exitCode=2;}
 else try{const [a,b,s,out]=args,r=await run(a,b,s);const reportJson=JSON.stringify(r,null,2)+"\n",reportMd=markdown(r);await mkdir(out,{recursive:false});await writeFile(join(out,"upgrade-report.json"),reportJson,{flag:"wx"});await writeFile(join(out,"upgrade-report.md"),reportMd,{flag:"wx"});console.log(r.decision.status);process.exitCode=r.decision.status==="PASS_CHECKED_SCOPE"?0:r.decision.status==="BLOCK_UPGRADE"?1:2;}catch(e){console.error(String(e.message).split("\n")[0]);process.exitCode=2;}
}
