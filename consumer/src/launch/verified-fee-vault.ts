import { readFileSync } from "node:fs";
import {
  buildClaimFeeVaultFor, feeVaultAbi, verifyGiwaSepoliaAutoRouteFeeVaultAtBlock, ammoraLaunchFactoryV4Abi, giwaSepoliaAutoRouteDeployment, giwaSepoliaPermissionless,
} from "@ammora-protocol/sdk";
import { decodeFunctionResult, erc20Abi, parseAbi, zeroAddress, keccak256, type Address, type PublicClient } from "viem";

/** Verify the factory, its vault getter and both code hashes at the same GIWA block. */
async function inspectLaunchFeeVault(client: PublicClient, factory: Address, blockNumber: bigint) {
  if (typeof blockNumber !== "bigint" || blockNumber < 0n) throw new Error("Explicit block required");
  if (await client.getChainId() !== 91342) throw new Error("No reviewed GIWA vault on this chain");
  const generation = factory.toLowerCase() === giwaSepoliaAutoRouteDeployment.contracts.launch.factory.toLowerCase()
    ? "auto-route" : factory.toLowerCase() === giwaSepoliaPermissionless.contracts.launch.factory.toLowerCase()
    ? "legacy" : undefined;
  if (!generation) throw new Error("Unknown GIWA launch factory");
  const snapshot = JSON.parse(readFileSync(new URL("../quickstart/runtime-pins.giwa.json", import.meta.url), "utf8"));
  const profile = snapshot.deployments[generation];
  const deployment = generation === "auto-route" ? giwaSepoliaAutoRouteDeployment : giwaSepoliaPermissionless;
  if (snapshot.chainId !== "91342" || snapshot.schemaVersion !== 1
    || profile.slot !== deployment.slot || profile.sourceCommit !== deployment.sourceCommit) {
    throw new Error("FeeVault pins do not match the selected deployment");
  }
  const expected = generation === "auto-route" ? "0x414be4a093fdfd7292dca95c4d6fdd3905ee6800" : "0x9a3ecfa6a7fa901ee816a357194925781e49dacb";
  if (generation === "auto-route") {
    const reviewed = await verifyGiwaSepoliaAutoRouteFeeVaultAtBlock(client, blockNumber);
    const pins = profile.runtimeCodeHashes;
    if (reviewed.feeVault.toLowerCase() !== expected || pins[expected] !== reviewed.runtimeCodeHash
        || pins[factory.toLowerCase()] !== reviewed.factoryRuntimeCodeHash) {
      throw new Error("FeeVault profile conflicts with the SDK");
    }
    return reviewed;
  }
  const verify = async (address: Address) => {
    const code = await client.getCode({ address, blockNumber });
    if (!code || code === "0x" || keccak256(code) !== profile.runtimeCodeHashes[address.toLowerCase()]) {
      throw new Error(`Runtime mismatch at ${address}`);
    }
  };
  await verify(factory);
  const vault = await client.readContract({ address: factory, abi: ammoraLaunchFactoryV4Abi, functionName: "feeVault", blockNumber });
  if (vault.toLowerCase() !== expected) throw new Error("FeeVault is from another deployment");
  await verify(vault);
  return { factory, feeVault: vault, runtimeCodeHash: profile.runtimeCodeHashes[vault.toLowerCase()] as `0x${string}`, asOfBlock: blockNumber };
}

export async function verifiedLaunchFeeVault(client: PublicClient, factory: Address, blockNumber: bigint) {
  return (await inspectLaunchFeeVault(client, factory, blockNumber)).feeVault;
}

/** GIWA auto-route launch fees only. A zero entitlement is a valid read and never triggers a claim. */
export async function previewVaultClaim(
  client: PublicClient, factory: Address, blockNumber: bigint, asset: Address, beneficiary: Address,
) {
  if (factory.toLowerCase() !== giwaSepoliaAutoRouteDeployment.contracts.launch.factory.toLowerCase()) {
    throw new Error("Select the GIWA auto-route factory for this preview");
  }
  if (asset === zeroAddress || beneficiary === zeroAddress) throw new Error("Provide a fee token and beneficiary");
  const anchor = await client.getBlock({ blockNumber });
  if (!anchor.hash || anchor.number !== blockNumber) throw new Error("Missing fee snapshot");
  const vault = await inspectLaunchFeeVault(client, factory, blockNumber);
  const { feeVault } = vault;
  const accounted = await client.readContract({ address: feeVault, blockNumber,
    abi: parseAbi(["function accountedBalance(address) view returns (uint256)"]),
    functionName: "accountedBalance", args: [asset] });
  const balance = await client.readContract({ address: asset, abi: erc20Abi, functionName: "balanceOf",
    args: [feeVault], blockNumber });
  const claimable = await client.readContract({ address: feeVault, abi: feeVaultAbi, functionName: "claimable",
    args: [asset, beneficiary], blockNumber });
  if (balance < accounted || claimable > accounted) throw new Error("FeeVault accounting mismatch");
  let simulated: bigint | null = null;
  if (claimable > 0n) {
    const { data } = buildClaimFeeVaultFor(asset, beneficiary, beneficiary);
    const reply = await client.call({ account: beneficiary, to: feeVault, data, blockNumber });
    if (!reply.data) throw new Error("Empty claim simulation");
    simulated = decodeFunctionResult({ abi: feeVaultAbi, functionName: "claimFor", data: reply.data });
    if (simulated !== claimable) throw new Error("Claim preview disagrees with claimable");
  }
  if ((await client.getBlock({ blockNumber })).hash !== anchor.hash) throw new Error("Fee snapshot replaced");
  return { ...vault, blockHash: anchor.hash, asset, beneficiary, accounted, balance, claimable, simulated, simulationOnly: true };
}
