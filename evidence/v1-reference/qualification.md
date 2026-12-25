# Ammora SDK Compatibility Lab 1.0

Qualification: **PASS_REPRODUCED_REFERENCE**
SDK upgrade: **BLOCK_UPGRADE**

Pinned public example compatibility fixture; local static/unsigned replay only. No signing, wallet, live RPC, deployment, independent security audit or production readiness.

- source-and-fixture-integrity: PASS
- exact-installed-package-inventory: PASS
- lab-tests: PASS
- upgrade-controls: PASS
- issue10-regression-controls: PASS
- offline-replay-controls: PASS
- post-run-package-integrity: PASS

Gate: 8 introduced TypeScript diagnostics; 2 missing runtime exports, 1 changed method.

69 positive test executions passed; negative control: 9 passed and 2 intentionally failed; 80 total executions, zero unexpected failures.

43 / 43 exact replay rows; {"BOTH_REJECT":20,"UNSUPPORTED_MODE":3,"DISABLED":4,"UNCHANGED_PASS":16}

Exit 1 is the reproduced, intentionally BLOCKED upgrade; exit 2 is incomplete or invalid evidence. This does not qualify a live launch.
