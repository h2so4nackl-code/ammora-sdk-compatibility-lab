import {readFile,readdir,lstat} from "node:fs/promises";
import {join,relative,sep} from "node:path";
import {isDeepStrictEqual} from "node:util";
import {sha} from "../../lab/artifact-provenance.mjs";
import {testCounts,checkCounts} from "../../lab/qualification-controls.mjs";
import {verifyReference,compareVerified,canonical,verifyManifest} from "../v2/report-evidence.mjs";
import {matrix} from "../v3/matrix-core.mjs";
const fail=message=>{throw Error(message)};
const equal=(a,b,label)=>{if(!isDeepStrictEqual(a,b))fail(label+" differs");};
async function read(root,name){const path=join(root,name),s=await lstat(path);if(!s.isFile()||s.isSymbolicLink()||s.size>16*1024*1024)fail("Invalid evidence file: "+name);return readFile(path,"utf8")}
const json=async(root,name)=>JSON.parse(await read(root,name));
export const stageTests={"v2-tests.log":16,"v3-tests.log":14,"v4-tests.log":10,"v5-tests.log":12};
export function decideRelease(input){
 if(input.reference!=="PASS_REPRODUCED_REFERENCE"||input.matrix!=="BLOCK_UPGRADE"||input.patch!=="PATCH_SCOPE_AND_LOCAL_CONTROLS_PASS"||input.semantic!=="SEMANTIC_MATCH"||input.testsReady!==true)return {qualification:"INCONCLUSIVE",sdkUpgrade:"INCONCLUSIVE",exitCode:2};
 return {qualification:"PASS_REPRODUCED_REFERENCE",sdkUpgrade:"BLOCK_UPGRADE",exitCode:1};
}
export function csvCell(value){let text=String(value??"");if(/^[\s\u0000-\u001f]*[=+@-]/.test(text)||/^[\u0000-\u001f]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';}
export const escapeHtml=value=>String(value??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
export function renderCsv(summary){const rows=[["workflow","member","baseline_runtime","candidate_runtime","status"],...summary.capabilityRows.map(r=>[r.workflow,r.member,r.baselineRuntime,r.candidateRuntime,r.status])];return rows.map(r=>r.map(csvCell).join(",")).join("\r\n")+"\r\n";}
export function renderHtml(s){
 const E=escapeHtml,row=(cells)=>"<tr>"+cells.map(x=>"<td>"+E(x)+"</td>").join("")+"</tr>";
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>Ammora SDK Compatibility Lab 5.0</title><style>body{background:#101820;color:#edf3f7;font:16px/1.6 system-ui;margin:0}main{max-width:980px;padding:2rem;margin:auto}h1{font-size:clamp(1.7rem,5vw,2.7rem);line-height:1.2}.blocked{border:2px solid #ffad66;background:#34281e;padding:1.2rem;border-radius:12px;color:#ffe5cb}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:1.2rem 0}.card{background:#1b2933;padding:1rem;border-radius:10px}.num{font-size:1.8rem;font-weight:700;color:#9be0d0}.scroll{overflow:auto}table{width:100%;border-collapse:collapse;font-size:.92rem}th,td{text-align:left;padding:.6rem;border-bottom:1px solid #41515a;overflow-wrap:anywhere}code{overflow-wrap:anywhere}small,p.scope{color:#bacbd7}@media(max-width:600px){main{padding:1rem}}</style></head><body><main><h1>Ammora SDK Compatibility Lab 5.0</h1><p class="scope">Pinned SDK 0.4.3 → 0.4.4 · Independent offline compatibility evidence</p><section class="blocked"><strong>SDK decision: '+E(s.sdkUpgrade)+'</strong><br>Harness qualification: '+E(s.qualification)+'<br>Exit '+E(s.exitCode)+' intentionally does not signal a successful upgrade.</section><section class="cards">'+[[s.totalTests,"test executions"],[s.testsPassed,"passed"],[s.expectedFailures,"intentional failures"],[s.capabilityRows.length,"capabilities"],[s.replay.identicalRows,"identical replay rows"],[s.patch.testsPassed,"patch-control passes"]].map(([n,l])=>'<div class="card"><div class="num">'+E(n)+'</div>'+E(l)+'</div>').join("")+'</section><h2>Workflow capability matrix</h2><p>Presence and declarations only. Missing APIs block the checked workflow; matched declarations do not prove execution.</p><div class="scroll"><table><thead><tr><th>Workflow</th><th>Status</th><th>Blocked members</th><th>Signature drift</th></tr></thead><tbody>'+s.workflows.map(w=>row([w.workflow,w.status,w.blocked.join(", "),w.signatureDrift.join(", ")])).join("")+'</tbody></table></div><h2>Namespace export changes</h2><ul>'+s.namespaceChanges.map(n=>'<li>'+E(n.name)+': '+E(n.baselineExports)+' → '+E(n.candidateExports)+'; removed '+E(n.removed.join(", ")||"none")+'; added '+E(n.added.join(", ")||"none")+'</li>').join("")+'</ul><h2>Issue #10 review boundary</h2><ul>'+s.patch.observations.map(x=>'<li>'+E(x)+'</li>').join("")+'</ul><h2>Evidence</h2><p>Semantic digest: <code>'+E(s.semanticSha256)+'</code></p><p>Source revision: <code>'+E(s.sourceRevision)+'</code></p><p class="scope">Historical captured-state replay only. No signing, wallet, live RPC, mainnet, deployment, independent security audit or production readiness. SHA-256 integrity is not authenticity.</p></main></body></html>\n';
}
export async function deriveSummary(dir,kit){
 // Re-derive from stage artifacts, not the top-level green/blocked string.
 const fresh=await verifyReference(join(dir,"reference"),kit),historical=await verifyReference(join(kit,"evidence/v1-reference"),kit),cmp=compareVerified(historical,fresh);
 if(cmp.status!=="SEMANTIC_MATCH")fail("Fresh v1 reference changed");
 const pins=await json(kit,"pins.json");
 const spec=await json(kit,"stages/v3/capabilities.json"),a=await json(dir,"capability/043.json"),b=await json(dir,"capability/044.json");
 const computed=matrix(spec,a,b),actual=await json(dir,"capability/matrix.json");
 computed.sourceRevision=pins.upstreamRevision;computed.artifacts=Object.fromEntries(Object.entries(pins.profiles).map(([v,p])=>[v,{lockSha256:p.lockSha256,installedSha256:p.installed.sha256}]));
 equal(computed,actual,"Capability summary");
 equal(actual,await json(kit,"evidence/v3/matrix/matrix.json"),"Recorded checked capability facts");
 const patch=await json(dir,"patch/patch-review.json");equal(patch,await json(kit,"evidence/v4/patch/patch-review.json"),"Recorded patch facts");
 if(patch.patchSha256!==pins.files["fix-issue-10.patch"]||patch.sourceSha256!==pins.consumer.sha256||patch.reversedSourceSha256!==pins.consumer.sha256||patch.testsPassed!==36||!patch.wrongContextRefused)fail("Patch scope or reverse witness mismatch");
 for(const v of ["043","044"]){const counts=testCounts(await read(dir,"patch/"+v+"-tests.log"));checkCounts(counts,{tests:18,pass:18,fail:0});equal(counts,patch.profiles.find(p=>p.id===v)?.counts,v+" patch count");}
 if(!(await read(dir,"patch/stale-context.log")).includes("patch does not apply"))fail("Stale-context refusal absent");
 const testSuites={};for(const [file,n] of Object.entries(stageTests)){const counts=testCounts(await read(dir,file));checkCounts(counts,{tests:n,pass:n,fail:0});testSuites[file]=counts;}
 const verdict=decideRelease({reference:fresh.facts.qualification,matrix:actual.decision,patch:patch.status,semantic:cmp.status,testsReady:true});
 if(verdict.exitCode!==1)fail("Integrated release inconclusive");
 const additional=Object.values(stageTests).reduce((a,b)=>a+b,0)+patch.testsPassed;
 const capabilityRows=actual.rows.map(r=>({workflow:r.workflow,member:r.member,baselineRuntime:r.baseline.runtime,candidateRuntime:r.candidate.runtime,status:r.status}));
 return {schemaVersion:5,version:"5.0.0",...verdict,sourceRevision:pins.upstreamRevision,host:fresh.facts.host,semanticSha256:fresh.semanticSha256,totalTests:80+additional,testsPassed:78+additional,expectedFailures:2,unexpectedFailures:0,testsByStage:{reference:80,v2:16,v3:14,v4:46,v5:12},gate:fresh.facts.gate,replay:fresh.facts.replay,workflows:actual.workflows,capabilityRows,namespaceChanges:Object.entries(actual.namespaces).map(([name,value])=>({name,...value})),patch:{testsPassed:patch.testsPassed,observations:patch.observations,changes:patch.changes,patchSha256:patch.patchSha256},scope:"Offline, exact pinned reference. No new RPC capture, transaction, signing or production safety claim."};
}
export async function manifestText(root){
 const lines=[];async function walk(dir){for(const x of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const f=join(dir,x.name);if(x.isSymbolicLink())fail("Unexpected output link");if(x.isDirectory())await walk(f);else if(x.isFile()){if(f!==join(root,"SHA256SUMS.txt"))lines.push(sha(await read(root,relative(root,f)))+"  "+relative(root,f).split(sep).join("/"));}else fail("Special output file")}}
 await walk(root);return lines.join("\n")+"\n";
}
export async function verifyFinal(dir,kit){
 const manifest=await verifyManifest(dir);
 const expected=["release.json","dashboard.html","capabilities.csv","reference.log","reference-comparison.log","capability.log","patch.log",...Object.keys(stageTests),"capability/043.json","capability/044.json","capability/matrix.json","patch/043-tests.log","patch/044-tests.log","patch/stale-context.log","patch/patch-review.json",...["control.log","gate-control/runtime-witness.json","gate-control/SHA256SUMS.txt","gate-control/upgrade-report.json","gate-control/upgrade-report.md","gate-upgrade/runtime-witness.json","gate-upgrade/SHA256SUMS.txt","gate-upgrade/upgrade-report.json","gate-upgrade/upgrade-report.md","issue10-043.log","issue10-044.log","issue10-negative.log","lab-mjs-tests.log","qualification.json","qualification.md","replay-043.json","replay-044.json","snapshot-tests.log","upgrade.log","SHA256SUMS.txt"].map(x=>"reference/"+x)].sort();
 equal([...manifest.entries.keys()].sort(),expected,"Integrated report coverage");
 const derived=await deriveSummary(dir,kit),summary=await json(dir,"release.json");equal(summary,derived,"Final release summary");
 equal(await read(dir,"dashboard.html"),renderHtml(derived),"Dashboard");equal(await read(dir,"capabilities.csv"),renderCsv(derived),"CSV");
 return {status:"VERIFIED_COMPLETE_REPORT",sdkUpgrade:derived.sdkUpgrade,semanticSha256:derived.semanticSha256,files:manifest.files,totalTests:derived.totalTests,expectedFailures:derived.expectedFailures};
}
