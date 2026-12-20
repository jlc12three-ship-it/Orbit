# Orbit scenes

Open Settings → Scene quality. Choose a scene in the viewer and rotate the model with the usual camera controls. The quality preference is local to this computer. The new Atmospheric light and Contact shading values travel with the project.

| Mode | Recommended use | Rendering choices |
| --- | --- | --- |
| Performance | Orbiting a dense set, integrated graphics | Earlier distance simplification, 2,048² directional shadows, no enhanced lighting pass |
| Standard | Everyday viewing, default for new installations | Moderate distance simplification, 4,096² shadows, depth-based contact shading and atmosphere |
| Cinematic | Close inspection and stills | Full scenery geometry, 4,096² shadows, edge smoothing, soft bloom, more lighting samples and a second ground material on ten sets |

Imported model geometry stays at its normal detail in all three modes. The adjustments to distant geometry apply to eligible scene props only. Shadow maps are reused while the camera moves and the casters and lighting are unchanged. Changing geometry, moving a light or switching sets may require a new shadow map. Animated casters can cost more than a static model.

## Controls

- **Atmospheric light** starts at 85%. In the forests and underwater sets it controls patterned light and shafts. In warmer scenes it affects distant light. Its effect varies by scene and key light.
- **Contact shading** starts at 80%. Reduce it to lighten creases and the shadow around a miniature's base.
- Both are available in Standard and Cinematic scenes. Studio and Inspector bypass the enhanced finishing pass. Performance hides these two sliders and remembers their values.
- When available, Cinematic uses a half-float working buffer for highlights. It falls back to an 8-bit buffer without float colour attachment support or above 16,777,216 pixels. Output is still tone-mapped for the display.

## What to try

1. Compare Meadow from a low angle, then rotate until the clouds appear above the trees.
2. Open Forest or Fairy, then lower Atmospheric light all the way and bring it back up. Dappled light stays aligned to the world as the camera moves.
3. Switch to Cinematic on Road. Look where the grass meets the path. The extra material may take a moment to appear.
4. Try a view across the tables in Tavern. Foreground props that fall between the camera and the miniature can be hidden while framing it.

The photographic maps are drawn from Orbit's bundled library. The second ground layers cover Forest, Dead, Fairy, Meadow, Road, Ruins, Swamp, Burnt, Kelp and Reef. The packaging step removes unused images from the installed copy and retains the original source assets.

## Validation

Run `node --test` and `node scripts/prepare-renderer.cjs` from the complete source checkout. The resulting runtime is `renderer/generated/viewer-runtime.js`. The separate comparison kit includes scene camera parameters, benchmark code and frame records. Use a hardware GPU for real-time performance measurements on a target computer.

## Elderwood · 0.36.68

All 21 outdoor and interior environments have a deterministic detail pass. Studio, Studio Dark and Studio Print retain their inspection backgrounds. Asset detail selects Classic, Balanced or Full in the project. Performance bypasses the added geometry. The Cinematic forest has a separate warm lighting switch. Effects detail is a local 128 / 256 / 512 px texture preference independent of intensity.

The build fetches 12 CC0 materials with three pinned JPEGs each. See scripts/elderwood/credits.json for attribution and tiles.json for URLs and SHA-256 values. The installed viewer uses packaged files offline. A material with an incorrect digest fails the build.

## Natural effects · 0.36.69

In the viewer, open the scene controls and expand Effects. To compare, keep the same camera and use the mute button next to each effect. Existing scene layouts, saved intensities and the local 128 / 256 / 512 px Effects detail setting still apply.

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

Publish completed Orbit updates to the stable Windows updater after validation. Keep individual test builds off the feed. Start the next update from the latest published tag so cumulative work remains intact. Advance the app version, validation branch, installer and release guard together. Test the upgrade from the current stable version, verify the candidate checksums, and publish the tested installer with its matching blockmap and latest.yml. Check the latest pointer and tag commit before reporting delivery. Leave download and restart under the user's control.
