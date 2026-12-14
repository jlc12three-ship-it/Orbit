function sceneDeadline(task, label, limit = 12000) {
  let timer;
  return Promise.race([
    Promise.resolve().then(task),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(label + ' timed out')), limit);
    }),
  ]).finally(() => clearTimeout(timer));
}

function sceneTextureRequest(cache, key, load, onRetry) {
  if (!cache.has(key)) {
    const request = Promise.resolve().then(load).catch(error => {
      onRetry(error);
      return load();
    }).catch(error => {
      if (cache.get(key) === request) cache.delete(key);
      throw error;
    });
    cache.set(key, request);
  }
  return cache.get(key);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { sceneDeadline, sceneTextureRequest };
}
