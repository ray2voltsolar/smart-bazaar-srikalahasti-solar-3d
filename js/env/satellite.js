import { bitmapLevels, completeMips } from './util.js';

const assets = new URL('../../', import.meta.url);
async function read(path) {
  const response = await fetch(new URL(path, assets));
  if (!response.ok) throw new Error(path + ' ' + response.status);
  return response;
}

export async function readSurvey() {
  return (await read('assets/sat.json')).json();
}

async function decode({THREE, maxAnisotropy}, path) {
  let texture;
  if (typeof createImageBitmap === 'function') {
    const blob = await (await read(path)).blob();
    try {
      const image = await createImageBitmap(blob, {imageOrientation: 'flipY'});
      const levels = await bitmapLevels(image);
      texture = new THREE.Texture(image);
      texture.flipY = false;
      texture.mipmaps = levels;
      texture.generateMipmaps = false;
      // Keep the pyramid available for a WebGL context restoration.
      texture.addEventListener('dispose', () => levels.forEach(level => level.close()));
    } catch { /* Some mobile browsers lack bitmap resizing. */ }
  }
  if (!texture) texture = completeMips(await new THREE.TextureLoader().loadAsync(new URL(path, assets).href));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = Math.min(8, maxAnisotropy || 1);
  texture.needsUpdate = true;
  return texture;
}

export async function loadImagery(ctx, survey, apply) {
  if (!survey) return {ok: false};
  const results = await Promise.allSettled(['z17', 'z18'].map(async key => {
    const {file, minX, minY, maxX, maxY} = survey[key];
    const texture = await decode(ctx, file);
    // The survey extents already incorporate the ground registration correction.
    apply(key, texture, new ctx.THREE.Vector4(minX, minY, maxX-minX, maxY-minY));
  }));
  return {ok: results.every(result => result.status === 'fulfilled')};
}
