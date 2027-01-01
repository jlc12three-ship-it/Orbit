const projectMagic = 'ORBITP1\n';
const projectLimit = 360 * 1024 * 1024;
const projectSceneFields = [
  'env122', 'seed13', 'land135', 'rise135', 'terrain122', 'rotation122', 'tile134',
  'panorama122', 'near134', 'thick134', 'tint134', 'studioBg', 'ground', 'link17',
  'lighting', 'brightness', 'azimuth', 'elevation', 'reflect122', 'scenePower190',
  'wind171', 'motion171', 'mistSpeed177', 'unit', 'material', 'paint', 'rough54', 'metal54', 'opacity54',
];
let orbitProjectModel;
let restoringProject = false;
let projectRecovery;
let previousProjectRecovery;
let projectSaveTimer = 0;
let projectSaveTask = Promise.resolve();
let savedPreviousCheckpoint = false;

function captureOrbitProject() {
  if (!orbitProjectModel || !pi.visible) return null;
  const fields = {};
  const weather = document.querySelectorAll('#effectsBox172 input[id]');
  for (const field of [...projectSceneFields.map(Qt), ...weather]) {
    if (field) fields[field.id] = field.type === 'checkbox' ? field.checked : field.value;
  }
  const scene = { fields, lights: Array.from({ length: 6 }, (_, i) => Qt('light181' + i)?.getAttribute('aria-pressed') === 'true') };
  const rig = hasPoseJoints() ? serializeOrbitRig() : null;
  const meshParts = rig ? undefined : serializeOrbitMeshParts();
  const view = {
    rotation: [pi.rotation.x, pi.rotation.y, pi.rotation.z],
    scale: pi.scale.x / base75,
    elevation: Qt('height75').value,
    camera: mi.position.toArray(),
    target: Yi.target.toArray(),
  };
  let paint = null;
  const buffers = [];
  if (paintGeo90 === pi.geometry) {
    buffers.push(base93);
    const layers = layers93.map(({ name, visible, opacity, locked, a, finish, partPlan12 }) => {
      buffers.push(a, finish);
      return { name, visible, opacity, locked, ...(partPlan12 ? {partPlan12:readPartPlan12(partPlan12)} : {}) };
    });
    paint = { layers, active: active93 };
  }
  const manifest = new TextEncoder().encode(JSON.stringify({
    version: 1, name: orbitProjectModel.name, modelBytes: orbitProjectModel.size,
    vertices: pi.geometry.getAttribute('position').count, scene, rig, meshParts, view, paint,
  }));
  const length = new ArrayBuffer(4);
  new DataView(length).setUint32(0, manifest.length, true);
  const project = new Blob([projectMagic, length, manifest, orbitProjectModel, ...buffers]);
  if (project.size > projectLimit) throw Error('This project exceeds the 360 MB save limit.');
  return project;
}

function validateOrbitRigData(data, profiles, jointCount, signature) {
  const validVector = value => Array.isArray(value) && value.length === 3 &&
    value.every(component => typeof component === 'number' && Number.isFinite(component));
  if (data?.format !== 'orbit-rig' || data.version !== 1 || !Object.hasOwn(profiles, data.profile) ||
      !Array.isArray(data.joints) || ![23, 26, jointCount].includes(data.joints.length) ||
      !data.joints.some(Boolean) || !data.joints.every(joint => joint === null ||
        (joint && validVector(joint.point) && validVector(joint.angle))) ||
      typeof data.mesh?.signature !== 'string' || !/^\d+:[0-9a-f]+(?:~[0-9a-f]+)?$/i.test(data.mesh.signature))
    throw Error('This is not a supported Orbit rig file.');
  if (signature !== undefined && data.mesh.signature !== signature && data.mesh.signature !== signature.split('~')[0])
    throw Error('This rig belongs to a different model. Open its original STL or OBJ.');
  if (data.profile === 'anatomy' && (!data.engine?.print || data.engine.mode !== 'adaptive'))
    throw Error('Missing example metadata.');
  return data;
}

async function readOrbitProject(project) {
  if (project.size < 12 || project.size > projectLimit) throw Error('Invalid project size.');
  const header = await project.slice(0, 12).arrayBuffer();
  if (new TextDecoder().decode(header.slice(0, 8)) !== projectMagic) throw Error('This is not an Orbit project.');
  const length = new DataView(header).getUint32(8, true);
  if (!length || length > 8_000_000 || 12 + length > project.size) throw Error('Invalid project header.');
  const data = JSON.parse(await project.slice(12, 12 + length).text());
  if (data?.version !== 1 || typeof data.name !== 'string' || data.name.length > 255 ||
      !/\.(stl|obj)$/i.test(data.name) || /[/\\\x00-\x1f]/.test(data.name) ||
      !Number.isInteger(data.modelBytes) || data.modelBytes < 15 || data.modelBytes > 150 * 1024 * 1024 ||
      !Number.isInteger(data.vertices) || data.vertices < 3 || data.vertices % 3 !== 0) {
    throw Error('Unsupported or damaged project.');
  }
  // Reject malformed embedded rig metadata before the current creative work
  // is replaced by the project's model. Fingerprint comparison happens in
  // the model loader before it commits the geometry.
  if (data.rig != null) validateOrbitRigData(data.rig, rigProfiles, poseJoints.length);
  const modelEnd = 12 + length + data.modelBytes;
  if (modelEnd > project.size) throw Error('Incomplete project data.');
  const model = new File([project.slice(12 + length, modelEnd)], data.name);
  const layers = [];
  let base;
  let offset = modelEnd;
  if (data.paint) {
    const records = data.paint.layers;
    if (!Array.isArray(records) || records.length < 1 || records.length > 8 ||
        !Number.isInteger(data.paint.active) || !records[data.paint.active] ||
        modelEnd + data.vertices * (12 + records.length * 28) !== project.size) throw Error('Invalid project paint layers.');
    const baseEnd = offset + data.vertices * 12;
    base = new Float32Array(await project.slice(offset, baseEnd).arrayBuffer());
    if (!base.every(Number.isFinite)) throw Error('Invalid base paint data.');
    offset = baseEnd;
    for (const layer of records) {
      if (typeof layer?.name !== 'string' || layer.name.length > 256 ||
          typeof layer.visible !== 'boolean' || typeof layer.locked !== 'boolean' ||
          !Number.isFinite(layer.opacity) || layer.opacity < 0 || layer.opacity > 1) throw Error('Invalid paint layer.');
      const aEnd = offset + data.vertices * 16;
      const end = aEnd + data.vertices * 12;
      const a = new Float32Array(await project.slice(offset, aEnd).arrayBuffer());
      const finish = new Float32Array(await project.slice(aEnd, end).arrayBuffer());
      if (!a.every(Number.isFinite) || !finish.every(Number.isFinite)) throw Error('Invalid paint data.');
      layers.push({ ...layer, a, finish, partPlan12:layer.partPlan12 ? readPartPlan12(layer.partPlan12) : null });
      offset = end;
    }
  }
  if (offset !== project.size) throw Error('Incomplete project data.');
  return { data, model, layers, base };
}

function restoreProjectScene(scene) {
  if (!scene?.fields || typeof scene.fields !== 'object') return;
  const ids = new Set([...projectSceneFields, ...Array.from(document.querySelectorAll('#effectsBox172 input[id]'), field => field.id)]);
  for (const id of ids) {
    const field = Qt(id), value = scene.fields[id];
    if (!field) continue;
    if (field.type === 'checkbox') {
      if (typeof value === 'boolean') field.checked = value;
    } else if (typeof value === 'string' && value.length < 120 &&
        (field.tagName !== 'SELECT' || [...field.options].some(option => option.value === value))) {
      field.value = value;
    }
  }
  if (Array.isArray(scene.lights)) scene.lights.slice(0, 6).forEach((enabled, i) => {
    const button = Qt('light181' + i);
    if (button && typeof enabled === 'boolean' && enabled !== (button.getAttribute('aria-pressed') === 'true')) button.click();
  });
  setName123 = '';
  environment();
  material();
  Lh();
}

function restoreProjectView(view) {
  if (!view || typeof view !== 'object') return;
  const isVector = value => Array.isArray(value) && value.length === 3 &&
    value.every(component => Number.isFinite(component) && Math.abs(component) < 1e9);
  if (isVector(view.rotation)) {
    const [x, y, z] = view.rotation;
    pi.rotation.set(x, y, z);
    const degrees = 180 / Math.PI;
    for (const [axis, value] of [['X', x + Math.PI / 2], ['Y', -z], ['Z', y]]) {
      Qt('rot175' + axis).value = value * degrees;
    }
  }
  if (Number.isFinite(view.scale) && view.scale > 0) {
    const scale = Qt('scale25');
    scale.value = view.scale * 100;
    scale.oninput();
  }
  if (typeof view.elevation === 'string' && Number.isFinite(Number(view.elevation))) {
    updateHeight82();
    Qt('height75').value = view.elevation;
  }
  elevation75();
  if (isVector(view.camera) && isVector(view.target)) {
    mi.position.fromArray(view.camera);
    Yi.target.fromArray(view.target);
    Yi.update();
  }
  gi = true;
}

async function restoreOrbitProject(project) {
  if (restoringProject) throw Error('A project is already opening.');
  restoringProject = true;
  const requestedRevision = Rh;
  try {
    const { data, model, layers, base } = await readOrbitProject(project);
    if (requestedRevision !== Rh) throw Error('Project opening was replaced by another model.');
    const loading = Uh(model, data.vertices, data.rig?.mesh.signature);
    const revision = Rh;
    if (!await loading) throw Error('The saved model could not open.');
    if (revision !== Rh) throw Error('Project opening was replaced by another model.');
    if (data.rig) await openOrbitRig(new Blob([JSON.stringify(data.rig)]), true);
    else if (Array.isArray(data.meshParts) && data.meshParts.length) restoreOrbitMeshParts(data.meshParts);
    if (revision !== Rh) throw Error('Project opening was replaced by another model.');
    restoreProjectScene(data.scene);
    restoreProjectView(data.view);
    if (layers.length && ready90()) {
      base93 = base;
      restore90({ layers, active: data.paint.active });
    }
  } finally {
    restoringProject = false;
  }
  scheduleProjectRecovery();
}

function recoveryDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('orbit-projects', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('recovery');
    let blocked = false;
    request.onblocked = () => { blocked = true; reject(Error('Recovery storage is blocked by another window.')); };
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
}

async function recoveryTransaction(mode, callback) {
  const database = await recoveryDatabase();
  try {
    return await new Promise((resolve, reject) => {
      // A recovery checkpoint is user-created work, not disposable cache.
      // Request strict durability so completion waits for the persistent write.
      const transaction = mode === 'readwrite'
        ? database.transaction('recovery', mode, { durability: 'strict' })
        : database.transaction('recovery', mode);
      let request;
      try {
        request = callback(transaction.objectStore('recovery'));
      } catch (error) {
        try { transaction.abort(); } catch {}
        reject(error);
        return;
      }
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error || Error('Recovery storage could not complete.'));
    });
  } finally {
    database.close();
  }
}

function saveProjectRecovery() {
  clearTimeout(projectSaveTimer);
  projectSaveTask = projectSaveTask.catch(() => {}).then(async () => {
    if (restoringProject) throw Error('Wait for the project to finish opening.');
    const project = captureOrbitProject();
    if (!project) return;
    const previous = await recoveryTransaction('readwrite', store => {
      const latest = store.get('latest');
      latest.onsuccess = () => {
        if (!savedPreviousCheckpoint && latest.result instanceof Blob) store.put(latest.result, 'previous');
        store.put(project, 'latest');
      };
      return latest;
    });
    if (previous instanceof Blob) savedPreviousCheckpoint = true;
    // The restore buttons keep the snapshots present when this window opened.
    // An OS-opened model can autosave before the user chooses to restore one.
  });
  return projectSaveTask;
}

function scheduleProjectRecovery() {
  if (restoringProject || !orbitProjectModel) return;
  clearTimeout(projectSaveTimer);
  projectSaveTimer = setTimeout(() => {
    void saveProjectRecovery().catch(error => {
      const status = Qt('orbitProjectStatus');
      if (status) status.textContent = 'Could not save recovery copy. ' + error.message;
    });
  }, 2500);
}

function updateRecoveryButtons() {
  const latest = Qt('orbitRestoreProject'), previous = Qt('orbitRestorePreviousProject');
  if (latest) latest.hidden = !projectRecovery;
  if (previous) previous.hidden = !previousProjectRecovery;
}

document.addEventListener('DOMContentLoaded', () => {
  const settings = [...document.querySelectorAll('dialog.dialog194')].find(item => item.querySelector('h3')?.textContent === 'Settings');
  const close = settings?.querySelector('form[method="dialog"]');
  if (!close) return;
  const section = document.createElement('section');
  section.className = 'orbit-settings-updates';
  section.innerHTML = '<h4>Project</h4><p id="orbitProjectStatus" role="status"></p><div class="orbit-update-actions"><button type="button" id="orbitSaveProject">Save project</button><button type="button" id="orbitOpenProject">Open project</button><button type="button" id="orbitRestoreProject" hidden>Restore last session</button><button type="button" id="orbitRestorePreviousProject" hidden>Restore previous session</button></div><input type="file" accept=".orbit" hidden id="orbitProjectInput">';
  close.before(section);
  const status = Qt('orbitProjectStatus'), restore = Qt('orbitRestoreProject'), input = Qt('orbitProjectInput');
  async function openProject(project) {
    status.textContent = 'Opening project...';
    try {
      await restoreOrbitProject(project);
      status.textContent = 'Project opened.';
      restore.hidden = true;
    } catch (error) {
      status.textContent = error.message;
    }
  }
  const saveButton = Qt('orbitSaveProject');
  saveButton.onclick = async () => {
    if (saveButton.disabled) return;
    saveButton.disabled = true;
    try {
      const project = captureOrbitProject();
      if (!project) throw Error('Open a model first.');
      status.textContent = 'Preparing project save...';
      const filename = orbitProjectModel.name.replace(/\.[^.]+$/, '') + '.orbit';
      const result = await saveOrbitBlob(project, filename, 'project', undefined, (bytes, total) => {
        status.textContent = 'Saving project... ' + Math.floor(bytes / total * 100) + '%';
      });
      status.textContent = result === 'saved' ? 'Project saved.' : result === 'download' ? 'Project download started.' : 'Project save cancelled.';
    } catch (error) { status.textContent = 'Could not save project. ' + error.message; }
    finally { saveButton.disabled = false; }
  };
  Qt('orbitOpenProject').onclick = () => input.click();
  input.onchange = () => {
    const file = input.files[0];
    input.value = '';
    if (file) void openProject(file);
  };
  input.addEventListener('orbit-open-file', async () => {
    const file = input.files[0];
    input.value = '';
    try {
      if (file) await restoreOrbitProject(file);
    } catch (error) {
      pl('Could not open project. ' + error.message);
    } finally {
      input.dispatchEvent(new Event('orbit-file-opened'));
    }
  });
  restore.onclick = () => { if (projectRecovery) void openProject(projectRecovery); };
  Qt('orbitRestorePreviousProject').onclick = () => {
    if (previousProjectRecovery) void openProject(previousProjectRecovery);
  };
  Promise.all(['latest', 'previous'].map(key => recoveryTransaction('readonly', store => store.get(key))))
    .then(([latest, previous]) => {
      projectRecovery ??= latest;
      previousProjectRecovery ??= previous;
      updateRecoveryButtons();
    }).catch(() => {});
  for (const event of ['change', 'pointerup', 'input', 'keyup']) {
    document.addEventListener(event, scheduleProjectRecovery);
  }
});
window.orbitRecoveryBridge?.register(async () => {
  try { await saveProjectRecovery(); return ''; }
  catch (error) { return 'Could not save the recovery copy. ' + error.message; }
});
