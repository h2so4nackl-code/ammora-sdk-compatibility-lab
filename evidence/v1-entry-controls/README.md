Actual CLI refusal controls (separate from 80 test executions):
- Wrong-profile: the SDK 0.4.3 installed directory was intentionally supplied as the candidate SDK 0.4.4. Qualification refused the installed package name/version mismatch before gate module imports, wrote an INCONCLUSIVE report and exited 2.
- Existing report directory: runner refused reuse (exit 2); existing reference manifest unchanged. 
- prepare-profiles.mjs was exercised on a new temporary directory and the copied manifests and npm locks matched the corresponding pinned source bytes.
