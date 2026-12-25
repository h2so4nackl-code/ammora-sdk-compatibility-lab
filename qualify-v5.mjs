#!/usr/bin/env node
import {mkdir,writeFile,readFile} from "node:fs/promises";
import {resolve,dirname,join} from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
import {deriveSummary,renderCsv,renderHtml,manifestText,verifyFinal} from "./stages/v5/release-core.mjs";
const kit=dirname(fileURLToPath(import.meta.url));
const args=process.argv.slice(2);
if(args.length!==3){console.error("Usage: node qualify-v5.mjs BASE_043_NODE_MODULES CANDIDATE_044_NODE_MODULES NEW_REPORT_DIR");process.exit(2);}
const [base,candidate,output]=args.map(x=>resolve(x));
let created=false;
try{
 await mkdir(output,{recursive:false});created=true;
 const pins=JSON.parse(await readFile(join(kit,"pins.json"),"utf8"));
 if(process.version!==pins.node||process.platform!==pins.platform||process.arch!==pins.arch)throw Error("Host differs from qualified reference");
 const env={PATH:process.env.PATH??"",HOME:output,USERPROFILE:output,LANG:"C.UTF-8",TZ:"UTC",NO_COLOR:"1",AMMORA_SEND:"0",AMMORA_PRIVATE_KEY:""};
 const scrub=t=>String(t??"").split(kit).join("<kit>").split(base).join("<baseline-install>").split(candidate).join("<candidate-install>").split(output).join("<report>");
 async function run(script,args,expected,log){
  const r=spawnSync(process.execPath,[script,...args],{cwd:kit,env,encoding:"utf8",timeout:180000,maxBuffer:16*1024*1024});
  await writeFile(join(output,log),scrub(r.stdout)+scrub(r.stderr),{flag:"wx"});
  if(r.error||r.signal||r.status!==expected)throw Error("Child "+script+" failed; expected "+expected+", observed "+String(r.status));
 }
 for(const [name,file] of [["v2","stages/v2/report-evidence.test.mjs"],["v3","stages/v3/matrix.test.mjs"],["v4","stages/v4/patch-scope.test.mjs"],["v5","stages/v5/release.test.mjs"]])await run("--test",["--test-reporter=spec",file],0,name+"-tests.log");
 await run(join(kit,"qualify.mjs"),[base,candidate,join(output,"reference")],1,"reference.log");
 await run(join(kit,"stages/v2/evidence-cli.mjs"),["compare",join(kit,"evidence/v1-reference"),join(output,"reference")],0,"reference-comparison.log");
 await run(join(kit,"stages/v3/capability-cli.mjs"),[base,candidate,join(output,"capability")],1,"capability.log");
 await run(join(kit,"stages/v4/patch-cli.mjs"),[base,candidate,join(output,"patch")],0,"patch.log");
 const summary=await deriveSummary(output,kit);
 await writeFile(join(output,"release.json"),JSON.stringify(summary,null,2)+"\n",{flag:"wx"});
 await writeFile(join(output,"dashboard.html"),renderHtml(summary),{flag:"wx"});
 await writeFile(join(output,"capabilities.csv"),renderCsv(summary),{flag:"wx"});
 await writeFile(join(output,"SHA256SUMS.txt"),await manifestText(output),{flag:"wx"});
 const verified=await verifyFinal(output,kit);
 console.log(summary.qualification+" / "+summary.sdkUpgrade+"; "+summary.totalTests+" test executions; verified "+verified.files+" files");
 process.exitCode=summary.exitCode;
}catch(e){
 const message=String(e.message).split(kit).join("<kit>").split(output).join("<report>").split(base).join("<baseline-install>").split(candidate).join("<candidate-install>");
 if(created){await writeFile(join(output,"INCONCLUSIVE.json"),JSON.stringify({schemaVersion:5,qualification:"INCONCLUSIVE",sdkUpgrade:"INCONCLUSIVE",exitCode:2,error:message},null,2)+"\n",{flag:"wx"}).catch(()=>{});}
 console.error("INCONCLUSIVE: "+message);process.exitCode=2;
}
