#!/usr/bin/env node
import {mkdir,mkdtemp,writeFile,readFile,realpath,symlink,rm} from "node:fs/promises";
import {resolve,dirname,join} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath,pathToFileURL} from "node:url";
import {spawnSync} from "node:child_process";
import {packageInventory,assertIdentity,sha} from "../../lab/artifact-provenance.mjs";
import {matrix} from "./matrix-core.mjs";
const here=dirname(fileURLToPath(import.meta.url)),kit=resolve(here,"../..");
let workspace;
try{
 const args=process.argv.slice(2);if(args.length!==3)throw Error("Usage: node stages/v3/capability-cli.mjs BASE_043_NODE_MODULES CANDIDATE_044_NODE_MODULES NEW_REPORT_DIR");
 const [base,candidate,output]=args.map(x=>resolve(x));
 const pins=JSON.parse(await readFile(join(kit,"pins.json"),"utf8"));
 if(process.version!==pins.node||process.platform!==pins.platform||process.arch!==pins.arch)throw Error("Host differs from reference");
 await mkdir(output,{recursive:false});
 workspace=await mkdtemp(join(tmpdir(),"ammora-capability-"));
 const guard=pathToFileURL(join(kit,"lab/offline-guard-v1.mjs")).href,specPath=join(here,"capabilities.json"),spec=JSON.parse(await readFile(specPath,"utf8")),profiles=[];
 for(const [id,provided] of [["043",base],["044",candidate]]){
  const lock=await readFile(join(kit,"profiles/package-lock-sdk"+id+".json")),manifest=await readFile(join(kit,"profiles/package-sdk"+id+".json")),pin=pins.profiles[id];
  if(sha(lock)!==pin.lockSha256||sha(manifest)!==pin.manifestSha256)throw Error("Profile lock or manifest changed");
  const modules=await realpath(provided),parsed=JSON.parse(lock);assertIdentity(await packageInventory(modules,parsed),pin.installed,"Capability profile "+id);
  const dir=join(workspace,id);await mkdir(dir);await writeFile(join(dir,"package.json"),manifest);await symlink(modules,join(dir,"node_modules"),"junction");
  const env={PATH:process.env.PATH??"",HOME:workspace,USERPROFILE:workspace,TMPDIR:workspace,TMP:workspace,TEMP:workspace,LANG:"C.UTF-8",TZ:"UTC",NO_COLOR:"1",NODE_OPTIONS:"--import="+guard,AMMORA_SEND:"0",AMMORA_RPC_URL:"http://offline.invalid",AMMORA_PRIVATE_KEY:""};
  const r=spawnSync(process.execPath,[join(here,"capability-worker.mjs"),dir,specPath],{cwd:dir,env,encoding:"utf8",timeout:120000,maxBuffer:16*1024*1024});
  if(r.error||r.signal||r.status!==0)throw Error("Capability worker failed for "+id+": "+String(r.stderr).split(workspace).join("<workspace>").slice(0,500));
  const result=JSON.parse(r.stdout);
  await writeFile(join(output,id+".json"),JSON.stringify(result,null,2)+"\n",{flag:"wx"});
  profiles.push({id,result,modules,parsed,pin});
 }
 const report=matrix(spec,profiles[0].result,profiles[1].result);
 for(const p of profiles)assertIdentity(await packageInventory(p.modules,p.parsed),p.pin.installed,"Capability post-run "+p.id);
 report.sourceRevision=pins.upstreamRevision;report.artifacts=Object.fromEntries(profiles.map(p=>[p.id,{lockSha256:p.pin.lockSha256,installedSha256:p.pin.installed.sha256}]));
 await writeFile(join(output,"matrix.json"),JSON.stringify(report,null,2)+"\n",{flag:"wx"});
 console.log(report.decision+"; "+report.checkedMembers+" checked, "+report.workflows.length+" workflows");
 process.exitCode=report.decision==="BLOCK_UPGRADE"?1:report.decision==="INCONCLUSIVE"?2:report.decision==="REVIEW_REQUIRED"?1:0;
}catch(e){console.error("INCONCLUSIVE: "+e.message);process.exitCode=2;}
finally{if(workspace)await rm(workspace,{recursive:true,force:true})}
