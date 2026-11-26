import { makeCanvas, canvasTexture, rng } from './util.js';

// Assumed parking provision. Both sets of bays use the same positions as their paint.
export function forecourtParking({COMPOUND:{forecourt:f}}) {
  const bikes=[], cars=[];
  for(const start of [f.u0+.86, f.u1-10.8]) for(let i=0;i<4;i++)
    bikes.push({u:start+i*1.28,v:f.v1-1.20,angle:1.08}); // assumed angled two-wheeler stands
  cars.push({u:f.u1-2.25,v:f.v1-3.10,angle:Math.PI/2}); // assumed inward-facing bay on the east half
  return {bikes,cars};
}

// A separate metre-scaled paint layer keeps narrow worn stripes legible at pedestrian distances.
export function courtWear({THREE,site,maxAnisotropy}) {
  const f=site.COMPOUND.forecourt, {bikes,cars}=forecourtParking(site),r=rng(23601);
  const c=makeCanvas(1024,512),g=c.getContext('2d');
  const su=c.width/(f.u1-f.u0),sv=c.height/(f.v1-f.v0);
  g.setTransform(su,0,0,-sv,-f.u0*su,f.v1*sv);
  function stroke(u,v,angle,length,width) {
    const du=Math.cos(angle)*length/2,dv=Math.sin(angle)*length/2;
    g.beginPath();g.moveTo(u-du,v-dv);g.lineTo(u+du,v+dv);g.lineWidth=width;g.stroke();
  }
  function dust(x,y,ru,rv,strength) {
    g.save();g.translate(x,y);g.scale(ru,rv);
    const haze=g.createRadialGradient(0,0,0,0,0,1);
    haze.addColorStop(0,'rgba(178,159,129,'+strength+')');haze.addColorStop(1,'rgba(178,159,129,0)');
    g.fillStyle=haze;g.fillRect(-1,-1,2,2);g.restore();
  }
  for(let i=0;i<100;i++) dust(f.u0+(f.u1-f.u0)*r(),f.v0+(f.v1-f.v0)*r(),.3+r()*2.8,.2+r()*1.3,.05+.12*r());
  // Accumulated dust at the threshold and dusty runout near the road.
  for(let i=0;i<70;i++) dust(f.u0+(f.u1-f.u0)*r(),i%2?f.v0+.5:f.v1,1.4+r(),.35+r(),.16);
  g.strokeStyle='rgba(222,215,185,.80)';g.lineCap='butt';
  bikes.forEach(({u,v,angle},i)=>{
    stroke(u-.64,v,angle,2.12,.062);
    if(i===3||i===7)stroke(u+.64,v,angle,2.12,.062);
  });
  for(const {u,v,angle} of cars) {
    for(const d of [-1.23,1.23])stroke(u+d,v,angle,4.75,.075);
    stroke(u,v-2.35,0,2.46,.075);
  }
  // Chip individual grains out of paint before laying down rubber and kickstand scuffs.
  g.globalCompositeOperation='destination-out';g.fillStyle='rgba(0,0,0,.8)';
  for(let i=0;i<7000;i++)g.fillRect(f.u0+r()*(f.u1-f.u0),f.v0+r()*(f.v1-f.v0),.015+.07*r(),.012+.055*r());
  g.globalCompositeOperation='source-over';g.lineCap='round';
  for(const {u,v,angle} of bikes)for(let j=0;j<16;j++){
    g.strokeStyle='rgba(53,49,44,.12)';
    stroke(u+(r()-.5)*.39,v+(r()-.5)*1.6,angle+(r()-.5)*.18,.12+.64*r(),.018+.026*r());
  }
  for(const {u,v} of cars)for(const d of [-.68,.68])for(let j=0;j<7;j++){
    const x=u+d+(r()-.5)*.19;
    g.beginPath();g.moveTo(x,v-.84);g.bezierCurveTo(x,v+1.1,x+.08,v+2.6,x+.72,v+3.9);
    g.strokeStyle='rgba(50,46,43,.065)';g.lineWidth=.035+.055*r();g.stroke();
  }
  const texture=canvasTexture(THREE,c);
  texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(8,maxAnisotropy||1);
  return texture;
}

export function shopfrontStep({THREE,site}) {
  const {frontBlock:f,tower:t}=site.BUILDING;
  const frame=site.buildingFrame(THREE);
  // Assumed shallow granite threshold blocks immediately against the two shop fronts.
  const geo=new THREE.BoxGeometry(1,1,1);
  const mat=new THREE.MeshStandardMaterial({roughness:.86});
  const blocks=[];
  for(const [u0,u1,v] of [[t.u1,f.u1,f.v1],[t.u0,t.u1,t.v1]]) {
    const n=Math.ceil((u1-u0)/1.1),w=(u1-u0)/n;
    for(let i=0;i<n;i++)blocks.push([u0+(i+.5)*w,v,w]);
  }
  const mesh=new THREE.InstancedMesh(geo,mat,blocks.length),o=new THREE.Object3D(),r=rng(831);
  blocks.forEach(([u,v,w],i)=>{
    o.position.set(u,.072,-v-.23);o.scale.set(w-.009,.144,.46);o.updateMatrix();
    mesh.setMatrixAt(i,o.matrix);mesh.setColorAt(i,new THREE.Color(0x888782).multiplyScalar(.91+.12*r()));
  });
  mesh.name='Shopfront stone thresholds';mesh.receiveShadow=mesh.castShadow=true;frame.add(mesh);
  return frame;
}
