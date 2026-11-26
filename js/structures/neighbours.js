import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, bar, edgeBar, pipe, edges, mix, quad, slab } from './geometry.js';
import { revolve, placeAt } from './kit.js';

const paint=['#b7ab95','#ba9e8b','#9bb3a1','#c1b397','#91a8ae','#c2b8a7','#ae9d91'];
const fascias=['#696f65','#867869','#647781','#896d61','#657674'];
const trim='#c9c4b6',iron='#59615d';
function local(r,u,v){return mix(mix(r[0],r[1],u),mix(r[3],r[2],u),v);}
function wall(a,b,z0,z1){
  const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
  return quad([[...a,z0],[...b,z0],[...b,z1],[...a,z1]],[[0,0],[len,0],[len,1],[0,1]]);
}
function tank(B,x,y,z,r,low){
  // assumed moulded polyethylene rooftop tank.
  const profile=[[0,0],[r*.83,0],[r,.09],[r,r*1.35],[r*.93,r*1.55],[r*.45,r*1.72],[r*.43,r*1.80],[0,r*1.80]];
  B.add('paint',placeAt(revolve(profile,low?8:18),x,y,z),'#363b35');
  for(const dz of (low?[.39,.94]:[.31,.65,1.03]))pipe(B,'paint','#4b4c44',[x,y,z+dz*r],[x,y,z+dz*r+.032],r*1.014,low?8:16);
}
function terrace(B,r,h,i,low,near){
  const floor=h-.49; // assumed parapet included in traced building height
  B.add('plaster',slab(r,[],floor),['#a29e91','#a38e7c','#a69e90','#948e82','#9e9d91'][i%5]);
  const centre=local(r,.5,.5);
  for(const [a,b] of edges(r)){
    const inset=p=>mix(p,centre,.019);
    edgeBar(B,'plaster',paint[i%paint.length],inset(a),inset(b),floor-.01,.14,.50);
    if(near)edgeBar(B,'plaster',trim,inset(a),inset(b),h-.035,.185,.065);
  }
  const rot=Math.atan2(r[1][1]-r[0][1],r[1][0]-r[0][0]);
  if(i%4!==1){
    const [x,y]=local(r,.26+(i%3)*.15,.28);
    const height=1.48+(i%3)*.22; // assumed roof access and lean-to size
    box(B,'plaster',paint[(i+3)%paint.length],x,y,floor,2.6,2.0,height,rot);
    box(B,'plaster','#a7a69b',x,y,floor+height,2.79,2.21,.105,rot);
    if(near)box(B,'paint','#666a60',x+Math.sin(rot)*1.01,y-Math.cos(rot)*1.01,floor+.02,.80,.03,height-.12,rot);
  }
  if(i%3!==0)tank(B,...local(r,.77,.71),floor,.59+(i%3)*.12,low);
  if(i%7===1)tank(B,...local(r,.60,.72),floor,.63,low);
  if(i%4===2){
    // assumed lightweight terrace shade with a sloped, lapped roof; common in the satellite roofscape.
    const at=(s,t,z)=>[...local(r,s,t),z], high=floor+1.94;
    for(const s of [.11,.49])for(const t of [.58,.87])pipe(B,'steel',iron,at(s,t,floor),at(s,t,high+.42*(t-.58)),.044,6);
    for(let n=0;n<4;n++){
      const a=.095+n*.103,b=a+.103;
      B.add('roofMetal',quad([at(a,.55,high),at(b,.55,high),at(b,.89,high+.16),at(a,.89,high+.16)]),
        ['#8b9795','#919d9c','#878e8c','#859392'][n]);
    }
  }
  if(i%5===0){
    // assumed secondary stair / party wall on adjoining shop terraces.
    const a=local(r,.58,.02),b=local(r,.58,.62);
    edgeBar(B,'plaster',paint[(i+2)%7],a,b,floor,.15,.53);
  }
}

function pitched(B,r,h,i){
  // assumed gable fall is across the shorter span, ridge parallel to the long footprint.
  const len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  if(len(r[0],r[1])<len(r[1],r[2]))r=[r[1],r[2],r[3],r[0]];
  const depth=len(r[0],r[3]), length=len(r[0],r[1]), fall=Math.min(1.13,depth*.074);
  const at=(s,t)=>[...local(r,s,t),h-Math.abs(2*t-1)*fall];
  const panels=Math.max(4,Math.round(length/1.13)), shades=['#c3c3b9','#b6b6ae','#c2c1b5','#b2b4b0','#bfc0b9'];
  for(const [side,edge] of [[0,.5],[.5,1]]){
    for(let j=0;j<panels;j++){
      const a=j/panels,b=(j+1)/panels, tint=shades[(Math.floor(j/3)+i)%5];
      const face=[at(a,side),at(b,side),at(b,edge),at(a,edge)];
      B.add('roofMetal',quad(face,[[0,0],[1,0],[1,1],[0,1]]),tint);
      if(j%2===0)bar(B,'steel',tint,at(a,side),at(a,edge),.035,.037);
    }
  }
  bar(B,'steel','#aaaca5',at(0,.5),at(1,.5),.18,.075);
  for(const s of [0,1]){
    const a=at(s,0),b=at(s,1), peak=at(s,.5);
    const end=quad([a,b,peak,peak]);
    end.setIndex([0,1,2]);B.add('roofMetal',end,'#c4bca8');
  }
  for(const [a,b] of edges(r))edgeBar(B,'plaster','#9e9c90',a,b,h-fall-.14,.19,.16);
  return h-fall;
}

function facade(B,r,face,h,i,near,storefront,base,low){
  const a=r[face],b=r[(face+1)%4],dx=b[0]-a[0],dy=b[1]-a[1];
  const length=Math.hypot(dx,dy), tx=dx/length, ty=dy/length,rot=Math.atan2(dy,dx);
  const at=(s,n)=>[a[0]+tx*s+ty*n,a[1]+ty*s-tx*n];
  const strip=(key,tint,s,n,z,w,d,height)=>box(B,key,tint,...at(s,n),z,w,d,height,rot);
  function facing(s,n,z,width,height,tint) {
    const l=at(s-width/2,n),r=at(s+width/2,n);
    B.add('paint',quad([[...l,z],[...r,z],[...r,z+height],[...l,z+height]]),tint);
  }
  B.add('elevation',wall(a,b,0,h),base);
  if(!near && !storefront && face%2===1)return;
  const bays=Math.max(1,Math.round(length/(near?3.85:5.45))),bw=length/bays;
  const floors=Math.max(1,Math.round(h/3.1)),level=h/floors;
  for(let fl=0;fl<floors;fl++){
    const z=fl*level;
    for(let k=0;k<bays;k++){
      const s=(k+.5)*bw;
      if(!fl&&storefront){
        const width=bw*.82,top=level*.77;
        strip('plaster','#989386',s,.025,.06,width+.22,.15,top+.03);
        const q=[at(s-width/2,.115),at(s+width/2,.115)];
        B.add('shutters',quad([[...q[0],.13],[...q[1],.13],[...q[1],top],[...q[0],top]]),['#82918a','#99958b','#8a9193'][(i+k)%3]);
        strip('paint',fascias[(i+k)%5],s,.13,top+.04,bw*.96,.18,level*.17);
        if(near&&k%3!==1){
          strip('steel','#a69b89',s,.30,top-.03,bw-.12,.6,.055);
          strip('paint',fascias[(i+2)%5],s,.59,top-.14,bw-.12,.05,.12);
        }
      }else{
        const width=Math.min(bw*.55,1.6), wh=Math.min(level*.49,1.48),sill=z+level*.31;
        facing(s,.055,sill-.05,width+.16,wh+.12,trim);
        facing(s,.072,sill,width,wh,['#3a4745','#515851','#404a49'][(i+k+fl)%3]);
        if(near||(!low&&storefront))strip('steel','#b6b6a8',s,.098,sill,.044,.041,wh);
        if(near || (k+face)%2===0)strip('plaster',trim,s,.13,sill+wh+.05,width+.31,.33,.09);
        if(fl && storefront && (k+i)%3===0){
          strip('plaster',trim,s,.29,z-.08,bw*.89,.76,.14);
          strip('plaster',base,s,.63,z+.06,bw*.88,.11,.41);
          strip('steel',iron,s,.63,z+.80,bw*.88,.044,.049);
          for(const o of [-.4,0,.4])strip('steel',iron,s+o*bw,.63,z+.45,.036,.037,.36);
        }
      }
    }
  }
}

// Centres and extents read from identifiable roofs on the 1600px satellite capture.
// assumed heights and peripheral facades. Spaces between rows are the observed lanes.
const infill=[
  [151,337,91,85],[247,342,71,114],[315,359,66,98],[257,474,77,51],
  [458,303,96,77],[535,297,54,128],[552,171,83,70],[652,153,69,68],
  [646,68,82,61],[719,78,63,98],[761,166,49,63],[888,131,71,54],
  [881,307,121,62],[915,225,71,62],[973,117,70,88],[1098,55,88,68],
  [1161,147,179,44],[1140,279,167,78],[1161,357,130,40],[1192,443,69,54],
  [143,553,88,98],[112,661,71,53],[155,742,90,65],[130,840,72,75],
  [419,560,126,41],[508,639,70,77],[518,741,69,75],[400,794,70,40],
  [311,885,45,124],[346,969,73,55],[269,1071,67,54],[301,1157,63,61],
  [603,991,79,37],[599,1104,65,69],[686,1119,102,57],[787,1141,90,73],
  [687,1217,82,74],[755,1307,54,62],[468,1271,83,126],[395,1431,63,112],
  [310,1363,59,73],[207,1337,57,98],[144,1264,56,121],[628,1465,68,110],
  [909,1160,73,60],[875,1280,77,54],[855,1399,78,117],[976,1468,74,97],
  [1119,864,80,72],[1287,849,67,74],[1178,987,111,60],[1373,973,84,65],
  [1482,922,75,112],[1442,1118,87,85],[1308,1205,73,129],[1166,1234,81,63],
  [1112,1339,109,52],[1139,1430,117,78],[1288,1400,76,72],[1480,1335,123,80],
  [1457,1472,86,106],[558,86,86,51],[511,1527,81,69]
];

function separated(a,b,gap=.42){
  for(const ring of [a,b])for(const [p,q] of edges(ring)){
    const dx=q[1]-p[1],dy=p[0]-q[0],len=Math.hypot(dx,dy);
    const projection=r=>r.map(k=>(k[0]*dx+k[1]*dy)/len);
    const pa=projection(a),pb=projection(b);
    if(Math.max(...pa)+gap<Math.min(...pb)||Math.max(...pb)+gap<Math.min(...pa))return true;
  }
  return false;
}
function additions(site){
  const occupied=[...site.NEIGHBOURS.map(n=>n.polygon),site.COMPOUND.polygon,site.COMPOUND.eastPlot.polygon,site.COMPOUND.westShed.polygon,site.COMPOUND.westYard.polygon];
  for(const road of [site.ROAD,site.SIDE_ROAD])for(let i=1;i<road.centerline.length;i++){
    const a=road.centerline[i-1],b=road.centerline[i],angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
    const offset=(p,d)=>[p[0]-Math.sin(angle)*d,p[1]+Math.cos(angle)*d],d=road.width/2+.35;
    occupied.push([offset(a,d),offset(b,d),offset(b,-d),offset(a,-d)]);
  }
  const out=[];
  for(const [i,[px,py,width,depth]] of infill.entries()){
    const x=(px-800)*.145-2.78,y=(800-py)*.145+.11,angle=-.10-.037*(i%4); // assumed local block rotation
    const point=(a,b)=>[x+.145*(a*Math.cos(angle)-b*Math.sin(angle)),y+.145*(a*Math.sin(angle)+b*Math.cos(angle))];
    const polygon=[point(-width/2,depth/2),point(width/2,depth/2),point(width/2,-depth/2),point(-width/2,-depth/2)];
    if(Math.hypot(x,y)>121||occupied.some(r=>!separated(polygon,r)))continue;
    occupied.push(polygon);
    out.push({polygon,h:[5.9,7.0,4.3,8.4,6.3,4.0,6.7][i%7],kind:i%7===5?'shed':'shops',id:'street-'+(i+1)});
  }
  return out;
}

function nearestStreet(r,site){
  const roads=[site.ROAD,site.SIDE_ROAD];
  let face=0,best=Infinity;
  for(const [i,[a,b]] of edges(r).entries()){
    const p=mix(a,b,.5);
    for(const road of roads)for(let j=1;j<road.centerline.length;j++){
      const c=road.centerline[j-1],d=road.centerline[j],dx=d[0]-c[0],dy=d[1]-c[1];
      const t=THREE.MathUtils.clamp(((p[0]-c[0])*dx+(p[1]-c[1])*dy)/(dx*dx+dy*dy),0,1);
      const distance=Math.hypot(p[0]-c[0]-t*dx,p[1]-c[1]-t*dy);
      if(distance<best){best=distance;face=i;}
    }
  }
  return face;
}

// The image traces include roof lean. Pull only the affected frontage corners
// back to the kerb, leaving room for its projecting awning or balcony.
function streetClearance(r,site){
  return r.map(vertex=>{
    let p=vertex;
    for(const road of [site.ROAD,site.SIDE_ROAD]){
      let near,dist=Infinity;
      for(let j=1;j<road.centerline.length;j++){
        const a=road.centerline[j-1],b=road.centerline[j],dx=b[0]-a[0],dy=b[1]-a[1];
        const t=THREE.MathUtils.clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy),0,1);
        const q=[a[0]+dx*t,a[1]+dy*t],d=Math.hypot(p[0]-q[0],p[1]-q[1]);
        if(d<dist){dist=d;near=q;}
      }
      const clear=road.width/2+.85;
      if(dist<clear)p=mix(near,p,clear/dist);
    }
    return p;
  });
}

// The two eastern traces include roof lean. Adjust only their near edges, keeping
// the rear shed outside the photo-1 building silhouette and the Market Road camera clear.
function photoClearance(building,ring,site) {
  if(building.id==='N-SE'){
    const [cu,cv]=site.PHOTO_VIEWS.find(v=>v.id==='photo1').camB;
    const {u1,v1}=site.BUILDING.frontBlock;
    return ring.map(q=>{
      const [u,v]=site.p2b(...q);
      const limit=cu+(u1-cu)*(v-cv)/(v1-cv)+.22; // assumed allowance for flashing
      return u<limit?site.b2p(limit,v).slice(0,2):q;
    });
  }
  if(building.id==='N-E1'){
    const cam=site.PHOTO_VIEWS.find(v=>v.id==='photo4').camB;
    return ring.map(q=>{
      const [u,v]=site.p2b(...q);
      return site.b2p(Math.max(u,cam[0]+3.45),v).slice(0,2); // assumed frontage projection under 0.90 m
    });
  }
  return ring;
}

export function* buildNeighbours(ctx,B,group){
  const {site}=ctx,low=ctx.quality==='low',material=new THREE.MeshBasicMaterial();
  const buildings=[...site.NEIGHBOURS,...additions(site)];
  for(const [i,b] of buildings.entries()){
    const near=i<site.NEIGHBOURS.length, hull=near?photoClearance(b,streetClearance(b.polygon,site),site):b.polygon;
    const r=site.ringArea(hull)>0?hull:hull.slice().reverse();
    const gable=b.kind==='shed'||b.kind==='hall';
    const h=gable?pitched(B,r,b.h,i):b.h-.49;
    const front=nearestStreet(r,site),col=paint[i%paint.length];
    for(const [f,[a,c]] of edges(r).entries()){
      if(gable){
        B.add('elevation',wall(a,c,0,h),col);
        if(f===front){
          const mid=mix(a,c,.5),left=mix(mid,a,.35),right=mix(mid,c,.35),dx=c[0]-a[0],dy=c[1]-a[1],len=Math.hypot(dx,dy);
          const at=(p,z)=>[p[0]+dy/len*.023,p[1]-dx/len*.023,z];
          B.add('shutters',quad([at(left,.05),at(right,.05),at(right,h*.74),at(left,h*.74)]),'#858983');
        }
      }else facade(B,r,f,h,i,near,f===front,col,low);
      yield;
    }
    if(!gable)terrace(B,r,b.h,i,low,near);
    const parts=edges(r).map(([a,c])=>wall(a,c,0,b.h));parts.push(slab(r,[],b.h));
    const proxy=new THREE.Mesh(mergeGeometries(parts),material);
    for(const p of parts)p.dispose();
    proxy.visible=false;proxy.name='structures:neighbour:'+b.id;
    Object.assign(proxy.userData,{kind:b.kind,siteId:b.id,occluderCategory:'neighbours',occluderCount:1});
    group.add(proxy);ctx.registerOccluder(proxy);yield;
  }
}
