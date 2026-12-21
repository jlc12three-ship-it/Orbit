// A single asset read may take longer than the budget. Yield before starting
// another one and recheck scene ownership and input on each continuation.
function drainForest19(queue, now, onError, budget = 6) {
  const end = now() + budget;
  while (queue.length) {
    const job = queue.shift();
    try { job(); } catch (error) { onError(error); }
    if (now() >= end) break;
  }
  return queue.length === 0;
}

function forestTiming19(firstFrameMs) {
  // On slow (including software) renderers, allowing a few presentation
  // intervals for the first camera gesture avoids queueing a full frame
  // while the preview is still being presented.
  const clamp = (n,min,max) => Math.min(max,Math.max(min,Math.round(n)));
  return {
    begin: clamp(firstFrameMs * .65, 32, 620),
    idle: clamp(firstFrameMs * 1.6, 240, 1250),
    finish: clamp(firstFrameMs * 1.25, 48, 1050)
  };
}
if (typeof module !== 'undefined') module.exports={drainForest19,forestTiming19};
