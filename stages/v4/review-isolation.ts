/** Local review boundary; SDK reviewHash is unchanged and no transaction is executed. */
import {createHash} from "node:crypto";
import {planTeamConfig, type TeamRecipientPolicy} from "../src/launch/team/policy.js";
import type {AmmoraV4ConfigSnapshot} from "@ammora-protocol/sdk";
import type {Address} from "viem";
const canonical=(value:unknown)=>JSON.stringify(value,(_,v:unknown)=>typeof v==="bigint"?{$bigint:v.toString()}:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0)):v);
type Target={chainId:number;registry:Address};
export function reviewedPlan(template:AmmoraV4ConfigSnapshot, policy:TeamRecipientPolicy,target:Target,sale:bigint,threshold:bigint){
 const request=structuredClone({template,policy,target,sale,threshold});
 const output=planTeamConfig(request.template,request.policy,request.target,request.sale,request.threshold);
 // Hash a new immutable evidence snapshot, not an on-chain approval/signature.
 // The existing SDK reviewHash binds resulting calldata but not all provenance of an equivalent template.
 const digest=createHash("sha256").update(canonical({schemaVersion:1,request,reviewHash:output.reviewHash})).digest("hex");
 return {plan:structuredClone(output),originDigest:digest};
}
