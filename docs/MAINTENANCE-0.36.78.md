# Orbit 0.36.78 — runtime reliability maintenance

Date: 2026-12-31 (Australia/Brisbane).

## Baseline and scope

The baseline is the published v0.36.77 source commit
`8c152de522a1967287383878a1d69a25e6581d6e` (Git tree
`d66958a609cde62374f7caeb3b98233dae4a1647`). All 265 tracked source files were
restored, and the tree was verified against the release commit before editing.
Version 0.36.77 remains the previous stable release and the immediate upgrade
baseline. No changes to rigging, models, project formats, renderer visuals,
save data, updater provider, or installation identity were required.

Electron 35.7.5 is outside Electron's supported versions. Move the runtime
to the exact registry version Electron 45.8.3, the current stable major.
Electron's published support policy covers the three latest stable majors:
https://www.electronjs.org/docs/latest/tutorial/electron-timelines
and its release schedule: https://releases.electronjs.org/schedule.

Electron 45 removes several previously bundled Node shims from sandboxed
preloads: https://www.electronjs.org/blog/electron-45-0. Orbit's two preload
scripts require only Electron and use Web APIs; no removed shims were found.
The release test now checks the actual launched Electron version in every
scene test group and in the installed candidate after updating, and checks
that the recovery, collection, and asset bridges are present without
exposing require to the renderer.

## Before/after local checks

| Check | 0.36.77 | 0.36.78 candidate |
|---|---:|---:|
| Electron version | 35.7.5 | 45.8.3 (exact pin) |
| Node unit/integration suite (Node 24) | 415/415 | 418/418 |
| npm audit flagged packages, all dependencies | 10 | 8 |
| High-severity flagged packages | 3 | 1 |
| Moderate-severity flagged packages | 7 | 7 |
| Production npm dependency audit | 0 | 0 |

The audit counts are npm registry results at the time of this check; they
count package entries, not distinct real-world exploits or all weaknesses
in a shipped application. The two removed high-severity entries are
`electron` and `extract-zip`. Remaining build dependency findings include
`tar`, `minimatch`, and `semver` and their dependants. No unrelated toolchain
downgrade or major transitive override is included here: such changes require
their own controlled reproduction and packaging tests. The Electron runtime
is shipped even though npm classifies it as a dev dependency.

## Release gates

The Windows workflow verifies the exact previous installer and blockmap by
SHA-256, builds the new installer, verifies the archive and actual runtime,
exercises a real differential and full-fallback upgrade with restart and
recovery, verifies project/model opening and collection/painting workflows,
and runs five separate 3D scene groups. Publication is conditional on all
tests, and the publisher hashes and verifies the exact tested artifacts
before promoting the draft and checking the public release assets.
An upgraded browser runtime changes executable and library bytes: expect a
larger differential than the last maintenance-only release; use actual
measured transfer for comparison, not an estimated savings claim.

The source report records the checks and release requirements at commit
time; live CI and published release metadata are authoritative for the
actual outcome. Real hardware and graphics-driver stability on individual
PCs remain unverified. No new signing certificate is introduced.
