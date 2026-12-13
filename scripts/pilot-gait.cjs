function advancePilotStride(gait, distance, worldLegLength, sprinting) {
  // Blend over distance so releasing Shift at rest cannot advance a leg.
  const step = Math.min(1, distance / worldLegLength * 1.5);
  const target = Number(sprinting);
  gait.sprint += Math.sign(target - gait.sprint) * Math.min(step, Math.abs(target - gait.sprint));

  const stride = worldLegLength * (1.04 + 0.30 * gait.sprint);
  gait.phase = (gait.phase + distance / stride) % 1;
  return stride;
}

function pilotLegPhase(gait, legOffset, index) {
  // Only the hind pair changes its offset between a walk and a sprint.
  const offset = gait.creature && index >= 2 ? legOffset - 0.25 * gait.sprint : legOffset;
  return (gait.phase + offset) % 1;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { advancePilotStride, pilotLegPhase };
}
