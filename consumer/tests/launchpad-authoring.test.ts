import { maxBaseOutput } from "@ammora-protocol/sdk";
import { assertLaunchCapacity } from "../src/launch/launch-capacity.js";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseConfigDocument } from "../src/launch/config-document.js";
import { authorLaunchConfig } from "../src/launch/authoring.js";
const doc = () => JSON.parse(fs.readFileSync(new URL("../src/launch/config-document.example.json", import.meta.url), "utf8"));
test("exact raw values and immutable recipient/lock policy", () => { const d=doc(),p=parseConfigDocument(d); assert.equal(p.config.totalSupply,BigInt(d.config.totalSupply)); assert.equal(p.configOwner,d.configOwner); assert.equal(p.config.liquidityDistribution.partnerPermanentLockedBps,6250); assert.equal(p.config.liquidityDistribution.creatorPermanentLockedBps,3750); });
test("review binds chain, owner and fee recipients", () => {const hash=parseConfigDocument(doc()).reviewHash; for(const field of ["chainId","configOwner","partnerRecipient"]) {const d=doc();if(field==="chainId")d.chainId++;else if(field==="configOwner")d.configOwner="0x0000000000000000000000000000000000000001";else d.config.partnerRecipient="0x0000000000000000000000000000000000000001";assert.notEqual(parseConfigDocument(d).reviewHash,hash);} });
test("reject unknown fields within nested tuples", () => {for(const target of ["root","config","distribution"]) {const d=doc(),o=target==="root"?d:target==="config"?d.config:d.config.liquidityDistribution;o.typo=1;assert.throws(()=>parseConfigDocument(d),/requires exactly/);} });
test("reject rounded amount, overflow and string boolean", () => {for(const [field,value]of [["totalSupply",9007199254740993],["totalSupply","01"],["startSqrtPrice",String(1n<<128n)],["rateLimiterEnabled","false"],["tokenDecimals",256]]) {const d=doc();d.config[field as string]=value;assert.throws(()=>parseConfigDocument(d));} });
test("compounding authoring reconciles gross reserves and preserves permanent LP policy", () => {const source=parseConfigDocument(doc()),p=authorLaunchConfig(source,1000000000000n,1000000000000n,"compounding");assert.equal(p.config.migrationMode,1);assert.equal(p.config.postMigrationSqrtMinPrice,0n);assert.deepEqual(p.config.liquidityDistribution,source.config.liquidityDistribution);const stringify=(x:unknown)=>JSON.parse(JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v));parseConfigDocument({...doc(),config:stringify(p.config),segments:stringify(p.curve)});});
test("reject overallocated reserves and negative large integers", () => {const d=doc();d.config.totalSupply="1";assert.throws(()=>parseConfigDocument(d));const v=doc();v.config.lockedBaseVesting.frequency="-1";assert.throws(()=>parseConfigDocument(v));});

for (const mode of ["concentrated", "compounding"] as const) {
  test(`${mode} keeps LP inventory when the base threshold is implicit`, () => {
    const source = parseConfigDocument(doc());
    const { curve, config } = authorLaunchConfig(source, 1_000_000_000_000n, 1_000_000_000_000n, mode);
    const derived = { ...config, migrationBaseThreshold: 0n };
    assert.doesNotThrow(() => assertLaunchCapacity(derived, curve));
    const sale = maxBaseOutput(curve, config.startSqrtPrice);
    assert.throws(() => assertLaunchCapacity({ ...derived, totalSupply: sale }, curve), /graduation inventory/);
  });
}
