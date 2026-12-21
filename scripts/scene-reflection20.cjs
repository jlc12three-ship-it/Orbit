// Use the full panorama for the photographic sky. Lighting needs only a
// filtered environment. A 4096-wide PMREM source creates two very large
// temporary half-float targets before producing the final reflection map.
function reflectionSource20(source, tier, makeCanvas, makeTexture) {
  const width = {performance:512, standard:1024, cinematic:2048}[tier] || 1024;
  if (source.image.width <= width) return source;
  const canvas = makeCanvas();
  canvas.width = width;
  canvas.height = width / 2;
  const ctx = canvas.getContext('2d', {alpha:false});
  if (!ctx) return source;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source.image, 0, 0, width, width / 2);
  const light = makeTexture(canvas);
  light.mapping = source.mapping;
  light.colorSpace = source.colorSpace;
  light.needsUpdate = true;
  const dispose = () => {
    source.removeEventListener('dispose', dispose);
    light.dispose();
    canvas.width = canvas.height = 1;
  };
  source.addEventListener('dispose', dispose);
  return light;
}
if (typeof module !== 'undefined') module.exports={reflectionSource20};
