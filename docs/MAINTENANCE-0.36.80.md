# Orbit 0.36.80 — data durability and installation recovery

Baseline: published v0.36.79, exact Git commit b4d76a06279619fc46f12f7160403a2589048804.

## Changes

- Collection settings use a validated, size-limited JSON schema compatible with
  the previous release. The primary file and a verified mirror are written with
  same-directory staging and file flushes. A damaged primary can be repaired
  from the mirror, with exact damaged bytes preserved in a uniquely named file.
  If both copies are corrupt, present an empty state with a notice and retain
  originals until the user changes settings. Permission errors and directories
  are not treated as corrupt settings. An unsuccessful primary write leaves the
  committed in-memory state unchanged; a failed mirror refresh is visible.
- Cached thumbnails use the bounded stable-file reader; oversized and invalid
  entries are disposable and can regenerate from existing model files.
- Only full Orbit NSIS release metadata is accepted by the update controller.
  Download cancellation must settle before another attempt. The installer is
  verified with its expected SHA-512 and file size immediately before launch;
  any corrupted updater-owned cached executable is rejected and must be
  downloaded again. Do not change the existing authorized update channel.
- The Settings and recovery window offer explicit installation repair and
  previous-version preparation. The current release's repair descriptor is
  retrieved from its exact GitHub tag and matching SHA-256 asset metadata.
  Rollback is restricted to the previous tested version, v0.36.79, with its
  SHA-256 and byte length pinned into this source. Download only from HTTPS
  GitHub release hosts; bound size, stream, hash, flush and stage. A cached
  pinned previous installer permits offline rollback. Confirm before starting
  the installer; save the active project's latest recovery copy before restart.
  Do not automatically enter a downgrade/upgrade cycle or delete user data.
- Targeted build-tool dependency overrides for tar, minimatch and semver
  eliminate all findings in the full npm audit at the time of development.
  Keep the earlier electron-updater-specific semver override. The release
  pipeline now gates on both runtime and build dependency findings.
- Diagnostic events include allowlisted Collection recovery / installer
  recovery state transitions without paths, model names or error text.

## Acceptance tests

Local tests include validated legacy settings, partial/corrupt settings files,
backup repair, unavailable primary and backup, oversized thumbnails, cached
installer tampering, cancellation, pinned rollback, exact-tag repair metadata,
bad redirects, truncated/oversized downloads, offline cached rollback, and
installer spawn/elevation handling.

The Windows candidate gate must verify an installed upgrade from v0.36.79,
differential and full fallback, corrupted downloaded installer rejection and
retry in a separate actual installed smoke test, Collection recovery with
archived corrupted bytes, renderer failure and recovery, then an actual
v0.36.80 → v0.36.79 rollback at the registered install path with unchanged
model bytes, scene settings and Collection pins. The live release is only
promoted after all jobs pass and binary/feed hashes match the tested artifacts.

## Remaining limitations

- Authenticity still relies on the authorized GitHub channel and pinned hashes.
  Authenticode signing must be provisioned separately with protected keys.
  SHA-256/SHA-512 integrity does not substitute for publisher signing.
- Repair requires network access to the exact released tag. Offline rollback
  requires a previously verified cached installer. A prior installer is not
  automatically downloaded solely to populate the recovery cache.
- Process start is confirmed before quitting; the NSIS installer itself handles
  reinstall and relaunch. This is user-confirmed recovery, not unattended
  automatic rollback after all possible failures. A complete power-loss,
  native installer crash, UAC/all-users, and physical hardware test matrix is
  outstanding.
- Application settings and project schemas remain compatible with v0.36.79.
  Arbitrary future-format downgrades must be reviewed before another release;
  recovery snapshots may not contain edits since the last completed checkpoint.
- Paid features remain enabled pending a user-approved license/purchase policy.
  GPU-safe mode, installer-level crash logging and extended Cinema export and
  hardware validation remain separate readiness work.

### Candidate rollback gate follow-up

The second Windows candidate restored the actual model, scene and Collection after an injected renderer crash, but the previous installer failed to relaunch on the custom installation volume. The candidate remained unpublished. Recovery now launches from outside the installation directory and supplies a same-volume temporary directory before the previous installer starts; a failure to establish staging fails closed. The next installed gate must prove actual rollback and data preservation before publication.

The third candidate confirmed that the actual previous installer completed: Windows listed Orbit 0.36.79 at the registered custom installation path, including its app.asar. The test was still reading a cached ASAR index after the in-place replacement. A fresh-index version helper and a regression test now prevent stale header/offset checks from blocking or incorrectly accepting an upgrade or rollback. Relaunch and user-data checks remain mandatory.
