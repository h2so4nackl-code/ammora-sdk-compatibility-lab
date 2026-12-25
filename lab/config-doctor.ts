/** Read-only differential launch-template diagnosis. No wallet, signer, transaction or config creation. */
import { getAmmoraV4ConfigAtBlock, getAmmoraV4NextConfigId, verifyAmmoraV4CoreAtBlock,
  giwaSepoliaAutoRoute, giwaSepoliaAutoRouteDeployment, resolveAmmoraFinalizedHead,
  type AmmoraV4ConfigSnapshot, AmmoraV4MigrationMode } from "@ammora-protocol/sdk";
import { defineChain, createPublicClient, http, zeroAddress, keccak256, toHex,
  type Address } from "viem";
import { planTeamConfig as baseline } from "../src/launch/team/policy.baseline.js";
import { planTeamConfig as candidate, parseTeamRecipientPolicy } from "../src/launch/team/policy.js";
import { isDeepStrictEqual } from "node:util";
import { readFileSync,writeFileSync } from "node:fs";
import { envelope, readEnvelope,validateCapture } from "./snapshot.js";
const json = (v:unknown)=>JSON.stringify(v,(_,n)=>typeof n==="bigint"?n.toString():n,2);
const chainId=91342;
const rpc="https://sepolia-rpc.giwa.io";
const client=createPublicClient({chain:defineChain({id:chainId,name:"GIWA Sepolia",nativeCurrency:{name:"Ether",symbol:"ETH",decimals:18},rpcUrls:{default:{http:[rpc]}}}),transport:http(rpc,{retryCount:0,timeout:15000})});
const contracts=giwaSepoliaAutoRouteDeployment.contracts.launch;
const registry=contracts.configRegistry;
const addr=(n:number)=>("0x"+String(n).repeat(40)) as Address; // intentionally synthetic, never a signer
function diagnostic(e:unknown){const message=e instanceof Error?e.message:"Unknown error";return message.split("\n")[0]!.slice(0,200);}
function check(s:AmmoraV4ConfigSnapshot,sale:bigint,threshold:bigint){
 const policy=parseTeamRecipientPolicy({schemaVersion:1,chainId,registry,templateId:s.configId.toString(),templateHash:s.configHash,configOwner:addr(3),partnerRecipient:addr(4),liquidityPartner:addr(5),leftoverReceiver:addr(6)});
 const before=structuredClone(s);
 const target={chainId,registry};
 const run=(planner:typeof candidate)=>{try{return {status:"pass" as const,plan:planner(s,policy,target,sale,threshold)}}catch(e){return {status:"reject" as const,reason:diagnostic(e)}}};
 const original=run(baseline),fixed=run(candidate);
 const originalView=original.status==="pass"?{status:original.status,reviewHash:original.plan.reviewHash}:{status:original.status,reason:original.reason};
 const fixedView=fixed.status==="pass"?{status:fixed.status,reviewHash:fixed.plan.reviewHash,baseThreshold:fixed.plan.config.migrationBaseThreshold}:{status:fixed.status,reason:fixed.reason};
 if(!isDeepStrictEqual(s,before))throw Error("Template mutated");
 const equal=original.status==="pass"&&fixed.status==="pass"?isDeepStrictEqual(original.plan,fixed.plan):null;
 if(equal===false)throw Error("Unexpected drift for previously accepted plan");
 const classification=original.status==="reject"&&fixed.status==="pass"?"RECIPIENT_ORDER_DIFFERENCE":original.status==="pass"&&fixed.status==="pass"?"UNCHANGED_PASS":original.status==="pass"?"REGRESSION":"BOTH_REJECT";
 return {classification,original:originalView,candidate:fixedView,equalAcceptedPlan:equal,unchangedTemplate:true};
}
export function replayRecords(capture:any){
 const rows=[];
 for(const record of capture.records){
  const id=record.id;
  if(record.kind==="not-registered"){rows.push({id,classification:"NOT_REGISTERED"});continue}
  if(record.kind==="read-error"){rows.push({id,classification:"READ_OR_CHECK_ERROR",reason:record.reason});continue}
  try{
   const s=record.snapshot as AmmoraV4ConfigSnapshot;
   const basic={id,hash:s.configHash,enabled:s.enabled,mode:s.config.migrationMode,zeroLeftoverReceiver:s.config.leftoverReceiver.toLowerCase()===zeroAddress,zeroPartnerRecipient:s.config.partnerRecipient.toLowerCase()===zeroAddress};
   if(!s.enabled){rows.push({...basic,classification:"DISABLED"});continue}
   if(s.config.migrationMode!==AmmoraV4MigrationMode.Concentrated){rows.push({...basic,classification:"UNSUPPORTED_MODE"});continue}
   // One documented, transparent derived input per template; not general certification.
   const locked=s.config.lockedBaseVesting.cliffUnlockAmount+s.config.lockedBaseVesting.amountPerPeriod*BigInt(s.config.lockedBaseVesting.numberOfPeriods);
   const sale=s.config.totalSupply-s.config.migrationBaseThreshold-locked;
   const threshold=s.config.migrationQuoteThreshold;
   if(sale<=0n||threshold<=0n){rows.push({...basic,classification:"INVALID_TEST_INPUT",sale,threshold});continue}
   const samples=[{name:"template-derived",sale,threshold},{name:"half-sale",sale:sale/2n,threshold},{name:"half-threshold",sale,threshold:threshold/2n},{name:"double-threshold",sale,threshold:threshold*2n}];
   for(const sample of samples){
     if(sample.sale<=0n||sample.threshold<=0n){rows.push({...basic,sample:sample.name,classification:"INVALID_TEST_INPUT"});continue}
     rows.push({...basic,sample:sample.name,saleRaw:sample.sale,quoteThresholdRaw:sample.threshold,...check(s,sample.sale,sample.threshold)});
   }
  }catch(e){rows.push({id,classification:"READ_OR_CHECK_ERROR",reason:diagnostic(e)})}
 }
 return rows;
}
const expected={chainId,registry,slot:giwaSepoliaAutoRouteDeployment.slot};
const sdk=()=>JSON.parse(readFileSync(new URL("../node_modules/@ammora-protocol/sdk/package.json",import.meta.url),"utf8")).version;
function emit(capture:any,scope:string,digest:string){
 const rows=replayRecords(capture);
 console.log(json({schemaVersion:2,sdk:sdk(),chainId,registry,slot:capture.slot,blockNumber:capture.blockNumber,blockHash:capture.blockHash,nextConfigId:capture.nextConfigId,testedIds:capture.ids,snapshotSha256:digest,scope,rows}));
 if(rows.some(r=>r.classification==="REGRESSION"||r.classification==="READ_OR_CHECK_ERROR"))process.exitCode=2;
}
async function main(){
 const args=process.argv.slice(2);
 if(args[0]==="--replay"){
  if(args.length!==2)throw Error("Usage: config-doctor --replay SNAPSHOT.json");
  const {data,digest}=readEnvelope(readFileSync(args[1]!,"utf8"));
  emit(validateCapture(data,expected),"Offline replay of captured public RPC records; digest is integrity not independent authenticity. No RPC, signature or transaction.",digest);return;
 }
 const capturePath=args[0]?.startsWith("--capture=")?args.shift()!.slice(10):undefined;
 if(capturePath!==undefined&&!capturePath)throw Error("Capture path required");
 const pin=args[0]?.startsWith("--block=")?args.shift()!.slice(8):undefined;
 if(pin!==undefined&&!/^[1-9]\d{0,14}$/.test(pin))throw Error("Invalid block");
 const ids=args;
 if(ids.length>24||ids.some(x=>!(/^[1-9]\d{0,6}$/.test(x))))throw Error("Supply up to 24 positive Config IDs, or no arguments for IDs 1–8");
 if(await client.getChainId()!==chainId)throw Error("Wrong chain");
 const safe=await resolveAmmoraFinalizedHead([client],giwaSepoliaAutoRoute.finality);
 const block=pin?BigInt(pin):safe;
 if(block>safe)throw Error("Requested block exceeds reported finalized head");
 const header=await client.getBlock({blockNumber:block});
 if(!header.hash)throw Error("Missing canonical block");
 await verifyAmmoraV4CoreAtBlock(client,{configRegistry:registry,launchFactory:contracts.factory,graduationAdapter:contracts.graduationAdapter,feePolicy:contracts.feePolicy},block);
 const next=await getAmmoraV4NextConfigId(client,registry,block);
 const target=ids.length?Array.from(new Set(ids.map(BigInt))):Array.from({length:Number(next>9n?8n:next-1n)},(_,i)=>BigInt(i+1));
 const records=[];
 for(const id of target){
  if(id>=next){records.push({id,kind:"not-registered"});continue}
  try{records.push({id,kind:"snapshot",snapshot:await getAmmoraV4ConfigAtBlock(client,registry,id,block)});}
  catch(e){records.push({id,kind:"read-error",reason:diagnostic(e)});}
  await new Promise(r=>setTimeout(r,300));
 }
 const after=await client.getBlock({blockNumber:block});
 if(after.hash!==header.hash)throw Error("Block hash changed; discard results");
 const capture=validateCapture({schemaVersion:1,...expected,blockNumber:block,blockHash:header.hash,observedAt:new Date().toISOString(),nextConfigId:next,ids:target,records},expected);
 const packed=envelope(capture);
 if(capturePath)writeFileSync(capturePath,JSON.stringify(packed,null,2)+"\n",{flag:"wx"});
 emit(capture,"Public RPC and unsigned local differential plans, one RPC not independent finality. Synthetic recipients; no wallet or transaction.",packed.sha256);
}
main().catch(e=>{console.error(diagnostic(e));process.exitCode=1});
