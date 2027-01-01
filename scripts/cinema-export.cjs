const cinemaByteLimit = 256 * 1024 * 1024;

function cinemaExportBudget(limit = cinemaByteLimit) {
  if (!Number.isSafeInteger(limit) || limit < 1) throw Error('Invalid export memory limit.');
  let used = 0;
  return {
    add(bytes) {
      if (!Number.isSafeInteger(bytes) || bytes < 0) throw Error('Invalid encoded video size.');
      if (bytes > limit - used) throw Error('Video exceeds the export memory limit. Try a shorter loop or lower resolution.');
      used += bytes;
    },
  };
}

function waitForCinemaExport(result, signal, timeoutMs = 120000, description = 'Video encoder stopped responding.') {
  return new Promise((resolve, reject) => {
    let settled = false, timer;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      callback(value);
    };
    const abort = () => finish(reject, signal.reason);
    if (signal?.aborted) abort();
    else {
      signal?.addEventListener('abort', abort, { once: true });
      timer = setTimeout(() => finish(reject, Error(description)), timeoutMs);
    }
    // Always handle the underlying promise, even if cancellation already won.
    Promise.resolve(result).then(value => finish(resolve, value), error => finish(reject, error));
  });
}

async function waitForCinemaQueue(encoder, signal, getFailure, {
  maxQueued = 6, stallMs = 30000, now = () => performance.now(),
  wait = () => new Promise(resolve => setTimeout(resolve, 4)),
} = {}) {
  let last = encoder.encodeQueueSize, progressAt = now();
  while (encoder.encodeQueueSize > maxQueued) {
    signal.throwIfAborted();
    const failure = getFailure();
    if (failure) throw failure;
    if (encoder.state === 'closed') throw Error('Video encoder closed unexpectedly.');
    if (encoder.encodeQueueSize < last) progressAt = now();
    last = encoder.encodeQueueSize;
    if (now() - progressAt >= stallMs) throw Error('Video encoder queue stopped making progress. Try a lower resolution.');
    await waitForCinemaExport(wait(), signal, stallMs);
  }
  signal.throwIfAborted();
  const failure = getFailure();
  if (failure) throw failure;
}

// Cleanup is best-effort per operation, not one long finally block. A failure
// restoring GPU resources must not prevent controls or stream tracks recovering.
function runCinemaCleanup(actions) {
  let firstError;
  for (const action of actions) {
    try { action(); } catch (error) { firstError ||= error; }
  }
  return firstError;
}

function cinemaSavedMessage(result, offline) {
  if (result === 'cancelled') return 'Video save cancelled.';
  if (result === 'download') return 'Video download started.';
  return offline ? 'Video exported (60 FPS).' : 'Video exported.';
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { cinemaExportBudget, waitForCinemaExport, waitForCinemaQueue, runCinemaCleanup, cinemaSavedMessage };
}
