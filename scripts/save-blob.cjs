// On the desktop, a save is complete only after the native writer has flushed
// and committed the entire file. Standalone HTML retains browser downloads.
async function saveOrbitBlob(blob, filename, kind, signal, progress = () => {}) {
  signal?.throwIfAborted();
  const desktop = globalThis.orbitNativeSave;
  if (!desktop) {
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = filename;
    try { link.click(); } finally { setTimeout(() => URL.revokeObjectURL(url), 60000); }
    return 'download';
  }
  const session = await desktop.begin(kind, filename, blob.size);
  if (!session) return 'cancelled';
  let committed = false;
  try {
    signal?.throwIfAborted();
    const chunkSize = 1024 * 1024;
    for (let offset = 0; offset < blob.size; offset += chunkSize) {
      signal?.throwIfAborted();
      const data = await blob.slice(offset, offset + chunkSize).arrayBuffer();
      signal?.throwIfAborted();
      const written = await desktop.write(session.id, offset, data);
      if (written !== offset + data.byteLength) throw Error('The desktop save returned an unexpected byte count.');
      progress(written, blob.size);
    }
    signal?.throwIfAborted();
    committed = await desktop.finish(session.id);
    if (!committed) throw Error('The output file could not be committed.');
    return 'saved';
  } finally {
    if (!committed) await desktop.cancel(session.id).catch(() => {});
  }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { saveOrbitBlob };
