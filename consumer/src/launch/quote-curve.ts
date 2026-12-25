/**
 * npm run launch:quote -- <curve> [buy|sell <amountInRaw>]
 * npm run launch:quote -- <curve> recovery <operator> <baseIn> <minQuoteOut> <maxQuoteTopUp> <minBaseOut> <deadlineSeconds>
 * Both modes are read-only. Recovery expects raw token units and an absolute Unix timestamp in seconds.
 */
import {
  AMMORA_FEE_POLICY_VERSION,
  AmmoraV4LaunchCurveClient,
  ammoraLaunchFactoryV4Abi,
  giwaSepoliaAutoRouteDeployment,
  verifyAmmoraV4CoreAtBlock,
} from "@ammora-protocol/sdk";
import { zeroAddress } from "viem";
import { address, readBlock, reader, v4Deployment } from "../shared/env.js";
import { printJson, rawAmount } from "../shared/input.js";
import { main } from "../shared/run.js";
import { previewRecovery } from "./terminal-recovery.js";
import { readCurveQuote } from "./curve-quote.js";

main(async () => {
  const [curveArg, direction, raw, ...extra] = process.argv.slice(2);
  const recovery = direction === "recovery";
  if (recovery && (!curveArg || !raw || extra.length !== 5)) {
    throw new Error("usage: <curve> recovery <operator> <baseIn> <minQuoteOut> <maxQuoteTopUp> <minBaseOut> <deadlineSeconds>");
  }
  if (!curveArg || (!recovery && (extra.length || (direction !== undefined && direction !== "buy" && direction !== "sell")))) {
    throw new Error("usage: <curve> [buy|sell <amountInRaw>]");
  }
  if (recovery && process.env.AMMORA_READ_RECEIPT?.trim()) throw new Error("Clear AMMORA_READ_RECEIPT for a fresh preview");
  const curve = address("AMMORA_LAUNCH_CURVE", curveArg);
  const limits = recovery ? {
    account: address("AMMORA_OPERATOR", raw), baseIn: rawAmount(extra[0], "baseIn"),
    minimumQuoteOut: rawAmount(extra[1], "minimumQuoteOut"), maximumQuoteTopUp: rawAmount(extra[2], "maximumQuoteTopUp"),
    minimumBaseOut: rawAmount(extra[3], "minimumBaseOut"), deadline: rawAmount(extra[4], "deadlineSeconds"),
  } : undefined;
  const request = direction && !recovery ? { amountIn: rawAmount(raw, "amountInRaw"), baseForQuote: direction === "sell" } : undefined;
  const client = await reader();
  const launch = v4Deployment().contracts.launch;
  if (recovery && launch.factory.toLowerCase() !== giwaSepoliaAutoRouteDeployment.contracts.launch.factory.toLowerCase()) {
    throw new Error("Select the GIWA auto-route factory for recovery");
  }
  const core = { configRegistry: launch.configRegistry, launchFactory: launch.factory, graduationAdapter: launch.graduationAdapter, feePolicy: launch.feePolicy };
  const block = await readBlock(client);
  await verifyAmmoraV4CoreAtBlock(client, core, block.number);
  const code = await client.getCode({ address: curve, blockNumber: block.number });
  if (!code || code === "0x") throw new Error(`No curve at snapshot block ${block.number}. For a new launch, set AMMORA_READ_RECEIPT to its confirmed creation hash, or wait for the reviewed confirmation window.`);
  const sdk = new AmmoraV4LaunchCurveClient(client, curve, core);
  const result = await readCurveQuote(sdk, block.number, client, launch.configRegistry, request);
  // Raw state/quote methods alone do not authenticate a curve. Bind it to the
  // reviewed factory and immutable policy at that same block before displaying it.
  const factoryToken = await client.readContract({ address: launch.factory, abi: ammoraLaunchFactoryV4Abi, functionName: "tokenForCurve", args: [curve], blockNumber: block.number });
  if (factoryToken === zeroAddress || factoryToken.toLowerCase() !== result.state.baseToken.toLowerCase()
    || result.state.feePolicy.toLowerCase() !== launch.feePolicy.toLowerCase()
    || result.state.feePolicyVersion !== AMMORA_FEE_POLICY_VERSION) {
    throw new Error("curve is not bound to the reviewed V4 factory and fee policy");
  }
  if (limits) {
    // A migrated curve can revert in quoteExactInput before the SDK sees its status.
    if (result.state.status === 3) throw new Error("Already migrated. Use the verified canonicalPool. No recovery required.");
    if (result.state.status === 2) throw new Error("ReadyToMigrate. Reconcile the final buy and check inventory before migration.");
    if (result.state.status !== 1) throw new Error("Only an active curve can enter a recovery preview.");
    const preview = await previewRecovery(client, launch.factory, curve, block.number, limits);
    if (preview.blockHash !== block.hash) throw new Error("Selected recovery block changed");
    printJson(preview);
    return;
  }
  printJson({ curve, blockNumber: block.number, blockHash: block.hash, snapshot: block.snapshot, direction: direction ?? null, ...result,
    note: result.fill?.kind === "terminal-dust"
      ? "Zero output at the curve end. No funds moved. Stop and request operator review."
      : result.wouldLeaveTerminalDust
      ? "Do not send this buy. Review a smaller or final buy to avoid an untradeable remainder."
      : result.state.status === 1
      ? "Read-only snapshot. Re-quote and simulate before signing; partial sells remain strict."
      : "Curve is not active; no curve trade quoted. ReadyToMigrate requires a separate migration; after graduation use canonicalPool.",
  });
});
