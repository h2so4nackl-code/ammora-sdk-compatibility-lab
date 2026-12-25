# Partner permissions and review boundaries (SDK 0.4.3)

You can read GIWA Sepolia and use enabled contracts without an Ammora invitation. **Start with a public address.** The examples use chain 91342, the auto-route deployment and public RPC. They need no private key, wallet connection, API key or gas.

| What are you checking? | Start here |
| --- | --- |
| Can this wallet claim launch fees? | [Run the FeeVault check](#check-launch-fees-with-the-sdk) |
| Who owns a Config? Can a trader still buy? | [Read a Config and curve](#check-a-config-and-curve) |
| Who can approve a spend, register a token or change a fee split? | [Find the required role](#1-what-can-a-partner-do-directly) |

## Check launch fees with the SDK

Use Node 24. In a new folder run `npm init -y` first. In an existing application, run the install command in the package that imports the SDK. This pins the same versions used by these examples.

```bash
npm install --save-exact @ammora-protocol/sdk@0.4.3 viem@2.55.18
npm ls @ammora-protocol/sdk @ammora-protocol/math viem
```

Look for SDK `0.4.3` with its Math dependency `0.3.0`. Save the next block as **`check-permissions.mjs`**. It runs as written. If you already installed the [example project](https://docs.ammora.org/guides/example-setup), run `node onboarding/check-permissions.mjs` there to use the [same file](onboarding/check-permissions.mjs).

```javascript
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
```

### Try three caller and payout combinations

Run these commands from the folder containing the file. In the examples project, open a terminal in `onboarding` for this block. The calls preview a payment to the beneficiary, a payment to a separate address, then a request from a different caller. Each reads a fresh block. Replace the two public addresses with your own for a real preview.

```bash
node check-permissions.mjs
EARNER=0x13cD27a6E337097dB858C9C4FA472FbAd2F2c637
OTHER=0x640E49203BbF82F50844449e92286FEFF8a56A5e
node check-permissions.mjs "$EARNER" "$EARNER" "$OTHER"
node check-permissions.mjs "$EARNER" "$OTHER"
```

The argument order is `beneficiary caller payout`. The vault looks up earnings by **fee token and beneficiary**. The caller would sign. The payout receives the funds. The example uses WETH with 18 decimals. For another asset, use its verified token address and `formatUnits(amount, decimals)` with its actual decimals.

| Output | What your app should do |
| --- | --- |
| `SELF` or `DELEGATE` | The caller is the beneficiary or has a current grant on this vault. Check the preview and confirm the payout with the beneficiary. |
| `NO_GRANT` / `SKIPPED_NO_GRANT` | Disable submission even when `claimableWETH` is positive. Connect the beneficiary or have them review a [delegate grant](FEE-SHARING.md). A delegate can redirect future payouts until revoked. |
| `NO_FEES` | The caller passed the role check and this token/beneficiary balance is zero. Check the asset and deployment before treating it as a fault. |
| `SIMULATED` | The call returned the full claimable amount at the printed block. No funds moved. Recheck the actual connected account and simulate again before signing. |
| RPC error, unexpected chain, runtime mismatch or replaced block | Stop. Check the RPC, deployment and [published FeeVault hash](FEE-SHARING.md#check-a-giwa-launch-feevault-without-signing). Never accept a new hash from the failing RPC. |

### Upgrade an existing integration to 0.4.3

| Where to edit | Code to use | Why |
| --- | --- | --- |
| FeeVault lookup | `verifyGiwaSepoliaAutoRouteFeeVaultAtBlock(client, blockNumber)` | Check both runtime hashes, the factory's vault address and its registrar grant at one block. |
| Separate payout | `buildClaimFeeVaultFor(token, beneficiary, payout)` | Encode the exact `claimFor` call simulated above. `claim(token, payout)` reads the payout's own balance. The builder returns calldata only. |
| Final buy | `await curve.inspectExactInputAtBlock(amountInRaw, false, blockNumber)` | Use the authenticated V4 curve client before requesting approval. Handle both dust results below. |
| Recovery | `simulateAmmoraV4TerminalRecoveryAtBlock` | Only the operator should [preview recovery](LAUNCHPAD.md#preview-recovery-on-an-existing-giwa-auto-route-curve) with a reviewed helper and explicit limits. The SDK never submits it automatically. |

## Check a Config and curve

Run this block from the root of an [installed examples project](https://docs.ammora.org/guides/example-setup). The npm scripts live in that project. Both reads use public GIWA samples. Replace the ID and curve independently to inspect your own launch.

```bash
export AMMORA_CHAIN_ID=91342 AMMORA_GIWA_GENERATION=auto-route
export AMMORA_RPC_URL=https://sepolia-rpc.giwa.io AMMORA_READ_RECEIPT='' AMMORA_SEND=0
npm run launch:fee-sharing -- 25
CURVE=0xCc803Eb81b7Cf3a71dBF17d25E342e45F17be209
npm run launch:quote -- "$CURVE" buy 1000000000000
```

Read `configOwner`, `feeClaimer`, `partnerRecipient`, `quoteToken` and `enabled` separately. Choosing a Config owner does not grant that wallet every fee right. The buy amount uses raw quote units. The sample curve has already migrated, so expect `state.status = 3` and `quote = null`.

| Curve result | Next step before an approval |
| --- | --- |
| `state.status === 1` and `fill.kind === 'terminal-dust'` | The last buy returns zero. Stop. Give the operator the curve, block hash and raw quote. |
| `wouldLeaveTerminalDust === true` | This buy would strand the next one. Review a smaller amount or a complete final fill and quote again. |
| Active with positive output and neither warning | Check the minimum output, consumed input and refund in the [launchpad guide](LAUNCHPAD.md) and simulate with the trader's wallet. |
| `state.status === 2` | The threshold is met. Check migration inventory and the last receipt. Skip the buy. |
| `state.status === 3` | Use the verified `canonicalPool`. Skip recovery. |

Stop on any other state or failed read. Never retry a purchase to fix a missing quote.

## 1. What can a partner do directly?

| Goal | Who acts | Check before signing |
| --- | --- | --- |
| [Register a Config](LAUNCHPAD.md) | Config owner | Review the Registry, economics, initial recipients and exact Config hash. A supported Config needs no team invitation. |
| Issue, trade or graduate | Creator, trader or migration caller | Check the enabled Config, quote asset, helper and current stage. Use the actual spender and exact amount from the reviewed plan. |
| [Create or use a pool](STABLECOIN-QUICKSTART.md) | Liquidity provider | Confirm both tokens, Factory, model, preset, liquidity, price and slippage. |
| Register a standard ERC20 | Wallet supplying the probe tokens | Check for owner restrictions, then use the supported Registry's small exact-transfer probe with a bounded allowance. |
| [Connect a revenue source](SELF-SERVICE.md) | Source owner, controller and initial holders | Verify the enabled standard, implementation, family, dependencies, assets, stage, exact consents and activation delay. |
| [Claim or delegate fees](FEE-SHARING.md) | Beneficiary, LP fee owner or their authorized delegate | Verify the grant on the selected vault or position. Check the fee token and payout. An LP NFT can have a separate fee owner. |
| Create a team vault or [lock tokens](VESTING.md) | Funding wallet and authorized recipient | Verify funding, allowances, beneficiaries, splits, vesting and lock terms. Existing rights stay in force. |

## 2. Which kind of “approval” is the guide referring to?

| Permission | Who grants it | What to check |
| --- | --- | --- |
| Wallet signature, ERC20 allowance or NFT approval | Wallet or asset owner | Check chain, spender, token, amount or NFT ID and deadline. Native ETH pays gas. WETH has a separate balance. |
| `reviewHash`, allowed Config, spending budget or session | Your application or operator | Bind the review to exact inputs. After a wallet, chain or amount change, prepare a fresh review. Contract checks still apply. |
| Initial holder consent and registration | Source owner, controller, partner and holders | Each wallet consents to the exact configuration. At the ticket's `readyAt` chain timestamp, recheck epochs and eligibility. |
| Token policy, standard, helper, driver or preset | Registry or Factory owner or governance | Check whether the requested operation is already enabled. Conforming partners reuse the shared setting. |
| Issuer confirmation | Issuer and relevant operators | Verify official addresses, token controls, custody and operating requirements separately. |

## 3. When is separate review or an administrator action needed?

### New implementation or unsupported capability

An enabled standard can accept new addresses if their runtime and live identity match its rules. A new implementation, proxy, hook, callback, dependency, helper, trade mode or network outside those rules requires review. An ABI match alone cannot establish compatibility. Governance enables a shared standard once, then conforming partners can register their own instances.

### Asset policy and launch/aggregation admission

Check the [selected Factory's Registry](STABLECOIN-QUICKSTART.md#4-check-and-register-policy-at-the-selected-factory). A supported operation can proceed. An unclassified standard token may qualify for `registerStandardToken`. Only the Registry owner can change an owner restriction. Review fee-on-transfer, rebasing, callbacks, issuer controls and implementation changes separately.

Ordinary pools and aggregation have separate admission rules. The auto-route LaunchFactory checks **both** policies for the quote token, even on a direct launch. The Factory registers the tokens it creates through its own authorization. Partners using this path do not need a registrar grant.

### Existing revenue rights, restricted configuration or emergency recovery

Choose your initial recipients when creating a Config or module. Changing an existing weighted revenue module requires the specified governance, owner and affected old and new holder consents. A stopped or cancelled module requires governance recovery and a new delay. Ordinary FeeVault and LP fee delegates follow the relevant owner's grant and revocation rules.

Only the authorized owner can change privileged Factory settings or create a new ALMM preset. Existing protocol shares, minimum fees and permanently locked principal remain subject to the deployed rules.

### Real issuer and production operating acceptance

Review issuer controls, minting, upgrades, pauses, blocklists, liquidity, multisig and smart-account operation separately. GIWA test profiles demonstrate testnet behavior only. Mainnet support, reserves, redemption, peg safety, independent custody and public-app listing each need their own evidence.

## 4. Decide the next step

1. Select one deployment. Read its current policy and confirm the actual wallet and fee owner.
2. If the contract refuses the operation, record the chain, block hash, target, caller and reason. Contact the responsible owner or operator. Never include a key.
3. If permitted, review the exact spend and payout, obtain consent, simulate again and submit once. Reconcile the known hash and canonical receipt before considering any further action.

An [agent](AGENT-LAUNCHPAD.md) needs the same checks, explicit wallet or session authority and a durable execution journal.

## 5. What has actually been verified?

The [SDK 0.4.3 GIWA checks](VALIDATION.md#giwa-graduation-and-feevault-checks) cover historical zero output, both graduation models, the vault runtime, accounting and separate-payout simulations. A simulation changes no on-chain state. Live permissions and balances can change after the recorded block.

The earlier [partner-address walkthrough](docs/PARTNER-PERSPECTIVE-GIWA.md) used **SDK 0.3.9** for 28 canonical transactions with no new governance transaction, two trades, six positive payments in a 20/48/32 split, five refusals and cleanup. One controlled signer simulated partner roles. That module was stopped. Register a new conforming instance and wait for its own ticket.
