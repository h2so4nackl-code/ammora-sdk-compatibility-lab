# Ammora SDK upgrade gate

**BLOCK_UPGRADE**

Baseline: 0.4.3 · Candidate: 0.4.4

Consumer source: 3feea38885443183b9a3361b813170d77459627eb39b846d8a110ebac0cb29d4

TypeScript: 5.9.3

Baseline type errors: 0 · Candidate: 8

## Newly introduced diagnostics

- TS18046 src/launch/curve-quote.ts:22 — 'sdk.inspectExactInputAtBlock' is of type 'unknown'.
- TS2305 src/launch/terminal-recovery.ts:2 — Module '"@ammora-protocol/sdk"' has no exported member 'simulateAmmoraV4TerminalRecoveryAtBlock'.
- TS2305 src/launch/verified-fee-vault.ts:3 — Module '"@ammora-protocol/sdk"' has no exported member 'verifyGiwaSepoliaAutoRouteFeeVaultAtBlock'.
- TS2339 src/launch/curve-plan.ts:29 — Property 'inspectExactInputAtBlock' does not exist on type 'AmmoraV4LaunchCurveClient'.
- TS2339 src/quickstart/safe-swap.ts:58 — Property 'inspectExactInputAtBlock' does not exist on type 'AmmoraV4LaunchCurveClient'.
- TS2344 src/launch/curve-quote.ts:9 — Type '"inspectExactInputAtBlock" | "core" | "getStateAtBlock"' does not satisfy the constraint 'keyof AmmoraV4LaunchCurveClient'.
- TS2345 src/launch/quote-curve.ts:48 — Argument of type 'AmmoraV4LaunchCurveClient' is not assignable to parameter of type 'Pick&lt;AmmoraV4LaunchCurveClient, "inspectExactInputAtBlock" | "core" | "getStateAtBlock"&gt;'.
- TS2345 tests/launchpad.test.ts:56 — Argument of type 'AmmoraV4LaunchCurveClient' is not assignable to parameter of type 'Pick&lt;AmmoraV4LaunchCurveClient, "inspectExactInputAtBlock" | "core" | "getStateAtBlock"&gt;'.

## Runtime surface

- Missing export: `simulateAmmoraV4TerminalRecoveryAtBlock` (src/launch/terminal-recovery.ts)
- Missing export: `verifyGiwaSepoliaAutoRouteFeeVaultAtBlock` (src/launch/verified-fee-vault.ts)
- Method changed: `AmmoraV4LaunchCurveClient.inspectExactInputAtBlock` — function → undefined

Scope: static consumer typecheck, runtime export/method presence, exact source and dependency-lock comparison. No SDK behavioral-equivalence, supply-chain security, on-chain execution or deployment claims.
