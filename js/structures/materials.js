import * as THREE from 'three';
import { surface, notice, posterStrip, pressedMetal, yardMesh, printedBanner } from './textures.js';

export function* makeMaterials(ctx) {
  const mats={};
  function material(key, settings={}, cast=true) {
    mats[key]={material:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.86,envMapIntensity:.32,...settings}),cast};
    mats[key].material.name='Market street / '+key;
  }
  const high=ctx.textureQuality==='high', aniso=ctx.maxAnisotropy;
  material('plaster',{map:surface('stucco',high,aniso)}); yield;
  material('concrete',{map:surface('boards',high,aniso)}); yield;
  material('limewash',{map:surface('limewash',high,aniso)});yield;
  material('sheet',{map:surface('zinc',high,aniso),side:THREE.DoubleSide,roughness:.8,metalness:.22}); yield;
  material('steel',{roughness:.62,metalness:.28});material('paint');
  material('cloth',{map:surface('cloth',high,aniso),side:THREE.DoubleSide,roughness:.98});yield;
  material('marketTarp',{map:surface('marketTarp',high,aniso),side:THREE.DoubleSide,roughness:.97});yield;
  material('elevation',{map:surface('elevation',high,aniso),roughness:.97});yield;
  material('wire',{roughness:.86},false);
  material('roofMetal',{map:pressedMetal(true,aniso),side:THREE.DoubleSide,metalness:.18});yield;
  material('shutters',{map:pressedMetal(false,aniso),metalness:.17});yield;
  material('notice',{map:notice(aniso)},false);
  material('posters',{map:posterStrip(aniso)},false);
  material('banner',{map:printedBanner(aniso)},false);
  material('meshFence',{map:yardMesh(aniso),side:THREE.DoubleSide,alphaTest:.36,metalness:.25},false);
  return mats;
}
