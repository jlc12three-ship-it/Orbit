# Orbit 0.36.79 — commercial readiness, phase 1

Baseline: v0.36.78, commit `32bd0321f881df746c5c100d24d8674bab723792`,
verified Git tree `2777173b849ef6e1f83e2cfee808ba4bf612eeba`. Date: 1 Jan 2027
(Australia/Brisbane).

## Findings

The desktop process could lose a viewer renderer without opening a recovery
interface. Update notifications could race an exiting/destroyed renderer.
Console errors were ephemeral. Project recovery already existed in IndexedDB,
but the installed application had no intentional renderer termination test.
For a paid creation tool, these are release risks independent of feature quality.

## Changes

- A main-process, local-only diagnostics module records app/runtime versions,
  clean or interrupted sessions, load failures, renderer exit and hang events,
  GPU/child process exit events, update-state transitions, and file read failures.
  A bounded log (256 KiB current plus two backups, maximum 768 KiB of logs written
  by Orbit) rotates; it never records model names/content, paths, raw exception
  text, credentials, URLs, or command lines. Exports sanitize stored entries again.
  Storage failure does not stop the app from operating; no automatic upload.
- A viewer renderer failure opens the recovery launcher before destroying the
  dead window, preventing accidental application exit. User-triggered reopening
  avoids restart loops and preserves project data. Load failures also go to the
  recovery launcher. GPU/child exits are recorded, not treated as automatic
  restart triggers. A full main-process crash is recorded on the next launch
  as an interrupted session if the preceding log was writable.
- Settings and the recovery launcher expose copy, open log folder and save
  diagnostic report. This is a local report, not a native minidump or telemetry.
- IPC notifications tolerate destroyed/crashed windows. No change to Orbit file
  formats, user settings, paid feature behavior, dependency versions or updater
  provider.
- Recovery writes now explicitly request strict IndexedDB transaction durability. The first Windows candidate passed fallback launcher/reopen and diagnostic copy but did not confirm the restored model label; publishing was blocked. The second candidate checks the committed checkpoint on both sides of the crash and the normal serializer’s model bytes, name and scene fields. It does not assume a visible label alone proves work was restored.
- Test gates: local log retention, privacy, interrupted session, storage failure,
  and malformed logs; actual installed Windows test intentionally crashes the
  viewer, copies the report from the recovery launcher, reopens the viewer,
  restores a distinct saved project checkpoint and copies diagnostics again.
  The previous full differential/fallback installation and scene/rig/paint/
  collection gates remain intact. Only publish the exact tested installer and
  update metadata after successful validation.

## Release limitations

This is a maintenance candidate, not a commercial launch. Native main-process
crash dumps, GPU fallback, persistent installer log collection, automated
rollback, long-duration hardware testing, and code signing are future work.
The last autosave is recoverable; unsaved work after that checkpoint may be lost.
The separate Astropatch channel was not modified. No entitlement, payment,
licensing, or user tracking was added.

See RELEASE-READINESS.md for the release decision gates.
