import {sha} from "../../lab/artifact-provenance.mjs";
const fail=message=>{throw Error(message)};
export function validateSpec(spec){
 if(spec?.schemaVersion!==1||!Array.isArray(spec.workflows)||!spec.workflows.length||spec.workflows.length>16)fail("Invalid capability spec");
 const ids=new Set(),names=new Set(),rows=[];
 for(const w of spec.workflows){
  if(typeof w.name!=="string"||!/^[-a-z0-9]{1,60}$/.test(w.name)||names.has(w.name)||!Array.isArray(w.members)||!w.members.length)fail("Invalid workflow");
  names.add(w.name);
  for(const name of w.members){
   if(typeof name!=="string"||!/^[$A-Z_a-z][$\w]*(?:\.[$A-Z_a-z][$\w]*)?$/.test(name)||ids.has(name))fail("Invalid or repeated capability member");
   ids.add(name);rows.push({workflow:w.name,member:name});
  }
 }
 if(rows.length>100)fail("Excessive capability coverage");
 return rows;
}
export function generateProbe(rows){return ['import * as SDK from "@ammora-protocol/sdk";',...rows.map((r,i)=>{
 const [base,member]=r.member.split(".");
 return "export type Probe"+i+" = "+(member?'InstanceType<typeof SDK.'+base+'>["'+member+'"]':"typeof SDK."+base)+";";
 })].join("\n")+"\n";}
export function runtimeType(namespace,name){
 const [base,member]=name.split(".");
 const d=Object.getOwnPropertyDescriptor(namespace,base);
 if(!d)return "undefined";if(!Object.hasOwn(d,"value"))return "accessor-not-evaluated";
 if(!member)return typeof d.value;
 if(typeof d.value!=="function"||!d.value.prototype)return "undefined";
 let p=d.value.prototype;
 while(p&&p!==Object.prototype){
  const m=Object.getOwnPropertyDescriptor(p,member);
  if(m)return Object.hasOwn(m,"value")?typeof m.value:"accessor-not-evaluated";
  p=Object.getPrototypeOf(p);
 }
 return "undefined";
}
export function matrix(spec,baseline,candidate){
 const rows=validateSpec(spec);
 for(const p of [baseline,candidate]){
  if(!Array.isArray(p.rows)||p.rows.length!==rows.length||p.rows.some((r,i)=>r.member!==rows[i].member||r.workflow!==rows[i].workflow||typeof r.runtime!=="string"||!Array.isArray(r.diagnostics)||!(r.signatureSha256===null&&r.signature===null||typeof r.signature==="string"&&r.signatureSha256===sha(r.signature))))fail("Incomplete capability witness");
 }
 if(baseline.sdk!=="0.4.3"||candidate.sdk!=="0.4.4")fail("Unexpected SDK matrix profiles");
 const checked=rows.map((row,i)=>{
  const a=baseline.rows[i],b=candidate.rows[i];
  const ok=r=>r.runtime==="function"&&r.diagnostics.length===0&&r.signatureSha256!==null;
  const status=!ok(a)?"BASELINE_INCONCLUSIVE":!ok(b)?"BLOCK_CAPABILITY":a.signatureSha256!==b.signatureSha256?"REVIEW_SIGNATURE_DRIFT":"PRESENT_CHECKED_SCOPE";
  return {...row,baseline:a,candidate:b,status};
 });
 const workflows=spec.workflows.map(w=>{
  const part=checked.filter(r=>r.workflow===w.name);
  const statuses=part.map(r=>r.status);
  const status=statuses.includes("BASELINE_INCONCLUSIVE")?"INCONCLUSIVE":statuses.includes("BLOCK_CAPABILITY")?"BLOCK_WORKFLOW":statuses.includes("REVIEW_SIGNATURE_DRIFT")?"REVIEW_WORKFLOW":"PRESENT_CHECKED_SCOPE";
  return {workflow:w.name,members:part.length,status,blocked:part.filter(r=>r.status==="BLOCK_CAPABILITY").map(r=>r.member),signatureDrift:part.filter(r=>r.status==="REVIEW_SIGNATURE_DRIFT").map(r=>r.member)};
 });
 const namespaces={};
 for(const n of ["index","integrate","partner"]){
  const a=baseline.namespaces?.[n],b=candidate.namespaces?.[n];
  if(!a||!b||typeof a!=="object"||typeof b!=="object")fail("Missing namespace witness");
  const namesA=Object.keys(a).sort(),namesB=Object.keys(b).sort();
  namespaces[n]={baselineExports:namesA.length,candidateExports:namesB.length,removed:namesA.filter(k=>!Object.hasOwn(b,k)),added:namesB.filter(k=>!Object.hasOwn(a,k)),typeChanged:namesA.filter(k=>Object.hasOwn(b,k)&&a[k]!==b[k]).map(k=>({member:k,baseline:a[k],candidate:b[k]}))};
 }
 return {schemaVersion:3,scope:"Runtime member presence and TypeScript declaration type identity only. No method is called; not execution, semantics or transaction authorization.",profiles:{baseline:baseline.sdk,candidate:candidate.sdk},probeSha256:sha(generateProbe(rows)),checkedMembers:checked.length,workflows,rows:checked,namespaces,decision:workflows.some(x=>x.status==="INCONCLUSIVE")?"INCONCLUSIVE":workflows.some(x=>x.status==="BLOCK_WORKFLOW")?"BLOCK_UPGRADE":workflows.some(x=>x.status==="REVIEW_WORKFLOW")?"REVIEW_REQUIRED":"PRESENT_CHECKED_SCOPE"};
}
