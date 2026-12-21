// Store only immutable packed source strings. Each scene owns its mutable
// model rows, material clones, buffers and textures, including on cache hits.
function propReader18(read, limit = 44 * 1024 * 1024) {
  const recent = new Map();
  let bytes = 0;
  return id => {
    let entry = recent.get(id);
    if (entry) {
      recent.delete(id);
      recent.set(id, entry);
    } else {
      const data = read(id);
      if (!data) throw Error('Missing scene asset: ' + id);
      entry = { value: JSON.parse(data), size: data.length };
      if (entry.size <= limit) {
        while (bytes + entry.size > limit) {
          const oldest = recent.keys().next().value;
          bytes -= recent.get(oldest).size;
          recent.delete(oldest);
        }
        recent.set(id, entry);
        bytes += entry.size;
      }
    }
    const value = entry.value;
    return { ...value, models: value.models?.map(row => row.slice()) };
  };
}

// All installed tiles are verified 1k JPEGs. Share image decodes across
// props, ground detail and snow. Each sampler owns its own UV transforms.
// Keep two full materials warm, with no retained GPU handles.
function tileReader18(load, capacity = 6) {
  const recent = new Map();
  return (key, field) => {
    const id = 'tile15_' + key + '_' + field;
    let request = recent.get(id);
    if (request) recent.delete(id);
    else {
      request = Promise.resolve().then(() => load(id)).catch(error => {
        if (recent.get(id) === request) recent.delete(id);
        throw error;
      });
    }
    recent.set(id, request);
    if (recent.size > capacity) recent.delete(recent.keys().next().value);
    return request;
  };
}

function photoLimit18(tier) {
  return tier === 'performance' ? 1024 : tier === 'standard' ? 2048 : Infinity;
}

async function photoImage18(data) {
  if (typeof data !== 'string') return data; // Already decoded snow tile.
  const image = await sceneImage('data:image/webp;base64,' + data, 'Scene photo decode');
  const limit = photoLimit18(sceneTier13());
  // Panoramas are reused for background and reflections at all tiers.
  if (image.naturalWidth !== image.naturalHeight || image.naturalWidth <= limit) return image;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = limit;
  const ctx = canvas.getContext('2d', {alpha:false});
  if (!ctx) return image;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, limit, limit);
  return canvas;
}

if (typeof module !== 'undefined') module.exports = {propReader18, tileReader18, photoLimit18};
