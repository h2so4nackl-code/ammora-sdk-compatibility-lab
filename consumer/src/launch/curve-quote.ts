import {
  ammoraLaunchFactoryV4Abi,
  type AmmoraV4LaunchCurveClient,
} from "@ammora-protocol/sdk";
import type { Address, PublicClient } from "viem";

/** Display inactive curves without asking for a trade. Inspect live quotes at this same block. */
export const readCurveQuote = async (
  sdk: Pick<AmmoraV4LaunchCurveClient, "getStateAtBlock" | "inspectExactInputAtBlock" | "core">,
  blockNumber: bigint,
  client: PublicClient,
  configRegistry: Address,
  request?: { amountIn: bigint; baseForQuote: boolean },
) => {
  const state = await sdk.getStateAtBlock(blockNumber);
  if (state.asOfBlock !== blockNumber) throw new Error("curve state is from a different block");
  if (!request || state.status !== 1) return { state, quote: null, fill: null, wouldLeaveTerminalDust: false };
  const registry = await client.readContract({
    address: sdk.core.launchFactory, abi: ammoraLaunchFactoryV4Abi, functionName: "configRegistry", blockNumber,
  });
  if (registry.toLowerCase() !== configRegistry.toLowerCase()) throw new Error("Unexpected V4 Config registry");
  return sdk.inspectExactInputAtBlock(request.amountIn, request.baseForQuote, blockNumber);
};
