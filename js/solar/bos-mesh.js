// Shared indexed batches. Authoring in plan space keeps the routing coordinates
// identical to the installed geometry, including runs on sloping sheets and vertical walls.
import * as THREE from 'three';

const colours=new Map();
const minus=(a,b)=>a.map((n,i)=>n-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const n=Math.hypot(...a)||1;return a.map(x=>x/n);};
export class Batch {
  constructor(){this.positions=[];this.normals=[];this.colours=[];this.uv=[];this.indices=[];this.setFrame();}
  setFrame(x=0,y=0,z=0,normal=[0,1]){
    this.origin=[x,y,z];this.outward=normal;
  }
  vertex(p,n,c,uv){
    const [x,y,z]=this.origin;
    const [nx,ny]=this.outward;
    this.positions.push(x+ny*p[0]+nx*p[1],z+p[2],-y+nx*p[0]-ny*p[1]);
    this.normals.push(ny*n[0]+nx*n[1],n[2],nx*n[0]-ny*n[1]);
    if(!colours.has(c)) colours.set(c,new THREE.Color(c));
    const k=colours.get(c);this.colours.push(k.r,k.g,k.b);this.uv.push(...uv);
  }
  face(pts,c,uv,normals){
    const k=this.positions.length/3,n=unit(cross(minus(pts[1],pts[0]),minus(pts[2],pts[0])));
    const axis=n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs)));
    pts.forEach((p,i)=>this.vertex(p,normals?.[i]||n,c,uv?.[i]||this.plainUV||[p[axis===0?1:0]*5,p[axis===2?1:2]*5]));
    for(let i=1;i<pts.length-1;i++)this.indices.push(k,k+i,k+i+1);
  }
  box(x,y,z,w,d,h,c,open=false){
    const a=x-w/2,b=x+w/2,l=y-d/2,r=y+d/2,f=z-h/2,t=z+h/2;
    const p=[[a,l,f],[b,l,f],[b,r,f],[a,r,f],[a,l,t],[b,l,t],[b,r,t],[a,r,t]];
    for(const face of [[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]])this.face(face.map(i=>p[i]),c);
    if(!open)this.face([p[3],p[2],p[1],p[0]],c);
  }
  rod(a,b,r,c,sides=8,r2=r,cap=false,smooth=true){
    const delta=minus(b,a),length=Math.hypot(...delta);
    if(length<1e-7)return;
    const axis=unit(delta),u=unit(cross(axis,Math.abs(axis[2])>.9?[0,1,0]:[0,0,1])),v=cross(axis,u);
    const lower=[],upper=[],norm=[];
    for(let i=0;i<sides;i++){
      const angle=2*Math.PI*i/sides,n=u.map((e,j)=>e*Math.cos(angle)+v[j]*Math.sin(angle));
      norm.push(unit(n.map((v,j)=>v+axis[j]*(r-r2)/length)));
      lower.push(a.map((e,j)=>e+r*n[j]));upper.push(b.map((e,j)=>e+r2*n[j]));
    }
    for(let i=0;i<sides;i++){const j=(i+1)%sides;this.face([lower[i],lower[j],upper[j],upper[i]],c,null,smooth?[norm[i],norm[j],norm[j],norm[i]]:null);}
    if(cap){this.face(lower.reverse(),c);this.face(upper,c);}
  }
  path(points,r,c,sides=6){
    // A continuous swept jacket avoids gaps at the elbows on exposed leads.
    let u,previousRing,previousNormal;
    points.forEach((p,i)=>{
      const before=unit(minus(p,points[Math.max(0,i-1)]));
      const after=unit(minus(points[Math.min(i+1,points.length-1)],p));
      const tangent=unit(before.map((v,j)=>v+after[j]));
      if(!u)u=unit(cross(tangent,Math.abs(tangent[2])>.9?[0,1,0]:[0,0,1]));
      const v=unit(cross(tangent,u));u=cross(v,tangent);
      const ring=[],normal=[];
      for(let j=0;j<sides;j++){
        const a=j*2*Math.PI/sides,n=u.map((k,m)=>k*Math.cos(a)+v[m]*Math.sin(a));
        normal.push(n);ring.push(p.map((k,m)=>k+n[m]*r));
      }
      if(previousRing)for(let j=0;j<sides;j++){
        const k=(j+1)%sides;
        this.face([previousRing[j],previousRing[k],ring[k],ring[j]],c,null,[previousNormal[j],previousNormal[k],normal[k],normal[j]]);
      }
      previousRing=ring;previousNormal=normal;
    });
  }
  // Die casting with a radiused silhouette and a second radius on the lid return.
  housing(x,y,z,w,d,h,r,c,steps=4){
    if(steps===1){this.box(x,y,z,w,d,h,c);return;}
    const rings=[];
    for(const [offset,bevel] of [[-d/2,.012],[-d/2+Math.min(.014,d*.18),0],[d/2-Math.min(.025,d*.36),0],[d/2-Math.min(.008,d*.12),.007],[d/2,.023]]){
      const inset=Math.min(bevel,r*.72);
      const ring=[];
      for(let k=0;k<4;k++)for(let j=0;j<=steps;j++){
        const angle=(k+j/steps)*Math.PI/2;
        ring.push([x+(k===0||k===3?1:-1)*(w/2-r)+(r-inset)*Math.cos(angle),y+offset,
          z+(k<2?1:-1)*(h/2-r)+(r-inset)*Math.sin(angle)]);
      }
      rings.push(ring);
    }
    for(let k=1;k<rings.length;k++)for(let i=0;i<rings[k].length;i++){
      const j=(i+1)%rings[k].length;
      this.face([rings[k-1][i],rings[k][i],rings[k][j],rings[k-1][j]],c);
    }
    this.face(rings[0],c);this.face(rings.at(-1).reverse(),c);
  }
  mesh(group,name,material,shadow=false,ctx=null){
    if(!this.indices.length)return;
    const geometry=new THREE.BufferGeometry();
    for(const [key,values,size] of [['position',this.positions,3],['normal',this.normals,3],['color',this.colours,3],['uv',this.uv,2]])
      geometry.setAttribute(key,new THREE.Float32BufferAttribute(values,size));
    geometry.setIndex(this.indices);geometry.computeBoundingSphere();
    const mesh=new THREE.Mesh(geometry,material);mesh.name=name;mesh.userData.kind=name;
    mesh.castShadow=shadow;mesh.receiveShadow=true;group.add(mesh);
    if(ctx){mesh.userData.occluderCategory='solar';ctx.registerOccluder?.(mesh);}
    return mesh;
  }
}
export const material=(name,roughness,metalness,props={})=>new THREE.MeshStandardMaterial({name,vertexColors:true,roughness,metalness,...props});

// Subtle grain breaks the perfectly even specular highlight on cast aluminium.
export function powderFinish(ctx){
  const n=128,cv=document.createElement('canvas');cv.width=cv.height=n;
  const c=cv.getContext('2d'),im=c.createImageData(n,n),data=im.data;
  let seed=815;
  for(let i=0;i<data.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const v=239+(seed>>>28);
    data.set([v,v,v,255],i);
  }
  c.putImageData(im,0,0);
  const map=new THREE.CanvasTexture(cv);map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=Math.min(ctx.maxAnisotropy||1,16);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true;
  return material('Fine texture powder coat',.48,.16,{map});
}
// Equipment lettering shares a single procedural atlas. IDs are stable at all detail levels.
export const tag = {dc:0, ac:1, inverter:2, logger:3, powder:4, co2:5, lt:6, data:7, meter:8, pit:9};
const legends = [
  ['DC HAZARD','LIVE PV INPUT'], ['AC HAZARD','415 V AC'], ['INV-1','100 kW  /  STRING INVERTER'],
  ['DATA LOGGER','NETWORK  /  COM'], ['DRY POWDER','ABC'], ['CARBON DIOXIDE','CO2'],
  ['LT PANEL','SOLAR INCOMER'], ['DC INPUT','10 MPPT'], ['GENERATION','kWh'],
  ...Array.from({length:6},(_,i)=>['EP-'+(i+1),i<2?'LIGHTNING EARTH':i<4?'ARRAY EARTH':'AC EARTH'])
];
const sheets = new WeakMap();
export function labelSheet(ctx) {
  if(sheets.has(ctx)) return sheets.get(ctx);
  const cell=ctx.textureQuality==='high'?512:256, row=cell/4, cv=document.createElement('canvas');
  cv.width=cell; cv.height=row*legends.length;
  const c=cv.getContext('2d');
  legends.forEach(([title,sub],i)=>{
    c.save(); c.translate(0,i*row); c.scale(cell/512,row/128);
    const hazard=i===tag.dc||i===tag.ac, pit=i>=tag.pit;
    c.fillStyle=hazard?'#ffc432':pit?'#29483b':i===tag.meter?'#abc2aa':i===tag.inverter?'#314348':'#e0e3df';
    c.fillRect(0,0,512,128);
    c.fillStyle=hazard?'#201c15':pit||i===tag.inverter?'#f1efe8':'#293a3c';
    const x=hazard?120:22;
    if(hazard){
      c.beginPath();c.moveTo(56,15);c.lineTo(102,105);c.lineTo(11,105);c.closePath();
      c.strokeStyle=c.fillStyle;c.lineWidth=7;c.lineJoin='round';c.stroke();
      c.beginPath();c.moveTo(63,39);c.lineTo(40,72);c.lineTo(53,70);c.lineTo(47,90);c.lineTo(75,57);c.lineTo(59,60);c.fill();
    }
    c.font='bold 51px Arial';c.fillText(title,x,61,490-x);c.fillRect(x,72,480-x,2);
    c.font='bold 32px Arial';c.fillText(sub,x,111,484-x);c.restore();
  });
  const map=new THREE.CanvasTexture(cv);map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=Math.min(16,ctx.maxAnisotropy||1);
  const sheet=material('Screen printed equipment plates',.63,.09,{map});
  sheets.set(ctx,sheet);return sheet;
}
export function labelUV(id){
  const top=1-(id+.015)/legends.length, bottom=1-(id+.985)/legends.length;
  return [[.004,bottom],[.996,bottom],[.996,top],[.004,top]];
}
export function plate(batch,id,x,y,z,w,h,south=false){
  const sign=south?1:-1;
  const at=(u,v)=>[x+sign*u,y,z+v];
  batch.face([at(-w/2,-h/2),at(w/2,-h/2),at(w/2,h/2),at(-w/2,h/2)],0xffffff,labelUV(id));
}
