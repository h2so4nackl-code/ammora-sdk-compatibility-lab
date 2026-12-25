#!/usr/bin/env node
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {verifyFinal} from "./stages/v5/release-core.mjs";
try{
 if(process.argv.length!==3)throw Error("Usage: node verify-v5.mjs REPORT_DIR");
 const kit=dirname(fileURLToPath(import.meta.url));
 const result=await verifyFinal(resolve(process.argv[2]),kit);console.log(JSON.stringify(result,null,2));
}catch(e){console.error("INCONCLUSIVE: "+e.message);process.exitCode=2;}
