/** One command: local runtime scan + exact source/compiler comparison + report + checksums. */
import {inspect} from "./release-gate.mjs";
import {run,markdown,sha} from "./upgrade-gate.mjs";
import {mkdir,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
const args=process.argv.slice(2);
if(args.length!==3){console.error("Usage: node lab/run-upgrade-gate.mjs BASELINE_CHECKOUT CANDIDATE_CHECKOUT NEW_OUTPUT_DIR");process.exitCode=2;}
else try{
 const [base,candidate,output]=args.map(x=>resolve(x));
 // TypeScript is resolved from the baseline checkout which hosts this script.
 const witness=await inspect(base,base,candidate);
 const report=await run(base,candidate,witness);
 const files={"runtime-witness.json":JSON.stringify(witness,null,2)+"\n","upgrade-report.json":JSON.stringify(report,null,2)+"\n","upgrade-report.md":markdown(report)};
 const manifest=Object.entries(files).map(([name,value])=>sha(value)+"  "+name).join("\n")+"\n";
 await mkdir(output,{recursive:false});
 for(const [name,value] of Object.entries({...files,"SHA256SUMS.txt":manifest}))await writeFile(join(output,name),value,{flag:"wx"});
 console.log(report.decision.status+" — "+report.diff.introduced.length+" introduced TypeScript diagnostic(s), "+witness.missing.length+" missing runtime import(s)");
 process.exitCode=report.decision.status==="PASS_CHECKED_SCOPE"?0:report.decision.status==="BLOCK_UPGRADE"?1:2;
}catch(e){console.error(String(e.message).split("\n")[0]);process.exitCode=2;}
