import {isDeepStrictEqual} from "node:util";
import {compareReplay} from "./compare-replay.mjs";
const fail=reason=>{throw Error(reason)};
export function testCounts(output){
 const get=name=>{const m=[...output.matchAll(new RegExp("^ℹ "+name+" (\\d+)\\r?$","gm"))];return m.length===1?Number(m[0][1]):fail("Missing or repeated test counter: "+name)};
 const counts=Object.fromEntries(["tests","pass","fail","cancelled","skipped","todo"].map(k=>[k,get(k)]));
 if(counts.tests!==counts.pass+counts.fail+counts.cancelled+counts.skipped+counts.todo)fail("Inconsistent test counters");
 return counts;
}
export function checkCounts(counts,expected){
 if(!isDeepStrictEqual(counts,{...expected,cancelled:0,skipped:0,todo:0}))fail("Test count or completion differs from expected");
}
const identity=d=>[d.code,d.category,d.file,d.line,d.column,d.message];
export function checkGate(control,upgrade,reference){
 if(control.decision.status!=="PASS_CHECKED_SCOPE"||control.baseCompile.diagnostics.length||control.candidateCompile.diagnostics.length||!control.surface.compatibleAtCheckedSurface)fail("Clean control was not clean");
 if(upgrade.decision.status!=="BLOCK_UPGRADE"||upgrade.baseCompile.diagnostics.length||upgrade.candidateCompile.diagnostics.length!==8||upgrade.diff.introduced.length!==8)fail("Known upgrade-negative fixture not reproduced");
 if(upgrade.baseline.sdkVersion!=="0.4.3"||upgrade.candidate.sdkVersion!=="0.4.4"||control.baseline.sdkVersion!=="0.4.3"||control.candidate.sdkVersion!=="0.4.3")fail("Unexpected SDK profile");
 if(!isDeepStrictEqual(upgrade.diff.introduced.map(identity),reference.diff.introduced.map(identity)))fail("Compiler diagnostic identity changed");
 const missing=upgrade.surface.missing.map(x=>x.module+"#"+x.name).sort();
 if(!isDeepStrictEqual(missing,reference.surface.missing.map(x=>x.module+"#"+x.name).sort())||missing.length!==2)fail("Runtime export loss differs");
 const methods=upgrade.surface.methodResults.filter(x=>x.baselineType!==x.candidateType);
 if(!isDeepStrictEqual(methods,reference.surface.methodResults.filter(x=>x.baselineType!==x.candidateType))||methods.length!==1)fail("Runtime method loss differs");
 if(upgrade.baseline.source.sha256!==reference.baseline.source.sha256||upgrade.candidate.source.sha256!==upgrade.baseline.source.sha256)fail("Consumer scope differs");
 return {control:control.decision.status,upgrade:upgrade.decision.status,introducedDiagnostics:8,missingExports:missing,changedMethods:methods};
}
export function checkReplay(a,b,referenceA,referenceB){
 for(const [x,y] of [[a,referenceA],[b,referenceB]]){
  if(x.sdk!==y.sdk||x.snapshotSha256!==y.snapshotSha256||x.blockHash!==y.blockHash||!isDeepStrictEqual(x.rows,y.rows))fail("Historical fixture result drift");
 }
 const report=compareReplay(a,b);
 if(report.status!=="MATCH_CHECKED_ROWS"||report.identicalRows!==43||report.comparedRows!==43||report.configs!==16)fail("Replay scope or equivalence changed");
 const histogram={};for(const r of a.rows)histogram[r.classification]=(histogram[r.classification]??0)+1;
 if(!isDeepStrictEqual(histogram,{BOTH_REJECT:20,DISABLED:4,UNSUPPORTED_MODE:3,UNCHANGED_PASS:16}))fail("Unexpected replay classifications");
 return {...report,histogram};
}
