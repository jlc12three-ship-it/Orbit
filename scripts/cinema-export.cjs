const cinemaByteLimit = 256 * 1024 * 1024;

function cinemaExportBudget(limit = cinemaByteLimit) {
  let used = 0;
  return {
    add(bytes) {
      if (bytes > limit - used) throw Error('Video exceeds the export memory limit. Try a shorter loop or lower resolution.');
      used += bytes;
    },
  };
}

function waitForCinemaExport(result, signal) {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort, { once: true });
    Promise.resolve(result).then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { cinemaExportBudget, waitForCinemaExport };
}
