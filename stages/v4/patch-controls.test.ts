import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import type {AmmoraV4Config,AmmoraV4ConfigSnapshot} from "@ammora-protocol/sdk";
import {zeroAddress,type Address,type Hex} from "viem";
import {planTeamConfig,parseTeamRecipientPolicy} from "../src/launch/team/policy.js";
import {planTeamConfig as original} from "../src/launch/team/policy.baseline.js";
import {reviewedPlan} from "./review-isolation.js";
const addr=(n:number)=>("0x"+String(n).repeat(40)) as Address;
const hash=("0x"+"ab".repeat(32)) as Hex;
const basePolicy={schemaVersion:1,chainId:91342,registry:addr(2),templateId:"6",templateHash:hash,configOwner:addr(3),partnerRecipient:addr(4),liquidityPartner:addr(5),leftoverReceiver:addr(6)};
const policy=parseTeamRecipientPolicy(basePolicy),target={chainId:91342,registry:addr(2)},sale=750_000_000_000_000_000n,threshold=6_500_000_000_000_000_000n;
async function fixture(){const text=await readFile(new URL("../tests/fixtures/synthetic-concentrated-template.json",import.meta.url),"utf8");const config=JSON.parse(text,(_,v:unknown)=>typeof v==="string"&&/^\d+$/.test(v)?BigInt(v):v) as AmmoraV4Config;return {configId:6n,config,configHash:hash,enabled:true} as AmmoraV4ConfigSnapshot;}
function freezeDeep<T>(v:T):T{if(v&&typeof v==="object"){for(const x of Object.values(v))freezeDeep(x);Object.freeze(v)}return v;}
function mask(template:AmmoraV4ConfigSnapshot,n:number){return {...template,config:{...template.config,partnerRecipient:n&1?zeroAddress:template.config.partnerRecipient,leftoverReceiver:n&2?zeroAddress:template.config.leftoverReceiver,liquidityDistribution:{...template.config.liquidityDistribution,partner:n&4?zeroAddress:template.config.liquidityDistribution.partner}}};}
for(let n=0;n<8;n++)test("recipient placeholder mask "+n+" preserves decoded plan and frozen source",async()=>{
 const template=await fixture(),normal=planTeamConfig(template,policy,target,sale,threshold),selected=freezeDeep(mask(template,n)),before=structuredClone(selected),plan=planTeamConfig(selected,policy,target,sale,threshold);
 assert.deepEqual(plan.config,normal.config);assert.deepEqual(plan.curve,normal.curve);assert.deepEqual(plan.economics,normal.economics);assert.deepEqual(plan.transaction,normal.transaction);assert.equal(plan.reviewHash,normal.reviewHash);assert.deepEqual(selected,before);
});
for(const [s,t] of [[700_000_000_000_000_000n,6_500_000_000_000_000_000n],[750_000_000_000_000_000n,6_500_000_000_000_000_000n],[750_000_000_000_000_000n,6_000_000_000_000_000_000n],[800_000_000_000_000_000n,7_000_000_000_000_000_000n]])test("legacy accepted economics "+s+"/"+t+" agree cell-for-cell",async()=>{
 const template=await fixture();assert.deepEqual(planTeamConfig(template,policy,target,s,t),original(template,policy,target,s,t));
});
test("zero selected receiver cannot pass final SDK policy validation",async()=>{const template=await fixture();assert.throws(()=>planTeamConfig(template,{...policy,leftoverReceiver:zeroAddress},target,sale,threshold),/invalid/);});
test("nonpositive amount or invalid selected identity cannot become a reviewed plan",async()=>{const template=await fixture();assert.throws(()=>reviewedPlan(template,policy,target,0n,threshold),/positive/);assert.throws(()=>reviewedPlan(template,policy,target,sale,0n),/positive/);assert.throws(()=>reviewedPlan({...template,configId:7n},policy,target,sale,threshold),/identity/);});
test("raw upstream result retains nested reference; isolated local review does not mutate input",async()=>{
 const template=await fixture(),before=structuredClone(template),raw=planTeamConfig(template,policy,target,sale,threshold);
 assert.equal(raw.config.lockedBaseVesting,template.config.lockedBaseVesting);
 const isolated=reviewedPlan(template,policy,target,sale,threshold);
 assert.notEqual(isolated.plan.config.lockedBaseVesting,template.config.lockedBaseVesting);
 (isolated.plan.config.lockedBaseVesting as {cliffUnlockAmount:bigint}).cliffUnlockAmount=999n;
 assert.deepEqual(template,before);
});
test("unchanged reviewed inputs yield the same origin digest; output hash remains upstream compatible",async()=>{const t=await fixture(),a=reviewedPlan(t,policy,target,sale,threshold),b=reviewedPlan(structuredClone(t),structuredClone(policy),target,sale,threshold);assert.equal(a.originDigest,b.originDigest);assert.equal(a.plan.reviewHash,planTeamConfig(t,policy,target,sale,threshold).reviewHash);});
test("equivalent calldata from different template origin is independently bound by local evidence",async()=>{const t=await fixture(),a=reviewedPlan(t,policy,target,sale,threshold),otherHash=("0x"+"cd".repeat(32)) as Hex;const b=reviewedPlan({...t,configId:7n,configHash:otherHash},{...policy,templateId:"7",templateHash:otherHash},target,sale,threshold);assert.equal(a.plan.reviewHash,b.plan.reviewHash);assert.notEqual(a.originDigest,b.originDigest);});
test("changing explicit recipient changes both plan hash and origin digest",async()=>{const t=await fixture(),a=reviewedPlan(t,policy,target,sale,threshold),b=reviewedPlan(t,{...policy,partnerRecipient:addr(9)},target,sale,threshold);assert.notEqual(a.plan.reviewHash,b.plan.reviewHash);assert.notEqual(a.originDigest,b.originDigest);});
