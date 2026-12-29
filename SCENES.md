# Orbit scenes

Open Settings → Scene quality. Choose a scene in the viewer and rotate the model with the usual camera controls. The quality preference is local to this computer.

| Mode | Recommended use | Rendering choices |
| --- | --- | --- |
| Performance | Orbiting a dense set, integrated graphics | Earlier distance simplification, up to 1,024² ground photos, 2,048² directional shadows, no enhanced lighting pass |
| Standard | Everyday viewing, default for new installations | Moderate distance simplification, up to 2,048² ground photos, 4,096² shadows, atmosphere at 20% |
| Cinematic | Close inspection and stills | Full scenery geometry, native ground photos, 4,096² shadows, edge smoothing, soft bloom and more lighting samples |

Imported model geometry stays at its normal detail in all three modes. The adjustments to distant geometry apply to eligible scene props only. Shadow maps are reused while the camera moves and the casters and lighting are unchanged. Changing geometry, moving a light or switching sets may require a new shadow map. Animated casters can cost more than a static model.

## Controls

- Atmospheric light is fixed at 20%. Screen-space contact shading has been removed. Directional shadows remain.
- Studio and Inspector bypass the enhanced finishing pass. Performance uses the base scenery without the additional detail meshes.
- When available, Cinematic uses a half-float working buffer for highlights. It falls back to an 8-bit buffer without float colour attachment support or above 16,777,216 pixels. Output is still tone-mapped for the display.

## What to try

1. Compare Meadow from a low angle, then rotate until the clouds appear above the trees.
2. Open Forest or Fairy, then rotate the camera. Dappled light stays aligned to the world as the camera moves.
3. Switch to Cinematic on Road. Look where the grass meets the path. The extra material may take a moment to appear.
4. Try a view across the tables in Tavern. Foreground props that fall between the camera and the miniature can be hidden while framing it.

The photographic maps are drawn from Orbit's bundled library. Standard and Cinematic add a second material in all 18 environments with visible ground. The packaging step removes unused images from the installed copy and retains the original source assets.

## Validation

Run `node --test` and `node scripts/prepare-renderer.cjs` from the complete source checkout. The resulting runtime is `renderer/generated/viewer-runtime.js`. The separate comparison kit includes scene camera parameters, benchmark code and frame records. Use a hardware GPU for real-time performance measurements on a target computer.

## Elderwood · 0.36.68

All 21 outdoor and interior environments have a deterministic detail pass. Studio, Studio Dark and Studio Print retain their inspection backgrounds. Standard and Cinematic use full assets. Performance bypasses added geometry. Asset density controls quantity.

The build fetches 12 CC0 materials with three pinned JPEGs each. See scripts/elderwood/credits.json for attribution and tiles.json for URLs and SHA-256 values. The installed viewer uses packaged files offline. A material with an incorrect digest fails the build.

## Natural effects · 0.36.69

In the viewer, open the scene controls and expand Effects. To compare, keep the same camera and use the mute button next to each effect.

| Scene | Try this | What to watch |
| --- | --- | --- |
| Reef | Toggle Water caustics and rotate the camera | Light moves across the seabed and follows the contours of nearby rocks. It fades on steep faces, in the distance and around the model. |
| Kelp | Raise Bubbles, then lower it | Small bubbles rise in loose trails. Larger bubbles wobble and flatten as they rise. |
| Ice | Move Snow slowly up to 2.6 | Fine flakes fall at different speeds and respond to the wind. The closest flakes fade out before crossing the camera. |
| Forest, Swamp or Fairy | Mute Particles | Suspended dust disappears. The independent layer of pulsing glows has been removed. In Lava and Burnt, fire sparks follow Embers. |

Water caustics use the existing depth buffer and run at every scene quality level. Performance uses four waves, Standard uses six and Cinematic adds finer distortion. The projection is an approximation. It cannot see surfaces behind the visible geometry. Studio, sky-only presets and Inspector skip this effect.

### Renderer and validation notes

The four weather fields use a fixed seed and one indexed mesh per active field. The shader animates the vertices. Opacity, tint, wind, camera distance and atmospheric visibility affect the result. The Performance profile still submits about 55% of the normal quad count. Muted fields draw no quads. The Cinema encoders sample the same weather at each frame time and restore the preview clock when export stops.

Run `node --test`, then `node scripts/prepare-renderer.cjs`. The renderer build keeps the source archive intact and omits the unused 2,806,343-byte caustic atlas from the installed viewer. For a manual check, switch between Reef, Ice, Kelp and Abyss, change each quality setting, mute and unmute the weather controls, then return to Studio. Check a short Cinema export for continuous motion.

## Desktop delivery

Always deliver completed Orbit updates through the existing stable in-app Windows updater after validation. The installed application checks on opening, and the user chooses when to download and restart. Portable builds and manual ZIP downloads are optional previews, not the normal delivery path. Keep unvalidated builds off the feed. Start the next update from the latest published tag so cumulative work remains intact. Advance the app version, validation branch, installer and release guard together. Test the upgrade from the current stable version, verify the candidate checksums, and publish the tested installer with its matching blockmap and latest.yml. Check the latest pointer and tag commit before reporting delivery. Leave download and restart under the user's control.

## Scene review

Use Review scenes below Reset environment. The checklist starts on the current scene. Selecting a different checklist leaves the viewport alone. Check items to approve them and record changes, additions and removals separately. Export all reviews saves a Markdown snapshot of all 24 checklists. Reviews live on this device independently of projects.

Reset effects restores the active preset including moving fog, distance fog and effect toggles. Weather maps use 512 px textures. Rain tops out at 1.4 and heat at 0.7.


## Scene polish · 0.36.71

All 21 environments have revised scenery. Studio, Studio Dark and Studio Print retain their inspection backgrounds. Asset density still controls the scatter and enhanced layers. Changing quality preserves the scene seed.

- Orbit the empty Forest and Reef previews, then load a miniature and check the same camera angles. Close rocks and props clear the camera and the route to the subject. The clearing keeps its paving, side planting and arch.
- Look for the fruit stall in Town, jug and tapped cask in Tavern, and the wayfinding post on Road. Check that the roofs have continuous gables. In Cave and Ice, the crystal groups leave room for the model.
- Compare the floating islands against the sky. Loose stones should appear only in scenes with terrain.
- Forest gives the preview a frame to appear before preparing the terrain. Camera input postpones work until idle.
- The renderer retains up to 44 MiB of packed prop source by encoded length and six decoded 1k material images. The active scene owns its GPU resources. The photo upload limit applies to square primary ground maps. Panorama resolution and imported model detail remain independent of this setting.

For verification run `npm test` and `node scripts/prepare-renderer.cjs`. Revisit the same scenes, try rapidly switching sets, change quality with an existing set selected and check a saved project. Verify that no rejected texture reads persist, scene review notes remain available and all preset controls still respond.


## Forest startup · 0.36.72

The viewer and scene workspaces first show trunks, ferns and ground cover. The high-detail trees, roots, rocks and shrubs are queued with their seeded variation and transformed onto the current terrain. Scene changes cancel pending work. Between props, a six-millisecond budget yields the event loop for camera gestures. A single file read or decode can exceed the budget. Initial scheduling and the transition to full quality adapt to the first frame. The finished scene uses the normal quality profile and the original camera position.

## Scene texture memory · 0.36.73

Primary ground maps use at most two simultaneous bitmap decodes. Orbit releases temporary bitmaps after drawing them to the target size, frees the canvas when leaving a scene and skips queued work for replaced maps. Snow reuses the existing material tiles. The visible sky retains its 4096 × 2048 panorama. The separate image for lighting and reflections uses widths of 512, 1024 and 2048 pixels for Performance, Standard and Cinematic respectively. Texture timeouts count up to one second per timer tick so a slow graphics frame can finish without discarding pending texture callbacks. File reads have 12 seconds of responsive time. Image decodes share browser workers with the rest of the scene and have 45 seconds. Both have a 60-second wall-clock cap, checked when the renderer next services timers. These limits never delay a successful operation.

The Windows checks open all 24 presets in four groups and check texture readiness before capturing a frame. A fifth group switches quality and rapidly changes presets. Each group runs in a disposable checkout because the diagnostic script instruments the generated viewer.

## Scene review · 0.36.74

- Clearer space around the model in the woodland, marsh and meadow scenes. There are six bare trees in Dead Forest and fewer overlapping clusters, thorns and branches.
- The tavern tables and cups fit the stools. Smaller reef and cavern clusters, a windmill on Floating Isles, hand-built kelp and more subdued ground reflections give each setting a clearer silhouette. The centre of Lava Canyon has a darker crust.
- Low scene density skips hidden geometry and its material work. A density change inside one visibility band keeps the existing extra scenery. Sky scenes skip the hidden terrain mesh and dome.
- Primary ground photos are installed in three sizes. The 1K and 2K copies are generated at build time. The nine full-size material sets and two panoramas are byte-preserved. The 1K snow set is unchanged. A damaged working copy falls back to the original.
- Ground photos, sky images and surface tiles load from local files. The desktop bridge still serves the other scene assets. At most two primary images can be in flight together, even while switching scenes. Detail tiles may load alongside them. A new scene discards obsolete results.
- The optional human guide is constructed once on first use and the model loader can reuse floating-point arrays transferred by its worker.

For a clean build use Node 22.12 or newer with npm install, then npm test and node scripts/prepare-renderer.cjs. The first build requires access to the pinned image sources. The generated photos and material tiles are bundled for offline viewing. The scene-release-21 workflow checks the actual Windows upgrade, verifies all scene groups, seals the tested installer, and publishes its matching blockmap and updater feed only after the checks pass.
