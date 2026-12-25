# Ammora SDK Compatibility Lab 20.0.0

This release builds on v10 with ten additional working offline compatibility and evidence modules. **SDK 0.4.4 remains BLOCK_UPGRADE for the pinned consumer.** A passing Lab qualification is not an approval to upgrade SDK or deploy. Existing tests and historical reports are preserved.

## Quick start

Extract this ZIP to a new directory. Run:

    node verify-release.mjs

Use Linux x64 and Node v24.24.0, Git and npm. Prepare the exact 0.4.3/0.4.4 profiles as described in V10-README.md. Install the pinned dependencies in the prepared profile directories using npm ci --ignore-scripts --no-audit --no-fund. The new offline qualification reads exact installed package trees; it does not install dependencies, access RPC, or perform any transaction.

    node qualify-v20.mjs ../ammora-dependencies/043/node_modules ../ammora-dependencies/044/node_modules ../qualification-v20

Expected exit 1 means the known SDK upgrade block was reproduced, exit 2 means inconclusive. To verify the complete report independently:

    node verify-v20.mjs ../qualification-v20

The report includes review.csv and dashboard.html. The latter is a static offline HTML view; visual browser testing is not qualified. Existing output directories cannot be overwritten.

## New measured evidence

- Dependency graph: 22 packages and 60 direct recorded dependency/optional/peer edges per exact installed profile; no edge change. SDK node version changes as expected. Declared ranges recorded; not independent npm resolution or vulnerability scan.
- Package notices: exact declared license metadata and hashes of top-level license/notice files for all 22 packages; no changes. No legal compliance finding or included dependency binaries.
- Runtime export matrix: four changed root export names/types (1588 to 1586 entries); three secondary entry points unchanged.
- ABI wire signature inventory: 3211 to 3206 signature entries across root ABI exports, three affected exports. Function/error selector and event topic hashes derived offline. Not proof of deployed ABI or bytecode.
- Diagnostic attribution: all eight known TypeScript diagnostics map to three exact witnessed missing runtime symbols/methods; 12 AST identifier/string references in pinned source (not inferred call graph).
- Declaration symbol tables: TypeScript root module export count 2573 to 2571; separate runtime/type classification. This is static compiler observation, not an assurance of runtime availability.
- Local read-only getter codec roundtrip comparison: 31 versus 29 cases, two removed ABI cases, no transaction submission or financial operation.
- Scope-aware review matrix separates observed, changed, blocked, and untested evidence; complete report verifier recomputes machine and presentation outputs.

221 test executions in complete v20 qualification: 219 passed, 2 expected deliberate failures of original-policy negative controls, zero unexpected failures. The count includes the full v10 regression and 30 new tests; repeated independent probe/verification runs are not counted as additional tests. Reference source and exact installation identities remain pinned, not independently authenticated. No new historical chain replay, no fresh RPC and no Mainnet/production claims. No upstream merge or modification. The included reference reports predate public repository packaging.

See RELEASE-STAGES-11-20.md for scope and V10-README.md for previous milestones.

### Historical qualification execution note

Fresh complete v10 regression and fresh v20 probe/tests passed separately; the one-command integrated rerun reproduced the probe byte-for-byte and all new tests, but the computer disconnected during the nested repeat. The final report was assembled through the included create-only `assemble-v20.mjs` from the complete fresh v10 report and the fresh v20 outputs, and independently verified. This recovery path does not rerun tests and the repeated interrupted attempt is not counted. That earlier interrupted run was superseded on 25 December 2026 by a complete fresh one-command qualification using clean locked installs of both profiles.

## Public repository usage and provenance

Independent developer diagnostic; not an official Ammora product or Builder Program submission. The vendored consumer fixture is retained for comparison, not for launching, trading or managing real assets. Do not execute its transaction-oriented example commands as part of this Lab. No private key, wallet or RPC is needed for qualification.

For a Git checkout, export a clean copy of its **tracked** files first (`git archive --format=tar HEAD | tar -xf - -C <empty-directory>`); the strict manifest verifier intentionally refuses untracked files and `.git` metadata. The qualification directory and dependency directories must be outside the exported source tree.

    node verify-release.mjs
    node prepare-profiles.mjs ../ammora-dependencies
    npm ci --ignore-scripts --no-audit --no-fund --prefix ../ammora-dependencies/043
    npm ci --ignore-scripts --no-audit --no-fund --prefix ../ammora-dependencies/044
    node qualify-v20.mjs ../ammora-dependencies/043/node_modules ../ammora-dependencies/044/node_modules ../qualification-v20
    node verify-v20.mjs ../qualification-v20

The `qualify-v20.mjs` exit code must be 1 for the pinned known regression, and report verification must exit 0. Exit code 2 is inconclusive, not success. The automated workflow executes this exact gate on Linux x64; CI is not evidence of Mainnet compatibility, security certification or behavior on Windows. The historical workflow example is retained as reference only, not automatically executed.

### Third-party notices and scope

The consumer fixture is derived from [AmmoraLabs/ammora-examples at f3867bb](https://github.com/AmmoraLabs/ammora-examples/tree/f3867bb41b34515b4b816641e19a657303497345) with the local issue #10 proposal; see `consumer/LICENSE`, `LICENSE-UPSTREAM` and `fix-issue-10.patch`. Dependency code and binaries are installed from the locked npm packages, not included in this repository. Their original license notices remain in the installed packages. The package metadata inventory is not a legal compliance opinion. No additional license grant for original Lab code is implied by public visibility.

### Public package evidence boundaries and dependency advisory

The public source kit omits the three duplicate generated report directories `evidence/v5/integrated`, `evidence/v10/integrated` and `evidence/v20/integrated`; they remain available in the separately preserved original full archive. `evidence/v20/reference-summary.json` is the historical report summary, not a standalone freshly verified result. All required original test fixtures remain. The v10 exact reference JSON is stored as eight bounded gzip/base64 text chunks; the loader reconstructs the original 5,553,151 bytes and rejects any digest mismatch. The current report is generated anew via `qualify-v20.mjs` and independently verified via `verify-v20.mjs`. Historical documentation that links to omitted generated outputs refers to the full archive.

A clean npm audit on 2026-12-25 returned two high-severity dependency entries in each historical profile (`viem` via `ws`, underlying [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr)). The pinned dependencies are intentionally retained to reproduce the specific historical SDK regression, not endorsed for production. The offline guard is defense in depth, not an OS sandbox. Run only the documented offline qualification, preferably in a disposable isolated environment; do not expose this Lab as a network service or use its dependencies for production or real asset transactions. No claim of complete security audit or freedom from vulnerabilities is made.
