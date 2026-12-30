# Orbit 0.36.76 — maintenance and performance review
31 December 2026 (AEST)

## Scope and baseline

The goal is to refine the existing application, not introduce features or alter the approved interface. The published 0.36.75 release is the baseline (commit `39e83db5e7f794665dfe71d8346405d3d133bf70`, Git tree `82581999655bc6b4b5c4f727b5f01db6b9a2cded`). All 249 tracked files were recovered and locally verified against the Git tree. The baseline is preserved in its original release and an untouched local worktree. Inventory: 215 JS/CJS files, 78 files under test/, 32 prepare scripts. The audited areas include desktop entry points, update packaging, model/collection storage, project recovery, mesh overlap/picking, rig-weight hot paths, scene resource streaming and renderer generation. The 3.57 MB bundled/minified renderer includes third-party code; this is a targeted engineering and regression audit, not a claim that every vendor/minified line was manually reviewed.

Current stable release assets were confirmed through GitHub release metadata: installer 367,357,286 bytes and matching blockmap and latest.yml. The preceding release remains untouched.

## Findings, implementation and second scan

| Finding (before) | Change | After / evidence |
|---|---|---|
| Overlap measured every face by a redundant left-first bounding-volume traversal. | Reuse the existing nearest-face traversal with near-first ordering and return the minimum squared distance. | Exact matching Float32 distance bytes on the benchmark; translated and degenerate face tests; empty traversal and partitioned geometry tests. |
| Legacy creature weighting allocated two temporary arrays per vertex for tail/body minimum distances. | Replace mapping/spread with two allocation-free reductions. | Exact matching joint-owner and Float32 weight bytes on a 200,000-vertex synthetic creature. At least 400,000 temporary arrays avoided for that workload; not a measured heap total. |
| Directory metadata was read serially for each displayed model and search match. | Bounded batches of 16, retaining result order and cancellation. | Same model metadata/order/size, ignoring freshly generated opaque access IDs. Existing link and nested folder protection retained. |
| Native model open read unbounded contents after checking an earlier file size; collection loading treated legal partial reads as corruption. | Shared stable read helper validates type/size, reads exactly that size including partial reads, checks file revision and closes in finally. | Tests for partial reads, oversized files, directories, truncation and changed file identity metadata. Limits unchanged: 150 MiB mesh, 360 MiB project. |
| A second project open returned silently while another was in flight, and an older project decode could overwrite a newer user selection. | Explicit busy rejection; revision guard before and after mesh loading; reject incomplete payload before creating a File. | Duplicate, stale-selection and truncated project tests. Persisted project format stays at version 1. |
| A blocked IndexedDB open could hang recovery; synchronous transaction setup failure could leave a transaction running. | Reject blocked open, close a late connection, abort failed transaction. | Regression tests for blocked and late storage and failure/close behaviour. |
| Failed GPU texture creation kept a decoded canvas allocated. | Release the owned canvas on creation failure, then rethrow for retry. | Failed texture creation and successful retry test with a 4096 x 4096 mock canvas. No claim about actual VRAM without GPU testing. |
| Collection settings could retain a temporary file after a failed write; thumbnail index scan could fail if a cache entry vanished. | Unique temporary settings write with cleanup, bounded thumbnail indexing and benign ENOENT handling. | Existing persisted pins, thumbnails and changed/deleted-model tests still pass. |
| Desktop distribution explicitly enumerates packaged files. | Include the shared reader and check its presence in the candidate ASAR. | Packaging gate will reject a missing reader; no production package is claimed until Windows CI completes. |

### Local regression and validation

- Baseline: 391/391 tests passed on Node v24.24.0/Linux x64.
- First implementation scan: 390/391 passed; the scene IPC test harness did not resolve the new shared file-read module. Corrected the harness (not the production behavior).
- Second scan: 401/401 passed after the new failure-path and collection tests.
- Final scan: 404/404 passed, zero failures, skips or cancellations. 13 additional cases overall.
- All 215 original plus four new JS/CJS paths checked with `node --check`; generated renderer parsed successfully with `vm.Script`. Prepared JavaScript 3,461,227 bytes and prepared HTML 183,813 bytes. `git diff --check` clean.
- Windows installer, Electron interaction, GPU/VRAM, scene render checks and actual upgrade must be verified by the existing release workflow. Linux source tests and synthetic benchmarks do not establish Windows compatibility or application-wide FPS.

## Performance benchmark

Run in the same Linux execution environment, Node v24.24.0 x64. An untouched 0.36.75 worktree and the candidate use identical synthetic input; one warm-up followed by seven timed runs per variant, alternating the order. Median wall-clock latency reported. Hash outputs are asserted equal; model metadata excludes opaque generated IDs. These are component-level tests, not complete user journeys or GPU measurements. The first measurement took place while the test suite was also running initially, so timings are workload/environment-specific.

| Workload | 0.36.75 | 0.36.76 | Speedup | Output |
|---|---:|---:|---:|---|
| Overlap, 11,250 triangles per mesh | 1,539.74 ms | 66.73 ms | 23.08x | Byte-identical |
| Creature weights, 200,000 vertices, 26 joints | 649.04 ms | 361.92 ms | 1.79x | Byte-identical |
| Collection listing, 2,500 files | 498.22 ms | 65.10 ms | 7.65x | Matching metadata |
| Collection search, 2,500 matches | 288.70 ms | 87.39 ms | 3.30x | Matching metadata |

Independent rescan (after the test suite finished):

| Workload | 0.36.75 | 0.36.76 | Speedup |
|---|---:|---:|---:|
| Overlap | 797.20 ms | 30.94 ms | 25.77x |
| Creature weights | 391.18 ms | 217.16 ms | 1.80x |
| Collection listing | 134.99 ms | 48.73 ms | 2.77x |
| Collection search | 226.95 ms | 54.39 ms | 4.17x |

All four comparisons again produced matching output hashes. Directory performance varies substantially with scheduling/filesystem caching. The repeat confirms the direction of the improvement, not one guaranteed speedup on every machine.

See `MAINTENANCE-0.36.76-benchmarks.json` for all raw samples, hashes and the independent rescan. Repeat from the candidate checkout: `node scripts/benchmark-maintenance.cjs /path/to/untouched/0.36.75`. Baseline and candidate must have the same fixture and hardware.

## Prioritised remaining improvements

These are deliberate follow-ups rather than speculative rewrites in this maintenance release:
1. **Reproducible dependencies and build source.** No package lock exists; ranged runtime dependencies and npm install can drift. Generate and validate a lockfile on supported CI before switching to npm ci; migrate the older default branch only after reconciling its different tree.
2. **Renderer modularity.** The original runtime is a large embedded bundle with dozens of positional build transforms. Introduce explicit, tested module boundaries gradually; wholesale reformatting/rewrite risks breaking generated injection anchors, rigging, or scenes.
3. **Desktop distribution size.** The previous installer is ~367 MB. Assess asset splitting and incremental patch efficiency using measured installed and download sizes, not a speculative removal of required content.
4. **Shared launcher/update reliability.** Existing direct launcher is a fallback and in-viewer updater requires explicit downloading/install interaction. Astropatch-managed startup and recovery need independent verification. Persistent diagnostics, repair/rollback, automatic startup update and publisher signing remain infrastructure work rather than hidden changes to this release.
5. **Real hardware profiling.** Compare large actual models, scene switching, frame times, GPU memory and sustained interaction on the supported Windows machine. Synthetic results alone do not establish real-world performance.

## Release gate

Version incremented to 0.36.76; baseline installer and blockmap hashes pinned to the actual published 0.36.75 assets. The existing CI runs Node tests, historical upgrade, new Windows installer/upgrade and five scene groups before it can seal the tested installer and publish a verified stable feed. The production release status is tracked by GitHub Actions; this file records validated local source and the intended gated release, not an assertion that remote CI succeeded.
