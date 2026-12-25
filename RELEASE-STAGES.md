# Development milestones: v1.0 → v5.0

Each stage adds a separately executable feature. Stages are preserved here as source, test suites and evidence. Versions describe scope, not security certification.

| Milestone | Functionality added | Direct stage checks |
|---|---|---|
| 1.0.0 | Exact source/artifact qualification; compile/runtime gate; issue #10 and historical replay | 80 test executions: 78 pass, 2 expected failures |
| 2.0.0 | Recursive report manifest verifier; nested manifest verification; re-derivation of claims from logs, pinned fixture, gate and replay; canonical semantic digest and cross-run comparison | 16/16 passed; digest, traversal, extra/missing file, symlink, rehashed false verdict/counters/artifacts/diagnostic/replay controls |
| 3.0.0 | Actual pinned SDK runtime and TypeScript declaration capability probes across six workflow groups; complete named export inventories for root/integrate/partner; member-level blocking and signature-review output | 14/14 passed; 33 checked members, six workflow groups |
| 4.0.0 | Patch path scope, exact pre/post hashes, reverse restoration and wrong-context refusal; 8 inherited-recipient masks and 4 accepted economics cases per SDK; local clone-based review isolation and origin digest | 10/10 scope tests plus 18/18 planning tests per SDK = 46 passes |
| 5.0.0 | One-command aggregate qualification, independent cross-run verification, deterministic JSON/CSV/HTML report and fail-closed exit/coverage policy | 12/12 release tests; full v5 entry point runs all scoped stages again |

The v2 direct comparison initially used an exact copied v1 report; the final integrated v5 workflow compares a fresh v1 execution against the retained prior evidence, ignoring test timing text. No new historical chain capture is performed.

## New SDK 0.4.4 evidence from v3

The exact pinned root ESM namespace changed from 1,588 to 1,586 named runtime exports. Three names observed in 0.4.3 were absent in 0.4.4:
- `ammoraV4TerminalRecoveryAbi`
- `simulateAmmoraV4TerminalRecoveryAtBlock`
- `verifyGiwaSepoliaAutoRouteFeeVaultAtBlock`

One name appeared: `ammoraRouteQuoteComparison`. The two inspected named-entry namespaces (`integrate`, `partner`) retained export counts of 2 and 166 respectively with no name or typeof changes.

Two of six selected workflow groups block because of absent required members or TypeScript declaration errors: **curve preflight** and **fee reconciliation**. The pre-existing missing prototype method `AmmoraV4LaunchCurveClient.inspectExactInputAtBlock` is confirmed independently by a generated declaration probe. The public declaration for `AmmoraV4LaunchCurveClient.planSwapExactInput` also drops the `fill` return-field in the rendered type. This is a declared-signature drift flag, not proof of runtime failure; it is separate from the eight existing consumer compiler diagnostics. The other four workflows have presence/declarations matched for this selected scope only. Type display comparisons cannot establish structural identity behind all aliases, behavior, permission, on-chain safety, or deployment compatibility.

## New local patch review findings from v4

- The exact issue #10 patch touches only three files and reversal restores the full 436-file source identity. A changed context line is refused by `git apply --check`. The patch remains a proposal and is not published.
- The raw planner can return a nested `lockedBaseVesting` object aliased to the original template; a caller mutating the returned nested object could mutate that input. The supplied optional `review-isolation.ts` wrapper clones request and plan, preserving the SDK reviewHash. It is local defensive code, not an upstream SDK patch.
- Different template IDs/hashes with equivalent output calldata can have the same upstream reviewHash. The wrapper computes a separate SHA-256 `originDigest` of the full typed request and unchanged SDK reviewHash; this distinguishes source provenance but is not a signature, an on-chain approval, or a protocol modification.
- These two observations were reproduced with the two exact SDKs using public synthetic fixtures. No wallet or send operation was invoked.

Evidence: `evidence/v2`, `evidence/v3/matrix`, `evidence/v4/patch`, `evidence/v5/integrated`.

## Integrated entrypoint result

The fresh v5 invocation returned the intentional **exit 1 / PASS_REPRODUCED_REFERENCE / BLOCK_UPGRADE**. A separate verifier returned exit 0 for 38 manifested report files. The semantic digest matched the previous reference while log-byte manifests differed, confirming a new execution rather than a copied report. 168 test executions comprised 166 passes and 2 expected negative-control failures; zero unexpected failures.

Actual post-run CLI refusal controls (separate from the 168 test execution count) rehashed each altered report before invoking the verifier: green verdict substitution, dashboard alteration, extra file, and inconsistent test-log counter. Each returned exit 2. Reusing an existing output directory also returned exit 2 and left the report manifest unchanged. See `evidence/v5/entry-controls`.
