import * as THREE from 'three';
import { V, boxUV, catenary, wireTube } from './kit.js';
import { box, bar, pipe } from './geometry.js';

import { streetFrame } from './street.js';

const iron='#4b4640', cable='#292b2a', porcelain='#675c52';
function span(B,a,b,sag,r,low,col=cable){
  B.add('wire',wireTube(catenary(V(...a),V(...b),sag,low?2:8),r,low?3:5),col);
}

function pole(B,xy,h,angle,low,levels,armOffset=0,shaftScale=1){
  // assumed pole taper, conductor separations and porcelain profile; see photos 3 and 4.
  const [x,y]=xy,cs=Math.cos(angle),sn=Math.sin(angle);
  const f=(s,d,z)=>[x+cs*s-sn*d,y+sn*s+cs*d,z];
  const p0=V(x,y,0),p1=V(x+.07,y-.03,h);
  const shaft=new THREE.CylinderGeometry(.14*shaftScale,.225*shaftScale,h,4,1);
  shaft.rotateY(Math.PI/4+angle);shaft.translate((p0.x+p1.x)/2,h/2,(p0.z+p1.z)/2);
  B.add('plaster',boxUV(shaft,1),'#777266');
  for(const z of [.9,2.25,h-2.08,h-.69])box(B,'steel',iron,x,y,z,.32*shaftScale,.31*shaftScale,.037,angle);
  // from photo 4: cast slots and the black binding straps break up the pole silhouette.
  for(let z=1.15;z<h-.55;z+=.58){
    const radius=(.225-.085*z/h)*shaftScale;
    box(B,'paint','#514c43',...f(radius*.74,0,z),.012,.033,.086,angle);
    box(B,'paint','#5c554a',...f(-radius*.74,0,z),.012,.033,.086,angle);
  }
  const outlets=[];
  for(const [level,width,slots] of levels){
    const z=h-level;
    bar(B,'steel',iron,f(Math.min(-.08,armOffset-width/2),0,z),f(armOffset+width/2,0,z),.092,.105);
    bar(B,'steel',iron,f(armOffset-width*.39,0,z),f(0,0,z-.46),.04,.045);
    bar(B,'steel',iron,f(armOffset+width*.39,0,z),f(0,0,z-.46),.04,.045);
    for(let k=0;k<slots;k++){
      const s=armOffset+width*(k/(slots-1)-.5)*.91;
      pipe(B,'steel',iron,f(s,0,z),f(s,0,z+.20),.03,6);
      for(let n=0;n<(low?1:3);n++){
        const bottom=z+.105+n*.045;
        pipe(B,'steel',porcelain,f(s,0,bottom),f(s,0,bottom+.049),.085,low?6:10,.056);
      }
      outlets.push(f(s,0,z+.24));
    }
  }
  return {f,outlets};
}

function transformer(B,p,low){
  // assumed distribution transformer size and bracket arrangement at the junction in photo 4.
  const {f}=p;
  const block=(s,d,z,w,depth,h,col)=>box(B,'steel',col,...f(s,d,z),w,depth,h);
  const col='#66716b';
  bar(B,'plaster','#a49e8c',f(1.95,0,0),f(1.95,0,7.35),.29,.27);
  for(const d of [-.47,.47]){
    bar(B,'steel',iron,f(-.28,d,4.84),f(2.18,d,4.84),.11,.16);
    bar(B,'steel',iron,f(0,0,4.14),f(0,d,4.84),.066,.073);
  }
  block(.98,0,4.95,1.12,.79,1.17,col);
  for(let k=0;k<12;k++){
    block(.46+.095*k,0,5.02,.038,.99,1.01,'#57635f');
  }
  block(.98,0,6.11,1.23,.92,.11,'#728078');
  for(let k=0;k<3;k++){
    const s=.60+.35*k;
    pipe(B,'steel',porcelain,f(s,0,6.21),f(s,0,6.57),.063,8);
    for(const z of [6.29,6.38,6.47])pipe(B,'steel','#876f52',f(s,0,z),f(s,0,z+.04),.096,8,.067);
    span(B,p.outlets[k],f(s,0,6.57),.38,.017,low);
  }
}

export function* buildPoles(ctx,B){
  const {site}=ctx, low=ctx.quality==='low';
  const east=[ // assumed edge-of-plot alignment, moving to the actual Market Road verge at either end
    site.b2p(24.5,-48),site.b2p(26.5,-25),site.b2p(24.35,-.52),site.b2p(24.3,26.4)
  ];
  const levels=[[.17,2.40,3],[.98,2.28,3],[3.68,1.65,4]]; // from photo 4: two high circuits plus lower service wires
  let last,corner;
  for(const [i,xy] of east.entries()){
    const p=pole(B,xy,[9.1,8.9,11.35,10.25][i],i===3?0:-site.ROT,low,levels);
    if(last)p.outlets.forEach((end,k)=>span(B,last.outlets[k],end,[.42,.62,.52,.77,.68,.49,.87,1.05,.91,1.26][k],k<6?.0065:.009,low));
    if(i===2){
      for(let j=0;j<(low?2:5);j++){
        const loop=new THREE.TorusGeometry(.24+j*.012,.016,4,20);
        loop.rotateY(Math.PI*.51);loop.translate(...V(...p.f(-.20,j*.013,4.15+j*.021)).toArray());
        B.add('wire',loop,cable);
      }
    }
    if(i===3){transformer(B,p,low);corner=p;}
    last=p;yield;
  }
  const road=site.ROAD, {at,angle,gateSetback,nearPier,nearCap}=streetFrame(site);
  // assumed: through circuits run along the far verge opposite the open plaza.
  const far=road.centerline.map(([x,y])=>[x,y+road.width/2+.25]);
  const route=[far[0],far[1],far[2],far[3],far[4],east[3],far.at(-1)];
  last=null;
  let streetTap;
  for(const xy of route){
    const p=xy===east[3]?corner:pole(B,xy,8.3,Math.PI/2,low,[[.16,1.85,3],[1.44,1.35,2]]);
    if(xy===far[4])streetTap=p;
    const ends=p.outlets.slice(0,5);
    if(last)ends.forEach((end,k)=>span(B,last[k],end,.48+.12*k,.014,low));
    last=ends;yield;
  }
  const x=nearPier;
  // from photo 3: close-coupled cut-outs on an iron rack over the pier cap.
  const rack=(s,d,z)=>at(x+s,gateSetback+d-.30,z);
  for(const s of [-.31,.29]){
    bar(B,'steel',iron,rack(s,.10,nearCap),rack(s,.10,nearCap+.37),.037,.042);
  }
  bar(B,'steel',iron,rack(-.38,.10,nearCap+.32),rack(.38,.10,nearCap+.32),.073,.061);
  for(const s of [-.34,.34]){
    pipe(B,'steel',porcelain,rack(s,.10,nearCap+.32),rack(s,.10,nearCap+.45),.039,6);
    for(const z of [nearCap+.37,nearCap+.42])pipe(B,'steel','#5b5045',rack(s,.10,z),rack(s,.10,z+.039),.070,8,.057);
  }
  const near=pole(B,at(x+.18,gateSetback+.38).slice(0,2),7.85,angle(x),low,[[.22,1.75,3]],0,.66);
  const shopX=-24.65, shopInset=.72;
  const shop=pole(B,at(shopX,shopInset).slice(0,2),4.22,Math.PI/2,low,[[.16,.34,3],[.76,.31,2]],0,.46);
  box(B,'paint','#366180',...at(shopX,shopInset-.21,2.69),.46,.07,.57,angle(shopX));
  for(let j=0;j<4;j++)box(B,'paint','#b9c6bf',...at(shopX,shopInset-.252,2.79+j*.082),.31-.03*(j%3),.006,.014,angle(shopX));
  // from photo 3: a single diagonal service drop crosses the sky.
  span(B,at(x+.18,gateSetback+.38,4.25),shop.outlets[4],.68,.006,low);
  for(let i=0;i<3;i++){
    if(i!==1)span(B,rack(i===0?-.34:.34,.1,nearCap+.45),near.outlets[i],.26,.012,low);
    span(B,shop.outlets[i],at(shopX+1.04,1.83,2.47+.065*i),.31,.010,low);
    span(B,shop.outlets[i],streetTap.outlets[i],.58+i*.066,.009,low);
  }
}

export function buildTower(B,low){
  // assumed WSW site, triangular lattice and panel dimensions; silhouette from photo 1.
  const centre=[-161,-58], height=40, tiers=14;
  const leg=(i,z)=>{
    const angle=i*2*Math.PI/3+.2, r=1.8-1.43*z/height;
    return [centre[0]+r*Math.cos(angle),centre[1]+r*Math.sin(angle),z];
  };
  for(let j=0;j<tiers;j++){
    const z=height*j/tiers, top=height*(j+1)/tiers;
    const col=Math.floor(j/2)%2?'#a36356':'#c2beb2';
    for(let i=0;i<3;i++){
      const n=(i+1)%3;
      pipe(B,'steel',col,leg(i,z),leg(i,top),.084,low?4:6);
      bar(B,'steel',col,leg(i,z),leg(n,top),.078,.064);
      bar(B,'steel',col,leg(n,z),leg(i,top),.078,.064);
      bar(B,'steel',col,leg(i,top),leg(n,top),.072,.064);
      if(j===11||j===13){
        const [x,y]=leg(i,z);
        box(B,'paint','#c8c5b9',x,y,z,.40,.20,1.97,i*2.09);
      }
    }
  }
}
