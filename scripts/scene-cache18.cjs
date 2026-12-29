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

// The packed ground maps are simple lossy VP8 WebPs. Read their dimensions
// before decoding so that a sky panorama never gets resized into a square.
function groundWebp18(bytes) {
  if (bytes.byteLength < 30) return false;
  const head = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return head.getUint32(0) === 0x52494646 && head.getUint32(8) === 0x57454250 && // RIFF WEBP
    head.getUint32(12) === 0x56503820 && // VP8
    bytes[23] === 0x9d && bytes[24] === 1 && bytes[25] === 0x2a &&
    (head.getUint16(26, true) & 0x3fff) === 4096 && (head.getUint16(28, true) & 0x3fff) === 4096;
}

function photoCanvas18(image, size) {
  // A canvas follows the existing HTMLImageElement upload path. Three
  // applies flipY and the diffuse colour space once at texture upload.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', {alpha:false, colorSpace:'srgb'});
  if (!ctx) return null;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, size, size);
  return canvas;
}

// The native files use the same relative layout inside the Windows ASAR
// and in an unpacked desktop app. Build output lives one level deeper in dev.
function sceneURL21(file){
  const base=location.pathname.includes('/renderer/generated/')?'../assets/':'assets/';
  return new URL(base+file,location.href).href;
}
async function localPhoto21(id,limit){
  if(!/^ph-[\w-]+$/.test(id))throw Error('Unexpected scene photo');
  const url=suffix=>sceneURL21(id+suffix+'.webp');
  const square = /_(Diffuse|nor_gl|arm)$/.test(id);
  if(square && (limit===1024 || limit===2048)){
    try{
      const img=await sceneImage(url('-'+limit),'Scene tier photo');
      if(img.naturalWidth===limit && img.naturalHeight===limit)return img;
    }catch{
      // An unavailable or corrupt working size must not break the scene.
    }
  }
  const img=await sceneImage(url(''),'Original scene photo');
  if(square && img.naturalWidth>limit)return photoCanvas18(img,limit)||img;
  return img;
}

async function photoImage18(data) {
  if (data?.localPhoto21) return localPhoto21(data.localPhoto21,data.limit);
  if (typeof data !== 'string') return data; // Already decoded snow tile.
  const bytes = sceneBytes13(data);
  const blob = new Blob([bytes], {type:'image/webp'});
  const limit = photoLimit18(sceneTier13());
  if (groundWebp18(bytes) && typeof createImageBitmap === 'function') {
    const size = Math.min(limit, 4096);
    const canvas = await sceneDeadline(async () => {
      let bitmap;
      try {
        const options = {colorSpaceConversion:'none', premultiplyAlpha:'none'};
        if (size < 4096) Object.assign(options, {resizeWidth:size, resizeHeight:size, resizeQuality:'high'});
        bitmap = await createImageBitmap(blob, options);
        return photoCanvas18(bitmap, size);
      } catch {
        // Some decoders lack WebP bitmap or resize support.
        return null;
      } finally {
        bitmap?.close();
      }
    }, 'Scene photo decode', 45000);
    if (canvas) return canvas;
  }
  // Keep native dimensions for panoramas and use the standard decoder
  // for new WebP formats. Never retain a multi-megabyte data URL.
  const url = URL.createObjectURL(blob);
  try {
    const image = await sceneImage(url, 'Scene photo decode');
    if (image.naturalWidth !== image.naturalHeight || image.naturalWidth <= limit) return image;
    return photoCanvas18(image, limit) || image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

if (typeof module !== 'undefined') module.exports = {propReader18, tileReader18, photoLimit18, groundWebp18};
