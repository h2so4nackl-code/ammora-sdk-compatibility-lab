# SDK 0.4.4 removes three public API members required by current integration examples

Draft for maintainer review; not posted.

**Environment:** public npm SDK 0.4.3 vs 0.4.4; examples revision f3867bb41b34515b4b816641e19a657303497345; Node.js 24.24.0, TypeScript 5.9.3. Identical 375-file consumer manifest, same compiler hash and identical non-SDK package-lock entries; no source patch applied to either compile profile.

**Observed:** 0.4.3 consumer typecheck passes; 0.4.4 has eight TypeScript diagnostics. The direct npm runtime checks also show three previously available API members become undefined:
- `simulateAmmoraV4TerminalRecoveryAtBlock` (src/launch/terminal-recovery.ts)
- `verifyGiwaSepoliaAutoRouteFeeVaultAtBlock` (src/launch/verified-fee-vault.ts)
- `AmmoraV4LaunchCurveClient.prototype.inspectExactInputAtBlock` (src/launch/curve-plan.ts, src/launch/curve-quote.ts, src/quickstart/safe-swap.ts and related tests)

Expected: the supported current examples compile after the documented SDK update, or release notes / examples explicitly state the replacement API and migration procedure.

Reproduction: install the two pinned profiles independently (npm ci --ignore-scripts), then run the attached runtime + TypeScript compatibility gate. A 0.4.3 → 0.4.3 same-source control returns scoped PASS. The 0.4.3 → 0.4.4 comparison returns BLOCK_UPGRADE. Exact SRI, installed entry hashes, full diagnostics and source manifest are in evidence/upgrade/upgrade-report.json.

This is backward-compatibility evidence, not a vulnerability claim. No wallet, funds, contract transactions or mainnet behavior are involved. A separate offline Config replay from a captured GIWA block matches all 43 checked rows across the two SDKs; it does not compensate for the three absent API members or prove broader upgrade compatibility.
