# Orbit Paint Studio

## Update 12 · Paint by part

1. Open an STL, OBJ or Orbit project, choose Paint and open **Paint by part**. Choose a palette or click its colour swatch to build a harmony from your own colour. Click **Analyse & preview**.
2. Check the proposed regions in the target list. **Pick** lets you click the model directly. A single target defaults to **This part only**. Turn that off to preview the entire palette while adjusting one region. **Protect** preserves the underlying paint there.
3. Choose a material or change the tint. **Suggested** clears a material override. Use **See before**, **Cancel**, or **Apply to layer**. A Ctrl-click surface selection limits the result to its intersection with the target. Esc clears that selection.
4. **Use rig** appears if there is an eligible binding. Switch it off for an alternative based on shape alone. A change of segmentation discards uncommitted part assignments. To add a rig, fit it in Pose & Animate first. Analysing a plain STL never replaces a rig or silently starts animation.
5. A new layer contains paint and a compact copy of the palette choices. Reopening a project always restores the baked layer. Rescanning can reuse its swatches when the partition matches. Recolouring makes another layer so the old one can still be hidden or removed.

### Where the proposed labels come from

- Manual part roles and OBJ object, group and material declarations are preferred. The OBJ importer keeps up to 4,096 tagged runs. It reads names and material hints without fetching linked material files or textures.
- Connected components and sharp boundaries suggest separate details and supports. Rig assignments are based on joint names, hierarchy and influence. Smooth transitions are limited to compatible parts during whole-model coats.
- With no usable rig or source names, connected shapes can be divided at narrow joins. Neutral branch numbers are intentional. Two projections can appear very close even when their surface paths are separate.
- This is a heuristic estimate. A motion rig can give a staff to the same joint as the hand and a computed eye pair can be decoration. Preview the boundaries. The existing Smart Fill and hand brushes remain available for finer changes. A named part can include several disconnected pieces.
- Labels and palette controls are local to Orbit. No uploads, downloaded weights or model training are required.

## Paint a miniature

1. Open a model and choose Paint. Select **Colour schemes** for an automatic coat or **Paint studio** for hand tools.
2. To paint part of a model, hold Ctrl and click one or more surfaces. Ctrl-hover is temporary. **Protect grooves** limits travel across repeated folds. Turn it off to cross softer boundaries. Press Escape to clear the selection.
3. Choose a scheme. Change the shade, base, weathering or edge colour. Relief controls contrast, Weathering changes the mottling and Coverage controls the amount of existing paint that shows through.
4. Use **Preview** and toggle **See before** or **See after** without moving the camera. **Apply to layer** creates a separate, editable layer above all others. Cancel discards the preview. A locked layer can safely sit underneath.
5. Save an Orbit project to preserve the layers. The static and animated GLB exports bake the visible, committed result. For motion, bind the model, select a clip and use animated GLB export. STL alone does not retain this paint.

## Design and constraints

- Surface analysis measures welded folds and estimates exposure in 26 directions. This shading pass operates independently of the part classifier. Sparse meshes limit fine detail, and open, overlapping or mixed-winding shells can leave ambiguous edges. An indexed vertex shared between painted and unpainted faces can carry colour into a neighbour.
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
