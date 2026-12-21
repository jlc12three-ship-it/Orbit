// Track time for which the renderer could actually service callbacks.
// Software GPU work can block the event loop for several seconds. A delayed
// timer is not evidence that a texture failed. Keep a hard wall-clock bound.
function sceneBudget20(remaining, elapsed, age, limit) {
  return Math.min(remaining - Math.min(elapsed, 1000), Math.min(60000, limit * 5) - age);
}
function sceneDeadline(task, label, limit = 12000) {
  const start = performance.now();
  let timer, last = start, remaining = limit;
  return Promise.race([
    Promise.resolve().then(task),
    new Promise((_, reject) => {
      const check = () => {
        const now = performance.now();
        remaining = sceneBudget20(remaining, now - last, now - start, limit);
        last = now;
        if (remaining <= 0) reject(new Error(label + ' timed out'));
        else timer = setTimeout(check, Math.min(remaining, 1000));
      };
      timer = setTimeout(check, Math.min(limit, 1000));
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
  module.exports = { sceneBudget20, sceneDeadline, sceneTextureRequest };
}
