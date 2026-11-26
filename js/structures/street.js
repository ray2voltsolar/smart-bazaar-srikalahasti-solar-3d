import * as THREE from 'three';
import { box, bar, pipe, quad, slab } from './geometry.js';
import { V } from './kit.js';

// x is plan easting on the surveyed kerb. Positive inset faces the yard.
export function streetFrame(site) {
  const {points} = site.COMPOUND.streetWall;
  function segment(x) {
    const index = points.slice(1).findIndex(q => x <= q[0]);
    return index < 0 ? points.length - 2 : index;
  }
  const angle = x => {
    const i = segment(x), a = points[i], b = points[i + 1];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  };
  function at(x, inset, z = 0) {
    const theta = angle(x), a = points[segment(x)];
    return [x + Math.sin(theta)*inset, a[1] + (x-a[0])*Math.tan(theta) - Math.cos(theta)*inset, z];
  }
  // The trace is the street edge. Keep the full projecting pier cap on the property.
  const gateSetback=site.COMPOUND.streetWall.gate.pillar[1]/2+.065; // assumed 5 mm kerb clearance
  // from photo 3: the western pier sits just inside the traced driveway mouth.
  const nearPier = site.COMPOUND.streetWall.gate.x0 + .32;
  const nearCap = 2.86; // assumed crest above street level at the utility pier
  return {at, angle, gateSetback, nearPier, nearCap};
}

export function streetWall({site}, B) {
  const {gate, eastPart, westPart, innerWall, points} = site.COMPOUND.streetWall;
  const {at:kerb,angle,gateSetback,nearPier,nearCap}=streetFrame(site);
  const at=(x,d,z=0)=>kerb(x,gateSetback+d,z);
  const iron = '#161614', cement = '#776953';
  const rect = (x,d,z,w,l,h,colour,key='plaster') => box(B,key,colour,...at(x,d,z),w,l,h,angle(x));
  const rail = (a,b,w,h,col=iron) => bar(B,'steel',col,a,b,w,h);
  function pillar(x,[w,d,h]) {
    rect(x,0,0,w,d,h-.18,cement);
    // from photo 3: runoff and aggregate exposure below the two projecting cap courses.
    const offset=x*.69, dx=w*.5*Math.cos(angle(x));
    const skin=[[x-dx,-d/2-.004],[x+dx,-d/2-.004],[x+dx,d/2+.004],[x-dx,d/2+.004]].reverse();
    for(let i=0;i<4;i++){
      const a=skin[i], b=skin[(i+1)%4];
      B.add('limewash',quad([at(...a,.01),at(...b,.01),at(...b,h-.18),at(...a,h-.18)],
        [[offset,0],[offset+w,0],[offset+w,1],[offset,1]]),cement);
    }
    rect(x,0,h-.18,w+.055,d+.055,.075,'#675d51');
    rect(x,0,h-.105,w+.12,d+.12,.105,'#827665');
  }
  function masonry(a,b,h) {
    const width=(b-a)/Math.cos(angle((a+b)/2));
    rect((a+b)/2,0,0,width,.26,h,cement);
    rect((a+b)/2,0,h-.045,width,.30,.065,'#b1a593');
  }
  pillar(nearPier,[...gate.pillar.slice(0,2),nearCap]);
  pillar(gate.x1,gate.pillar);
  masonry(gate.x0,nearPier,westPart.height);
  for(let i=1;points[i][0]<=gate.x0;i++)masonry(points[i-1][0],points[i][0],westPart.height);
  // from photo 3: the fabric shop opens directly beside the poster bay.
  const end=-28.1, bays=2;
  masonry(end,points.at(-1)[0],.26); // assumed shop plinth along the remaining survey line
  const bay=(end-gate.x1)/bays;
  function sign(point,width,height,key) {
    // point reads left-to-right to a viewer standing in the street.
    rail(point(-width/2-.022,0,-.015),point(width/2+.022,0,-.015),.027,height+.043,'#585550');
    B.add(key,quad([point(-width/2,-height/2,0),point(width/2,-height/2,0),point(width/2,height/2,0),point(-width/2,height/2,0)]));
    for(const side of [-1,1])rail(point(side*width*.39,height*.44,.004),point(side*(width/2+.045),height*.49,-.085),.01,.012,'#806856');
  }
  for(let i=0;i<bays;i++){
    const right=gate.x1+(i+1)*bay;
    pillar(right,eastPart.pillar);
    const a=right-bay+(i?eastPart.pillar[0]:gate.pillar[0])*.5, b=right-eastPart.pillar[0]*.5;
    const h=eastPart.masonry,top=eastPart.fenceTop;
    masonry(a,b,h);
    const count=Math.ceil((b-a)/.132); // from photo 3: close vertical pickets, visible gaps between them
    for(let k=0;k<count;k++)rect(a+(k+.5)*(b-a)/count,0,h,.053,.047,top-h,iron,'steel');
    for(const z of [h+.09,top-.09])rail(at(a,.025,z),at(b,.025,z),.044,.047);
    const u=i*.31;
    B.add('posters',quad([at(b-.035,-.135,.085),at(a+.035,-.135,.085),at(a+.035,-.135,h-.065),at(b-.035,-.135,h-.065)],
      [[u,0],[u+.68,0],[u+.68,1],[u,1]]));
    const mid=(a+b)/2;
    const face=(x,z)=>(s,t,out)=>at(x-s,-.060-out,z+t);
    if(i===1)sign(face(mid,h+.42),Math.min(2.57,b-a-.12),.62,'banner');
    else sign(face(mid+(i===0?-.65:.12),h+.44),.48,.32,'notice');
  }
  // from photo 3: near leaf is part open; the opposite leaf folds deeper into the entrance.
  const clear=(gate.x1-nearPier)/Math.cos(angle(gate.x0))-gate.pillar[0];
  for(const [x,hand,swing] of [[nearPier,1,.12],[gate.x1,-1,1.92]]){
    const xH=x+hand*(gate.pillar[0]/2+.035)*Math.cos(angle(x));
    const hinge=at(xH,.055),theta=angle(x), length=clear/2-.045;
    const dx=hand*Math.cos(swing)*Math.cos(theta)+Math.sin(swing)*Math.sin(theta);
    const dy=hand*Math.cos(swing)*Math.sin(theta)-Math.sin(swing)*Math.cos(theta);
    const nx=-hand*dy, ny=hand*dx;
    const leaf=(s,z,d=0)=>[hinge[0]+dx*s+nx*d,hinge[1]+dy*s+ny*d,z];
    for(const z of [.21,1.11,1.96])rail(leaf(0,z),leaf(length,z),.052,.069);
    for(let k=0;k<=8;k++){
      const s=k*length/8;
      box(B,'steel',iron,...leaf(s,.09),.062,.050,2.00,Math.atan2(dy,dx));
    }
    for(const z of [.29,1.77])pipe(B,'steel','#685a4b',leaf(0,z),leaf(0,z+.15),.039,8);
    sign((s,t,d)=>leaf(length*.5-hand*s,1.76+t,.055+d),.48,.33,'notice');
  }

  // assumed fan-out of the concrete drive and fence, following the west yard into the site.
  const drive=[[gate.x0+.30,.19],[gate.x1-.30,.19],[gate.x1+5.9,6],[gate.x1+9.1,12.2],[gate.x1+.7,18.2],[gate.x0-1.65,18.2],[gate.x0-.60,6]];
  const floor=drive.map(([x,d])=>at(x,d).slice(0,2));
  B.add('plaster',slab(site.ringArea(floor)>0?floor:floor.reverse(),[],.048),'#b0a598');
  for(const d of [3.4,7.5,11.7,15.8])rail(at(gate.x0-.06*d,d,.051),at(gate.x1+.025*d,d,.051),.017,.007,'#8c8378');
  const stop=17.5, h=innerWall.height;
  // from photo 3: the yellow retaining wall turns across the back of the drive.
  const turnA=at(gate.x1+.45,7.2), turnB=at(gate.x1+7.2,7.2);
  const raised=(p,z)=>[p[0],p[1],z];
  bar(B,'plaster','#a18c60',raised(turnA,h/2),raised(turnB,h/2),.23,h);
  const front=(x,z)=>at(x,7.075,z);
  B.add('limewash',quad([front(gate.x1+7.2,0),front(gate.x1+.45,0),front(gate.x1+.45,h),front(gate.x1+7.2,h)],[[0,0],[6.7,0],[6.7,1],[0,1]]),'#b8a164');
  const inside=(d,z,face=0)=>at(gate.x1+.17+d*.044+face,d,z);
  bar(B,'plaster','#bca879',inside(6,h/2),inside(stop,h/2),.24,h);
  B.add('limewash',quad([inside(6,.03,-.124),inside(stop,.03,-.124),inside(stop,h,-.124),inside(6,h,-.124)],
    [[0,0],[stop,0],[stop,1],[0,1]]),'#d2bc82');
  for(let d=6;d<stop;d+=3.35)rect(gate.x1+.17+d*.044,d,0,.33,.31,h+.105,'#c4af80');
  const meshAt=(d,z)=>at(gate.x0-.12-.093*d,d,z);
  for(let d=.55;d<16;d+=2.5)pipe(B,'steel','#707369',meshAt(d,0),meshAt(d,1.69),.034,6);
  for(const z of [.20,1.57])rail(meshAt(.55,z),meshAt(15.55,z),.026,.029,'#777b72');
  const net=[meshAt(.55,.20),meshAt(15.55,.20),meshAt(15.55,1.57),meshAt(.55,1.57)];
  B.add('meshFence',quad(net,[[0,0],[15,0],[15,1.37],[0,1.37]]));
}

// from photo 3: a narrow fabric shop at the last pier, a line of clothes in shade,
// parked two-wheelers and a moulded chair. Dimensions and colours are assumed.
export function cornerShop({site,quality},B) {
  const {at,angle}=streetFrame(site), x=-23.5, theta=angle(x), low=quality==='low';
  const p=(s,d,z)=>at(x+s*Math.cos(theta),.54+d,z);
  const block=(s,d,z,w,l,h,col,key='paint')=>box(B,key,col,...p(s,d,z),w,l,h,theta);
  const rod=(a,b,r,col)=>pipe(B,'steel',col,p(...a),p(...b),r,low?4:7);
  block(0,2.52,0,3.16,2.46,2.56,'#74664e','plaster');
  block(.15,1.275,.08,2.65,.08,2.15,'#403d36');
  block(0,1.19,2.29,3.2,.24,.32,'#6e7770');
  for(const s of [-1.42,1.42])rod([s,.32,0],[s,.35,2.16],.026,'#707064');
  for(let i=0;i<12;i++){
    const a=-1.65+i*.275,b=a+.275;
    const height=s=>2.17+.025*Math.cos(s*19);
    B.add('cloth',quad([p(a,.11,height(a)),p(b,.11,height(b)),p(b,1.42,2.58),p(a,1.42,2.58)]),'#929478');
    B.add('cloth',quad([p(a,.11,height(a)-.14),p(b,.11,height(b)-.17),p(b,.11,height(b)),p(a,.11,height(a))]),'#838773');
  }
  rod([-1.32,.60,1.96],[1.41,.60,1.96],.018,'#857055');
  for(let i=0;i<8;i++){
    const s=-1.19+i*.335,z=1.93, hem=.68+(i%3)*.12;
    const tint=['#9f5143','#e0c6a1','#617c84','#855c73','#c69357'][i%5];
    const ring=[[-.09,-.03],[-.20,-.12],[-.17,-.29],[-.12,-.27],[-.14,-hem],[.14,-hem+.025],[.12,-.27],[.17,-.29],[.20,-.12],[.09,-.03]];
    const shape=new THREE.Shape(ring.map(([u,v])=>new THREE.Vector2(u,v)));
    const g=new THREE.ShapeGeometry(shape);g.rotateY(theta);g.translate(...V(...p(s,.59,z-.04*(i%2))).toArray());B.add('cloth',g,tint);
    rod([s,.60,1.97],[s,.59,1.88],.009,'#766753');
  }
  // Chair with a slotted back, four splayed legs and arm rests.
  const cx=-1.10,cy=.05,chair='#837050';
  block(cx,cy,.43,.43,.44,.057,chair);
  for(const side of [-1,1]){
    for(const end of [-1,1])rod([cx+side*.24,cy+end*.22,0],[cx+side*.17,cy+end*.16,.44],.027,chair);
    rod([cx+side*.21,cy-.15,.45],[cx+side*.21,cy-.15,.63],.020,chair);
    rod([cx+side*.21,cy-.15,.63],[cx+side*.21,cy+.20,.66],.025,chair);
  }
  for(let i=-2;i<=2;i++)block(cx+i*.088,cy+.205,.47,.055,.047,.38,chair);
  block(cx,cy+.205,.80,.43,.05,.09,chair);

  // Parked step-through scooters, each with contoured bodywork and exposed wheels.
  for(const [sx,d,heading,tint] of [[-5.45,-.49,.85,'#422d2c'],[2.04,-.48,.52,'#58676b']]){
    const a=theta+heading,c=Math.cos(a),s=Math.sin(a),center=p(sx,d,0);
    const bike=(l,w,z)=>[center[0]+l*c-w*s,center[1]+l*s+w*c,z];
    const oval=(l,w,z,rx,ry,rz,col)=>{
      const g=new THREE.SphereGeometry(1,low?7:12,low?4:8);g.scale(rx,rz,ry);g.rotateY(a);g.translate(...V(...bike(l,w,z)).toArray());B.add('paint',g,col);
    };
    for(const l of [-.58,.62]){
      const g=new THREE.TorusGeometry(.204,.058,low?4:7,low?12:24);
      g.rotateY(a);g.translate(...V(...bike(l,0,.265)).toArray());B.add('paint',g,'#373632');
      pipe(B,'steel','#8a8980',bike(l,-.045,.265),bike(l,.045,.265),.135,low?8:14);
    }
    oval(-.39,0,.52,.41,.17,.13,tint);oval(-.27,0,.69,.39,.165,.062,'#282724');
    const motor=(a,b,width,depth,colour)=>bar(B,'steel',colour,bike(...a),bike(...b),width,depth);
    motor([-.54,0,.32],[.28,0,.47],.13,.12,'#3b3831');
    motor([.05,0,.36],[.43,0,.78],.095,.11,'#413c35');
    for(const side of [-1,1])motor([-.53,side*.13,.29],[-.28,side*.13,.57],.028,.039,'#838173');
    oval(.41,0,.70,.092,.14,.22,tint);oval(.48,0,.95,.10,.16,.092,tint);
    oval(-.11,0,.49,.32,.16,.15,tint);
    oval(.57,0,.46,.23,.087,.072,tint);
    oval(-.68,0,.54,.085,.144,.071,'#853c32');
    box(B,'paint','#d0c3a4',...bike(-.78,0,.37),.035,.19,.092,a);
    oval(-.37,-.14,.29,.24,.049,.053,'#89877e');
    for(const side of [-1,1]){
      pipe(B,'steel','#a7a398',bike(-.61,side*.15,.59),bike(-.23,side*.20,.63),.012,5);
      pipe(B,'steel','#7b7971',bike(-.54,side*.14,.28),bike(-.30,side*.15,.52),.022,5);
    }
    oval(.57,0,1.00,.045,.12,.065,'#d5d1ad');
    box(B,'paint','#44423e',...bike(.08,0,.325),.60,.31,.065,a);
    pipe(B,'steel','#827f71',bike(.42,0,.76),bike(.62,0,.27),.040,7);
    pipe(B,'steel','#454540',bike(.43,-.25,.98),bike(.43,.25,.98),.026,7);
    for(const side of [-1,1]){
      pipe(B,'steel','#605e55',bike(.43,side*.19,1),bike(.45,side*.28,1.19),.011,5);
      oval(.45,side*.30,1.19,.062,.031,.042,'#474d48');
    }
    pipe(B,'steel','#655f52',bike(-.18,.07,.34),bike(-.24,.22,.02),.018,6);
  }
}
