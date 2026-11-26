import * as THREE from 'three';
import { V, rng, wireTube } from './kit.js';
import { box, bar, edgeBar, mix, quad, pipe } from './geometry.js';

import { streetWall } from './street.js';

function eastWall({site},B){
  const w=site.COMPOUND.eastWall;
  // The traced u is the apron edge. Place the concrete thickness outside the paving.
  const at=(d,v,z)=>site.b2p(w.u+.125+d,v,z);
  const step=w.v0+(w.v1-w.v0)*.56; // from photo 4
  for(const [start,end,h] of [[w.v0,step,w.height-.13],[step,w.v1,w.height-.38]]){
    const length=end-start, uv=[[0,0],[length,0],[length,1],[0,1]];
    for(const d of [-.117,.117]){
      const [a,b]=d>0?[start,end]:[end,start];
      B.add('concrete',quad([at(d,a,0),at(d,b,0),at(d,b,h),at(d,a,h)],uv),'#57554c');
    }
    box(B,'plaster','#686458',...at(0,(start+end)/2,h-.045),.243,length,.06,-site.ROT);
    for(const v of [start,end])box(B,'plaster','#57564d',...at(0,v,0),.232,.018,h,-site.ROT);
  }
  // from photo 4: a black service cable falls away from the high wall and rises towards the corner.
  const cable=[[step-4,w.height-.09],[step-1,w.height-.12],[step+3,1.12],[step+8,.99],[step+11,.91],[step+15,1.12],[w.v1-1.1,1.19]];
  B.add('wire',wireTube(cable.map(([v,z])=>V(...at(.151,v,z))),.028,5),'#40413b');
}

// A lapped sheet is a single strip with an undulating section. The long ridges catch
// sunlight even at grazing incidence. Individual sheets can buckle independently.
function corrugated(B,at,u0,u1,cycles,amplitude,mat,col){
  const pos=[],uv=[],ix=[], n=cycles*4;
  for(let j=0;j<=n;j++){
    const v=j/n, bump=amplitude*Math.cos(j*Math.PI/2);
    for(const side of [0,1]){
      pos.push(...V(...at(side,v,bump)).toArray());uv.push(side?u1:u0,v);
    }
    if(j<n){const k=j*2;ix.push(k,k+1,k+2,k+2,k+1,k+3);}
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(ix);g.computeVertexNormals();B.add(mat,g,col);
}

function shed({site,quality},B){
  const {polygon,h}=site.COMPOUND.westShed,random=rng(906), low=quality==='low';
  // from photo 3: the final bay at the kerb is the fabric shop, with sheet cladding behind it.
  const r=[mix(polygon[3],polygon[0],.905),mix(polygon[2],polygon[1],.905),polygon[2],polygon[3]];
  const at=(s,t,z)=>[...mix(mix(r[3],r[2],s),mix(r[0],r[1],s),t),z];
  const top=s=>h-.08+s*.38; // assumed lean-to pitch and base height, from photo 3
  const base=1.06;
  for(const [i,j] of [[0,1],[1,2],[2,3],[3,0]])edgeBar(B,'plaster','#bcac7e',r[i],r[j],0,.22,base);
  const count=14; // assumed sheet laps on 26 m frontage
  for(let k=0;k<count;k++){
    const t=k/count, t1=(k+1)/count, phase=random()*.8, skew=(random()-.5)*.075;
    const shade=['#e2e0ce','#c6c5b4','#dedac5','#cfccba'][k%4];
    for(const s of [0,1]){
      corrugated(B,(side,v,rib)=>at(s+rib*.17,(side?t1:t)+.0015*v,base+v*(top(s)-base)+skew*(1-v)*side),
        phase,phase+.31,low?10:28,.044,'sheet',shade);
    }
    // Roof ribs run down the fall. Their pitch is independent of wall corrugation.
    corrugated(B,(s,f,rib)=>at(s*1.06-.03,t+(t1-t)*f,top(s)+.10+rib),
      phase,phase+.71,low?4:15,.024,'sheet',['#6b6d68','#73736a','#78766b'][k%3]);
    const post=at(0,t,0);
    pipe(B,'steel','#766352',post,[...post.slice(0,2),top(0)+.04],.046,6);
  }
  for(const t of [0,1]){
    corrugated(B,(s,v,rib)=>at(s,t+rib*.038,base+v*(top(s)-base)),0,.8,low?10:28,.037,'sheet','#c7c4af');
  }
  for(const s of [0,1])bar(B,'steel','#696052',at(s,-.003,top(s)+.06),at(s,1.003,top(s)+.06),.08,.09);
}

export function* buildWalls(ctx,B){
  streetWall(ctx,B);yield;
  eastWall(ctx,B);yield;
  shed(ctx,B);
}
