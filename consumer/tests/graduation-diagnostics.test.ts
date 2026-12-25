import assert from "node:assert/strict";
import test from "node:test";
import { giwaSepoliaAutoRouteDeployment, giwaSepoliaPermissionless } from "@ammora-protocol/sdk";
import { zeroAddress, type PublicClient } from "viem";
import { previewRecovery } from "../src/launch/terminal-recovery.js";
import { previewVaultClaim } from "../src/launch/verified-fee-vault.js";

const { factory } = giwaSepoliaAutoRouteDeployment.contracts.launch;
const legacy = giwaSepoliaPermissionless.contracts.launch.factory;
const curve = "0x0000000000000000000000000000000000000001";
const account = "0x0000000000000000000000000000000000000002";
const block = 43_960_460n;
const limits = { account, baseIn: 2n, minimumQuoteOut: 1n, maximumQuoteTopUp: 100n,
  minimumBaseOut: 1n, deadline: 200n } as const;

function reader(chain = 91342, timestamp = 150n, number = block) {
  return {
    getChainId: async () => chain,
    getBlock: async () => ({ hash: "0x1234", number, timestamp }),
    getCode: async ({ blockNumber }: { blockNumber: bigint }) => {
      assert.equal(blockNumber, block);
      return "0x6000";
    },
  } as unknown as PublicClient;
}

test("recovery cannot cross profiles, override pins or accept a counterfeit helper", async () => {
  const overrides = { ...limits, chainId: 1, helperRuntimeCodeHash: "0x00" };
  await assert.rejects(previewRecovery(reader(), legacy, curve, block, limits), /different factory/);
  await assert.rejects(previewRecovery(reader(1), factory, curve, block, overrides), /Unexpected recovery chain/);
  await assert.rejects(previewRecovery(reader(), factory, curve, block, limits), /Recovery runtime mismatch/);
});

test("recovery stops before any simulation with stale state or unbounded inputs", async () => {
  await assert.rejects(previewRecovery(reader(91342, 201n), factory, curve, block, limits), /Stale recovery/);
  await assert.rejects(previewRecovery(reader(91342, 150n, block + 1n), factory, curve, block, limits), /Stale recovery/);
  for (const field of ["minimumQuoteOut", "baseIn", "maximumQuoteTopUp", "minimumBaseOut", "deadline"]) {
    await assert.rejects(previewRecovery(reader(), factory, curve, block, { ...limits, [field]: 0n }), /Invalid V4/);
  }
});

test("vault preview refuses other profiles, missing participants and mixed or untrusted reads", async () => {
  await assert.rejects(previewVaultClaim(reader(), legacy, block, curve, account), /auto-route factory/);
  await assert.rejects(previewVaultClaim(reader(), factory, block, zeroAddress, account), /fee token/);
  await assert.rejects(previewVaultClaim(reader(), factory, block, curve, zeroAddress), /beneficiary/);
  await assert.rejects(previewVaultClaim(reader(91342, 150n, block + 1n), factory, block, curve, account), /fee snapshot/);
  await assert.rejects(previewVaultClaim(reader(1), factory, block, curve, account), /chain/);
  await assert.rejects(previewVaultClaim(reader(91342, 150n, 100n), factory, 100n, curve, account), /Invalid auto-route factory block/);
  await assert.rejects(previewVaultClaim(reader(), factory, block, curve, account), /runtime code hash mismatch/);
});
