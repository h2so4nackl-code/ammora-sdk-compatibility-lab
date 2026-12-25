import {readFile,readdir,lstat} from "node:fs/promises";
import {join,relative,sep} from "node:path";
import {isDeepStrictEqual} from "node:util";
import {sha} from "../../lab/artifact-provenance.mjs";
import {checkCounts,testCounts,checkGate,checkReplay} from "../../lab/qualification-controls.mjs";
const fail=message=>{throw Error(message)};
export const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const eq=(a,b,label)=>{if(!isDeepStrictEqual(a,b))fail(label+" differs");};
function safePath(path){
 if(typeof path!=="string"||path.length>500||path.includes("\\")||path.includes(":")||/[\u0000-\u001f]/.test(path)||path.split("/").some(part=>!part||part==="."||part===".."))fail("Unsafe manifest path");
 return path;
}
async function regularBytes(path){const s=await lstat(path);if(!s.isFile()||s.isSymbolicLink()||s.size>16*1024*1024)fail("Not a bounded regular evidence file");return readFile(path);}
export async function verifyManifest(root){
 const rootStat=await lstat(root);if(!rootStat.isDirectory()||rootStat.isSymbolicLink())fail("Evidence root is not a physical directory");
 const manifest=await regularBytes(join(root,"SHA256SUMS.txt"));
 const entries=new Map();
 for(const line of manifest.toString("utf8").trimEnd().split(/\r?\n/)){
  const m=/^([0-9a-f]{64})  (\S.*)$/.exec(line);if(!m)fail("Malformed evidence manifest");
  const key=safePath(m[2]);if(key==="SHA256SUMS.txt"||entries.has(key))fail("Repeated or self-referential manifest entry");entries.set(key,m[1]);
 }
 if(!entries.size||entries.size>4000)fail("Manifest coverage outside checked bounds");
 const observed=new Set();
 async function walk(dir){
  for(const name of await readdir(dir)){
   const f=join(dir,name),s=await lstat(f),key=relative(root,f).split(sep).join("/");
   if(s.isSymbolicLink())fail("Symlink in evidence: "+key);
   if(s.isDirectory())await walk(f);
   else if(s.isFile()){
    if(key==="SHA256SUMS.txt")continue;
    if(!entries.has(key))fail("Unlisted evidence: "+key);
    if(sha(await regularBytes(f))!==entries.get(key))fail("Digest mismatch: "+key);
    observed.add(key);
   }else fail("Special evidence file: "+key);
  }
 }
 await walk(root);
 if(observed.size!==entries.size)fail("Missing manifested evidence");
 return {files:observed.size,manifestSha256:sha(manifest),entries};
}
const json=async(root,name)=>JSON.parse((await regularBytes(join(root,name))).toString("utf8"));
const counters={labMjs:[38,38,0,"lab-mjs-tests.log"],snapshot:[9,9,0,"snapshot-tests.log"],issue10Negative:[11,9,2,"issue10-negative.log"],"issue10-043":[11,11,0,"issue10-043.log"],"issue10-044":[11,11,0,"issue10-044.log"]};
const stages=["source-and-fixture-integrity","exact-installed-package-inventory","lab-tests","upgrade-controls","issue10-regression-controls","offline-replay-controls","post-run-package-integrity"];
const expectedTotals={positiveTests:69,expectedNegativeControl:{tests:11,pass:9,expectedFailures:2},totalTestExecutions:80,unexpectedFailures:0,replayRows:43};
const knownFiles=["control.log","gate-control/runtime-witness.json","gate-control/SHA256SUMS.txt","gate-control/upgrade-report.json","gate-control/upgrade-report.md","gate-upgrade/runtime-witness.json","gate-upgrade/SHA256SUMS.txt","gate-upgrade/upgrade-report.json","gate-upgrade/upgrade-report.md","issue10-043.log","issue10-044.log","issue10-negative.log","lab-mjs-tests.log","qualification.json","qualification.md","replay-043.json","replay-044.json","snapshot-tests.log","upgrade.log"].sort();
/** Verify a complete historical v1 reference report against pinned kit inputs. No claims of signatures/authenticity. */
export async function verifyReference(dir,kit){
 const manifest=await verifyManifest(dir);
 eq([...manifest.entries.keys()].sort(),knownFiles,"Reference report coverage");
 await verifyManifest(join(dir,"gate-control"));await verifyManifest(join(dir,"gate-upgrade"));
 const report=await json(dir,"qualification.json"),pins=await json(kit,"pins.json");
 if(report.schemaVersion!==1||report.toolVersion!=="1.0.0"||report.qualification!=="PASS_REPRODUCED_REFERENCE"||report.sdkUpgrade!=="BLOCK_UPGRADE")fail("No complete reproduced reference qualification");
 eq(report.stages.map(s=>[s.name,s.status]),stages.map(name=>[name,"PASS"]),"Stages");
 eq(report.host,{node:pins.node,platform:pins.platform,arch:pins.arch},"Host");
 eq(report.stages[0].revision,pins.upstreamRevision,"Source revision");eq(report.stages[0].source,pins.consumer,"Source tree");
 const profiles=Object.fromEntries(Object.entries(pins.profiles).map(([v,p])=>[v,{manifestSha256:p.manifestSha256,lockSha256:p.lockSha256,installed:p.installed}]));
 eq(report.artifacts,profiles,"Artifacts");eq(report.stages[1].packages,[22,22],"Installed package count");eq(report.stages[2].tests,47,"Lab test count");
 const counts={};
 for(const [name,[tests,pass,failCount,file]] of Object.entries(counters)){
  const text=(await regularBytes(join(dir,file))).toString("utf8"),actual=testCounts(text);
  checkCounts(actual,{tests,pass,fail:failCount});counts[name]=actual;
  if(name==="issue10Negative"){
   for(const expected of ["✖ issue #10: atomic preview accepts a reviewed receiver replacing a zero template placeholder","✖ issue #10: reviewed recipients replace zero template placeholders before derivation validation","Ammora V4 fee, recipient, vesting, or migration policy is invalid"])if(!text.includes(expected))fail("Expected regression witness absent");
  }
 }
 eq(report.counts,counts,"Reported test counts");eq(report.totals,expectedTotals,"Totals");
 const control=await json(dir,"gate-control/upgrade-report.json"),upgrade=await json(dir,"gate-upgrade/upgrade-report.json"),reference=await json(kit,"evidence/upgrade/upgrade-report.json");
 eq(control.surface,await json(dir,"gate-control/runtime-witness.json"),"Control runtime witness");eq(upgrade.surface,await json(dir,"gate-upgrade/runtime-witness.json"),"Upgrade runtime witness");
 const gate=checkGate(control,upgrade,reference);
 for(const p of [control,upgrade]){
  for(const [role,id] of [["baseline","043"],["candidate",p===control?"043":"044"]]){
   eq(p[role].lockSha256,pins.profiles[id].lockSha256,role+" lock");eq(p[role].source,p.baseline.source,role+" source");
  }
 }
 eq(gate,report.gate,"Gate summary");eq(report.stages[3],{name:"upgrade-controls",status:"PASS",...gate},"Gate stage");
 eq(report.stages[4],{name:"issue10-regression-controls",status:"PASS",negativeExpectedFailures:2,positivePassed:22},"Issue10 stage");
 const replay=checkReplay(await json(dir,"replay-043.json"),await json(dir,"replay-044.json"),await json(kit,"evidence/v02-replay-043.json"),await json(kit,"evidence/v02-replay-044.json"));
 eq(replay,report.replay,"Replay summary");eq(report.stages[5],{name:"offline-replay-controls",status:"PASS",configs:replay.configs,rows:replay.identicalRows,histogram:replay.histogram},"Replay stage");
 const facts={schemaVersion:2,sourceRevision:pins.upstreamRevision,sourceSha256:pins.consumer.sha256,profiles:Object.fromEntries(Object.entries(profiles).map(([v,p])=>[v,{lock:p.lockSha256,installed:p.installed.sha256}])),host:report.host,qualification:report.qualification,sdkUpgrade:report.sdkUpgrade,counts,gate,diagnostics:upgrade.diff.introduced,replay,replayRowsSha256:sha(canonical((await json(dir,"replay-043.json")).rows))};
 return {status:"VERIFIED_REFERENCE_CONTENT",manifestFiles:manifest.files,manifestSha256:manifest.manifestSha256,semanticSha256:sha(canonical(facts)),facts,scope:"Integrity and consistency against pinned fixture, not signature/authenticity or a new execution."};
}
export function compareVerified(a,b){
 if(a.status!=="VERIFIED_REFERENCE_CONTENT"||b.status!=="VERIFIED_REFERENCE_CONTENT")fail("Only verified reference evidence can be compared");
 return {status:a.semanticSha256===b.semanticSha256?"SEMANTIC_MATCH":"SEMANTIC_DIFFERENCE",baseline:a.semanticSha256,candidate:b.semanticSha256,manifestMatches:a.manifestSha256===b.manifestSha256,scope:"Observed facts only; log durations and whitespace do not change the semantic digest."};
}
