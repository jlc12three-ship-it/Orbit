# Orbit commercial release gates

This is a staged readiness checklist, not a declaration of production readiness.
Preserve all existing projects, local/offline work and free viewer functionality.
Do not enable paid restrictions without an approved licensing and pricing policy.

| Gate | Evidence / acceptance requirement |
| --- | --- |
| Runtime and supply chain | Supported pinned Electron; deterministic build; production audit; separately resolve remaining build-only package advisories; verify packaged runtime and publish artifacts by hash. |
| Windows distribution | Authenticode signing with protected credentials; clean standard-user install, custom install path, update, stale/failed range fallback, offline startup, repair, rollback, uninstall/reinstall with documented data handling. No visible command prompts or manual dependencies. |
| User work durability | Atomic project writes; autosave and previous checkpoint; interrupted writes and power-loss simulations; malformed project input; repeat crash/reopen tests; project format compatibility; no silent work loss. |
| Support | Rotating privacy-preserving diagnostics, crash and installer/update failure reports, explicit recovery actions, support export; do not send logs without user choice. |
| Capabilities | Free viewer and paid Cinema/Paint/Rigging/Collection/Scenes tested as independently usable workflows with safe fallback and no artificial restrictions on opening owned project files. |
| Cinema acceptance | Frame-accurate timeline, export cancel/retry, valid output, low storage, interrupted video/graphics device, real GPU at supported resolutions, deterministic output where applicable. |
| Painting acceptance | Undo/redo, paint serialization and restoration, dense mesh latency/memory, brush cancellation and reopen, corrupted and oversized input. |
| Rigging acceptance | Rig binding and animation playback, skeleton consistency, stale/malformed rig validation, import/export round-trip, long-running scene and rig changes. |
| Collection acceptance | Offline folders and unavailable drives, symlink/path restrictions, large collections, cancellation, thumbnail revision integrity, missing or changed models, preserve user-owned content. |
| Scene acceptance | All supported scenes and quality tiers, cold/warm load, graphics fallback, GPU memory/driver stability, missing assets, offline assets, asset manifest integrity. |
| Paid entitlement design | Decide account model, lifetime vs subscription, bundle/tier scope, offline grace and refunds; use a server as authority for purchase verification and signed entitlements. Treat local cache as a convenience; no private keys/payment secrets in app. No checkout or provider until chosen. |
| Entitlement validation | Confirm valid, expired, revoked, tampered, offline, clock-change, reinstall, multiple-device, purchase/refund and server unavailability behavior; ensure users can access and export their existing work in agreed modes. |
| Governance | Privacy policy, purchase/license terms, refund/support policy, dependency and asset licenses, accessibility, minimum supported OS/GPU, release notes, recovery documentation, support process. |
| Release approval | Tested candidate, source and binary hashes, previous stable release, clean-machine and physical hardware check, regression evidence for each paid workflow. Promote only after all unresolved release blockers are closed or explicitly accepted. |

Current phase: 0.36.80 passed all nine release jobs, including real Windows upgrade, recovery and rollback; its tested installer, blockmap and feed hashes matched the live release. Candidate 0.36.81 adds native staged project, rig, GLB, video and diagnostic saves, graphics safe mode, context-loss and encoder recovery, and rig-project prevalidation. Its release remains gated on the full installed Windows candidate suite. No paid functionality is locked in this pass. Authenticode signing, complete-process recovery, commercial licensing, asset rights confirmation and physical hardware soak validation remain paid-release blockers.
