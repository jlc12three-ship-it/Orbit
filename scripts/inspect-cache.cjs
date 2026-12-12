function geometryRevision(geometry) {
  const position = geometry.getAttribute('position');
  const index = geometry.index;
  return [geometry, position, position?.version, index, index?.version];
}

function sameInspectionInputs(previous, current) {
  return previous?.length === current.length && current.every((value, i) => Object.is(value, previous[i]));
}

const localInspectionBounds = new WeakMap();
const worldInspectionBounds = new WeakMap();

function inspectionBounds(mesh) {
  mesh.updateWorldMatrix(true, false);
  const geometry = mesh.geometry;
  const revision = geometryRevision(geometry);
  let local = localInspectionBounds.get(geometry);
  if (!sameInspectionInputs(local?.revision, revision)) {
    geometry.computeBoundingBox();
    local = { revision, box: geometry.boundingBox.clone() };
    localInspectionBounds.set(geometry, local);
  }
  const inputs = [local, ...mesh.matrixWorld.elements];
  let world = worldInspectionBounds.get(mesh);
  if (!sameInspectionInputs(world?.inputs, inputs)) {
    world = { inputs, box: local.box.clone().applyMatrix4(mesh.matrixWorld) };
    worldInspectionBounds.set(mesh, world);
  }
  return world.box;
}

const dimensionLabels = [];
let nextDimensionLabel = 0;

function drawLabels73(cam, x, y, w, h) {
  if (labels73.contains(document.activeElement)) return;
  for (const mark of marks73) {
    let entry = dimensionLabels[nextDimensionLabel];
    if (entry?.mark !== mark) {
      const el = mark.edit ? dimensionField93(mark) : document.createElement('span');
      if (!mark.edit) el.textContent = mark.text;
      el.style.cssText = 'position:absolute;transform:translate(-50%,-50%);background:#152331e8;color:#9edcff;border:1px solid #5799bd;border-radius:4px;padding:2px 5px;font:11px Segoe UI,sans-serif;white-space:nowrap';
      if (mark.edit) el.classList.add('dimension93');
      if (entry) entry.el.replaceWith(el);
      else labels73.append(el);
      entry = { mark, el, projection: new N() };
      dimensionLabels[nextDimensionLabel] = entry;
    }
    nextDimensionLabel++;
    const p = entry.projection.copy(mark.p).project(cam);
    const hidden = Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || Math.abs(p.z) > 1;
    entry.el.hidden = hidden;
    if (!hidden) {
      entry.el.style.left = (x + (p.x + 1) * w / 2) + 'px';
      entry.el.style.top = (y + (1 - p.y) * h / 2) + 'px';
    }
  }
}

function finishDimensionLabels() {
  if (labels73.contains(document.activeElement)) return;
  while (dimensionLabels.length > nextDimensionLabel) dimensionLabels.pop().el.remove();
}

let inspectionGuideInputs;
let inspectionContourInputs;
let comparePlacementInputs;
let inspectionHumanRight = -Infinity;
let lastMeasurementInputs;
let cachedMeasuredDistance = '';

function measuredDistance() {
  const unit = Qt('unit').value, scale = base75 || pi.scale.x;
  const inputs = [unit, scale, ...orbit54Points.flatMap(p => [p.x, p.y, p.z])];
  if (!sameInspectionInputs(lastMeasurementInputs, inputs)) {
    lastMeasurementInputs = inputs;
    cachedMeasuredDistance = orbit54Points.length === 2
      ? (orbit54Points[0].distanceTo(orbit54Points[1]) / scale).toPrecision(5) + ' ' + unit : '';
  }
  return cachedMeasuredDistance;
}
