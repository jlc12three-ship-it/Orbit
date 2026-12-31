# Orbit 0.36.77 — maintenance pass 2
31 December 2026 (AEST)

## Baseline and scope

Published v0.36.76, commit `8fcf79fd66e96c4c8981a80169275a747b315364`, tree `c84979c2ecebf35589c7d6191fe5dfe039e9f5b1`. All 255 tracked source files were recovered and verified against the Git tree. Untouched checkout: 404/404 tests passed. This pass targets build reproducibility, build memory, dense-mesh index creation and worker failure cleanup, without changing UI, project format, rig defaults or scene asset fidelity.

## Findings / changes / second scan

| Finding | Implementation | Validation |
|---|---|---|
| The original scene archive contains 81 entries / 357,052,612 expanded bytes; the old build read the compressed archive and decompressed the entire payload into memory, including 47 omitted assets. | Extract a strictly validated manifest stream in a separate module. Allocate one retained payload at a time and skip discarded entries without allocating their buffers. Use 256 KiB read/decompression chunks. Preserve original payload order and bytes; the wood prop pack transformation is unchanged. | Exact output hash across old and new on three independent trials with manifest-shaped synthetic data. Tests cover split chunks, truncation, excess bytes, bad manifest, corrupt gzip CRC, missing input and destination failure. |
| Transitive dependencies were resolved afresh on each build. | Commit generated npm v3 lockfile with 364 package locations including root, integrity hashes and Windows native Sharp entries. Pin Playwright test dependency; replace release workflow's floating npm install with npm ci. | Clean Linux install with scripts disabled resolved 338 packages (platform selection); dependency-lock tests check manifest consistency and artifact integrity. Windows runners use full npm ci. |
| Production npm audit found one underlying moderate semver advisory (reported for two packages: semver and electron-updater). | Pin only the updater's transitive semver to 7.8.6 via scoped override, avoiding a major updater change. Retest and require a clean moderate-or-higher production npm audit in CI. | npm audit --omit=dev: 2 reported entries → 0 after the clean install. Physical ASAR dependency gate tested against both nested and hoisted fixtures; rejects old 7.7.4. Windows packaging and upgrade gates exercise the real shipped version. Does not cover all Electron/OS/build-only security exposure. |
| BVH creation for mesh picking used dynamic coordinate getter lookup and repeated inner-axis loops. | Explicit getter calls and unrolled min/max reductions; retain normalized/interleaved/custom attribute semantics and existing tree structure. | Identical complete picking trees on a 320,000-triangle indexed grid; existing picking/overlap tests and additional transformed interleaved getter test pass. |
| Cancelled parsers could still deliver queued progress or attempt cleanup repeatedly; a throwing progress callback could strand the worker; malformed messages were unhandled. | Settle once, detach handlers, ignore stale events, reject malformed responses, handle progress errors and asynchronous fallback errors. | Four new focused worker tests covering stale progress, repeat cleanup, abort, failed transfer, malformed reply and fallback. |

## Final independent benchmark

Linux x64 / Node v24.24.0. Archive benchmark uses three fresh processes per variant alternating sequence; source bytes are generated to match the real manifest lengths and omission set. The fixture is deliberately highly compressible (1,558,370 compressed bytes); neither benchmark claims real archive download or whole installer speed. RSS is peak resident memory of extraction process, including Node. Mesh benchmark uses one equivalence check before seven interleaved timed trials. Compare medians.

| Measure | Original | Refined | Change |
|---|---:|---:|---:|
| Archive extraction peak RSS | 731.1 MiB | 163.9 MiB | 77.6% less |
| Archive extraction duration | 994.8 ms | 661.6 ms | 1.50x faster |
| Mesh index construction (320,000 triangles) | 160.6 ms | 117.8 ms | 1.36x faster |
| Local automated tests passed | 404 | 415 | +11 |
| Production npm audit vulnerability entries | 2 moderate | 0 | cleared |

Archive retained bytes: 219,757,170, 34 entries, matching SHA-256 `37b695be90b9bad512002e95bcc97ecf8700e7edb4453338726950fa3a8a6ad5`. Mesh tree matched completely. The first untuned stream reduced memory but was slower; 256 KiB chunk tuning improved throughput. Repeated separate runs confirmed the direction, with environment-dependent timings. See raw `MAINTENANCE-0.36.77-benchmarks.json` and run `node scripts/benchmark-build-memory.cjs` and `node scripts/benchmark-mesh-index.cjs /path/to/0.36.76`.

## Rescan and release gates

- 415/415 local tests passed on Node 24.24.0 and Node 22.24.0; zero failures, skips, cancellations. The first remote Node 22 test caught a generic AbortError masking the intended destination failure. The extractor now preserves the originating non-abort error before async iterator cleanup; synchronous and asynchronous write failure assertions both pass. The first CI run was not promoted.
- Generated renderer successfully compiled (3,462,824 bytes).
- Clean locked install and production audit completed. Package and lock root versions/declarations agree. Registry artifact integrity is fixed in lockfile.
- Windows release workflow must pass its nine automated jobs before stable promotion: local/CI tests, packager, historical and current upgrades, five scene groups and publication integrity. ASAR gate confirms actual updater/semver versions. Prior 0.36.76 installer and blockmap pinned by verified hashes.
- No asset-resolution cuts, proprietary UI changes or major Electron upgrade. Full installer size is not expected to drop substantially from streaming; differential transfer is measured separately by Windows CI.

## Further work

- Move more discrete runtime systems out of the monolithic renderer gradually; avoid breaking exact transform anchors. The archive code is now a separate tested module.
- Electron version 35 remains; plan a separate major-runtime/security refresh and actual GPU profiling with hardware tests. A zero production npm audit does not mean all components are vulnerability-free.
- Keep the existing offline scene assets and measure a future independently versioned asset package before changing delivery or visual output.
- Windows publisher signing and Astropatch's separate managed feed still require independent validation. Existing stable release remains the recovery baseline.
