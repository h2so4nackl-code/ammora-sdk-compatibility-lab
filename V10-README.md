# Ammora SDK Compatibility Lab 10.0.0

Independent offline developer tool for evidence-backed SDK compatibility and release review. Version 10 adds five diagnostic milestones to the v5 harness. **The pinned SDK 0.4.4 upgrade remains blocked**; the harness reproduces that negative reference. No mainnet deployment, real funds, signatures, independent safety audit or reward guarantee.

## Start here

1. Extract the complete ZIP into a new directory, then run:

   node verify-release.mjs

2. Use **Linux x64 with Node 24.24.0**, Git and npm. Native Windows/macOS and other Node versions have not been qualified; use an appropriately configured WSL environment on Windows if needed.
3. If exact dependency profiles have not been prepared, run:

   node prepare-profiles.mjs ../ammora-dependencies

   Open each prepared `043` and `044` directory and run:

   npm ci --ignore-scripts --no-audit --no-fund

   With a populated npm cache add `--offline`. The qualification commands do not install dependencies or access RPC. Locks and exact package tree hashes are checked against the observed 22-package inventories before and after each actual probe.
4. Execute the complete qualification once from the kit directory:

   node qualify-v10.mjs ../ammora-dependencies/043/node_modules ../ammora-dependencies/044/node_modules ../qualification-v10

   Use a new report directory outside the kit; it will never overwrite a prior result. Existing prepared installations are read only for exact dependency validation and resolution; source copies are made in disposable directories and removed.

**Exit code 1 is the intended, reproduced BLOCK_UPGRADE result.** It is not a successful SDK upgrade. Exit 2 means INCONCLUSIVE. Follow the generated JSON rather than interpreting a nonzero exit as a generic software crash.

5. Verify the complete output independently:

   node verify-v10.mjs ../qualification-v10

   Verification success (exit 0) means the complete report's integrity and scoped conclusions are internally consistent with pinned evidence, not that SDK 0.4.4 is compatible or that anything was rerun by this verification command.

6. Open `qualification-v10/dashboard.html` in a browser (no hosting or network required) or the bundled example `evidence/v10/integrated/dashboard.html`. The dashboard has no JavaScript and uses a restrictive Content Security Policy. The accompanying `release.json` contains the exact scoped decision; `v5/capabilities.csv` provides a spreadsheet-friendly capability matrix.

## New v6–v10 findings

- v6: inspect exact installed SDK package files and export targets; 79 → 78 files, 15 path additions/removals/changes, no dependency declaration changes. SHA hashes identify observed artifacts, not safety.
- v7: inventory all nonempty ABI arrays exported by the root SDK (132 → 131), preserve repeated entries, compare canonical parameter signatures and complete metadata. `ammoraV4TerminalRecoveryAbi` is absent in 0.4.4. `getSegments()` is absent from both exported `ammoraLaunchPoolV4Abi` and `ammoraLaunchPoolV4LifecycleAbi`. This is a package interface difference, not a finding about deployed contracts.
- v8: TypeScript AST import-location scan across 326 exact consumer files, 575 SDK import occurrences; two named runtime imports existed in 0.4.3 but not 0.4.4, and zero named runtime imports absent from baseline. Types, namespaces, dynamic imports and actual method execution are not claimed covered.
- v9: execute 31 fixed pure SDK validator cases (20 TWAP-window inputs, 11 opening-time inputs) under both pinned SDK profiles; observed outcomes match. No signing, transaction planning, network or wallet calls. These cases are narrow checks, not all validation semantics.
- v10: one command runs all prior tests, 23 new tests and actual v6–v9 probes. Each output file is manifested, and full probe bytes must match the pinned reference. Verification rederives the top-level summary and offline HTML, recursively verifies v5 output. The known upgrade remains BLOCK_UPGRADE. Total integrated run: 191 test executions, 189 passed, 2 expected failures in historical negative control. The 31 differential validator cases are distinct from node:test totals.

See `RELEASE-STAGES-6-10.md`; `V5-README.md` retains prior usage instructions. New probe data are in `probe.json`; report `release.json` includes the explicit negative result.

## Checked results

- 436-file exact upstream public consumer fixture, revision `f3867bb41b34515b4b816641e19a657303497345`; exact SDK profiles and artifact provenance in `pins.json`.
- SDK 0.4.3 same-source positive control succeeds. SDK 0.4.4 introduces 8 compiler diagnostics, 2 absent required named runtime exports and 1 absent prototype method; 33 capability members and 6 workflows examined in v3. Two workflows blocked and one further public signature drift flagged.
- 16 historical GIWA Configs / 43 identical offline replay rows, not 43 deployments or launches.
- Issue #10 exact patch reviewed and locally tested, with two intentional original-policy failures and no unexpected failures. Separate local review isolation/provenance digest tested in v4.
- The preserved v5 reference run contains **168 test executions: 166 passed and 2 intentionally failed, zero unexpected failures**, including 80 reference test executions and 88 additional tests across stages 2–5. The 43 replay rows are separate from test counts. The historical 226-pass SDK 0.4.3 upstream test log is retained but excluded from current execution totals.

Detailed evolution and new observations are in `RELEASE-STAGES.md`. Full machine-readable probes, logs and exact reports are in `evidence`. See `V1-README.md` for foundational detail.

## Standalone stage commands

Verify an earlier complete scoped report or compare two independently produced reports:

   node stages/v2/evidence-cli.mjs verify evidence/v1-reference
   node stages/v2/evidence-cli.mjs compare evidence/v1-reference ../qualification-v5/reference

Run the installed API/declaration capability probes only:

   node stages/v3/capability-cli.mjs ../ammora-dependencies/043/node_modules ../ammora-dependencies/044/node_modules ../capability-result

Run issue #10 patch scope/reversal and synthetic controls only:

   node stages/v4/patch-cli.mjs ../ammora-dependencies/043/node_modules ../ammora-dependencies/044/node_modules ../patch-result

Each command has explicit bounds, uses no provided wallet credentials, and refuses false positive evidence. The v3 command returns exit 1 for the blocked reference, v4 returns exit 0 for locally passing patch checks. Unit test suites are separate under `stages/v2`, `v3`, `v4` and `v5`.

## Boundaries

Tested with previously installed exact npm dependency profiles, not a fresh download. No package binaries are included. A separate npm install is prerequisite when profiles are unavailable. npm SRI and installed-file hashes are observed reference identities, not independent proof of trustworthy packages. The Node network guard is defense in depth on known fixtures, not a hostile-code OS sandbox. The v2/v5 report verifiers compare semantic facts against pinned reference data, not digital signatures or trust in an adversary who can replace the whole kit.

The one-source historical capture, block 44825043, came from the SDK confirmation-depth policy; it is not independently authenticated finality. Version 5 replays it offline. Matching unsigned plans/refusals do not demonstrate token issuance or trading success. New capability probes inspect runtime presence and displayed TypeScript declarations without calling SDK methods. The sample caller review wrapper is not part of an upstream deployment.

No external issue, PR, bounty request or public repository was created. Historical `ci-workflow-example.yml` is the old manual template, not a hosted CI run of v5. The upstream examples remain MIT licensed (included `consumer/LICENSE`).

Sources:
- https://github.com/AmmoraLabs/ammora-examples/tree/f3867bb41b34515b4b816641e19a657303497345
- https://github.com/AmmoraLabs/ammora-examples/issues/10
- https://www.npmjs.com/package/@ammora-protocol/sdk
