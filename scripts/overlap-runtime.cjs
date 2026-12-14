const overlapPanel = document.createElement('details');
overlapPanel.id = 'overlapPanel';
overlapPanel.className = 'orbit-overlap';
overlapPanel.innerHTML = `
 <summary>Surface overlap</summary>
 <label><input id="overlapEnabled" type="checkbox"> Show heatmap</label>
 <label>Tolerance <input id="overlapTolerance" type="number" min="0.0001" step="any" value="0.5"> <span id="overlapUnit"></span></label>
 <div class="overlap-offsets">
  <label>X offset <input id="overlapX" type="number" step="any" value="0"></label>
  <label>Y offset <input id="overlapY" type="number" step="any" value="0"></label>
  <label>Z offset <input id="overlapZ" type="number" step="any" value="0"></label>
 </div>
 <button id="overlapReset" type="button">Reset offsets</button>
 <div class="overlap-legend"><span>Within tolerance</span><span>Farther away</span></div>
 <p id="overlapStatus" role="status">Load a comparison model to map gaps from the primary surface.</p>`;
Qt('panel').append(overlapPanel);
const overlapEnabled = Qt('overlapEnabled');
const overlapTolerance = Qt('overlapTolerance');
const overlapOffsets = ['X', 'Y', 'Z'].map(axis => Qt('overlap' + axis));
const overlapStatus = Qt('overlapStatus');
const overlapMaterials = new xs({ vertexColors: true, roughness: .8, side: 2, clippingPlanes: ml.clippingPlanes });
const overlapMesh = new Qe(new Ce(), overlapMaterials);
overlapMesh.visible = false;
overlapMesh.matrixAutoUpdate = false;
Ga.add(overlapMesh);
let overlapWorker;
let overlapTimer;
let overlapInputs;
let overlapGeometry;
let overlapDistances;
let overlapColourInputs;
let overlapPlacement;

function overlapActive() {
  return overlapEnabled.checked && document.body.dataset.workspace === 'inspector' &&
    Qt('layout72').value === 'Compare' && !!comparison72 && pi.visible;
}

function overlapScale() {
  return Math.abs(base75 || pi.scale.x) || 1;
}

function groundOverlap() {
  const primary = inspectionBounds(pi);
  const offset = overlapOffsets.map(input => Number.isFinite(input.valueAsNumber) ? input.valueAsNumber * overlapScale() : 0);
  const inputs = [primary, comparison72, ...geometryRevision(comparison72.geometry),
    pi.scale.x, pi.rotation.x, pi.rotation.y, pi.rotation.z, ...offset];
  if (sameInspectionInputs(overlapPlacement, inputs)) return;
  comparison72.rotation.copy(pi.rotation);
  comparison72.scale.setScalar(pi.scale.x);
  const target = inspectionBounds(comparison72);
  comparison72.position.x += (primary.min.x + primary.max.x - target.min.x - target.max.x) / 2 + offset[0];
  comparison72.position.y += primary.min.y - target.min.y + offset[1];
  comparison72.position.z += (primary.min.z + primary.max.z - target.min.z - target.max.z) / 2 + offset[2];
  comparison72.updateMatrixWorld(true);
  overlapPlacement = inputs;
  comparePlacementInputs = undefined;
}

function cancelOverlap() {
  clearTimeout(overlapTimer);
  overlapWorker?.terminate();
  overlapWorker = undefined;
  overlapInputs = undefined;
  overlapDistances = undefined;
  overlapColourInputs = undefined;
  if (overlapGeometry) {
    overlapGeometry.dispose();
    overlapMesh.geometry = new Ce();
    overlapGeometry = undefined;
  }
}

function overlapMeshPayload(mesh) {
  const geometry = mesh.geometry;
  const attribute = geometry.getAttribute('position');
  const positions = attribute.array.slice();
  const indices = geometry.index?.array.slice();
  return { positions, indices, matrix: mesh.matrixWorld.elements.slice() };
}

function startOverlap(primary, reference) {
  let worker;
  const url = URL.createObjectURL(new Blob([orbitOverlapProgram], { type: 'text/javascript' }));
  try {
    worker = new Worker(url);
    overlapWorker = worker;
    worker.onmessage = ({ data }) => {
      if (overlapWorker !== worker) return;
      worker.terminate();
      overlapWorker = undefined;
      if (data.error) overlapStatus.textContent = data.error;
      else overlapDistances = data.distances;
      gi = true;
    };
    const fail = event => {
      event?.preventDefault();
      if (overlapWorker !== worker) return;
      worker.terminate();
      overlapWorker = undefined;
      overlapStatus.textContent = 'The heatmap could not be calculated.';
      gi = true;
    };
    worker.onerror = fail;
    worker.onmessageerror = fail;
    const source = overlapMeshPayload(primary);
    const target = overlapMeshPayload(reference);
    worker.postMessage({ source, target }, [source.positions.buffer, target.positions.buffer,
      ...[source.indices, target.indices].filter(Boolean).map(index => index.buffer)]);
  } catch {
    worker?.terminate();
    overlapWorker = undefined;
    overlapStatus.textContent = 'The heatmap could not be calculated.';
  } finally {
    URL.revokeObjectURL(url);
  }
}

function recolourOverlap() {
  const tolerance = overlapTolerance.valueAsNumber;
  const unit = Qt('unit').value;
  Qt('overlapUnit').textContent = unit;
  if (!overlapDistances || !(tolerance > 0)) return false;
  const scale = overlapScale();
  const inputs = [overlapDistances, tolerance, scale, unit];
  if (sameInspectionInputs(overlapColourInputs, inputs)) return true;
  if (!overlapGeometry) {
    const source = pi.geometry;
    overlapGeometry = source.index ? source.toNonIndexed() : new Ce();
    if (!source.index) {
      overlapGeometry.setAttribute('position', source.getAttribute('position'));
      const normals = source.getAttribute('normal');
      if (normals) overlapGeometry.setAttribute('normal', normals);
    }
    overlapMesh.geometry.dispose();
    overlapMesh.geometry = overlapGeometry;
  }
  const colours = overlapGeometry.getAttribute('color') ?? new le(new Float32Array(overlapDistances.length * 9), 3);
  const near = new Ft(0x20c8ac), mid = new Ft(0xf5bc58), far = new Ft(0xec5171);
  const tint = new Ft();
  let matches = 0, sum = 0, max = 0;
  for (let face = 0; face < overlapDistances.length; face++) {
    const gap = overlapDistances[face] / scale;
    sum += gap;
    max = Math.max(max, gap);
    if (gap <= tolerance) matches++;
    const band = Math.min(1, Math.max(0, gap / tolerance - 1) / 3);
    if (band <= .5) tint.copy(near).lerp(mid, band * 2);
    else tint.copy(mid).lerp(far, band * 2 - 1);
    const vertex = face * 3;
    for (let corner = 0; corner < 3; corner++) colours.setXYZ(vertex + corner, tint.r, tint.g, tint.b);
  }
  overlapGeometry.setAttribute('color', colours);
  colours.needsUpdate = true;
  overlapMesh.matrix.copy(pi.matrixWorld);
  overlapMesh.matrixWorldNeedsUpdate = true;
  const count = overlapDistances.length;
  overlapStatus.textContent = `${(100 * matches / count).toFixed(1)}% of face samples within tolerance. Mean gap ${(sum / count).toPrecision(3)} ${unit}, max ${max.toPrecision(3)} ${unit}.`;
  overlapColourInputs = inputs;
  return true;
}

function renderOverlap() {
  groundOverlap();
  pi.updateWorldMatrix(true, false);
  const inputs = [...geometryRevision(pi.geometry), ...geometryRevision(comparison72.geometry),
    ...pi.matrixWorld.elements, ...comparison72.matrixWorld.elements];
  if (!sameInspectionInputs(overlapInputs, inputs)) {
    cancelOverlap();
    overlapInputs = inputs;
    overlapStatus.textContent = 'Measuring gaps between surfaces...';
    overlapTimer = setTimeout(() => startOverlap(pi, comparison72), 120);
  }
  const show = recolourOverlap();
  if (!(overlapTolerance.valueAsNumber > 0)) overlapStatus.textContent = 'Enter a positive tolerance.';
  overlapMesh.visible = show;
  overlapMaterials.clippingPlanes = ml.clippingPlanes;
  pi.visible = !show;
  try { orbit54Render(); }
  finally { pi.visible = true; overlapMesh.visible = false; }
}

overlapEnabled.onchange = () => {
  if (overlapEnabled.checked && (!comparison72 || !pi.visible)) {
    overlapEnabled.checked = false;
    overlapStatus.textContent = 'Open a primary model and use Compare Model to add a reference.';
  } else if (comparison72 && pi.visible) {
    Qt('layout72').value = 'Compare';
    comparePlacementInputs = undefined;
    if (!overlapEnabled.checked) cancelOverlap();
    fitCompare83();
  }
  gi = true;
};
for (const input of overlapOffsets) input.oninput = () => { gi = true; };
Qt('overlapReset').onclick = () => {
  for (const input of overlapOffsets) input.value = '0';
  gi = true;
};
overlapTolerance.oninput = () => { overlapColourInputs = undefined; gi = true; };
Qt('unit').addEventListener('change', () => { Qt('overlapUnit').textContent = Qt('unit').value; });
Qt('overlapUnit').textContent = Qt('unit').value;
