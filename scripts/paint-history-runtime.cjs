let ongoingPaintPatch = null;

function undoPaintEntry(stack, inverse) {
  finishPaintEdit();
  const entry = stack.pop();
  if (!entry) return false;
  if (!entry.patch) {
    const current = snapshot90();
    inverse.push(current);
    restore90(entry);
    return true;
  }

  cancelPreview99();
  clearRegion105();
  const layer = layers93[entry.layer];
  swapPaintPatch(entry.patch, layer);
  [active93, entry.active] = [entry.active, active93];
  drawLayers93();
  dirty96 = entry.patch.vertices || null;
  try { composite93(); } finally { dirty96 = null; }
  inverse.push(entry);
  return true;
}

function addPaintHistory(entry) {
  if (typeof remember92 === 'function') remember92(() => Qt('undo90').click());
  undo90.push(entry);
  redo90 = [];
  let bytes = undo90.reduce((total, item) => total + paintEntryBytes(item), 0);
  while (undo90.length > 1 && (undo90.length > 50 || bytes > 512 * 1024 * 1024)) {
    bytes -= paintEntryBytes(undo90.shift());
  }
}

function paintEntryBytes(entry) {
  if (!entry.patch) return entry.layers.reduce((total, layer) => total + layer.a.byteLength + layer.finish.byteLength, 0);
  const patch = entry.patch;
  return patch.vertices ? patch.vertices.byteLength + patch.previous.byteLength : patch.a.byteLength + patch.finish.byteLength;
}

function push90(activeLayerOnly = false) {
  finishPaintEdit();
  if (preview99 || effectPending99) cancelPreview99();
  addPaintHistory(activeLayerOnly ? { layer: active93, active: active93, patch: copyPaintLayer(layers93[active93]) } : snapshot90());
}

function startPaintEdit() {
  finishPaintEdit();
  if (preview99 || effectPending99) cancelPreview99();
  ongoingPaintPatch = { layer: active93, geometry: pi.geometry, target: layers93[active93], data: createPaintPatch() };
}

function finishPaintEdit() {
  const edit = ongoingPaintPatch;
  if (!edit) return;
  ongoingPaintPatch = null;
  if (edit.geometry !== pi.geometry) return;
  const patch = finishPaintPatch(edit.data);
  if (patch) addPaintHistory({ layer: edit.layer, active: edit.layer, patch });
}

Qt('undo90').onclick = () => {
  if (ready90() && undoPaintEntry(undo90, redo90)) paintNote90('Undo · ' + undo90.length + ' remaining');
  else paintNote90('No paint actions to undo.');
};
Qt('redo90').onclick = () => {
  if (ready90() && undoPaintEntry(redo90, undo90)) paintNote90('Redo · ' + redo90.length + ' remaining');
  else paintNote90('No paint actions to redo.');
};
