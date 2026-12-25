import type { PublicClient } from "viem";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { deriveConfigFromTemplate } from "../src/launch/config-from-template.js";
import { assertAmmoraV4Config, concentratedAmountsForLiquidity, type AmmoraV4Config } from "@ammora-protocol/sdk";
import { AMMORA_FEE_POLICY_VERSION, AmmoraV4LaunchCurveClient, classifyAmmoraV4ExactInputFill, type AmmoraV4LaunchCurveState } from "@ammora-protocol/sdk";
import { readCurveQuote } from "../src/launch/curve-quote.js";

test("V4 buy remainder is graduation; partial sells and terminal dust never opt into partial execution", () => {
  const boundary = classifyAmmoraV4ExactInputFill({ amountIn: 70n, amountOut: 50n, amountLeft: 30n }, false);
  assert.equal(boundary.kind, "graduation-boundary");
  assert.equal(boundary.requestedAmountIn, 100n);
  assert.equal(boundary.consumedAmountIn + boundary.refundableAmountIn, 100n);
  assert.equal(boundary.allowPartialFill, true);
  const sell = classifyAmmoraV4ExactInputFill({ amountIn: 70n, amountOut: 50n, amountLeft: 30n }, true);
  assert.equal(sell.kind, "partial");
  assert.equal(sell.allowPartialFill, false);
  const dust = classifyAmmoraV4ExactInputFill({ amountIn: 1n, amountOut: 0n, amountLeft: 99n }, false);
  assert.equal(dust.kind, "terminal-dust");
  assert.equal(dust.allowPartialFill, false);
  assert.equal(classifyAmmoraV4ExactInputFill({ amountIn: 100n, amountOut: 50n, amountLeft: 0n }, false).kind, "full");
  assert.throws(() => classifyAmmoraV4ExactInputFill({ amountIn: -1n, amountOut: 50n, amountLeft: 0n }, false));
});

const curve = "0x0000000000000000000000000000000000000001";
const registry = "0x0000000000000000000000000000000000000002";
const state = (status: number, block = 123n) => ({
  status, asOfBlock: block, migrationSqrtPrice: 2n << 64n, migrationQuoteThreshold: 0n,
  sqrtPrice: 1n << 64n, quoteReserve: 0n, currentFeeBps: 125,
}) as AmmoraV4LaunchCurveState;
const request = { amountIn: 100n, baseForQuote: false };
const core = {
  launchFactory: "0x0000000000000000000000000000000000000003",
  feePolicy: "0x0000000000000000000000000000000000000004",
} as const;
function observation(raw: object, blocks: bigint[] = [], expectedRegistry: typeof registry | typeof curve = registry) {
  const client = {
    readContract: async (p: { functionName: string; args: unknown[]; blockNumber: bigint }) => {
      assert.equal(p.blockNumber, 123n);
      if (p.functionName === "quoteExactInput") {
        blocks.push(p.blockNumber);
        assert.deepEqual(p.args, [100n, false]);
        return [raw, 2n];
      }
      const entries: Record<string, unknown> = {
        configRegistry: registry, tokenForCurve: curve, baseToken: curve, feePolicy: core.feePolicy,
        feePolicyVersion: AMMORA_FEE_POLICY_VERSION,
      };
      assert.ok(p.functionName in entries);
      return entries[p.functionName];
    },
  } as unknown as PublicClient;
  const sdk = new AmmoraV4LaunchCurveClient(client, curve, core);
  sdk.getStateAtBlock = async block => { blocks.push(block); return state(1, block); };
  return readCurveQuote(sdk, 123n, client, expectedRegistry, request);
}

test("curve UI reads state and quote at one block and exposes the SDK refund classification", async () => {
  const blocks: bigint[] = [];
  const result = await observation({ amountIn: 70n, amountOut: 50n, amountLeft: 30n, nextSqrtPrice: 2n << 64n }, blocks);
  assert.deepEqual(blocks, [123n, 123n, 123n]);
  await assert.rejects(observation({}, [], curve), /Unexpected V4 Config registry/);
  assert.equal(result.fill?.refundableAmountIn, 30n);
  assert.equal(result.fill?.kind, "graduation-boundary");
});

test("only a balanced terminal buy exposes dust, including exact exhaustion", async () => {
  const read = (patch: object = {}) => observation({
    amountIn: 70n, amountOut: 0n, amountLeft: 30n, nextSqrtPrice: 2n << 64n, ...patch,
  });
  for (const result of [await read(), await read({ amountIn: 100n, amountLeft: 0n })]) {
    assert.equal(result.fill?.kind, "terminal-dust");
    assert.equal(result.fill?.allowPartialFill, false);
  }
  const exact = await read({ amountIn: 100n, amountOut: 1n, amountLeft: 0n });
  assert.equal(exact.fill?.kind, "graduation-boundary");
  assert.equal(exact.fill?.allowPartialFill, false);
  await assert.rejects(read({ amountIn: 69n }), /invalid exact-input quote/);
  await assert.rejects(read({ nextSqrtPrice: 1n << 64n }), /must increase/);
});

test("inactive curves are not quoted; stale snapshots and RPC failures remain errors", async () => {
  const blocked = {} as PublicClient;
  const inspectExactInputAtBlock = async (): Promise<never> => { throw new Error("must not quote"); };
  for (const status of [0, 2, 3]) {
    const result = await readCurveQuote({ core, inspectExactInputAtBlock, getStateAtBlock: async () => state(status) }, 123n, blocked, registry, request);
    assert.equal(result.quote, null);
    assert.equal(result.fill, null);
  }
  await assert.rejects(readCurveQuote({ core, inspectExactInputAtBlock, getStateAtBlock: async () => state(1, 122n) }, 123n, blocked, registry), /different block/);
  const failure = new Error("503 service unavailable");
  await assert.rejects(readCurveQuote({ core, inspectExactInputAtBlock, getStateAtBlock: async () => { throw failure; } }, 123n, blocked, registry), error => error === failure);
});

// This fixture is an offline qualification policy, never a recommended deployment preset.
test("Config authoring accounts for sale, Graduation reserves and locked vesting without changing policy", async () => {
  const text = await readFile(new URL("./fixtures/synthetic-concentrated-template.json", import.meta.url), "utf8");
  const original: AmmoraV4Config = JSON.parse(text, (_, value: unknown) => typeof value === "string" && /^\d+$/.test(value) ? BigInt(value) : value);
  const before = structuredClone(original);
  const sale = 800_000_000_000_000_000n;
  const { config, curve, economics } = deriveConfigFromTemplate({ config: original }, sale, 6_500_000_000_000_000_000n);
  assert.equal(config.totalSupply, sale + config.migrationBaseThreshold + 120n);
  const required = concentratedAmountsForLiquidity({ sqrtPriceX64: curve[0]!.upperSqrtPrice, sqrtMinPriceX64: config.postMigrationSqrtMinPrice, sqrtMaxPriceX64: config.postMigrationSqrtMaxPrice }, config.postMigrationLiquidity, true);
  assert.equal(config.migrationBaseThreshold, required.baseAmount);
  assert.equal(economics.grossMigrationQuoteRaw + economics.quoteSurplusToProtocolRaw + economics.migrationQuoteFeeRaw, config.migrationQuoteThreshold);
  assert.ok(economics.quoteSurplusToProtocolRaw >= 0n);
  const feeTemplate = { ...original, migrationQuoteFeeBps: 100 };
  const withFee = deriveConfigFromTemplate({ config: feeTemplate }, sale, 6_500_000_000_000_000_000n);
  assert.equal(withFee.economics.migrationQuoteFeeRaw, 65_000_000_000_000_000n);
  assert.doesNotThrow(() => assertAmmoraV4Config(withFee.config, withFee.curve));
  assert.deepEqual(config.lockedBaseVesting, original.lockedBaseVesting);
  assert.deepEqual(config.liquidityDistribution, original.liquidityDistribution);
  assert.equal(config.partnerRecipient, original.partnerRecipient);
  assert.equal(config.leftoverReceiver, original.leftoverReceiver);
  assert.deepEqual(original, before);
  assert.doesNotThrow(() => assertAmmoraV4Config(config, curve));
  assert.throws(() => assertAmmoraV4Config({ ...config, totalSupply: sale }, curve), /reserves, thresholds, and vesting/);
  assert.throws(() => deriveConfigFromTemplate({ config: original }, 1n, 1n));
});
