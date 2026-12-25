import {
  giwaSepoliaAutoRouteDeployment, simulateAmmoraV4TerminalRecoveryAtBlock,
} from "@ammora-protocol/sdk";
import type { Address, PublicClient } from "viem";

const launch = giwaSepoliaAutoRouteDeployment.contracts.launch;
const helper = "0x77e812C100a3476e612d67fe4b02c3b67ff373a3";
const helperRuntimeCodeHash = "0x20fd3a34463dd11b020e772dd3d5bf8b8622304b70a1cbee82f22ea1d6e3b655";
const factoryRuntimeCodeHash = "0xf4bdf481252fb37bae95df148ba66e788ff59f22205d4e9c2f4df2c55c4fa173";

export type RecoveryLimits = {
  account: Address;
  baseIn: bigint;
  minimumQuoteOut: bigint;
  maximumQuoteTopUp: bigint;
  minimumBaseOut: bigint;
  deadline: bigint;
};

/** Read-only operator preview. Balances and bounded allowances must already exist at this block. */
export async function previewRecovery(
  client: PublicClient, factory: Address, curve: Address, blockNumber: bigint, limits: RecoveryLimits,
) {
  if (factory.toLowerCase() !== launch.factory.toLowerCase()) throw new Error("Recovery helper belongs to a different factory");
  // Copy only caller-supplied limits. The caller cannot replace chain or deployment pins.
  const { account, baseIn, minimumQuoteOut, maximumQuoteTopUp, minimumBaseOut, deadline } = limits;
  const { pool, quoteTopUp, baseOut, asOfBlock, blockHash } = await simulateAmmoraV4TerminalRecoveryAtBlock(
    client, {
      chainId: 91342, launchFactory: launch.factory, feePolicy: launch.feePolicy, factoryRuntimeCodeHash,
      helper, helperRuntimeCodeHash, account, curve, baseIn, minimumQuoteOut, maximumQuoteTopUp, minimumBaseOut, deadline,
    }, blockNumber,
  );
  return { simulationOnly: true, helper, factory, curve, account, asOfBlock, blockHash, pool, quoteTopUp, baseOut };
}
