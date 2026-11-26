import * as THREE from 'three';
import {Batch, material, labelSheet, plate, labelUV, tag, powderFinish} from './bos-mesh.js';
import {installedRoutes, roofHeight, add, diff, distance, along} from './bos-route.js';
import {runInSlices} from './schedule.js';

const GI=0xa8b1ae, EDGE=0xc3cbc8, STEEL=0x687572, RUBBER=0x292e2d, COPPER=0xa77854;
const UP=[0,0,1], SOUTH=[0,-1,0], EAST=[1,0,0];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
const unit=a=>a.map(x=>x/(Math.hypot(...a)||1));
function trayFinish(ctx) {
  const size=ctx.textureQuality==='high'?512:256,cv=document.createElement('canvas');
  cv.width=size;cv.height=size/4;
  const c=cv.getContext('2d'),pix=c.createImageData(cv.width,cv.height);
  let seed=149;
  for(let i=0;i<pix.data.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const n=220+(seed>>>27)*.72;
    pix.data.set([n,n+1,n,255],i);
  }
  c.putImageData(pix,0,0);
  // Upper atlas band is rolled cover sheet, lower band the punched sidewall.
  c.fillStyle='#b0b6b3';c.fillRect(0,0,1,cv.height/2);
  c.fillStyle='#f0f1ee';c.fillRect(2,0,2,cv.height/2);
  for(let i=0;i<10;i++){
    const x=(i+.5)*size/10,y=cv.height*.75;
    c.fillStyle='#707878';c.beginPath();c.roundRect(x-size*.020,y-cv.height*.045,size*.040,cv.height*.09,cv.height*.042);c.fill();
  }
  const map=new THREE.CanvasTexture(cv);map.colorSpace=THREE.SRGBColorSpace;map.wrapS=THREE.RepeatWrapping;
  map.anisotropy=Math.min(ctx.maxAnisotropy||1,16);
  return material('Pressed GI covers and perforated returns',.60,.48,{map});
}

// Assumed folded profiles. Corresponding section corners meet on a common mitre plane.
function mitre(a,b){
  const sum=add(a,b);
  return sum.map(x=>x/Math.max(.001,1+dot(a,b)));
}
function sectionFrames(points,normalFor){
  const segments=points.slice(1).map((end,i)=>{
    const t=unit(diff(end,points[i])), side=unit(cross(normalFor(i,t),t));
    return {t,side,up:cross(t,side)};
  });
  const nodes=points.map((p,i)=>{
    const a=segments[Math.max(0,i-1)],b=segments[Math.min(i,segments.length-1)];
    const side=mitre(a.side,b.side), up=mitre(a.up,b.up);
    return (w,h)=>add(add(p,side,w),up,h);
  });
  return {segments,nodes};
}
function strip(batch,points,width,normalFor,color,thickness=.005){
  const {nodes}=sectionFrames(points,normalFor),w=width/2;
  const profile=[[-w,0],[-w,thickness],[w,thickness],[w,0],[-w,0]];
  for(let i=1;i<nodes.length;i++)for(let j=1;j<profile.length;j++){
    const a=profile[j-1],b=profile[j];
    batch.face([nodes[i-1](...a),nodes[i](...a),nodes[i](...b),nodes[i-1](...b)],color);
  }
}

function drawTray(b,tray,site,low){
  const {points,width}=tray, w=width/2, depth=.032; // assumed 64 mm covered tray
  const roof=site.BUILDING.roof, angle=Math.tan(roof.pitchDeg*Math.PI/180);
  const roofLength=roof.v1-roof.v0, pitch=roofLength/Math.round(roofLength/roof.sheet.ribPitch);
  const normal=(i,t)=>{
    if(t[2]<-.65) return SOUTH;
    return [Math.sign(points[i][0]+points[i+1][0])*angle,0,1];
  };
  const {segments,nodes}=sectionFrames(points,normal);
  const profile=[[-w,-depth],[-w,.013],[-w-.004,.015],[-w-.004,.026],[-w+.006,depth],
    [w-.006,depth],[w+.004,.026],[w+.004,.015],[w,.013],[w,-depth],[-w,-depth]];
  for(let i=0;i<segments.length;i++){
    const a=points[i],e=points[i+1],len=distance(a,e);
    const {up,side,t}=segments[i],wall=t[2]<-.65;
    for(let j=1;j<profile.length;j++){
      const p=profile[j-1],q=profile[j],sideFace=j===1||j===9;
      const v=sideFace?.025:.55,u=sideFace?.47:.96;
      b.tray.face([nodes[i](...p),nodes[i+1](...p),nodes[i+1](...q),nodes[i](...q)],
        sideFace?GI:j===5?0xa9b0ad:EDGE,[[0,v],[len/.68,v],[len/.68,u],[0,u]]);
    }
    const at=(s,offset,h)=>add(add(add(a,t,s),side,offset),up,h);
    for(let s=.45;s<len-.12;s+=2.5){
      const band=(d,h)=>[at(s-.020,d,h),at(s+.020,d,h)];
      for(const [p,q] of [[[-w-.005,-.015],[-w-.005,.036]],[[-w-.005,.036],[w+.005,.036]],[[w+.005,.036],[w+.005,-.015]]]){
        b.steel.face([...band(...p),...band(...q).reverse()],0x818f8e);
      }
      if(!low)for(const d of [-w+.015,w-.015])b.steel.rod(at(s,d,.036),at(s,d,.041),.006,EDGE,6,.006,true,false);
    }
    for(let s=.7; s<len-.12; s+=1.50){
      const [x,y,z]=at(s,0,0);
      if(wall){
        b.steel.box(x,(y+site.BUILDING.hall.v0)/2,z,width+.048,Math.abs(y-site.BUILDING.hall.v0),.040,STEEL);
      }else{
        const base=roofHeight(site,x);
        const rib=roof.v0+(Math.floor((y-roof.v0)/pitch)+.5)*pitch;
        b.steel.box(x,rib,base+.004,width+.055,.036,.008,0x515c58);
        b.steel.box(x,rib,base+.033,.043,.035,.057,GI);
        b.steel.box(x,(y+rib)/2,z-depth-.008,width+.024,Math.abs(y-rib)+.043,.018,EDGE);
      }
    }
    for(let s=Math.min(1.12,len/2);len>1.9&&s<len-.18;s+=5.0){
      const half=Math.min(w*.68,.060), h=depth+.001;
      b.detail.face([at(s-.115,-half,h),at(s+.115,-half,h),at(s+.115,half,h),at(s-.115,half,h)],0xd3ad39);
      for(let j=-1;j<=1;j++){
        const k=s+j*.055;
        b.detail.face([at(k-.021,-half,h+.0008),at(k+.005,-half,h+.0008),at(k+.038,half,h+.0008),at(k+.012,half,h+.0008)],0x494b40);
      }
    }
  }
  b.tray.face(profile.slice(0,-1).map(p=>nodes[0](...p)),GI);
  b.tray.face(profile.slice(0,-1).map(p=>nodes.at(-1)(...p)).reverse(),GI);
}

function ladder(b,route,low){
  const {ac,cable}=route;
  const {segments,nodes}=sectionFrames(ac,()=>SOUTH);
  for(const off of [-.083,.083]){
    const line=nodes.map(n=>n(off,0));
    strip(b.steel,line,.016,()=>SOUTH,GI,.046);
  }
  for(let i=0;i<segments.length;i++){
    const a=ac[i],e=ac[i+1],l=distance(a,e),{side,t}=segments[i];
    for(let s=.11;s<l;s+=.28){
      const at=add(a,t,s);
      b.steel.rod(add(at,side,-.086),add(at,side,.086),.016,GI,4,.016,false,false);
      if(!low && (Math.round((s-.11)/.28)%3===0))
        b.detail.rod(add(at,t,-.009),add(at,t,.009),.028,0x64706c,8);
    }
    for(let s=.35;s<l;s+=1.18){
      const [x,y,z]=add(a,t,s);
      b.steel.box(x,y+.04,z,.19,.081,.026,STEEL);
    }
  }
  b.detail.path(cable,.022,RUBBER,low?7:12);
}
function terminal(b,site,m,low){
  const {u,v,z,mast}=m, n=low?8:18, steel=b.masts;
  const tube=(a,h,ra,rb,color=GI)=>steel.rod([u,v,z+a],[u,v,z+h],ra,color,n,rb,true);
  // Assumed ridge saddle, tapering tubular mast and stainless ESE collection head.
  steel.box(u,v,z+.032,.185,.205,.052,STEEL);
  steel.box(u,v,z+.066,.15,.17,.016,EDGE);
  for(const dx of [-.062,.062])for(const dy of [-.074,.074])
    steel.rod([u+dx,v+dy,z+.065],[u+dx,v+dy,z+.089],.010,GI,6,.010,true,false);
  tube(.073,.17,.050,.048);
  tube(.15,mast*.62,.031,.025);
  tube(mast*.61,mast-.34,.026,.018);
  tube(mast*.61,mast*.61+.052,.036,.036,STEEL);
  const tipBase=mast-.35;
  for(const [a,h,r,r2] of [[0,.065,.023,.062],[.065,.115,.062,.069],[.115,.147,.069,.046],[.147,.200,.043,.025],[.20,.35,.017,.0015]]){
    tube(tipBase+a,tipBase+h,r,r2,EDGE);
  }
  for(let j=0;j<3;j++){
    const a=j*2*Math.PI/3,x=Math.cos(a),y=Math.sin(a);
    steel.rod([u+.050*x,v+.050*y,z+tipBase+.08],[u+.083*x,v+.083*y,z+tipBase+.18],.007,EDGE,7,.006);
    steel.rod([u+.083*x,v+.083*y,z+tipBase+.18],[u+.080*x,v+.080*y,z+tipBase+.252],.006,EDGE,7,.001);
  }
  const collar=z+mast*.51;
  tube(mast*.51-.018,mast*.51+.018,.036,.036,STEEL);
  for(const dx of [-.84,.84]){
    const y=v+(m.v<0?.04:-.25),x=u+dx,h=roofHeight(site,x);
    steel.box(x,y,h+.015,.088,.13,.026,GI);
    steel.rod([x,y,h+.027],[u+Math.sign(dx)*.026,v,collar],.0055,STEEL,low?4:7);
  }
}
function conductors(b,site,routes,low){
  for(const run of routes){
    const pts=run.points, isEast=run.id==='LA-2', isLA=run.id.startsWith('LA');
    const normal=(i,t)=>Math.abs(t[2])>.58?(isEast?EAST:SOUTH):UP;
    strip(b.steel,pts,isLA?.026:.032,normal,isLA?COPPER:0x929d95);
    for(let i=1;i<pts.length;i++){
      const a=pts[i-1],e=pts[i],l=distance(a,e),t=unit(diff(e,a));
      if(!low && l>1.4 && Math.min(a[2],e[2])>1)
        for(let s=.64;s<l;s+=1.40){
          const [x,y,z]=add(a,t,s);b.steel.box(x,y,z+.010,.054,.057,.017,STEEL);
        }
      if(Math.abs(t[2])<.88||l<2)continue;
      for(let s=.58;s<l;s+=1.24){
        const [x,y,z]=add(a,t,s);
        b.steel.box(x-(isEast?.020:0),y+(isEast?0:.020),z,isEast?.055:.070,isEast?.070:.055,.020,0x78817c);
      }
      if(e[2]<1.2){
        const p=[e[0],e[1],1.09]; b.steel.box(...p,isEast?.012:.049,isEast?.049:.012,.13,COPPER);
        for(const dz of [-.040,.040])b.steel.rod(add(p,[0,0,dz]),add(add(p,[0,0,dz]),isEast?EAST:SOUTH,.014),.009,EDGE,6,.009,true,false);
      }
    }
  }
}

function earthPit(b,p,i,low){
  const {u,v,z}=p;
  // Assumed cast cover and masonry collar bedded flush, with only a few millimetres of crown.
  b.detail.box(u,v,z-.033,.45,.45,.070,0x989184);
  b.steel.box(u,v,z-.008,.397,.397,.026,0x383c34);
  const lid=b.cast, half=.183,top=z+.009, iron=0x535148;
  const tile=(x0,y0,x1,y1,h=top,c=iron)=>lid.face([[u+x0,v+y0,h],[u+x1,v+y0,h],
    [u+x1,v+y1,h],[u+x0,v+y1,h]],c);
  // Split the actual lid around the two key pockets so a grazing view sees the recessed cast walls.
  const slot=.027,gap=.011;
  let last=-half;
  for(const cy of [-.128,.128]){
    const near=cy-gap,far=cy+gap;
    tile(-half,last,half,near); tile(-half,near,-slot,far);tile(slot,near,half,far);
    tile(-slot,near,slot,far,z+.006,0x302e28);
    const ring=[[-slot,near],[slot,near],[slot,far],[-slot,far]];
    for(let j=0;j<ring.length;j++){
      const p=ring[j],q=ring[(j+1)%4];
      const at=(k,h)=>[u+k[0],v+k[1],h];
      lid.face([at(p,top),at(q,top),at(q,z+.006),at(p,z+.006)],0x4a473d);
    }
    last=far;
  }
  tile(-half,last,half,half);
  if(!low){
    for(let row=-4;row<=4;row++)for(let col=-4;col<=4;col++){
      if((Math.abs(row)<=3 && Math.abs(col)<=1)||(Math.abs(row)<=1 && Math.abs(col)>=3))continue;
      const x=u+row*.035,y=v+col*.035,sgn=col%2===0?1:-1;
      const at=(a,b,h)=>[x+.707*(a-sgn*b),y+.707*(sgn*a+b),top+h];
      const ring=[at(-.014,0,0),at(0,-.0042,0),at(.014,0,0),at(0,.0042,0)];
      const crown=at(0,0,.003);
      for(let j=0;j<4;j++)lid.face([ring[j],ring[(j+1)%4],crown],iron);
    }
  }
  const plateZ=z+.012;
  b.labels.face([[u-.13,v-.036,plateZ],[u+.13,v-.036,plateZ],[u+.13,v+.036,plateZ],[u-.13,v+.036,plateZ]],0xffffff,labelUV(tag.pit+i));
  b.steel.box(u+.177,v+.14,z+.043,.025,.006,.076,GI);
  b.steel.box(u+.177,v+.124,z+.081,.025,.038,.006,GI);
}
function ltPanel(b,p,low){
  const [w,d,h]=p.size,{u:x,v:y,z}=p, pl=.13, face=y-d/2; // assumed concrete housekeeping plinth.
  b.detail.box(x,y,z+pl/2,w+.16,d+.14,pl,0xaaa395);
  b.steel.box(x,y,z+pl+.043,w-.04,d-.018,.086,STEEL);
  b.detail.box(x,y,z+pl+h/2,w,d,h,0xadb4b0);
  b.steel.box(x,y,z+pl+h+.012,w+.048,d+.046,.025,EDGE);
  for(const [offset,width] of [[-.2*w,.585*w],[.30*w,.38*w]]){
    const xx=x+offset, mid=z+pl+h*.505;
    b.detail.box(xx,face-.005,mid,width,.016,h-.085,0x52605d);
    b.detail.box(xx,face-.019,mid,width-.016,.024,h-.10,0xbfc6bf);
    for(const dz of [-.56,.58])b.steel.box(xx-width*.46,face-.036,mid+dz,.026,.024,.088,STEEL);
    b.detail.box(xx+width*.38,face-.042,mid-.015,.037,.035,.148,RUBBER);
    for(let i=0;i<6;i++)b.steel.box(xx,face-.038,z+pl+.24+i*.030,width*.55,.016,.010,0x7c8580);
  }
  const xx=x-.21*w, mz=z+pl+1.36;
  const inlet=[x-w/2,y,z+.60];
  b.steel.rod(inlet,add(inlet,[-.037,0,0]),.040,STEEL,8,.029,true,false);
  b.detail.box(xx,face-.041,mz,.36,.032,.223,RUBBER);
  b.detail.box(xx,face-.061,mz,.317,.017,.186,0x678184);
  b.detail.box(xx,face-.076,mz+.013,.220,.014,.097,0xadc0a4);
  if(!low)for(let i=0;i<5;i++)b.detail.box(xx-.078+i*.037,face-.086,mz+.012,.023,.005,.046,0x485848);
  plate(b.labels,tag.lt,xx,face-.034,z+pl+1.67,.46,.130,true);
  plate(b.labels,tag.ac,x+.30*w,face-.034,z+pl+1.32,.32,.115,true);
  for(let i=0;i<3;i++){
    const px=xx+(i-1)*.083;
    b.detail.rod([px,face-.034,mz-.207],[px,face-.062,mz-.207],.020,[0x98463b,0xb18c3d,0x507d86][i],low?6:14,.017,true);
  }
}
function* serviceSteps(ctx,modules){
  const {site}=ctx, low=ctx.quality==='low', routes=installedRoutes(site,modules);
  const b={tray:new Batch(),steel:new Batch(),detail:new Batch(),masts:new Batch(),cast:new Batch(),labels:new Batch()};
  for(const batch of Object.values(b))batch.setFrame(0,0,0,site.b2p(0,1).slice(0,2));
  const group=new THREE.Group();group.name='Solar balance of system';
  for(const tray of routes.dc){ drawTray(b,tray,site,low);yield; }
  for(const tap of routes.taps){
    b.detail.path(tap.points,.013,0x454c48,low?6:10);
    const tip=tap.points.at(-1),a=tap.points.at(-2);
    b.steel.rod(along(a,tip,.74),tip,.019,STEEL,8,.018,true,false);
  }
  ladder(b,routes,low);ltPanel(b,site.BOS.ltPanel,low);yield;
  for(const m of site.BOS.lightningArresters){terminal(b,site,m,low);yield;}
  conductors(b,site,[...routes.lightning,...routes.earth],low);
  for(const [i,p] of site.BOS.earthPits.entries()){earthPit(b,p,i,low);yield;}
  const steel=material('Galvanised fittings, bonding strips and cast covers',.54,.50,{side:THREE.DoubleSide});
  b.tray.mesh(group,'DC containment and covered rear drop',trayFinish(ctx),true,ctx);
  b.steel.mesh(group,'AC ladder, tray supports, saddles and bonding',steel);
  b.masts.mesh(group,'Ridge lightning arresters, stays and ESE heads',material('Terminal stainless steel and zinc',.34,.64),true,ctx);
  b.detail.mesh(group,'LT enclosure, chambers, string conduits and armoured cable',powderFinish(ctx),true);
  const iron=material('Cast iron chamber covers',.88,.24);
  b.cast.mesh(group,'Recessed cast covers and lifting pockets',iron);
  b.labels.mesh(group,'LT panel and earth chamber identification',labelSheet(ctx));
  group.userData={kind:'balance-of-system', stringEnds:routes.taps.map(t=>({string:t.id,module:t.module})),
    lightning:routes.lightning.map(r=>({id:r.id,pit:r.pit})), report:routes.report};
  return {group,report:routes.report};
}
export async function buildBOS(ctx,modules){
  return runInSlices(ctx,serviceSteps(ctx,modules));
}
