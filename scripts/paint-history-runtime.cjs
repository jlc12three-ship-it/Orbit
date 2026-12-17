let ongoingPaintPatch = null;
let originalPaintSurface11 = null;

// Remember the original attributes before any preview can add its own.
// The first undo must restore the original material path as well as the
// layer data. A project with saved layers already owns a painted surface.
function rememberPaintSurface11(geometry) {
  originalPaintSurface11 = geometry.userData.orbitPaint90 ? null : {
    geometry, fresh: true, painted: geometry.userData.orbitPaint90, trans: geometry.userData.trans106,
    colour: geometry.getAttribute('color'), finish: geometry.getAttribute('paintFinish95'),
  };
}

function undoPaintFromKeyboard() {
  Qt('undo90').click();
}

// Paint shares Ctrl+Z with ordinary UI changes. Synchronise those lightweight
// markers when using the toolbar, redoing, or evicting a paint action.
function removePaintMarker(oldest) {
  const matches = item => item.restore === undoPaintFromKeyboard && item.geometry === pi.geometry;
  const index = oldest ? editHistory92.findIndex(matches) : editHistory92.findLastIndex(matches);
  if (index >= 0) editHistory92.splice(index, 1);
}

function limitPaintHistory(preferred = undo90) {
  while (undo90.length + redo90.length > 1 &&
      (undo90.length + redo90.length > 50 || paintHistoryBytes(layers93, undo90, redo90) > 512 * 1024 * 1024)) {
    // Keep the next inverse available. Dropping the far end of either stack
    // cannot strand an intermediate layout with the wrong pixel buffers.
    const other = preferred === undo90 ? redo90 : undo90;
    const stack = preferred.length > 1 ? preferred : other;
    stack.shift();
    if (stack === undo90) {
      originalPaintSurface11 = null;
      removePaintMarker(true);
    }
  }
}

function undoPaintEntry(redo) {
  finishPaintEdit();
  const stack = redo ? redo90 : undo90;
  const inverse = redo ? undo90 : redo90;
  const entry = stack.pop();
  if (!entry) return false;
  if (redo) remember92(undoPaintFromKeyboard);
  else if (!undoing92) removePaintMarker(false);
  if (!entry.patch) {
    inverse.push(snapshotPaintLayout(layers93, active93));
    restore90(restorePaintLayout(entry), true);
  } else {
    cancelPreview99();
    clearRegion105();
    const layer = layers93[entry.layer];
    swapPaintPatch(entry.patch, layer);
    [active93, entry.active] = [entry.active, active93];
    drawLayers93();
    dirty96 = entry.patch.vertices || null;
    try { composite93(); } finally { dirty96 = null; }
    inverse.push(entry);
  }
  if (!redo && !undo90.length && originalPaintSurface11) restoreStudioBase11(originalPaintSurface11);
  limitPaintHistory(stack);
  return true;
}

function addPaintHistory(entry) {
  remember92(undoPaintFromKeyboard);
  undo90.push(entry);
  redo90.length = 0;
  limitPaintHistory();
}

function push90(activeLayerOnly = false) {
  finishPaintEdit();
  if (preview99 || effectPending99) cancelPreview99();
  addPaintHistory(activeLayerOnly ? { layer: active93, active: active93, patch: copyPaintLayer(layers93[active93]) }
    : snapshotPaintLayout(layers93, active93));
}

// The preview already owns its new arrays. Transfer the old pair directly
// to history. Keep the layer object stable across layout and colour undo.
function commitPaintPreview(temp, newLayer) {
  if (newLayer) {
    push90();
    active93 = layers93.length;
    layers93.push(temp);
  } else {
    finishPaintEdit();
    const layer = layers93[active93];
    addPaintHistory({ layer: active93, active: active93, patch: { a: layer.a, finish: layer.finish } });
    layer.a = temp.a;
    layer.finish = temp.finish;
  }
}

function startPaintEdit() {
  finishPaintEdit();
  if (preview99 || effectPending99) cancelPreview99();
  ongoingPaintPatch = { layer: active93, geometry: pi.geometry, target: layers93[active93], data: createPaintPatch() };
}

function finishPaintEdit() {
  stroke90 = null;
  const edit = ongoingPaintPatch;
  if (!edit) return;
  ongoingPaintPatch = null;
  if (edit.geometry !== pi.geometry || edit.target !== layers93[edit.layer]) return;
  const patch = finishPaintPatch(edit.data);
  if (patch) addPaintHistory({ layer: edit.layer, active: edit.layer, patch });
}

function resetPaintForModel() {
  // Called only once a replacement mesh has passed validation. In particular,
  // a failed open must leave all current buffers and undo actions intact.
  ongoingPaintPatch = null;
  stroke90 = null;
  if (typeof resetPaintRegions === "function") resetPaintRegions(); else clearRegion105();
  cancelPreview99();
  if (typeof releaseSurface11 === 'function') releaseSurface11();
  originalPaintSurface11 = null;
  effectCache99 = adj93 = base93 = paintGeo90 = null;
  layers93 = [];
  active93 = 0;
  undo90 = [];
  redo90 = [];
  Qt('layers93').replaceChildren();
  // These global shortcuts only match the old geometry, never the next one.
  editHistory92.length = 0;
}

Qt('undo90').onclick = () => {
  if (ready90() && undoPaintEntry(false)) paintNote90('Undo · ' + undo90.length + ' remaining');
  else paintNote90('No paint actions to undo.');
};
Qt('redo90').onclick = () => {
  if (ready90() && undoPaintEntry(true)) paintNote90('Redo · ' + redo90.length + ' remaining');
  else paintNote90('No paint actions to redo.');
};
