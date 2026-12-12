let activeOrbitModelParse = null;

function cancelOrbitModelParse() {
  activeOrbitModelParse?.();
}

function parseOrbitModel(buffer, isObj) {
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
      activeOrbitModelParse = null;
    }
    activeOrbitModelParse = () => {
      finish();
      reject(new Error('Model load replaced by a newer request.'));
    };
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
      finish();
      if (data.error) {
        reject(new Error(data.error));
        return;
      }
      try {
        const raw = data.geometry;
        const geometry = new Ce();
        for (const [name, attribute] of Object.entries(raw.attributes)) {
          geometry.setAttribute(name, new le(attribute.array, attribute.itemSize));
        }
        geometry.boundingBox = new Vn(new N(...data.min), new N(...data.max));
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
      worker.postMessage({ buffer, isObj }, [buffer]);
    } catch (error) {
      finish();
      reject(error);
    }
  });
}
