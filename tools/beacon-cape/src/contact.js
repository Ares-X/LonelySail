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
  function bake(root) {
    mask.clearRect(0, 0, size, size);
    mask.save();
    mask.scale(resolution, resolution);
    mask.translate(12, 7);
    mask.lineWidth = 0.025;
    mask.lineJoin = 'round';
    mask.fillStyle = mask.strokeStyle = 'white';
    for (const mesh of root.children) {
      if (!mesh.isMesh || mesh.material.name === 'deck') continue;
      const p = mesh.geometry.attributes.position.array;
      // Packed root geometry is non-indexed and already in pier space.
      for (let i = 0; i < p.length; i += 9) {
        const low = Math.min(p[i + 1], p[i + 4], p[i + 7]);
        const high = Math.max(p[i + 1], p[i + 4], p[i + 7]);
        if (low > 0.18 || high < 0.015 || p[i + 2] < -6 || Math.abs(p[i]) > 12) continue;
        mask.beginPath();
        mask.moveTo(p[i], p[i + 2]);
        mask.lineTo(p[i + 3], p[i + 5]);
        mask.lineTo(p[i + 6], p[i + 8]);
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
