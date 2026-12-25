# Ammora integration examples

Build a launchpad, quote a swap, add liquidity or integrate fee claims on **GIWA Sepolia (chain ID `91342`)**. This repository pins `@ammora-protocol/sdk@0.4.3` and provides runnable TypeScript examples for each workflow.

[Ammora Docs](https://docs.ammora.org/) · [Browse individual examples](https://docs.ammora.org/examples) · [SDK on npm](https://www.npmjs.com/package/@ammora-protocol/sdk)

## Start with a read-only check

Use Node.js 24. The first two examples read the deployment catalog and launch configurations without needing a wallet.

```sh
git clone https://github.com/AmmoraLabs/ammora-examples.git
cd ammora-examples
npm ci --ignore-scripts
cp .env.giwa.example .env
npm run quickstart:verify
npm run quickstart:configs -- 5
```

The example environment selects GIWA Sepolia and the auto-route deployment. Use the deployment and asset addresses from the guide for your pinned SDK. [Verification source](src/quickstart/verify-deployment.ts) · [Config reader](src/quickstart/list-configs.ts) · [Local setup guide](https://docs.ammora.org/guides/example-setup)

## Find a feature and follow its flow

| I want to… | How it works | Guide and source |
| --- | --- | --- |
| **Launch a token (ALC)** | Read or create a launch configuration → issue the token and curve → quote a curve trade → graduate when eligible → trade in the destination ARL pool. | [Launchpad walkthrough](LAUNCHPAD.md) · [Create a launch](src/launch/create-launch.ts) · [Quote the curve](src/launch/quote-curve.ts) · [Migrate](src/launch/migrate.ts) |
| **Quote and execute a swap** | Choose the model and pool → read a fresh quote → review approvals and minimum output → authorize in the wallet → reconcile the receipt. | [Router guide](https://docs.ammora.org/guides/src-routing-readme) · [Read-only quote](src/routing/quote-exact-in.ts) · [Safe swap](src/quickstart/safe-swap.ts) |
| **Provide bin liquidity (ALMM)** | Inspect the active bin → choose balanced, imbalanced or one-sided allocations → add liquidity → manage the position and claim eligible fees. | [ALMM guide](https://docs.ammora.org/guides/src-almm-readme) · [Active bin](src/almm/active-bin.ts) · [Balanced position](src/almm/create-position/balanced.ts) · [Claim position fees](src/almm/claim-position-fees.ts) |
| **Create a range or compounding market (ARL)** | Choose a pool model → create the market or select an existing pool → create a position → manage its liquidity and claim accrued fees. | [ARL guide](https://docs.ammora.org/guides/src-arl-readme) · [Concentrated pool](src/arl/create-pool.ts) · [Compounding pool](src/arl/create-compounding-pool.ts) · [Manage a position](src/arl/create-position.ts) |
| **Integrate an existing stablecoin** | Review the token and pair → select an ALMM or ARL deployment and preset → seed an LP position → verify the receipt and fee authority. | [Stablecoin quickstart](STABLECOIN-QUICKSTART.md) · [Choose a model](STABLECOIN-CHOICES.md) · [Unified ALMM guide](ALMM-UNIFIED.md) |
| **Claim or distribute fees** | Identify the launch beneficiary, LP fee owner or delegate → check claimable amounts → select a permitted payout. Use fee sharing for weighted recipient distributions. | [Fee-sharing guide](FEE-SHARING.md) · [Launch fee claim](src/launch/claim-fees.ts) · [Delegated claim](src/fees/claim-delegated.ts) · [Create a fee-sharing vault](src/dfs/create-json.ts) |
| **Inspect vesting** | Resolve the lock → read the schedule, beneficiary and claimable amount → review the relevant claim path. | [Vesting guide](VESTING.md) · [Inspect a lock](src/vesting/inspect.ts) |
| **Connect an agent** | Load the tool schemas → read the deployment and token state → prepare an action for the user to review and authorize. | [Agent launchpad guide](AGENT-LAUNCHPAD.md) · [Tool schemas](src/agent/list-tools.ts) · [Read-only agent example](onboarding/agent-readonly.mjs) |
| **Register an external revenue source** | Select an enabled standard → review rights and holder consent → register the source and respect the activation delay. | [Self-service guide](SELF-SERVICE.md) · [Partner quickstart](PARTNER-QUICKSTART.md) |

## Commands to try next

Commands with placeholders require addresses or amounts from the matching guide. Keep the CLI examples in the cloned project so their npm scripts and configuration are available.

| Task | Command | Source |
| --- | --- | --- |
| Inspect the route deployment and venue metadata | `npm run routing:auto-route-status` | [auto-route-status.ts](src/routing/auto-route-status.ts) |
| Read an ALMM pool's active bin | `npm run almm:active-bin -- <ALMM_POOL>` | [active-bin.ts](src/almm/active-bin.ts) |
| Inspect a vesting schedule | `npm run token-lock:inspect -- <LOCK_ADDRESS>` | [inspect.ts](src/vesting/inspect.ts) |
| Print the agent tool schemas | `npm run agent:tools` | [list-tools.ts](src/agent/list-tools.ts) |

The [command catalog](docs/CONTRACT-FEATURES.md) covers the full set. The [SDK status](SDK-STATUS.md) and [review scope](VALIDATION.md) describe which deployments and paths have supporting evidence.

## Wallet and asset permissions

Valid launch configurations and supported contract paths can be used without a team invitation. Wallet signatures, ERC-20 allowances and fee rights are the user's. Privileged operations, restricted assets and new standards retain their on-chain checks. Native ETH pays gas. WETH is a separate quote-token balance. After installing dependencies, run `node onboarding/check-permissions.mjs` for a read-only GIWA WETH claim preview. See the [three caller and payout examples](PERMISSIONS.md#try-three-caller-and-payout-combinations) and [permissions matrix](PERMISSIONS.md) before enabling transaction sends.

## Local checks

```sh
npm run check:files
npm test
npm run unified:typecheck
```

Live transactions are explicit operations. When a submit result is uncertain, reconcile the transaction hash and canonical receipt before retrying. [Partner execution evidence](docs/FRESH-PARTNER-GIWA-039.md) · [MIT license](LICENSE)
