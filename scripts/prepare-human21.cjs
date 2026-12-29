'use strict';

// The scale guide is optional. Convert its static triangle indices once at
// build time and leave both buffers packed until the guide is first enabled.
module.exports = function prepareHuman21(source) {
  const start = "{const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer;const p=new Int16Array(decode('";
  const split = "')),ix=new Uint32Array(decode('";
  const end = "'));const g=new Ce();g.setAttribute('position',new le(Float32Array.from(p,v=>v/30000),3));g.setIndex(Array.from(ix));g.computeVertexNormals();human74.add(new Qe(g,humanMat74));}";
  const visibility = "human74.visible=q72('human76').checked;";
  const first = source.indexOf(start);
  const middle = source.indexOf(split, first + start.length);
  const last = source.indexOf(end, middle + split.length);
  // The primary guide, cached guide and comparison pass must all use the
  // same lazy object so that bounds are correct on its first visible frame.
  if (first < 0 || middle < 0 || last < 0 || source.lastIndexOf(start) !== first ||
      source.split(visibility).length !== 4) {
    throw Error('Missing or ambiguous human scale guide anchors');
  }
  const positions = source.slice(first + start.length, middle);
  const indices = source.slice(middle + split.length, last);
  const vertices = Buffer.from(positions, 'base64').length / 6;
  const data = Buffer.from(indices, 'base64');
  if (!vertices || !Number.isInteger(vertices) || !data.length || data.length % 12) {
    throw Error('Invalid human scale guide geometry');
  }
  // WebGL reserves 65535 for primitive restart in a 16-bit index buffer.
  const small = vertices <= 65535;
  const packed = small ? Buffer.alloc(data.length / 2) : data;
  for (let offset = 0; offset < data.length; offset += 4) {
    const index = data.readUInt32LE(offset);
    if (index >= vertices) throw Error('Human scale guide index out of range');
    if (small) packed.writeUInt16LE(index, offset / 2);
  }
  const lazy = `
function syncHuman21(){
  const show=q72('human76').checked;
  if(show&&!human74.children.length){
    const p=new Int16Array(sceneBytes13('${positions}').buffer);
    const ix=new ${small ? 'Uint16Array' : 'Uint32Array'}(sceneBytes13('${packed.toString('base64')}').buffer);
    const g=new Ce();
    g.setAttribute('position',new Oe(sceneFloats13(p,30000),3));
    g.setIndex(new Oe(ix,1));
    g.computeVertexNormals();
    human74.add(new Qe(g,humanMat74));
  }
  human74.visible=show;
}
`;
  return (source.slice(0, first) + lazy + source.slice(last + end.length))
    .replaceAll(visibility, 'syncHuman21();');
};
