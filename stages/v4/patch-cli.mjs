#!/usr/bin/env node
import {mkdir,mkdtemp,writeFile,readFile,realpath,symlink,rm,cp,copyFile} from "node:fs/promises";
import {resolve,dirname,join} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath,pathToFileURL} from "node:url";
import {spawnSync} from "node:child_process";
import {packageInventory,assertIdentity,sha,treeIdentity} from "../../lab/artifact-provenance.mjs";
import {testCounts,checkCounts} from "../../lab/qualification-controls.mjs";
import {fileInventory,verifyHeaders,checkScope} from "./patch-scope.mjs";
const here=dirname(fileURLToPath(import.meta.url)),kit=resolve(here,"../..");
let workspace;
try{
 const args=process.argv.slice(2);if(args.length!==3)throw Error("Usage: node stages/v4/patch-cli.mjs BASE_043_NODE_MODULES CANDIDATE_044_NODE_MODULES NEW_REPORT_DIR");
 const [base,candidate,output]=args.map(x=>resolve(x));
 const pins=JSON.parse(await readFile(join(kit,"pins.json"),"utf8"));
 if(process.version!==pins.node||process.platform!==pins.platform||process.arch!==pins.arch)throw Error("Host differs from reference");
 await mkdir(output,{recursive:false});workspace=await mkdtemp(join(tmpdir(),"ammora-patch-review-"));
 const guard=pathToFileURL(join(kit,"lab/offline-guard-v1.mjs")).href,patch=join(kit,"fix-issue-10.patch");
 const patchContent=await readFile(patch,"utf8"),patchSha256=pins.files["fix-issue-10.patch"],paths=verifyHeaders(patchContent,patchSha256);
 assertIdentity(await treeIdentity(join(kit,"consumer")),pins.consumer,"Pinned source");
 const src=join(workspace,"fixture");await cp(join(kit,"consumer"),src,{recursive:true});
 const env={PATH:process.env.PATH??"",HOME:workspace,USERPROFILE:workspace,TMPDIR:workspace,TMP:workspace,TEMP:workspace,LANG:"C.UTF-8",TZ:"UTC",NO_COLOR:"1",NODE_OPTIONS:"--import="+guard,AMMORA_SEND:"0",AMMORA_RPC_URL:"http://offline.invalid",AMMORA_PRIVATE_KEY:""};
 function run(cmd,argv,cwd,expected=0){const r=spawnSync(cmd,argv,{cwd,env,encoding:"utf8",timeout:120000,maxBuffer:16*1024*1024});if(r.error||r.signal||r.status!==expected)throw Error("Unexpected "+cmd+" exit "+r.status+" (expected "+expected+"): "+String(r.stderr).split(workspace).join("<workspace>").slice(0,500));return {stdout:r.stdout.split(workspace).join("<workspace>"),stderr:r.stderr.split(workspace).join("<workspace>")};}
 const before=await fileInventory(src);
 run("git",["apply","--check",patch],src);run("git",["apply",patch],src);
 const after=await fileInventory(src),changes=checkScope(before,after);
 run("git",["apply","--reverse","--check",patch],src);run("git",["apply","--reverse",patch],src);
 assertIdentity(await treeIdentity(src),pins.consumer,"Reversed source tree");
 // Stale source control: a changed exact context line refuses application.
 const policyFile=join(src,"src/launch/team/policy.ts"),original=await readFile(policyFile,"utf8");
 await writeFile(policyFile,original.replace("const derived = deriveConfigFromTemplate(template, saleSupply, quoteThreshold);","const derived = deriveConfigFromTemplate(template, saleSupply + 1n, quoteThreshold);"));
 const stale=run("git",["apply","--check",patch],src,1);
 await writeFile(join(output,"stale-context.log"),stale.stdout+stale.stderr,{flag:"wx"});
 await writeFile(policyFile,original);assertIdentity(await treeIdentity(src),pins.consumer,"Restored source");
 run("git",["apply",patch],src);
 const profiles=[];
 for(const [id,provided] of [["043",base],["044",candidate]]){
  const lock=await readFile(join(kit,"profiles/package-lock-sdk"+id+".json")),manifest=await readFile(join(kit,"profiles/package-sdk"+id+".json")),pin=pins.profiles[id];
  if(sha(lock)!==pin.lockSha256||sha(manifest)!==pin.manifestSha256)throw Error("Profile lock or manifest changed");
  const modules=await realpath(provided),parsed=JSON.parse(lock);assertIdentity(await packageInventory(modules,parsed),pin.installed,"Patch profile "+id);
  const dir=join(workspace,id);await cp(src,dir,{recursive:true});await writeFile(join(dir,"package.json"),manifest);await writeFile(join(dir,"package-lock.json"),lock);await symlink(modules,join(dir,"node_modules"),"junction");await mkdir(join(dir,"review"));
  await copyFile(join(here,"patch-controls.test.ts"),join(dir,"review/patch-controls.test.ts"));await copyFile(join(here,"review-isolation.ts"),join(dir,"review/review-isolation.ts"));await copyFile(join(kit,"lab/policy.baseline.ts.txt"),join(dir,"src/launch/team/policy.baseline.ts"));
  const r=run(process.execPath,["--import","tsx","--test","--test-reporter=spec","review/patch-controls.test.ts"],dir);
  const counts=testCounts(r.stdout);checkCounts(counts,{tests:18,pass:18,fail:0});
  await writeFile(join(output,id+"-tests.log"),r.stdout+r.stderr,{flag:"wx"});
  assertIdentity(await packageInventory(modules,parsed),pin.installed,"Patch post-run "+id);
  profiles.push({id,lockSha256:pin.lockSha256,installedSha256:pin.installed.sha256,counts});
 }
 const report={schemaVersion:4,status:"PATCH_SCOPE_AND_LOCAL_CONTROLS_PASS",scope:"Local patch applicability, reverse restoration and unsigned synthetic planning only. No upstream change, wallet, signing or operation. Local originDigest is evidence, not on-chain approval.",sourceRevision:pins.upstreamRevision,sourceSha256:pins.consumer.sha256,patchSha256,paths,changes,reversedSourceSha256:pins.consumer.sha256,wrongContextRefused:true,profiles,testsPassed:profiles.reduce((sum,p)=>sum+p.counts.pass,0),observations:["Raw planner returns nested lockedBaseVesting by reference; the local isolated review boundary clones inputs and outputs.","Different template IDs/hashes can produce equivalent calldata and the same SDK reviewHash; the separate local originDigest binds template provenance without changing upstream reviewHash."]};
 await writeFile(join(output,"patch-review.json"),JSON.stringify(report,null,2)+"\n",{flag:"wx"});
 console.log(report.status+"; "+report.testsPassed+" tests");
}catch(e){console.error("INCONCLUSIVE: "+e.message);process.exitCode=2;}
finally{if(workspace)await rm(workspace,{recursive:true,force:true})}
