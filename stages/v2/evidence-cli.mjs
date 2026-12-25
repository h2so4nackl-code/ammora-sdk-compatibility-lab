#!/usr/bin/env node
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {verifyReference,compareVerified} from "./report-evidence.mjs";
const kit=resolve(dirname(fileURLToPath(import.meta.url)),"../..");
try{
 const [mode,...args]=process.argv.slice(2);
 if(mode==="verify"&&args.length===1)console.log(JSON.stringify(await verifyReference(resolve(args[0]),kit),null,2));
 else if(mode==="compare"&&args.length===2){
  const [a,b]=await Promise.all(args.map(x=>verifyReference(resolve(x),kit)));
  const c=compareVerified(a,b);console.log(JSON.stringify(c,null,2));if(c.status!=="SEMANTIC_MATCH")process.exitCode=1;
 }else throw Error("Usage: node stages/v2/evidence-cli.mjs verify REPORT_DIR | compare REPORT_A REPORT_B");
}catch(e){console.error("INCONCLUSIVE: "+e.message);process.exitCode=2;}
