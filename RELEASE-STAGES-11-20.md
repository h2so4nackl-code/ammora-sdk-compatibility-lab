# Milestones 11–20

All ten modules are implemented in the delivered private release, with three dedicated tests per milestone. The v10 exact evidence and entry points remain available.

11. Installed dependency graph: record exact node versions and required/optional/peer edge targets; missing required dependency fails, unavailable optional is explicit. Both SDK profiles are checked against pins pre/post. Dependency edges, not independent semver resolution or a security audit.
12. Notice inventory: compare declared package license fields and exact file identities of top-level notices. Missing declarations explicit, symbolic links refused. Not legal licensing advice or proof of licensing compliance.
13. Complete provider runtime namespace comparison: classify every exported name and runtime JS type across four package export subpaths; preserve missing and changed types.
14. ABI wire identity: derive Keccak hashes on canonical signatures, preserve duplicates, full event topics and 4-byte function/error selectors. The underlying pinned ABI witness is verified by the v10 gate. Not deployed ABI or bytecode authentication.
15. Diagnostic attribution grouping: correlate eight exact pinned diagnostics with three runtime-witness symbols using bounded word matches; ambiguous/unmatched diagnostics retained.
16. Source reference navigation: parse original TypeScript AST identifiers and string literals; include exact file/line/column; excludes comments and partial names. Not a complete call graph or dynamic execution proof.
17. Compiler declaration surface: compare actual compiler module symbol tables and alias-resolved value versus type/namespace classification at four export entry points; no implication that all declared values load correctly.
18. Offline codec roundtrips: selected ordinary view/pure getters, zero/address-only arguments, using pinned viem and known SDK ABI evidence. No execution of calls, signing or wallet. Selected cases only; no arbitrary transaction construction.
19. Export review matrix: evidence status and counts, untested scopes explicit, deterministic CSV without formula-shaped fields.
20. Integrated qualification and exact verification: reruns v10 qualification plus all new measurements/tests, verifies nested manifests, compares fresh probe against pinned reference and recomputes JSON/HTML/CSV. Expected BLOCK_UPGRADE remains. SHA checks demonstrate local integrity, not external authenticity.

No separate intermediate tags or publication. All network and signing activity prohibited for qualification.
