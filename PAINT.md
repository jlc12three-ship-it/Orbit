# Orbit Paint Studio

## Paint a miniature

1. Open a model and choose Paint. Select **Colour schemes** for an automatic coat or **Paint studio** for hand tools.
2. To paint part of a model, hold Ctrl and click one or more surfaces. Ctrl-hover is temporary. **Protect grooves** limits travel across repeated folds. Turn it off to cross softer boundaries. Press Escape to clear the selection.
3. Choose a scheme. Change the shade, base, weathering or edge colour. Relief controls contrast, Weathering changes the mottling and Coverage controls the amount of existing paint that shows through.
4. Use **Preview** and toggle **See before** or **See after** without moving the camera. **Apply to layer** creates a separate, editable layer above all others. Cancel discards the preview. A locked layer can safely sit underneath.
5. Save an Orbit project to preserve the layers. The static and animated GLB exports bake the visible, committed result. For motion, bind the model, select a clip and use animated GLB export. STL alone does not retain this paint.

## Design and constraints

- Surface analysis measures welded folds and estimates exposure in 26 directions. It does not recognise anatomy or infer a real material. Sparse meshes limit fine detail, and open, overlapping or mixed-winding shells can leave ambiguous edges. An indexed vertex shared between painted and unpainted faces can carry colour into a neighbour.
- The renderer prepares the expensive surface maps once per mesh revision in a worker. Weathering is deterministic in object space. Changing the selected colour reuses the maps. Switching models or leaving Paint releases them. Separate studio effects and project saves share the same layer and preview lifecycle.
- Existing limits are eight layers and a 192 MiB live layer budget. A whole new coat uses 28 bytes per position. Surface detail supports up to three million positions and three million triangles with a worker. A model may run out of layer budget sooner.
- Movement can invalidate the analysis while a preview is being calculated. Pause animation for painting.
- Animated GLBs may be bigger. They carry linear vertex colours and, when needed, per-vertex finish coordinates for a small metallic/roughness texture. Other viewers can round or light the result differently.

## Review for each paint update

- Trace import, picking, mask generation, compositing, undo, project storage and both exports. Confirm which code the packaged viewer actually runs. Check worker disposal and failure paths.
- Record a baseline from the preceding build. Reuse identical mesh hashes, seeds, camera, light, effect settings and selection. Separate algorithm time from file I/O, GPU rendering and UI latency.
- Exercise flat, folded, inverted, degenerate, indexed and split-corner meshes. Check a controlled target before interpreting changes on real models. Fewer selected faces alone do not prove a better selection.
- Exercise preview cancellation, geometry replacement, locked and hidden layers, clear, undo, redo, save/reopen and animated colour round trips. Include a dense model and a sparse one. Examine compact windows and keyboard access.
- Run `node --test`, build the renderer, check its syntax, then run the packaged Windows upgrade test. Report both speedups and regressions, tool limitations and unresolved examples before considering distribution.
