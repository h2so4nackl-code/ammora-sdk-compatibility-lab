# Ammora SDK Compatibility Lab 1.0.0

A reproducible, offline **developer diagnostic** for the public integration examples. Version 1.0 qualifies the scoped reference test harness, **not SDK 0.4.4**, a production launch, token trading, reward eligibility, or mainnet. No wallet access, signature, transaction, deployment or newly captured RPC data.

## What is new
- Complete 436-file MIT-licensed consumer fixture from upstream revision `f3867bb41b34515b4b816641e19a657303497345`; no clone or external source checkout needed. Source inventory covers every regular file, including the test fixtures and configuration. Symlinks and special files are refused.
- Both exact npm profiles, locks and installed package tree fingerprints. Every file's relative path, size and SHA-256 contributes to the per-package digest (22 installed packages per Linux x64 profile). Unlocked or missing packages, wrong versions, changed bytes, incompatible host and mismatched source or fixture identities fail closed. npm-generated `.bin` and `.package-lock.json` are excluded; the runner uses direct Node entry points. Package-lock SRI and observed installed-byte digests are different forms of evidence; these digests are **not** an independent supply-chain attestation.
- One-command reproduction: clean source copies, exact artifact validation before imports and after tests, a scrubbed child-process environment, guarded Node network APIs, compile/runtime control, issue #10 positive and intentional negative controls, and captured-state exact replay. The guard blocks common Node socket/DNS/HTTP/Fetch APIs; it is defense in depth on trusted fixtures, not a sandbox for malicious native code.
- Complete machine-readable qualification JSON, concise Markdown, full stage logs, and nested SHA-256 manifest. No green upgrade status if the expected regression is reproduced. Reports never overwrite existing directories.
- Offline profile preparation helper and release integrity verification. The supplied ZIP contains source, fixtures, hashes and evidence, not dependency binaries or credentials.

## Reproduced on Linux x64, Node 24.24.0

| Check | Result |
|---|---|
| Upstream source tree | 436 files, SHA-256 manifest `81f92c19baaab86c453ac60dd5d93e83cace73317d58edcb927216b7a613e616` |
| Installed 0.4.3 | 22 packages; digest `5184d441e99e4af0eb75fd51b6574c2ac75e87680424db040bc668ed027bdfc3` |
| Installed 0.4.4 | 22 packages; digest `d00646afc6f3db9f5d656d60d1d8eec1295a958a9a7fbe074df19c550419501e` |
| Lab tests | 47 passed (38 JavaScript, 9 TypeScript); 13 new checks over v0.2.0 |
| Proposed issue #10 patch | 11 focused tests passed on each SDK, 22 executions |
| Original policy negative control | 9 passed, 2 **intentionally failed**, matching both known issue #10 branches and expected rejection |
| Total new execution count | 80; 78 passed, 2 expected failures, 0 unexpected failures |
| Exact control 0.4.3 → 0.4.3 | PASS_CHECKED_SCOPE |
| Exact upgrade 0.4.3 → 0.4.4 | BLOCK_UPGRADE; 8 introduced TypeScript errors; 2 absent named exports; 1 absent prototype method |
| Offline Config matrix | 16 historical Configs, 43/43 rows identical across SDKs: 16 unchanged accepted unsigned plans, 20 both rejected, 4 disabled, 3 unsupported modes |

Qualification result **PASS_REPRODUCED_REFERENCE / BLOCK_UPGRADE**. See `evidence/v1-reference/qualification.md`, JSON, individual logs, and manifest. The prior 226 full upstream tests on SDK 0.4.3 are retained **historical** evidence in `evidence/all-tests.log`, not counted among the 80 current executions.

## Reproduce

1. Extract the complete ZIP into a new directory. Verify integrity from the project directory:

   node verify-release.mjs

2. Use Node **24.24.0**, Git, npm and Linux x64 (Windows users: WSL with the exact Node version). Version 1.0 is not qualified for native Windows/macOS or other Node versions. The runner deliberately refuses a different host rather than attributing platform differences to the SDK.
3. If you already have the exact locked npm installs for SDK 0.4.3 and 0.4.4, skip preparation. Otherwise prepare two independent profiles outside this kit:

   node prepare-profiles.mjs ../ammora-dependencies

   Open each prepared directory (`043` and `044`) separately and install using:

   npm ci --ignore-scripts --no-audit --no-fund

   For already cached packages add `--offline`. Initial acquiring of npm packages when not cached is a separate network operation; the offline qualification itself never installs dependencies. Inspect dependencies before running them, since a lock and reference digest do not guarantee package safety.
4. Back in the kit directory, qualify the exact prepared local installs in a new report directory outside the kit:

   node qualify.mjs ../ammora-dependencies/043/node_modules ../ammora-dependencies/044/node_modules ../qualification-result

   Absolute paths or paths quoted for spaces are supported. Output directory must not already exist. The supplied dependency directories are read only for artifact checks and module resolution; two new source copies are built in an isolated temporary directory and removed afterward. Symlinks inside package trees are refused.
5. The expected **exit code 1** is intentional: the tested 0.4.4 upgrade remains blocked. Read `qualification-result/qualification.json` or `qualification.md`. Exit code 2 means INCONCLUSIVE (missing/mismatched inputs, failing controls or incomplete execution). An existing output directory is refused without modification.

The v1 reference was executed with the existing npm installations corresponding to the exact lock profiles, not a new internet acquisition. No raw bearer tokens, API keys, wallet keys, private state or externally supplied repository code were involved. The report's profile hashes describe those observed package bytes; archive checksum verification detects corruption or unexpected file changes, not malicious re-signing or authenticity.

## Issue #10 / historical testnet limitations

The patch is a **local proposal**, not an upstream merge or accepted bounty. It applies reviewed recipients to a distinct template copy before validation, leaves the original unchanged, and preserves capacity and final SDK validation. Test cases verify the legitimate previous failure, unchanged accepted parameters and rejection of zero selected recipients. No transactions were broadcast.

The bundled GIWA Sepolia historical capture uses block **44825043**, hash `0x694ecd5451b7ff8245c5e5f49211052324063797da0f22e6e333bcf51c68bbc8`. The earlier capture came from one public RPC with the SDK's confirmation-depth policy; it is not independently authenticated finality. Version 1.0 only replays it offline. Matching disabled/rejected/unsupported rows are not successful Config creations. The narrow replay does not override the 0.4.4 release-gate failure.

The preserved `UPSTREAM-REPORT-0.4.4.md` is a draft; no upstream issue/PR was published. `V0.1-EVIDENCE.md` and `ci-workflow-example.yml` are historical 0.x documentation and template respectively; no hosted CI is represented as executed. This package is independent from Ammora and supplies no promise of commercial reward.

Sources:
- https://github.com/AmmoraLabs/ammora-examples/tree/f3867bb41b34515b4b816641e19a657303497345
- https://github.com/AmmoraLabs/ammora-examples/issues/10
- https://www.npmjs.com/package/@ammora-protocol/sdk

The included upstream consumer is distributed under its MIT license; see `consumer/LICENSE` and `LICENSE-UPSTREAM`.
