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

function pilotLateralLanding(offset, pairWidth) {
  const width = Math.abs(pairWidth);
  const outward = Math.sign(pairWidth);
  // Sideways steps have more room outward than toward the paired foot.
  return Math.max(-width * 0.32, Math.min(width * 0.9, offset * outward)) * outward;
}

function settlePilotPawHeight(height, restHeight, dt) {
  return restHeight + (height - restHeight) * Math.exp(-18 * dt);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { advancePilotStride, pilotLegPhase, pilotLateralLanding, settlePilotPawHeight };
}
