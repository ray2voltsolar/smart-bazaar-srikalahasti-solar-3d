import {runInSlices} from './schedule.js';
import * as THREE from 'three';
import {Batch,material,powderFinish,labelSheet,plate,tag} from './bos-mesh.js';
import {easedCable} from './bos-route.js';

const ZINC=0xa4acae, EDGE=0xc5ccc9, SHADOW=0x435054, RUBBER=0x252a2c;
const SHELL=0xd9dcd6, PORCELAIN=0xe4e6df, SIGNAL=0xac3024;

// Equipment envelope, fastenings and support dimensions are assumed generic utility string inverters.
function* inverter(b,x,inv,low,acInput){
  const {metal,paint,labels}=b;
  const bottom=1.03, mid=1.38,front=.493;
  for(const z of [1.14,1.58])metal.box(x,.089,z,.96,.09,.048,ZINC);
  metal.box(x,.144,mid,.96,.09,.65,SHADOW);
  const fins=low?4:30;
  for(let i=0;i<fins;i++)metal.box(x-.505+i*1.01/(fins-1),.195,mid,.009,.12,.60,0x879295);
  b.body.housing(x,.324,mid,1.05,.31,.70,.061,SHELL,low?1:5);
  b.body.housing(x,.456,mid,1.025,.066,.679,.059,0x4c5554,low?1:4);
  b.body.housing(x,.469,mid,1.018,.050,.671,.058,PORCELAIN,low?1:5);
  // Raised die-cast lid, perimeter keep-screws and a smoked recessed display.
  paint.housing(x+.22,front+.005,mid+.09,.374,.036,.121,.034,0x65716e,low?1:3);
  paint.box(x+.22,front+.025,mid+.093,.307,.012,.079,0x1b2d30);
  paint.box(x+.252,front+.033,mid+.098,.138,.004,.043,0x507675);
  for(let i=0;i<3;i++)paint.rod([x+.166-i*.038,front+.033,mid+.096],[x+.166-i*.038,front+.039,mid+.096],.008,i===0?0x60b97f:0x57615e,low?4:9,.008,true);
  for(const sign of [-1,1]){
    for(const z of [1.10,1.66])metal.rod([x+sign*.449,.488,z],[x+sign*.449,.498,z],.010,0x88918d,6,.010,true,false);
  }
  if(!low){
    // A separate service cover, a folded lower lip and external fin stacks
    // give the casting depth even when seen almost straight on.
    paint.housing(x-.16,.494,1.521,.488,.032,.144,.030,0xcbd0c8,3);
    for(const sign of [-1,1]){
      for(let i=0;i<7;i++)
        metal.box(x+sign*.513,.176+i*.024,1.37,.041,.009,.50,0x929c9c);
      metal.box(x+sign*.493,.196,1.11,.069,.23,.021,0x788786);
      const xx=x-.16+sign*.17;
      metal.rod([xx,.509,1.521],[xx,.514,1.521],.0075,0x929c94,6,.0075,true,false);
    }
  }

  plate(labels,tag.data,x-.344,front+.002,1.127,.194,.072);
  plate(labels,tag.inverter,x+.282,front+.002,1.586,.258,.084);

  paint.box(x,.306,bottom-.011,.89,.20,.026,0x525b58);
  const inputs=inv.strings,sideCount=low?4:8;
  for(let i=0;i<inputs;i++){
    if (!(i%3)) yield;
    const xx=x+.16+i*.030-.27;
    for(let row=0;row<2;row++){
      const yy=.307+row*.052;
      metal.rod([xx,yy,bottom-.020],[xx,yy,bottom-.040],.0142,0x757d79,6,.0142,false,false);
      paint.rod([xx,yy,bottom-.038],[xx,yy,bottom-.083],.0116,RUBBER,sideCount,.009);
      const bundle=x+.095+(i-(inputs-1)/2)*.015;
      paint.path([[xx,yy,bottom-.080],[xx,yy,.898],[bundle,.287,.822],[bundle,.234,.740]],.0045,row?0x393d3c:0x25292a,sideCount);
    }
  }
  // Open cable fan disappears behind the lipped cover of the vertical raceway.
  metal.box(x+.098,.216,.595,.237,.071,.29,ZINC);
  metal.box(x+.098,.252,.595,.224,.013,.282,EDGE);
  for(const h of [.48,.69])metal.box(x+.098,.261,h,.239,.012,.016,SHADOW);
  const acX=x-.302;
  metal.rod([acX,.31,1.03],[acX,.31,.982],.036,SHADOW,8,.035,true,false);
  paint.path(easedCable([[acX,.31,.98],[acX,.31,.87],[acX+.07,.28,.79],[acX+.07,.24,.56],
    [acInput,.23,.56],[acInput,.23,.897]],.10),.019,RUBBER,low?5:9);
  paint.rod([x-.365,.484,1.32],[x-.365,.510,1.32],.058,0xe1b13c,low?8:20,.058,true);
  paint.rod([x-.365,.507,1.32],[x-.365,.524,1.32],.043,0x803229,low?6:14,.043,true);
  paint.box(x-.365,.535,1.32,.025,.028,.085,SIGNAL);
}
// Cabinet construction, wall fixing positions and clearances are assumed.
function cabinet(b,x,isDc,low){
  const {body,metal,paint,labels}=b, w=isDc?.80:.70,h=isDc?1:.90,top=isDc?1.90:1.82;
  const z=top-h/2, front=.368;
  body.box(x,.218,z,w,.25,h,isDc?0x939b96:0x828f90);
  paint.box(x,.347,z,w-.018,.016,h-.024,SHADOW);
  body.housing(x,.359,z,w-.030,.029,h-.038,.030,isDc?0xb3b9af:0xaab4ad,low?2:4);
  metal.box(x,.224,top+.009,w+.030,.28,.018,EDGE);
  for(const dz of [-.30,.30])metal.box(x+w*.46,front+.012,z+dz,.025,.031,.078,0x778382);
  paint.box(x-w*.41,front+.012,z-.05,.039,.032,.128,SHADOW);
  metal.box(x-w*.41,front+.035,z-.075,.017,.027,.076,EDGE);
  if(isDc){
    paint.box(x,.385,z-.088,.196,.026,.187,0xe1ac35);
    paint.rod([x,.391,z-.089],[x,.416,z-.089],.064,0x8b2a20,low?10:24,.061,true);
    paint.housing(x,.428,z-.089,.033,.037,.135,.013,SIGNAL,2);
    metal.box(x,.18,top+.018,.305,.20,.045,ZINC);
  }else{
    paint.housing(x,.376,z,.265,.038,.21,.028,SHADOW,low?2:4);
    paint.box(x,.401,z,.231,.013,.175,0x475456);
    paint.box(x,.409,z,.146,.01,.139,0x2c3436);
    paint.box(x,.420,z+.017,.102,.028,.048,0x7d8e8d);
    paint.box(x,.432,z+.034,.077,.005,.015,0xb0c8a8);
    for(let i=0;i<3;i++)paint.rod([x+(i-1)*.075,.376,z+.18],[x+(i-1)*.075,.398,z+.18],.016,[SIGNAL,0xe1b34e,0x577b84][i],low?6:12,.014,true);
  }
  plate(labels,isDc?tag.dc:tag.ac,x,.375,z+(isDc?.275:-.284),isDc?.46:.41,isDc?.160:.142);
  metal.box(x,.229,top-h-.014,w*.66,.164,.028,0x75827f);
  for(const dx of (isDc?[-.17,-.09,-.01,.07,.15]:[-.15,.15])){
    const xx=x+dx, bottom=top-h;
    metal.rod([xx,.23,bottom],[xx,.23,bottom-.043],.021,0x818c87,6,.019,true,false);
    if(isDc)paint.path([[xx,.23,bottom-.04],[xx,.23,.78],[xx+.04,.20,.70],[xx+.04,.20,.50]],.010,RUBBER,low?5:8);
  }
}

function extinguisher(b,x,y,z,low,co2){
  const {paint,metal,labels}=b, sides=low?10:24;
  metal.box(x,.044,z+.11,.084,.088,.116,SHADOW);
  metal.box(x,y-.072,z+.11,.09,.08,.25,SHADOW);metal.box(x,y-.016,z-.216,.17,.18,.024,ZINC);
  const profile=co2
    ? [[-.216,.052],[-.202,.072],[-.174,.083],[.146,.083],[.183,.073],[.207,.049],[.216,.024]]
    : [[-.216,.059],[-.202,.083],[-.175,.094],[.135,.094],[.18,.082],[.212,.045],[.216,.024]];
  for(let i=1;i<profile.length;i++){
    const a=profile[i-1],c=profile[i];paint.rod([x,y,z+a[0]],[x,y,z+c[0]],a[1],co2?0x982b24:0xab3024,sides,c[1]);
  }
  paint.rod([x,y,z-.089],[x,y,z-.068],co2?.085:.096,0x353b39,sides);
  metal.rod([x,y,z+.214],[x,y,z+.263],.022,0xa08a50,8,.020,true);
  paint.box(x+.033,y,z+.271,.112,.030,.019,SIGNAL);
  paint.path([[x+.08,y,z+.273],[x+.018,y,z+.294],[x-.025,y,z+.284]],.008,SIGNAL,6);
  if(!co2){
    metal.rod([x-.015,y+.013,z+.240],[x-.015,y+.041,z+.240],.022,EDGE,10,.022,true);
    paint.rod([x-.015,y+.040,z+.240],[x-.015,y+.044,z+.240],.018,0xe9e8d4,10,.018,true);
  }
  paint.path([[x-.021,y,z+.241],[x-.080,y,z+.24],[x-.119,y,z+.185],[x-.127,y+.012,z+.08],[x-.102,y+.06,z-.14]],.009,RUBBER,7);
  if(co2){
    paint.rod([x-.114,y+.046,z+.04],[x-.125,y+.066,z-.12],.019,RUBBER,sides,.050,true);
  }
  plate(labels,co2?tag.co2:tag.powder,x,y+(co2?.085:.096),z+.04,.125,.066);
}
// Assumed folded GI sheet with two triangulated arms. The notch admits the rear wall tray.
function shelter(b,s){
  const width=s.width+.12, depth=s.canopy.depth, top=s.canopy.z-s.z;
  const metal=b.shade, zAt=y=>top-.085*y, lip=.024;
  for(const x of [-width*.39,width*.27]){
    metal.box(x,.035,top-.27,.087,.069,.50,ZINC);
    metal.rod([x,.039,top-.059],[x,depth-.035,zAt(depth)-.058],.031,EDGE,4,.031,false,false);
    metal.rod([x,.045,top-.49],[x,depth*.83,zAt(depth*.83)-.071],.023,ZINC,4,.023,false,false);
  }
  for(const y of [.23,depth-.068])metal.box(0,y,zAt(y)-.040,width-.04,.048,.047,ZINC);
  const pitch=width/18;
  for(let i=0;i<18;i++){
    const base=-width/2+i*pitch;
    const section=[[0,0],[.15,0],[.25,lip],[.40,lip],[.50,0],[1,0]];
    const back=Math.abs(base+pitch/2-1.20)<.25?.18:.002;
    for(let j=1;j<section.length;j++){
      const [a,ha]=section[j-1],[c,hc]=section[j];
      const pt=(u,y,h)=>[base+u*pitch,y,zAt(y)+h];
      const face=[pt(a,back,ha),pt(c,back,hc),pt(c,depth,hc),pt(a,depth,ha)];
      metal.face(face,ha===hc?0x9ca7a2:0x89968f);
      metal.face(face.map(([x,y,z])=>[x,y,z-.006]).reverse(),0x75827d);
    }
  }
  metal.box(0,depth,zAt(depth)-.019,width,.019,.046,EDGE);
}

function* stationSteps(ctx){
  const group=new THREE.Group();group.name='Rear platform inverter station';
  const s=ctx.site.INVERTER_STATIONS[0], inv=ctx.site.INVERTERS.find(v=>s.inverters.includes(v.id));
  const low=ctx.quality==='low',b={body:new Batch(),metal:new Batch(),paint:new Batch(),shade:new Batch(),labels:new Batch()};
  for(const batch of Object.values(b))batch.setFrame(s.x,s.y,s.z,s.normal);
  // Local X points west when looking at this south-facing rack.
  const dcX=s.u-ctx.site.BOS.dcTrays.find(t=>!t.plane).route.at(-1).u, acX=-1.15;
  for(const x of [dcX,0,acX]){
    b.metal.box(x,.035,1.40,.057,.058,1.36,ZINC);
    for(const h of [.80,1.97]){
      b.metal.box(x,.010,h,.123,.023,.095,SHADOW);
      for(const dx of [-.045,.045])b.metal.rod([x+dx,.021,h],[x+dx,.03,h],.009,EDGE,6,.009,true,false);
    }
  }
  for(const z of [1.08,1.60])b.metal.box(0,.075,z,s.width-.12,.041,.044,ZINC);
  shelter(b,s);yield;
  cabinet(b,dcX,true,low);yield;
  yield* inverter(b,.065,inv,low,acX+.15);
  cabinet(b,acX,false,low);yield;
  const logger=-.59,lz=1.94;
  b.metal.box(logger,.031,lz,.18,.066,.103,ZINC);
  b.body.housing(logger,.133,lz,.245,.148,.16,.027,SHELL,3);
  b.paint.rod([logger+.079,.12,lz+.07],[logger+.079,.12,lz+.235],.008,SHADOW,8,.006,true);
  plate(b.labels,tag.logger,logger,.208,lz,.18,.057);
  b.paint.rod([logger-.085,.207,lz-.057],[logger-.085,.213,lz-.057],.008,0x598368,8,.007,true);
  b.paint.path(easedCable([[logger,.135,lz-.08],[logger,.135,lz-.19],[logger+.07,.12,lz-.24],
    [logger+.07,.12,1.32],[-.42,.15,1.32]],.036),.009,RUBBER,6);
  // Raised copper earth bar on two standoffs beneath the logger.
  for(const x of [-.41,-.72])b.paint.rod([x,0,.67],[x,.122,.67],.029,0x74513f,8,.024,true);
  b.metal.box(-.566,.127,.67,.44,.018,.045,0xaf7951);
  for(let i=0;i<5;i++)b.metal.rod([-.72+i*.077,.131,.67],[-.72+i*.077,.148,.67],.012,EDGE,6,.012,true,false);
  b.paint.path([[-.44,.14,.67],[-.43,.17,.59],[-.35,.19,.57],[-.30,.21,.59],[-.27,.21,.85],[-.26,.23,1.04]],.008,0x52754b,7);
  const acBond=easedCable([[-.71,.14,.67],[-.76,.14,.60],[-.91,.16,.62],[-.91,.16,.93]],.046);
  b.paint.path(acBond,.008,0x577c49,7);
  b.paint.rod([-.91,.16,.867],[-.91,.16,.899],.009,0xd7b650,8);
  b.metal.box(.70,.21,.49,1.48,.10,.094,ZINC);
  b.metal.box(.70,.263,.49,1.48,.012,.089,EDGE);
  // Both wall brackets fit beneath the AC cabinet inside the bay reserved by the platform designer.
  extinguisher(b,-1.08,.183,.525,low,true);
  extinguisher(b,-1.46,.183,.525,low,false);
  yield;
  const steel=material('Galvanised steel framing and folded sheet',.48,.54);
  b.metal.mesh(group,'Mounting strut, earth bar and terminations',steel);
  b.shade.mesh(group,'Corrugated equipment canopy and brackets',steel,true);
  const finish=powderFinish(ctx);
  b.body.mesh(group,'ST-1 distribution boards, inverter enclosure and data logger',finish,true);
  b.paint.mesh(group,'Station instruments, extinguishers and wiring',finish);
  b.labels.mesh(group,'Station identification and hazard signs',labelSheet(ctx));
  group.userData={kind:'inverter-station',id:s.id,inverters:s.inverters,equipment:s.equipment};
  return {group};
}
export async function buildInverterStations(ctx){
  return runInSlices(ctx,stationSteps(ctx));
}
