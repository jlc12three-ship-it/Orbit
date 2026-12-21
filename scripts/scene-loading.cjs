function sceneDeadline(task, label, limit = 12000) {
  // A slow shader compile can block the renderer event loop longer than
  // the entire deadline. Give pending IPC and image callbacks one short
  // grace period if the timer itself was delayed. Never restart the read.
  const start = performance.now();
  let timer;
  return Promise.race([
    Promise.resolve().then(task),
    new Promise((_, reject) => {
      const fail = () => reject(new Error(label + ' timed out'));
      timer = setTimeout(() => {
        if (performance.now() - start > limit + 250) timer = setTimeout(fail, 2500);
        else fail();
      }, limit);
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
