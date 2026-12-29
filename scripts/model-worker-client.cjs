let activeOrbitModelParse = null;

function cancelOrbitModelParse() {
  activeOrbitModelParse?.();
}

function parseOrbitModel(buffer, isObj, signal, showStage) {
  if (signal?.aborted) return Promise.reject(new Error("Model load cancelled."));
  const prepareForViewer = Boolean(showStage);
  let worker;
  const url = URL.createObjectURL(new Blob([orbitModelWorkerProgram], { type: 'text/javascript' }));
  try {
    worker = new Worker(url);
  } catch {
    return Promise.resolve({ geometry: isObj ? parseOrbitOBJ(buffer) : new ka().parse(buffer), buffer });
  } finally {
    URL.revokeObjectURL(url);
  }

  return new Promise((resolve, reject) => {
    function finish() {
      worker.terminate();
      signal?.removeEventListener('abort', cancel);
      if (activeOrbitModelParse === cancel) activeOrbitModelParse = null;
    }
    function cancel() {
      finish();
      reject(new Error('Model load replaced by a newer request.'));
    }
    if (signal) signal.addEventListener('abort', cancel, { once: true });
    else activeOrbitModelParse = cancel;
    worker.onerror = event => {
      event.preventDefault();
      finish();
      reject(new Error('The model parser worker failed.'));
    };
    worker.onmessageerror = () => {
      finish();
      reject(new Error('Could not read the parsed mesh.'));
    };
    worker.onmessage = ({ data }) => {
      if (data.stage) {
        showStage?.(data.stage);
        return;
      }
      finish();
      if (data.error) {
        reject(new Error(data.error));
        return;
      }
      try {
        const raw = data.geometry;
        const geometry = new Ce();
        for (const [name, attribute] of Object.entries(raw.attributes)) {
          // Worker transfer already gives this window sole ownership of the floats.
          const Attribute = attribute.array instanceof Float32Array ? Oe : le;
          geometry.setAttribute(name, new Attribute(attribute.array, attribute.itemSize));
        }
        geometry.boundingBox = new Vn(new N(...data.min), new N(...data.max));
        if (data.radius !== undefined) geometry.boundingSphere = new ai(new N(), data.radius);
        geometry.groups = raw.groups;
        geometry.userData = raw.userData;
        if (raw.hasColors) {
          geometry.hasColors = true;
          geometry.alpha = raw.alpha;
        }
        resolve({ geometry, buffer: data.buffer });
      } catch (error) {
        reject(error);
      }
    };
    try {
      worker.postMessage({ buffer, isObj, prepareForViewer }, [buffer]);
    } catch (error) {
      finish();
      reject(error);
    }
  });
}
