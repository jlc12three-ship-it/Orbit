# Orbit next commercial reliability checkpoint

Scope: improve the safety of saving, rendering, video exporting and support diagnostics without changing the project format, creative controls, existing editions or commercial entitlement rules.

## Findings and changes

- Browser download initiation was previously reported as a completed project or Cinema file save. Desktop Save As now uses a main-process writer scoped to the trusted viewer and the native chooser's destination. It writes sequential bounded 1 MiB chunks, flushes before committing a same-directory rename, rejects malformed or out-of-order writes and checks the destination's revision before replacement. Missing or changed files, directory/device/link destinations and cancellation fail closed. Browser-only operation retains downloads with accurate status. Diagnostics reports reuse the same writer.
- Save/recovery interactions previously had no common operation guard. Native saves and active Cinema encoding block ordinary app exit, install/repair/rollback and graphics restart. A renderer crash or navigation releases its Cinema lease and cancels incomplete staged writes.
- Encoder queue and flush waits had no explicit stall limit, and a recorder could stop early or deliver empty output. The export now checks settings/size bounds, observes cancellation and context loss, enforces queue/flush/recording timeouts, validates output, and runs independent cleanup stages for tracks, view, weather, pose, camera and controls.
- GPU process failures and WebGL context events now have bounded, privacy-preserving diagnostics. Context loss pauses the main rendering loop and aborts Cinema export, while successful restoration resumes rendering. A native Windows graphics-safe restart selects explicit ANGLE software graphics, disables antialiasing and temporarily forces Performance scene quality without overwriting a normal preference. Creation failure offers the separate recovery launcher. No automatic restart loop, no insecure automatic software fallback switch, and no external HTML in safe mode.

## Evidence and limitations

- The added unit cases exercise multi-chunk byte equality, cancellation, incomplete writes, validation, destination change, renderer loss, chooser cancellation, bounded chunks, reports, encoder stalls and cleanup.
- The installed Windows test must exercise actual desktop saves and project round-trips, real Cinema video output with 1080p metadata, cancellation, software graphics/context loss and recovery, existing renderer crash recovery and rollback before release.
- Filesystem power failure and concurrent modification in the narrow interval after the final revision check cannot be proven universally; a hard kill may leave a uniquely named temporary file adjacent to the chosen destination, without replacing existing data. Avoid sweeping users' arbitrary folders.
- Software mode is not a performance promise; qualification on physical GPUs, 4K and longer exports, Windows graphics drivers and actual power loss is outstanding.
- No purchases, price plans, entitlements or production signing credentials are introduced; Authenticode signing, clean machine/hardware verification and payment service design remain required for a paid release.

### Rig and painted assets

Project restoration validates embedded rig shape before replacing the current object, then checks the rig mesh fingerprint in the model loader before geometry commit; the older dense-fingerprint format remains compatible. Rig JSON, animated GLB and painted GLB now use the native staged writer, with an 8 MiB rig limit and 360 MiB mesh output limit. Windows validation includes mismatched-rig preservation, actual rig JSON and painted GLB with vertex colours. Other screenshot/STL export routes remain a separate follow-up.

### Commercial rights clearance

Existing `scripts/rig-clip-runtime.cjs` attaches noncommercial or CC BY-NC-SA attribution for named example rigs (long-neck dinosaur, Stanford armadillo and DragonWars examples). The exact provenance and whether any derived rig reference data is distributable commercially need confirmation before a paid release. Do not erase attribution or assume permission; test models themselves were not found as tracked STL/OBJ/GLB files. Asset and dependency licenses need a full inventory.

### First installed candidate

The Windows 0.36.80 → 0.36.81 upgrade, fallback, scene/Collection tests, native rig JSON, native project file and cancelled chooser, and mismatched-rig preservation passed. The candidate stopped at the paid Paint GLB control because the old Paint layout explicitly hid its section. Restore that purposeful control in the Paint workspace and rerun the complete gate; do not bypass UI reachability or publish the failed candidate. Cinema and graphics-safe-mode installed checks are not yet confirmed.
