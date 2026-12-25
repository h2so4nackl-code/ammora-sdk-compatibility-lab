#!/usr/bin/env node
import {mkdir,readFile,writeFile,cp,copyFile,symlink,realpath,mkdtemp,rm,readdir} from "node:fs/promises";
import {dirname,join,resolve,relative} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {tmpdir} from "node:os";
import {spawnSync} from "node:child_process";
import {sha,treeIdentity,packageInventory,assertIdentity} from "./lab/artifact-provenance.mjs";
import {checkCounts,testCounts,checkGate,checkReplay} from "./lab/qualification-controls.mjs";
const root=dirname(fileURLToPath(import.meta.url));
const json=async path=>JSON.parse(await readFile(path,"utf8"));
const args=process.argv.slice(2);
if(args.length!==3){console.error("Usage: node qualify.mjs BASE_043_NODE_MODULES CANDIDATE_044_NODE_MODULES NEW_REPORT_DIR");process.exit(2);}
const [baseModules,candidateModules,output]=args.map(x=>resolve(x));
const report={schemaVersion:1,toolVersion:"1.0.0",qualification:"INCONCLUSIVE",sdkUpgrade:"INCONCLUSIVE",scope:"Pinned public example compatibility fixture; local static/unsigned replay only. No signing, wallet, live RPC, deployment, independent security audit or production readiness.",stages:[],counts:{},host:{node:process.version,platform:process.platform,arch:process.arch}};
let workspace,created=false;
const mkText=async(name,value)=>writeFile(join(output,name),value,{flag:"wx"});
const step=(name,detail={})=>report.stages.push({name,status:"PASS",...detail});
const cleanMessage=e=>String(e?.message??e).split(workspace??root).join("<workspace>").split(root).join("<kit>").split(baseModules).join("<base-install>").split(candidateModules).join("<candidate-install>").split(output).join("<reports>").slice(0,2000);
try{
 await mkdir(output,{recursive:false});created=true;
 const pins=await json(join(root,"pins.json"));
 if(process.version!==pins.node||process.platform!==pins.platform||process.arch!==pins.arch)throw Error("Host differs from qualified reference: use Node "+pins.node+" on "+pins.platform+" "+pins.arch+"; no portability claim");
 assertIdentity(await treeIdentity(join(root,"consumer")),pins.consumer,"Consumer source tree");
 for(const [name,digest] of Object.entries(pins.files))if(sha(await readFile(join(root,name)))!==digest)throw Error("Pinned fixture changed: "+name);
 step("source-and-fixture-integrity",{revision:pins.upstreamRevision,source:pins.consumer});
 const profiles=[];
 workspace=await mkdtemp(join(tmpdir(),"ammora-qualify-"));
 const guardUrl=pathToFileURL(join(root,"lab/offline-guard-v1.mjs")).href;
 const env={PATH:process.env.PATH??"",HOME:workspace,USERPROFILE:workspace,TMPDIR:workspace,TMP:workspace,TEMP:workspace,LANG:"C.UTF-8",TZ:"UTC",NO_COLOR:"1",NODE_OPTIONS:"--import="+guardUrl,AMMORA_SEND:"0",AMMORA_RPC_URL:"http://offline.invalid",AMMORA_PRIVATE_KEY:""};
 const scrub=text=>text.split(workspace).join("<workspace>").split(root).join("<kit>").split(baseModules).join("<base-install>").split(candidateModules).join("<candidate-install>").split(output).join("<reports>");
 function execute(command,argv,{cwd=workspace,expected=0,timeout=120000}={}){
  const r=spawnSync(command,argv,{cwd,env,encoding:"utf8",timeout,maxBuffer:16*1024*1024,windowsHide:true});
  if(r.error||r.signal||r.status!==expected)throw Error("Unexpected child status for "+argv.filter(x=>!x.startsWith("/")).slice(0,5).join(" ")+": expected "+expected+", observed "+String(r.status)+" "+scrub(r.stderr??"").slice(0,400));
  return {stdout:scrub(r.stdout??""),stderr:scrub(r.stderr??""),exit:r.status};
 }
 for(const [version,provided] of [["043",baseModules],["044",candidateModules]]){
  const manifest=await readFile(join(root,"profiles/package-sdk"+version+".json"));
  const lock=await readFile(join(root,"profiles/package-lock-sdk"+version+".json"));
  const pin=pins.profiles[version];
  if(sha(manifest)!==pin.manifestSha256||sha(lock)!==pin.lockSha256)throw Error("Profile manifest or lock changed: "+version);
  const parsedLock=JSON.parse(lock);
  const modules=await realpath(provided);
  const actual=await packageInventory(modules,parsedLock);
  assertIdentity(actual,pin.installed,"SDK profile "+version+" installed bytes");
  const dir=join(workspace,version);
  await cp(join(root,"consumer"),dir,{recursive:true});
  await writeFile(join(dir,"package.json"),manifest);
  await writeFile(join(dir,"package-lock.json"),lock);
  // A local, freshly constructed source checkout uses the verified, unchanged fixture install.
  await symlink(modules,join(dir,"node_modules"),"junction");
  await cp(join(root,"lab"),join(dir,"lab"),{recursive:true});
  profiles.push({version,dir,modules,parsedLock,pin,actual});
 }
 report.artifacts=Object.fromEntries(profiles.map(p=>[p.version,{manifestSha256:p.pin.manifestSha256,lockSha256:p.pin.lockSha256,installed:p.actual}]));
 step("exact-installed-package-inventory",{packages:profiles.map(p=>p.actual.packageCount)});
 const [a,b]=profiles;
 const runNode=(argv,options)=>execute(process.execPath,argv,options);
 let r=runNode(["--test","--test-reporter=spec",...((await readdir(join(a.dir,"lab"))).filter(x=>x.endsWith(".test.mjs")).sort().map(x=>"lab/"+x))],{cwd:a.dir});
 await mkText("lab-mjs-tests.log",r.stdout+r.stderr);
 // TS snapshot tests have their own count; run together with .mjs next revision only if desired.
 const snapshotTests=runNode(["--import","tsx","--test","--test-reporter=spec","lab/snapshot.test.ts"],{cwd:a.dir});
 await mkText("snapshot-tests.log",snapshotTests.stdout+snapshotTests.stderr);
 report.counts.labMjs=testCounts(r.stdout);report.counts.snapshot=testCounts(snapshotTests.stdout);
 checkCounts(report.counts.labMjs,{tests:38,pass:38,fail:0});
 checkCounts(report.counts.snapshot,{tests:9,pass:9,fail:0});
 step("lab-tests",{tests:report.counts.labMjs.tests+report.counts.snapshot.tests});
 const gateEntry=join(a.dir,"lab/run-upgrade-gate.mjs");
 r=runNode([gateEntry,a.dir,a.dir,join(output,"gate-control")],{cwd:a.dir});await mkText("control.log",r.stdout+r.stderr);
 r=runNode([gateEntry,a.dir,b.dir,join(output,"gate-upgrade")],{cwd:a.dir,expected:1});await mkText("upgrade.log",r.stdout+r.stderr);
 report.gate=checkGate(await json(join(output,"gate-control/upgrade-report.json")),await json(join(output,"gate-upgrade/upgrade-report.json")),await json(join(root,"evidence/upgrade/upgrade-report.json")));
 step("upgrade-controls",report.gate);
 const files=["tests/atomic-team.test.ts","tests/team-recipients.test.ts"],policy="src/launch/team/policy.ts";
 const focused=p=>runNode(["--import","tsx","--test","--test-reporter=spec",...files],{cwd:p.dir});
 for(const p of profiles){
  execute("git",["apply","--check",join(root,"fix-issue-10.patch")],{cwd:p.dir});
  execute("git",["apply",join(root,"fix-issue-10.patch")],{cwd:p.dir});
  await copyFile(join(root,"lab/policy.baseline.ts.txt"),join(p.dir,"src/launch/team/policy.baseline.ts"));
 }
 // Negative control: the same new test cases must fail on the original policy.
 await copyFile(join(a.dir,policy),join(workspace,"patched-policy.ts"));
 await copyFile(join(root,"consumer",policy),join(a.dir,policy));
 r=runNode(["--import","tsx","--test","--test-reporter=spec",...files],{cwd:a.dir,expected:1});
 await mkText("issue10-negative.log",r.stdout+r.stderr);
 const negative=testCounts(r.stdout);checkCounts(negative,{tests:11,pass:9,fail:2});
 for(const label of ["atomic preview accepts a reviewed receiver replacing a zero template placeholder","reviewed recipients replace zero template placeholders before derivation validation"])if(!r.stdout.includes("✖ issue #10: "+label))throw Error("Expected issue #10 failure absent");
 if(!r.stdout.includes("Ammora V4 fee, recipient, vesting, or migration policy is invalid"))throw Error("Regression did not fail for the expected reason");
 report.counts.issue10Negative=negative;
 await copyFile(join(workspace,"patched-policy.ts"),join(a.dir,policy));
 for(const p of profiles){
  r=focused(p);const c=testCounts(r.stdout);checkCounts(c,{tests:11,pass:11,fail:0});report.counts["issue10-"+p.version]=c;
  await mkText("issue10-"+p.version+".log",r.stdout+r.stderr);
  const result=runNode(["--import","tsx","lab/config-doctor.ts","--replay",join(root,"evidence/v02-giwa-snapshot.json")],{cwd:p.dir});
  const data=JSON.parse(result.stdout);await mkText("replay-"+p.version+".json",JSON.stringify(data,null,2)+"\n");
 }
 step("issue10-regression-controls",{negativeExpectedFailures:2,positivePassed:22});
 report.replay=checkReplay(await json(join(output,"replay-043.json")),await json(join(output,"replay-044.json")),await json(join(root,"evidence/v02-replay-043.json")),await json(join(root,"evidence/v02-replay-044.json")));
 step("offline-replay-controls",{configs:report.replay.configs,rows:report.replay.identicalRows,histogram:report.replay.histogram});
 for(const p of profiles)assertIdentity(await packageInventory(p.modules,p.parsedLock),p.pin.installed,"Post-run SDK profile "+p.version);
 step("post-run-package-integrity");
 report.totals={positiveTests:69,expectedNegativeControl:{tests:11,pass:9,expectedFailures:2},totalTestExecutions:80,unexpectedFailures:0,replayRows:43};
 report.qualification="PASS_REPRODUCED_REFERENCE";report.sdkUpgrade="BLOCK_UPGRADE";
 process.exitCode=1; // Never signal upgrade green.
}catch(e){
 report.error=cleanMessage(e);report.qualification="INCONCLUSIVE";report.sdkUpgrade="INCONCLUSIVE";process.exitCode=2;
 console.error(report.error);
}finally{
 if(workspace)await rm(workspace,{recursive:true,force:true});
 if(created){
  await mkText("qualification.json",JSON.stringify(report,null,2)+"\n");
  const lines=["# Ammora SDK Compatibility Lab 1.0","","Qualification: **"+report.qualification+"**","SDK upgrade: **"+report.sdkUpgrade+"**","",report.scope,"",...report.stages.map(s=>"- "+s.name+": "+s.status)];
  if(report.gate)lines.push("", "Gate: "+report.gate.introducedDiagnostics+" introduced TypeScript diagnostics; "+report.gate.missingExports.length+" missing runtime exports, "+report.gate.changedMethods.length+" changed method.");
  if(report.totals)lines.push("",report.totals.positiveTests+" positive test executions passed; negative control: 9 passed and 2 intentionally failed; 80 total executions, zero unexpected failures.");
  if(report.replay)lines.push("",report.replay.identicalRows+" / "+report.replay.comparedRows+" exact replay rows; "+JSON.stringify(report.replay.histogram));
  if(report.error)lines.push("","INCONCLUSIVE: "+report.error);
  lines.push("","Exit 1 is the reproduced, intentionally BLOCKED upgrade; exit 2 is incomplete or invalid evidence. This does not qualify a live launch.","");
  await mkText("qualification.md",lines.join("\n"));
  const files=[];
  async function walk(dir){for(const d of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const f=join(dir,d.name);if(d.isDirectory())await walk(f);else files.push(f);}}
  await walk(output);const manifest=[];for(const f of files)manifest.push(sha(await readFile(f))+"  "+relative(output,f).replaceAll("\\","/"));
  await mkText("SHA256SUMS.txt",manifest.join("\n")+"\n");
  console.log(report.qualification+" / "+report.sdkUpgrade+"; report saved.");
 }
}
