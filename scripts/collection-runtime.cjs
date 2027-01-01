const collectionView = document.createElement('section');
collectionView.id = 'collectionView';
collectionView.hidden = true;
collectionView.innerHTML = `
  <aside class="collection-sidebar" aria-label="Collection folders">
    <button id="collectionClose"><span aria-hidden="true">‹</span> Back to viewer</button>
    <button id="collectionPick" class="collection-primary" hidden>Choose folder</button>
    <input id="collectionInput" type="file" webkitdirectory multiple hidden>
    <div class="collection-pinned" hidden>
      <label for="collectionPins">Pinned folders</label>
      <select id="collectionPins" aria-label="Pinned folders" hidden></select>
      <div class="collection-pin-actions">
        <button id="collectionPin" disabled hidden>Pin folder</button>
        <button id="collectionUnpin" disabled hidden>Remove pin</button>
      </div>
    </div>
    <div class="collection-folder-panel" hidden>
      <div class="collection-folder-heading">
        <h3>Subfolders</h3>
        <button id="collectionUp" disabled>Up</button>
      </div>
      <nav id="collectionFolders" aria-label="Subfolders"></nav>
    </div>
  </aside>
  <div class="collection-content">
    <div class="collection-heading">
      <div>
        <h2 id="collectionTitle">Collection</h2>
        <nav id="collectionPath" aria-label="Folder path"></nav>
      </div>
      <button id="collectionOpen" class="collection-primary" disabled>Open model</button>
    </div>
    <div class="collection-toolbar">
      <div class="collection-search">
        <input id="collectionSearch" type="search" placeholder="Search this folder" aria-label="Search models" maxlength="500">
        <label><input id="collectionRecursive" type="checkbox"> Include subfolders</label>
      </div>
      <div class="collection-options">
        <label>Format <select id="collectionFormat" aria-label="Format">
          <option value="">All formats</option><option>STL</option><option>OBJ</option>
        </select></label>
        <label>Sort by <select id="collectionSort" aria-label="Sort models">
          <option value="name">Name</option><option value="format">Format</option>
          <option value="size">Largest first</option><option value="date">Newest first</option>
        </select></label>
        <label>View <select id="collectionLayout" aria-label="Collection view">
          <option value="large">Large</option><option value="small">Small</option>
          <option value="list">List</option><option value="details">Details</option>
        </select></label>
      </div>
    </div>
    <p id="collectionStatus" role="status" aria-live="polite"></p>
    <div id="collectionEmpty" class="collection-empty" hidden>
      <span class="collection-empty-folder" aria-hidden="true"></span>
      <p></p>
      <button id="collectionEmptyPick" class="collection-primary">Choose folder</button>
    </div>
    <div id="collectionGrid"></div>
  </div>`;
$n.append(collectionView);
const orbit55cv = collectionView;
const collectionGrid = Qt('collectionGrid');
const collectionDesktop = window.orbitCollection;
const collectionPins = Qt('collectionPins');
let collectionRootLabel = '';
let collectionDesktopReady = false;
let collectionPinned = false;
let collectionLoading = false;
let collectionError = '';
let collectionSettingsNotice = '';
const collectionLayout = Qt('collectionLayout');
const collectionSearchInput = Qt('collectionSearch');
const collectionRecursive = Qt('collectionRecursive');
let collectionSearchTimer;
let collectionSearchRequest = 0;
let collectionSearchResults;
let collectionSearchNotice = '';
const collectionCache = new Map();
const collectionMotion = matchMedia('(prefers-reduced-motion: reduce)');
const collectionNameSort = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
let collectionFolders = new Map();
let collectionPath = '';
let collectionSelected = null;
let collectionWork;
let collectionHover;
let collectionDirty = false;

function collectionFormat(file) {
  return file.name.split('.').pop().toUpperCase();
}

function collectionIndex(files) {
  const folders = new Map();
  function folder(path) {
    if (!folders.has(path)) folders.set(path, { dirs: new Set(), files: [] });
    return folders.get(path);
  }
  for (const file of files) {
    const segments = file.webkitRelativePath.split('/');
    if (segments.length < 2) continue;
    let path = segments[0];
    folder(path);
    for (const name of segments.slice(1, -1)) {
      folder(path).dirs.add(name);
      path += '/' + name;
    }
    if (/\.(obj|stl)$/i.test(file.name)) folder(path).files.push(file);
  }
  return folders;
}

function collectionOpen(file) {
  if (!file) return;
  collectionCancelWork();
  orbit56Workspace('viewer');
  Uh(file);
}

function collectionCancelHover() {
  collectionHover?.abort();
  collectionHover = null;
}

function collectionCancelWork() {
  collectionCancelHover();
  if (collectionWork) {
    collectionDirty ||= collectionWork.pending > 0;
    collectionWork.controller.abort();
    collectionWork = null;
  }
}

function collectionGo(path) {
  if (collectionDesktop) {
    void collectionBrowse(() => collectionDesktop.browse('last', path.split('/').slice(1)));
    return;
  }
  collectionSetPath(path);
}

function collectionSetPath(path) {
  collectionPath = path;
  collectionSelected = null;
  collectionView.scrollTop = 0;
  collectionUpdateSearch();
}

function collectionButton(label, action) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.onclick = action;
  return button;
}

function collectionDraw() {
  collectionCancelWork();
  collectionDirty = false;
  const layout = collectionLayout.value;
  const folder = collectionFolders.get(collectionPath);
  const pathBar = Qt('collectionPath');
  pathBar.replaceChildren();
  const segments = collectionPath ? collectionPath.split('/') : [];
  for (const [index, name] of segments.entries()) {
    const button = collectionButton(index === 0 && collectionRootLabel ? collectionRootLabel : name, () => collectionGo(segments.slice(0, index + 1).join('/')));
    if (index === segments.length - 1) button.setAttribute('aria-current', 'location');
    pathBar.append(button);
  }
  const title = segments.at(-1) || 'Collection';
  Qt('collectionTitle').textContent = title === 'root' && collectionRootLabel
    ? collectionRootLabel.split(/[/\\]/).filter(Boolean).at(-1) || collectionRootLabel
    : title;
  Qt('collectionUp').disabled = segments.length < 2;
  Qt('collectionOpen').disabled = !collectionSelected;

  const fragment = document.createDocumentFragment();
  const jobs = [];
  const query = collectionSearchInput.value.trim().toLowerCase();
  const recursive = collectionRecursive.checked && !!query && !!folder;
  const format = Qt('collectionFormat').value;
  const sort = Qt('collectionSort').value;
  const dirs = [...(folder?.dirs ?? [])].sort(collectionNameSort.compare);
  const folders = document.createDocumentFragment();
  for (const name of dirs) {
    const button = collectionButton(name, () => collectionGo(collectionPath + '/' + name));
    button.className = 'collection-folder';
    folders.append(button);
  }
  const directoryList = Qt('collectionFolders');
  directoryList.replaceChildren(folders);
  directoryList.parentElement.hidden = !folder || (!dirs.length && segments.length < 2);
  directoryList.hidden = !dirs.length;

  const files = (recursive ? collectionSearchResults ?? [] : folder?.files ?? []).filter(file =>
    file.name.toLowerCase().includes(query) && (!format || collectionFormat(file) === format));
  files.sort((a, b) => (
    sort === 'size' ? b.size - a.size :
    sort === 'date' ? b.lastModified - a.lastModified :
    sort === 'format' ? collectionNameSort.compare(collectionFormat(a), collectionFormat(b)) : 0
  ) || collectionNameSort.compare(a.name, b.name));

  function select(file, card) {
    collectionGrid.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
    collectionSelected = file;
    card.setAttribute('aria-pressed', 'true');
    Qt('collectionOpen').disabled = false;
  }

  for (const file of files) {
    const card = collectionButton('', () => select(file, card));
    card.className = 'collection-model';
    card.setAttribute('aria-pressed', String(collectionSelected === file));
    card.ondblclick = () => collectionOpen(file);
    card.onkeydown = event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        collectionOpen(file);
      }
    };

    if (layout !== 'list') {
      const preview = document.createElement('span');
      preview.className = 'collection-preview';
      const img = document.createElement('img');
      img.alt = '';
      img.hidden = true;
      preview.append(img);
      card.append(preview);
      jobs.push({ file, card, img });
      card.onpointerenter = event => {
        if (event.pointerType === 'mouse' && !collectionMotion.matches) collectionStartHover(file, preview);
      };
      card.onpointerleave = collectionCancelHover;
    }

    const name = document.createElement('span');
    name.className = 'collection-file-name';
    name.textContent = file.name;
    name.title = file.name;
    const description = document.createElement('span');
    description.className = 'collection-result-name';
    description.append(name);
    if (recursive) {
      const relative = document.createElement('span');
      relative.className = 'collection-result-folder';
      relative.textContent = file.relativeFolder || 'Current folder';
      relative.title = relative.textContent;
      description.append(relative);
    }
    const metadata = document.createElement('span');
    metadata.className = 'collection-metadata';
    const type = document.createElement('span');
    type.className = 'collection-file-type';
    type.textContent = collectionFormat(file);
    metadata.append(type);
    if (layout !== 'small') {
      const size = document.createElement('span');
      size.textContent = file.size >= 1048576 ? (file.size / 1048576).toFixed(1) + ' MB' : Math.ceil(file.size / 1024) + ' KB';
      metadata.append(size);
    }
    if (layout === 'details' || layout === 'list') {
      const date = document.createElement('span');
      date.className = 'collection-file-date';
      date.textContent = new Date(file.lastModified).toLocaleDateString();
      metadata.append(date);
    }
    card.append(description, metadata);
    fragment.append(card);
  }

  const browsingStatus = collectionError || (recursive
    ? collectionSearchNotice || `${files.length} matching models`
    : folder
    ? `${dirs.length} folders / ${files.length} of ${folder.files.length} models`
    : '');
  Qt('collectionStatus').textContent = [collectionSettingsNotice, browsingStatus].filter(Boolean).join(' ');
  const empty = Qt('collectionEmpty');
  empty.hidden = !!files.length || (recursive && collectionSearchNotice === 'Searching subfolders...');
  empty.querySelector('p').textContent = !folder
    ? 'Choose a folder to browse your STL and OBJ models.'
    : query || format ? 'No models match your search or filters.' : 'No STL or OBJ models in this folder.';
  Qt('collectionEmptyPick').hidden = !!folder;
  Qt('collectionPick').hidden = !folder;
  collectionGrid.dataset.layout = layout;
  collectionGrid.replaceChildren(fragment);
  if (!collectionView.hidden && jobs.length) collectionQueueThumbnails(jobs);
  else collectionDirty = jobs.length > 0;
}

function collectionQueueThumbnails(jobs) {
  const controller = new AbortController();
  const { signal } = controller;
  collectionWork = { controller, pending: jobs.length };
  const work = collectionWork;
  const watched = new Map(jobs.map(job => [job.card, job]));
  const visible = new Set();
  let running = false;
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const job = watched.get(entry.target);
      if (!job) continue;
      if (entry.isIntersecting) visible.add(job);
      else visible.delete(job);
    }
    processVisible();
  }, { root: collectionView, rootMargin: '100px' });
  signal.addEventListener('abort', () => observer.disconnect(), { once: true });
  for (const card of watched.keys()) observer.observe(card);

  async function processVisible() {
    if (running) return;
    running = true;
    while (!signal.aborted && visible.size) {
      const job = visible.values().next().value;
      visible.delete(job);
      watched.delete(job.card);
      observer.unobserve(job.card);
      await collectionThumbnail(job, signal);
      work.pending--;
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    running = false;
  }
}

const collectionPreviewSize = 256;
const collectionPreviewLimit = 150 * 1024 * 1024;

async function collectionModelScene(file, signal, still = false) {
  const { buffer, revision } = still && file.id
    ? await collectionDesktop.readPreview(file.id)
    : { buffer: await file.arrayBuffer() };
  if (signal.aborted) return;
  const { geometry } = await parseOrbitModel(buffer, collectionFormat(file) === 'OBJ', signal);
  let material;
  let target;
  function dispose() {
    target?.dispose();
    material?.dispose();
    geometry.dispose();
  }
  try {
    if (signal.aborted) { dispose(); return; }
    geometry.computeBoundingBox();
    const size = geometry.boundingBox.getSize(new N);
    const span = Math.max(size.x, size.y, size.z);
    if (!(span > 0 && Number.isFinite(span))) { dispose(); return; }
    geometry.center();
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    const scene = new cs();
    const camera = new De(35, 1, .01, 100);
    material = new xs({ color: 0xe1dbd0, roughness: .68 });
    const mesh = new Qe(geometry, material);
    mesh.scale.setScalar(2 / span);
    mesh.rotation.x = -Math.PI / 2;
    scene.background = new Ft(0x242d37);
    scene.add(mesh, new Ms(0xdcecff, 0x606376, 1.55));
    const light = new Es(0xffefdf, 3);
    light.position.set(4, 6, 3);
    scene.add(light);
    const startingCamera = new N(3, 2.5, 4).setLength(5.8);
    const up = new N(0, 1, 0);

    const canvas = document.createElement('canvas');
    const edge = collectionPreviewSize;
    canvas.width = canvas.height = edge;
    const context = canvas.getContext('2d');
    const frame = context.createImageData(edge, edge);
    const pixels = new Uint8Array(edge * edge * 4);
    target = new Xe(edge, edge);
    target.texture.colorSpace = Dn.outputColorSpace;
    function draw(angle) {
      camera.position.copy(startingCamera).applyAxisAngle(up, angle);
      camera.lookAt(0, 0, 0);
      const previous = Dn.getRenderTarget();
      try {
        Dn.setRenderTarget(target);
        Dn.render(scene, camera);
        Dn.readRenderTargetPixels(target, 0, 0, edge, edge, pixels);
      } finally {
        Dn.setRenderTarget(previous);
      }
      const stride = edge * 4;
      for (let row = 0; row < edge; row++) {
        frame.data.set(pixels.subarray((edge - row - 1) * stride, (edge - row) * stride), row * stride);
      }
      context.putImageData(frame, 0, 0);
    }
    return { canvas, draw, dispose, revision };
  } catch (error) {
    dispose();
    throw error;
  }
}

async function collectionThumbnail({ file, img }, signal) {
  if (file.size > collectionPreviewLimit) return;
  const key = JSON.stringify([file.webkitRelativePath, file.lastModified, file.size]);
  let model;
  try {
    let thumbnail = file.id
      ? await collectionDesktop.getThumbnail(file.id).catch(() => null)
      : collectionCache.get(key);
    if (signal.aborted) return;
    if (!thumbnail) {
      model = await collectionModelScene(file, signal, true);
      if (!model || signal.aborted) return;
      model.draw(0);
      thumbnail = model.canvas.toDataURL();
      if (file.id) void collectionDesktop.saveThumbnail(file.id, model.revision, thumbnail).catch(() => {});
    }
    if (!file.id) {
      collectionCache.delete(key);
      collectionCache.set(key, thumbnail);
      if (collectionCache.size > 128) collectionCache.delete(collectionCache.keys().next().value);
    }
    img.src = thumbnail;
    img.hidden = false;
  } catch {
    if (!signal.aborted) img.parentElement.title = 'Preview unavailable';
  } finally {
    model?.dispose();
  }
}

function collectionStartHover(file, preview) {
  collectionCancelHover();
  if (file.size > collectionPreviewLimit) return;
  const controller = new AbortController();
  const { signal } = controller;
  collectionHover = controller;
  let model;
  let frameTimer;
  const delay = setTimeout(async () => {
    try {
      model = await collectionModelScene(file, signal);
      if (!model || signal.aborted) { model?.dispose(); return; }
      preview.append(model.canvas);
      const start = performance.now();
      const spin = () => {
        try {
          model.draw((performance.now() - start) / 2200);
        } catch {
          controller.abort();
        }
      };
      spin();
      if (!signal.aborted) frameTimer = setInterval(spin, 80);
    } catch {
      controller.abort();
    }
  }, 350);
  signal.addEventListener('abort', () => {
    clearTimeout(delay);
    clearInterval(frameTimer);
    model?.canvas.remove();
    model?.dispose();
  }, { once: true });
}

try {
  const saved = localStorage.getItem('orbit-collection-layout');
  if ([...collectionLayout.options].some(option => option.value === saved)) collectionLayout.value = saved;
} catch {}
collectionLayout.onchange = () => {
  try { localStorage.setItem('orbit-collection-layout', collectionLayout.value); } catch {}
  collectionDraw();
};
function collectionRenderPins(pins) {
  collectionPins.replaceChildren(new Option('Pinned folders', ''));
  for (const pin of pins) collectionPins.add(new Option(pin.path, pin.id));
  Qt('collectionUnpin').disabled = true;
  Qt('collectionPin').disabled = !collectionPath;
  Qt('collectionPin').textContent = collectionPinned ? 'Unpin folder' : 'Pin folder';
}

async function collectionBrowse(action, { keepScroll = false } = {}) {
  if (collectionLoading) return;
  collectionLoading = true;
  collectionCancelSearch();
  collectionCancelWork();
  Qt('collectionStatus').textContent = 'Reading folder...';
  try {
    const result = await action();
    if (!result) return;
    collectionError = '';
    collectionSettingsNotice = result.notice || '';
    collectionRootLabel = result.last.label;
    const path = ['root', ...result.last.trail].join('/');
    const files = result.files.map(file => collectionNativeFile(file, path));
    collectionFolders = new Map([[path, { dirs: result.dirs, files }]]);
    collectionPinned = result.pinned;
    collectionPath = path;
    collectionSelected = null;
    if (!keepScroll) collectionView.scrollTop = 0;
    collectionRenderPins(result.pins);
  } catch {
    collectionError = 'This folder is unavailable. Reconnect the drive or choose another folder.';
  } finally {
    collectionLoading = false;
    collectionUpdateSearch();
  }
}

async function collectionChangePin(enabled, id) {
  if (collectionLoading) return;
  collectionLoading = true;
  try {
    const state = await collectionDesktop.pin(enabled, id);
    collectionPinned = state.pinned;
    collectionSettingsNotice = state.notice || '';
    collectionRenderPins(state.pins);
    if (collectionSettingsNotice) Qt('collectionStatus').textContent = collectionSettingsNotice;
  } catch {
    Qt('collectionStatus').textContent = 'Could not save your pinned folders.';
  } finally {
    collectionLoading = false;
  }
}

Qt('collectionPick').onclick = () => {
  if (collectionDesktop) void collectionBrowse(collectionDesktop.choose);
  else Qt('collectionInput').click();
};
if (collectionDesktop) {
  collectionPins.closest('.collection-pinned').hidden = false;
  collectionPins.hidden = Qt('collectionPin').hidden = Qt('collectionUnpin').hidden = false;
  collectionPins.onchange = () => {
    if (!collectionPins.value) return;
    Qt('collectionUnpin').disabled = false;
    void collectionBrowse(() => collectionDesktop.browse(collectionPins.value));
  };
  Qt('collectionPin').onclick = () => collectionChangePin(!collectionPinned);
  Qt('collectionUnpin').onclick = () => collectionChangePin(false, collectionPins.value);
}
Qt('collectionEmptyPick').onclick = () => Qt('collectionPick').click();
Qt('collectionInput').onchange = event => {
  if (!event.target.files.length) return;
  collectionFolders = collectionIndex(event.target.files);
  collectionCache.clear();
  event.target.value = '';
  collectionGo(collectionFolders.keys().next().value ?? '');
};
Qt('collectionUp').onclick = () => collectionGo(collectionPath.slice(0, collectionPath.lastIndexOf('/')));
Qt('collectionOpen').onclick = () => collectionOpen(collectionSelected);
function collectionNativeFile(file, path) {
  return {
    ...file,
    webkitRelativePath: JSON.stringify([collectionRootLabel, path, file.relativeFolder || '', file.name]),
    arrayBuffer: () => collectionDesktop.read(file.id),
  };
}

function collectionCancelSearch() {
  clearTimeout(collectionSearchTimer);
  collectionSearchRequest++;
  if (collectionDesktop) void collectionDesktop.cancelSearch().catch(() => {});
  if (collectionSearchResults?.includes(collectionSelected)) collectionSelected = null;
  collectionSearchResults = undefined;
  collectionSearchNotice = '';
}

function collectionUpdateSearch() {
  if (collectionLoading) return;
  collectionCancelSearch();
  const query = collectionSearchInput.value.trim();
  collectionSearchInput.placeholder = collectionRecursive.checked ? 'Search this folder and subfolders' : 'Search this folder';
  if (!collectionRecursive.checked || !query || !collectionPath || collectionError) {
    collectionDraw();
    return;
  }
  if (!collectionDesktop) {
    collectionSearchResults = [];
    for (const [path, folder] of collectionFolders) {
      if (path !== collectionPath && !path.startsWith(collectionPath + '/')) continue;
      const relativeFolder = path.slice(collectionPath.length + 1);
      for (const file of folder.files) collectionSearchResults.push({
        name: file.name, size: file.size, lastModified: file.lastModified, relativeFolder,
        webkitRelativePath: file.webkitRelativePath, arrayBuffer: () => file.arrayBuffer(),
      });
    }
    collectionDraw();
    return;
  }
  const request = collectionSearchRequest;
  const path = collectionPath;
  collectionSearchNotice = 'Searching subfolders...';
  collectionDraw();
  collectionSearchTimer = setTimeout(async () => {
    try {
      const result = await collectionDesktop.search(query, Qt('collectionFormat').value);
      if (request !== collectionSearchRequest || !result) return;
      collectionSearchResults = result.files.map(file => collectionNativeFile(file, path));
      collectionSearchNotice = result.skipped
        ? `${result.files.length} matching models. Could not read ${result.skipped} folders.`
        : '';
    } catch {
      if (request !== collectionSearchRequest) return;
      collectionSearchNotice = 'Could not search this folder.';
    }
    collectionDraw();
  }, 180);
}

collectionSearchInput.oninput = collectionUpdateSearch;
collectionRecursive.onchange = collectionUpdateSearch;
Qt('collectionFormat').onchange = () => {
  if (collectionRecursive.checked) collectionUpdateSearch();
  else collectionDraw();
};
Qt('collectionSort').onchange = collectionDraw;
collectionView.addEventListener('scroll', collectionCancelHover, { passive: true });
collectionMotion.addEventListener('change', collectionCancelHover);
new MutationObserver(() => {
  if (collectionView.hidden) collectionCancelWork();
  else if (collectionDesktop && !collectionDesktopReady) {
    collectionDesktopReady = true;
    void collectionBrowse(async () => {
      const state = await collectionDesktop.state();
      collectionSettingsNotice = state.notice || '';
      collectionRenderPins(state.pins);
      return state.last ? collectionDesktop.browse('last') : null;
    });
  } else if (collectionDesktop && collectionPath) {
    void collectionBrowse(() => collectionDesktop.browse('last'), { keepScroll: true });
  } else if (collectionDirty || !collectionPath) collectionDraw();
}).observe(collectionView, { attributes: true, attributeFilter: ['hidden'] });
