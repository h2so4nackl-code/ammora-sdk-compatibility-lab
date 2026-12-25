import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,cp,rm,readFile,writeFile,readdir,symlink} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve,dirname,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {sha} from "../../lab/artifact-provenance.mjs";
import {verifyManifest,verifyReference,compareVerified,canonical} from "./report-evidence.mjs";
const kit=resolve(dirname(fileURLToPath(import.meta.url)),"../.."),source=join(kit,"evidence/v1-reference");
async function copy(run){const temp=await mkdtemp(join(tmpdir(),"evidence-v2-")),d=join(temp,"report");try{await cp(source,d,{recursive:true});return await run(d)}finally{await rm(temp,{recursive:true,force:true})}}
async function manifest(d){
 const lines=[];async function walk(dir){for(const x of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const f=join(dir,x.name);if(x.isDirectory())await walk(f);else if(f!==join(d,"SHA256SUMS.txt"))lines.push(sha(await readFile(f))+"  "+relative(d,f).replaceAll("\\","/"))}}
 await walk(d);await writeFile(join(d,"SHA256SUMS.txt"),lines.join("\n")+"\n")
}
async function mutate(d,name,fn){const f=join(d,name),data=JSON.parse(await readFile(f));fn(data);await writeFile(f,JSON.stringify(data,null,2)+"\n")}
test("real v1 report verifies exact 19 manifested files",async()=>{const r=await verifyReference(source,kit);assert.equal(r.status,"VERIFIED_REFERENCE_CONTENT");assert.equal(r.manifestFiles,19);assert.equal(r.facts.sdkUpgrade,"BLOCK_UPGRADE")});
test("canonical facts ignore object key ordering",()=>assert.equal(canonical({z:1,a:{d:2,b:3}}),canonical({a:{b:3,d:2},z:1})));
test("elapsed duration changes manifest but not checked semantic facts",()=>copy(async d=>{const file=join(d,"lab-mjs-tests.log");await writeFile(file,(await readFile(file,"utf8")).replace(/ℹ duration_ms [\d.]+/,"ℹ duration_ms 12345"));await manifest(d);const a=await verifyReference(source,kit),b=await verifyReference(d,kit);const result=compareVerified(a,b);assert.equal(result.status,"SEMANTIC_MATCH");assert.equal(result.manifestMatches,false)}));
test("changed log without new digest is rejected",()=>copy(async d=>{await writeFile(join(d,"control.log"),"PASS");await assert.rejects(verifyReference(d,kit),/Digest mismatch/)}));
test("extra unlisted item is rejected",()=>copy(async d=>{await writeFile(join(d,"injected.log"),"pass");await assert.rejects(verifyManifest(d),/Unlisted/)}));
test("deleted evidence is rejected",()=>copy(async d=>{await rm(join(d,"control.log"));await assert.rejects(verifyManifest(d),/Missing/)}));
test("manifest traversal is rejected before resolving file",()=>copy(async d=>{const f=join(d,"SHA256SUMS.txt");await writeFile(f,await readFile(f,"utf8")+"0".repeat(64)+"  ../outside\n");await assert.rejects(verifyManifest(d),/Unsafe/)}));
test("duplicate manifest path is refused",()=>copy(async d=>{const f=join(d,"SHA256SUMS.txt");const text=await readFile(f,"utf8");await writeFile(f,text+text.split("\n")[0]+"\n");await assert.rejects(verifyManifest(d),/Repeated/)}));
test("symlink evidence is refused",()=>copy(async d=>{await symlink(join(d,"control.log"),join(d,"linked.log"));await assert.rejects(verifyManifest(d),/Symlink/)}));
test("rehashed green verdict still refuses reference report",()=>copy(async d=>{await mutate(d,"qualification.json",x=>x.sdkUpgrade="PASS_CHECKED_SCOPE");await manifest(d);await assert.rejects(verifyReference(d,kit),/No complete/)}));
test("rehashed false test counters are refused",()=>copy(async d=>{await mutate(d,"qualification.json",x=>x.counts.labMjs.pass=39);await manifest(d);await assert.rejects(verifyReference(d,kit),/Reported test counts/)}));
test("rehashed artifact witness mismatch is refused",()=>copy(async d=>{await mutate(d,"qualification.json",x=>x.artifacts["044"].installed.sha256="0".repeat(64));await manifest(d);await assert.rejects(verifyReference(d,kit),/Artifacts/)}));
test("rehashed incomplete stage refuses report",()=>copy(async d=>{await mutate(d,"qualification.json",x=>x.stages[3].status="FAIL");await manifest(d);await assert.rejects(verifyReference(d,kit),/Stages/)}));
test("rehashed nested gate manifest cannot hide a changed reviewed diagnostic",()=>copy(async d=>{await mutate(d,"gate-upgrade/upgrade-report.json",x=>x.diff.introduced[0].message="different");await manifest(join(d,"gate-upgrade"));await manifest(d);await assert.rejects(verifyReference(d,kit),/diagnostic identity/)}));
test("rehashed replay row deletion fails despite equal artifact manifest",()=>copy(async d=>{await mutate(d,"replay-043.json",x=>x.rows.pop());await manifest(d);await assert.rejects(verifyReference(d,kit),/fixture result drift/)}));
test("unverified content cannot enter report comparison",()=>assert.throws(()=>compareVerified({},{}),/Only verified/));
