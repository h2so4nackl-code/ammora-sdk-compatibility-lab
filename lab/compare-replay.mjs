import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {isDeepStrictEqual} from "node:util";
const hash=/^0x[0-9a-f]{64}$/i, sha=/^[0-9a-f]{64}$/;
export function compareReplay(a,b){
 if(a?.schemaVersion!==2||b?.schemaVersion!==2)throw Error("Unsupported replay schema");
 for(const k of ["chainId","registry","slot","blockNumber","blockHash","snapshotSha256","nextConfigId"])if(a[k]!==b[k])throw Error("Cannot compare different capture identities: "+k);
 if(a.chainId!==91342||typeof a.blockNumber!=="string"||!hash.test(a.blockHash)||!sha.test(a.snapshotSha256)||!Array.isArray(a.testedIds)||!Array.isArray(b.testedIds)||!isDeepStrictEqual(a.testedIds,b.testedIds))throw Error("Invalid or different capture coverage");
 const ids=new Set(a.testedIds);
 if(ids.size!==a.testedIds.length)throw Error("Duplicate Config IDs");
 const index=r=>{
  if(!Array.isArray(r)||r.length===0||r.length>100)throw Error("Invalid replay rows");
  const map=new Map(),covered=new Set();
  for(const x of r){
   if(!x||!ids.has(x.id)||typeof x.classification!=="string")throw Error("Row outside capture coverage");
   const key=JSON.stringify([x.id,x.sample??null]);
   if(map.has(key))throw Error("Duplicate replay row");map.set(key,x);covered.add(x.id);
  }
  if(covered.size!==ids.size)throw Error("Missing Config coverage");return map;
 };
 const first=index(a.rows),second=index(b.rows);
 const all=new Set([...first.keys(),...second.keys()]),different=[];
 let identical=0;
 for(const k of all){const p=first.get(k),q=second.get(k);if(isDeepStrictEqual(p,q))identical++;else different.push({id:JSON.parse(k)[0],sample:JSON.parse(k)[1],baseline:p??null,candidate:q??null});}
 const errors=[...a.rows,...b.rows].filter(x=>x.classification==="READ_OR_CHECK_ERROR"||x.classification==="REGRESSION");
 return {schemaVersion:1,snapshotSha256:a.snapshotSha256,blockNumber:a.blockNumber,blockHash:a.blockHash,baselineSdk:a.sdk,candidateSdk:b.sdk,configs:ids.size,identicalRows:identical,comparedRows:all.size,different,unresolvedRows:errors.length,status:errors.length?"INCONCLUSIVE":different.length?"DIFFERENCE":"MATCH_CHECKED_ROWS",scope:"Offline comparison only; matching rejected or disabled cases do not qualify deployment."};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{if(process.argv.length!==4)throw Error("Usage: node compare-replay.mjs BASELINE.json CANDIDATE.json");const [a,b]=await Promise.all(process.argv.slice(2).map(async p=>JSON.parse(await readFile(p,"utf8"))));const result=compareReplay(a,b);console.log(JSON.stringify(result,null,2));process.exitCode=result.status==="MATCH_CHECKED_ROWS"?0:result.status==="DIFFERENCE"?1:2;}catch(e){console.error(e.message);process.exitCode=2;}
}
