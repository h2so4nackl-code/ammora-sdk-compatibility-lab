import {
  feeVaultAbi, giwaSepoliaAutoRoute, resolveAmmoraFinalizedHead,
  verifyGiwaSepoliaAutoRouteFeeVaultAtBlock,
} from '@ammora-protocol/sdk'
import { createPublicClient, formatEther, getAddress, http, isAddress, zeroAddress } from 'viem'

// Public GIWA test addresses only. No signer or private key.
const demo = '0x13cD27a6E337097dB858C9C4FA472FbAd2F2c637'
const [earnedBy = demo, from = earnedBy, to = earnedBy, ...extra] = process.argv.slice(2)
if (extra.length) throw new Error('Expected [beneficiary [caller [payout]]]')
const [beneficiary, caller, payout] = [earnedBy, from, to].map(value => {
  if (!isAddress(value) || getAddress(value) === zeroAddress) {
    throw new Error('Use a nonzero public address for each role')
  }
  return getAddress(value)
})

const token = '0x4200000000000000000000000000000000000006' // GIWA WETH, 18 decimals
const client = createPublicClient({
  transport: http('https://sepolia-rpc.giwa.io', {
    retryCount: 0,
    onFetchRequest: () => new Promise(resolve => setTimeout(resolve, 600)), // Pace public RPC reads
  }),
})
const blockNumber = await resolveAmmoraFinalizedHead([client], giwaSepoliaAutoRoute.finality)
const { hash } = await client.getBlock({ blockNumber })
const { feeVault, runtimeCodeHash } =
  await verifyGiwaSepoliaAutoRouteFeeVaultAtBlock(client, blockNumber)

const vault = { address: feeVault, abi: feeVaultAbi, blockNumber }
const amount = await client.readContract({
  ...vault, functionName: 'claimable', args: [token, beneficiary],
})
const self = caller === beneficiary
const delegated = !self && await client.readContract({
  ...vault, functionName: 'claimDelegate', args: [beneficiary, caller],
})
const role = self ? 'SELF' : delegated ? 'DELEGATE' : 'NO_GRANT'
let preview = role === 'NO_GRANT' ? 'SKIPPED_NO_GRANT' : 'NO_FEES'
if ((self || delegated) && amount > 0n) {
  const { result } = await client.simulateContract({
    ...vault, account: caller, functionName: 'claimFor', args: [token, beneficiary, payout],
  })
  if (result !== amount) throw new Error('Simulation and claimable disagree')
  preview = 'SIMULATED'
}
if (!hash || (await client.getBlock({ blockNumber })).hash !== hash) {
  throw new Error('Block changed. Discard this preview.')
}
console.log(JSON.stringify({
  block: blockNumber.toString(), hash, feeVault, runtimeCodeHash, token,
  beneficiary, caller, payout, role, claimableWETH: formatEther(amount), preview,
}, null, 2))
