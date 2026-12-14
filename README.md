# Orbit
3D Viewer, Auto-Rigging and Animation Studio

## Desktop development

Run `npm install` and `npm start` to build and launch the viewer. Run
`npm run dist` on Windows to package the desktop app and the NSIS installer.

The viewer markup and JavaScript live in `renderer/viewer.html` and
`renderer/viewer-runtime.js`. The build applies the checked-in feature transforms,
then packages the generated viewer and its assets. On the first build,
Orbit downloads the scene art bundle identified by `renderer/scene-assets.json`,
verifies its SHA-256 checksum, and caches it under `renderer/.cache`.

## Windows updates

The installed app checks GitHub Releases when it opens. Open **File → Desktop
options** to see the result, download a newer version, and restart to install it.
Orbit waits for the restart command so you can save your work first. The
extracted ZIP and development builds do not use the installer updater.

Before distributing the first setup executable, publish two consecutive stable
NSIS releases through the Windows workflow. On a Windows test machine, install
the older version, open Desktop options, download the newer version, and choose
**Restart and install**. Confirm that Orbit relaunches, reports the new version
as up to date, and can still open an STL. Each release must include the installer,
its blockmap, and the matching `latest.yml`.
