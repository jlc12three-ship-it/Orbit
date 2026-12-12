# Orbit
3D Viewer, Auto-Rigging and Animation Studio

## Desktop development

Copy the complete standalone Orbit HTML build (currently Orbit 0.35.1) to
`renderer/index.html`. That file contains Three.js and the scene assets. It is
a local build input because it exceeds GitHub's per-file size limit.

Run `npm install` and `npm start` to start Orbit. Use **File → Desktop options**
for updates and to open another Orbit HTML build. Run `npm run dist` on Windows
to build an NSIS installer with the viewer included.

For GitHub Actions, configure the `orbit-build` environment with an
`ORBIT_RENDERER_URL` secret pointing to the standalone HTML and an
`ORBIT_RENDERER_SHA256` variable containing its SHA-256 checksum. The workflow
verifies the renderer before building and publishing the installer.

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
