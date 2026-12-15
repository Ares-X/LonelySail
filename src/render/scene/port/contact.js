import * as T from 'three';

// Bake the footprint of the assembled static district once, in metres.
// Boot movement has its own anchors. Keep upper floors and rigging out.
export function quayContact() {
  const resolution = 48,
    span = 24,
    size = span * resolution;
  function surface() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    return canvas.getContext('2d');
  }
  const mask = surface(),
    result = surface();
  const texture = new T.CanvasTexture(result.canvas);
  texture.flipY = false;
  texture.generateMipmaps = false;
  texture.minFilter = T.LinearFilter;
  function bake(root, x=0, y=0, z=0) {
    mask.clearRect(0, 0, size, size);
    mask.save();
    mask.scale(resolution, resolution);
    mask.translate(12-x, 7-z);
    mask.lineWidth = 0.025;
    mask.lineJoin = 'round';
    mask.fillStyle = mask.strokeStyle = 'white';
    for (const mesh of root.children) {
      if (!mesh.isMesh || mesh.material.name === 'deck') continue;
      const p = mesh.geometry.attributes.position.array;
      const indices=mesh.geometry.index?.array, cut=mesh.geometry.attributes.surface;
      // The study is non-indexed, the voyage uses indexed berth coordinates.
      for(let j=0;j<(indices?indices.length:p.length/3);j+=3) {
        const i=indices?indices[j]*3:j*3;
        if(p[i+2]<z-6 || p[i+2]>z+17 || Math.abs(p[i]-x)>12)continue;
        const kind=cut?.getZ(i/3);
        if(kind<0 || kind===6)continue;
        const b=indices?indices[j+1]*3:i+3, c=indices?indices[j+2]*3:i+6;
        const low=Math.min(p[i+1],p[b+1],p[c+1])-y;
        const high=Math.max(p[i+1],p[b+1],p[c+1])-y;
        if(low>.18 || high<.015)continue;
        mask.beginPath();
        mask.moveTo(p[i], p[i+2]);
        mask.lineTo(p[b], p[b+2]);
        mask.lineTo(p[c], p[c+2]);
        mask.closePath();
        mask.fill();
        mask.stroke();
      }
    }
    mask.restore();
    result.save();
    result.fillStyle = 'black';
    result.fillRect(0, 0, size, size);
    for (const [metres, strength] of [
      [0.37, 0.77],
      [0.09, 0.82],
    ]) {
      result.filter = 'blur(' + metres * resolution + 'px)';
      result.globalAlpha = strength;
      result.drawImage(mask.canvas, 0, 0);
    }
    result.restore();
    texture.needsUpdate = true;
  }
  return { bake, texture };
}
