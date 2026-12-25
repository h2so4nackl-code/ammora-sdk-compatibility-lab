/**
 * Finish a V4 launch curve and execute its separate permissionless Graduation.
 *
 *   AMMORA_GRADUATION_CONFIRM=1 npm run launch:graduate -- <curve> <quoteInputRaw>
 *
 * This example sends a direct ERC-20 buy. The curve pulls only the consumed
 * amount. The unused part of the input stays in the payer's wallet. A separate
 * transaction calls migrate() after a confirmed ReadyToMigrate transition.
 */
import {
  AMMORA_FEE_POLICY_VERSION,
  AmmoraV4LaunchCurveClient,
  ammoraLaunchFactoryV4Abi,
  parseAmmoraV4MigratedReceipt,
  parseAmmoraV4SwapReceipt,
} from "@ammora-protocol/sdk";
import { address, v4Deployment, reader, signer, readBlock } from "../shared/env.js";
import { planCurveAtBlock } from "./curve-plan.js";
import { approve, main, send } from "../shared/run.js";

main(async () => {
  const [curveArgument, inputArgument] = process.argv.slice(2);
  const curve = address("AMMORA_LAUNCH_CURVE", curveArgument);
  if (!inputArgument || !/^\d+$/.test(inputArgument) || BigInt(inputArgument) === 0n) {
    throw new Error("quoteInputRaw must be a positive raw-unit integer");
  }
  const maximumQuoteInput = BigInt(inputArgument);
  if (process.env.AMMORA_GRADUATION_CONFIRM !== "1") throw new Error("Set AMMORA_GRADUATION_CONFIRM=1 after reviewing the maximum input, refund, and migration");
  const { wallet, account } = signer();
  if (process.env.AMMORA_READ_RECEIPT?.trim()) throw new Error("Clear AMMORA_READ_RECEIPT before Graduation; this write flow selects fresh confirmed snapshots and must not reuse an earlier creation snapshot");
  const client = await reader();
  const launch = v4Deployment().contracts.launch;
  if (launch.protocolVersion !== 4) throw new Error("this example requires a reviewed V4 deployment");
  const sdk = new AmmoraV4LaunchCurveClient(client, curve, {
    launchFactory: launch.factory,
    feePolicy: launch.feePolicy,
  });

  const snapshot = await readBlock(client);
  const state = await sdk.getStateAtBlock(snapshot.number);
  if (state.status === 3) {
    const base = await client.readContract({
      abi: ammoraLaunchFactoryV4Abi, address: launch.factory, functionName: "tokenForCurve",
      args: [curve], blockNumber: snapshot.number,
    });
    if (/^0x0{40}$/i.test(base) || base.toLowerCase() !== state.baseToken.toLowerCase()
      || state.feePolicy.toLowerCase() !== launch.feePolicy.toLowerCase()
      || state.feePolicyVersion !== AMMORA_FEE_POLICY_VERSION || /^0x0{40}$/i.test(state.canonicalPool)) {
      throw new Error("Unrecognized graduated curve");
    }
    console.log(`already graduated to ${state.canonicalPool}`);
    return;
  }

  if (state.status !== 1 && state.status !== 2) throw new Error(`Curve status ${state.status} is not active or migration-ready`);

  let dependencyBlock = snapshot.number;
  let dependencyHash = snapshot.hash;
  if (state.status === 1) {
    const review = (block: typeof snapshot) => planCurveAtBlock(client, {
      configRegistry: launch.configRegistry, launchFactory: launch.factory,
      graduationAdapter: launch.graduationAdapter, feePolicy: launch.feePolicy,
    }, curve, { blockNumber: block.number, tokenIn: state.quoteToken, amountIn: maximumQuoteInput,
      recipient: account.address, deadline: block.timestamp + 20n * 60n,
      slippageBps: 100, graduationBoundary: true });
    const initial = await review(snapshot);
    console.log(`requested  ${initial.fill.requestedAmountIn}`);
    console.log(`consumed   ${initial.fill.consumedAmountIn}`);
    console.log(`unused input ${initial.fill.refundableAmountIn}`);
    await approve(initial.approvalRequirements, wallet, account, client);
    const fresh = await readBlock(client);
    if (fresh.number < snapshot.number || (fresh.number === snapshot.number && fresh.hash !== snapshot.hash)) {
      throw new Error("Reconcile the changed graduation snapshot before signing");
    }
    const plan = fresh.number === snapshot.number ? initial : await review(fresh);
    if (plan.quote.minimumAmountOut < initial.quote.minimumAmountOut || plan.quote.amountIn > initial.quote.amountIn) {
      throw new Error("The final fill changed after approval. Review the new quote");
    }
    const fillHash = await send("final curve fill", plan.transaction, wallet, account, client);
    const fillReceipt = await client.getTransactionReceipt({ hash: fillHash });
    dependencyBlock = fillReceipt.blockNumber;
    dependencyHash = fillReceipt.blockHash;
    const confirmedFill = parseAmmoraV4SwapReceipt(fillReceipt, curve, {
      trader: account.address,
      recipient: account.address,
      baseForQuote: false,
      requestedAmountIn: maximumQuoteInput,
      minimumAmountOut: plan.quote.minimumAmountOut,
    });
    console.log(`confirmed  ${confirmedFill.consumedAmountIn}`);
    console.log(`unused input ${confirmedFill.amountLeft}`);
  }

  // Select a new confirmed snapshot only after it includes the successful fill.
  // A lagging RPC never causes a repeated buy; resume status=2 after reconciliation.
  let migrationSnapshot = await readBlock(client);
  if (migrationSnapshot.number < dependencyBlock) {
    // 13 confirmations means the receipt block is at or below head-12.
    const hash = await client.getBlock({ blockNumber: dependencyBlock });
    console.log(`waiting for confirmed snapshot to include final fill block ${dependencyBlock} (${hash.hash})`);
    const deadline = Date.now() + 120_000;
    while (migrationSnapshot.number < dependencyBlock && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 6000));
      migrationSnapshot = await readBlock(client);
    }
  }
  const migrationBlock = migrationSnapshot.number;
  if (migrationBlock < dependencyBlock) throw new Error(`Final fill confirmed at block ${dependencyBlock}; wait for the reviewed confirmation window, reconcile its hash/nonce, then resume migration only`);
  if ((await client.getBlock({ blockNumber: dependencyBlock })).hash !== dependencyHash) {
    throw new Error("The fill or initial snapshot was replaced. Reconcile before migration");
  }
  const latestState = await sdk.getStateAtBlock(migrationBlock);
  if (latestState.status === 3 && latestState.canonicalPool !== "0x0000000000000000000000000000000000000000") {
    console.log(`already graduated to ${latestState.canonicalPool}`);
    return;
  }
  const migration = await sdk.planMigrateAtBlock(migrationBlock);
  await client.call({
    account: account.address,
    to: migration.transaction.to,
    data: migration.transaction.data,
    blockNumber: migrationBlock,
  });
  const migrationHash = await send("graduate to ARL", migration.transaction, wallet, account, client);
  const migrationReceipt = await client.getTransactionReceipt({ hash: migrationHash });
  const graduated = parseAmmoraV4MigratedReceipt(migrationReceipt, curve);
  console.log(`ARL pool   ${graduated.canonicalPool}`);
});
