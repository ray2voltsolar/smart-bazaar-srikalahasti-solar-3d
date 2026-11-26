import { cornerShop } from './street.js';
import * as THREE from 'three';
import { V,rng } from './kit.js';
import { box,pipe,bar,quad } from './geometry.js';

function cart(ctx,B,settings,index){
  // from photos 3,4: each tarp is lashed independently to a simple frame on spoked cart wheels.
  // assumed cart dimensions, pole lean, produce colours and tie heights.
  const [u,v,angle,w,d,colour,lining]=settings,random=rng(320+index);
  const [x,y]=ctx.site.b2p(u,v), c=Math.cos(angle), s=Math.sin(angle),low=ctx.quality==='low';
  const at=(a,b,z)=>[x+c*a-s*b,y+s*a+c*b,z];
  const rect=(a,b,z,width,depth,h,tint,mat='paint')=>box(B,mat,tint,...at(a,b,z),width,depth,h,angle);
  const stick=(a,b,r,tint)=>pipe(B,'steel',tint,at(...a),at(...b),r,low?5:8);
  const axleHeight=.38, deck=index===1?.67:.84;
  const timber='#544233', hub='#50534d', cartPaint=['#315b46','#435b51','#675642'][index%3];
  rect(0,0,deck-.14,w,d,.14,timber);
  rect(0,0,deck-.17,w+.08,d+.04,.08,cartPaint);
  rect(0,0,deck-.37,w*.81,d*.77,.19,'#453e32');
  for(const b of [-1,1]){
    rect(0,b*(d/2-.025),deck,w,.045,.135,cartPaint);
    for(const a of [-1,1]){
      const cx=a*w*.33,cy=b*(d*.5-.02);
      const wheel=new THREE.TorusGeometry(.345,.034,low?4:6,low?16:28);
      // Default ring lies in XY (vertical), normal along the cart's transverse axis.
      wheel.rotateY(angle);wheel.translate(...V(...at(cx,cy,axleHeight)).toArray());
      B.add('steel',wheel,'#413e37');
      for(let j=0;j<(low?4:8);j++){
        const t=Math.PI*j/(low?4:8), dx=.33*Math.cos(t),dz=.33*Math.sin(t);
        stick([cx-dx,cy,axleHeight-dz],[cx+dx,cy,axleHeight+dz],.009,hub);
      }
      stick([cx,cy-.065,axleHeight],[cx,cy+.065,axleHeight],.054,hub);
      stick([cx,cy,axleHeight],[cx+.09,cy,deck],.026,hub);
    }
  }
  const W=w/2+.24,D=d/2+.23,H=[1.55,1.46,1.48,2.4,2.42][index]; // assumed low cart shades, lashed above a seated vendor
  const tarp=index===1?'marketTarp':'cloth';
  function top(t,q){
    const a=t*2-1,b=q*2-1;
    const scallop=Math.sin(Math.PI*t)*Math.sin(Math.PI*q);
    return H+.09*(1-Math.abs(b))-.24*scallop-.12*Math.sin(Math.PI*t)+.085*a-.064*b
      +.023*Math.sin(19*t+6*q+index)+.035*Math.cos(29*t-3*q)*Math.abs(b);
  }
  for(const a of [-1,1])for(const b of [-1,1]){
    const tip=[a*(W-.12),b*(D-.09),top((a+1)/2,(b+1)/2)-.065];
    stick([a*(w*.5-.08),b*(d*.5-.035),deck-.21],tip,.029,'#685033');
    for(const f of (low?[.83]:[.26,.57,.83])){ // assumed bamboo nodes and twine at the lashing
      const stem=tip.map((v,i)=>v*f+[a*(w*.5-.08),b*(d*.5-.035),deck-.21][i]*(1-f));
      stick(stem,[stem[0],stem[1],stem[2]+.021],.033,'#655337');
    }
  }
  for(const b of [-1,0,1])stick([-W+.07,b*D,top(0,(b+1)/2)-.095],[W-.07,b*D,top(1,(b+1)/2)-.095],.027,timber);
  // Continuous folded membrane; the edges hang below the tensioned top with an uneven hem.
  const nx=low?8:16,ny=low?4:8, pos=[],uv=[],ix=[];
  const point=(t,q,drop=0)=>at((t*2-1)*W,(q*2-1)*D,top(t,q)-drop);
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    const t=i/nx,q=j/ny;pos.push(...V(...point(t,q)).toArray());uv.push(t,q);
    if(i<nx&&j<ny){const k=j*(nx+1)+i;ix.push(k,k+1,k+nx+1,k+nx+1,k+1,k+nx+2);}
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();B.add(tarp,g,colour);
  for(const q of [0,1]){
    const hem=t=>.12+.037*Math.sin(11*t+index)+.053*Math.cos(19*t)+.13*Math.abs(t*2-1)**5;
    for(let i=0;i<nx;i++){
      const l=i/nx,r=(i+1)/nx;
      B.add(tarp,quad([point(l,q),point(r,q),point(r,q,hem(r)),point(l,q,hem(l))],[[l,1],[r,1],[r,0],[l,0]]),lining);
      if(q===0&&i%4===0)bar(B,'paint',timber,point(l,q,hem(l)),at((l*2-1)*W+.025,-D+.12,H-.46),.008,.009);
    }
  }
  for(const t of [0,1]){
    const fall=q=>.15+.17*Math.sin(Math.PI*q)**2+.11*q;
    for(let j=0;j<ny;j++){
      const a=j/ny,b=(j+1)/ny;
      B.add(tarp,quad([point(t,a),point(t,b),point(t,b,fall(b)),point(t,a,fall(a))],[[a,1],[b,1],[b,0],[a,0]]),colour);
    }
  }
  // A loose half curtain catches side-light and leaves the displayed produce visible.
  if(index!==3){
    const tones=index===1?['#a87e4b','#a99442','#577957']: [lining,lining,colour];
    for(let i=0;i<12;i++){
      const curtain=t=>at((t*2-1)*W,D-.11+.085*Math.sin(t*27),deck-.08+.19*Math.sin(t*3.55)+.1*Math.cos(t*5));
      const a=i/12,b=(i+1)/12;
      const upper=t=>point(t,1,.08), lower=curtain;
      // from photo 4: faded fabric pieced together from mismatched coloured strips.
      const seam=t=>{
        const k=.27+.36*t+.08*Math.sin(t*13);
        return upper(t).map((v,j)=>v+(lower(t)[j]-v)*k);
      };
      B.add(tarp,quad([upper(a),upper(b),seam(b),seam(a)],[[a,1],[b,1],[b,.51],[a,.51]]),index===1?['#df9368','#dfba7c','#a7ae88'][Math.floor(i/4)]:lining);
      B.add(tarp,quad([seam(a),seam(b),lower(b),lower(a)],[[a,.51],[b,.51],[b,0],[a,0]]),tones[Math.floor(i/4)]);
    }
  }
  if(index===1 || index===2){
    // from photo 4: small hanging bunches underneath the centre tarp, scale and counter crates.
    for(let bunch=0;bunch<3;bunch++){
      const ax=-W*.76+bunch*.41,by=-D*.47,z=H-.36-.17*(bunch%2);
      stick([ax,by,H],[ax,by,z],.011,'#514a34');
      for(let j=0;j<(low?6:12);j++){
        const angle=j*2.4,rx=Math.sin(angle)*.08,ry=Math.cos(angle)*.06;
        const fruit=new THREE.TorusGeometry(.067,.026,low?3:5,low?3:6,2.14);
        fruit.rotateZ(2.17);fruit.rotateY(angle);fruit.translate(...V(...at(ax+rx,by+ry,z-.043*j/2)).toArray());
        B.add('paint',fruit,['#6c7132','#626a2e','#857636'][j%3]);
      }
    }
    rect(-w*.36,d*.19,deck+.14,.33,.26,.13,'#55493d');
    rect(-w*.36,d*.19,deck+.27,.45,.33,.036,'#8c8880','steel');
    for(const [ax,by,z] of [[w*.57,-d*.39,.02],[w*.57,-d*.39,.32],[-w*.26,-d*.49,.018]]){
      rect(ax,by,z,.58,.40,.27,'#594c3c');
      for(let j=0;j<3;j++)rect(ax,by-.209,z+.035+j*.091,.61,.024,.061,'#a39374');
      for(const k of [-1,1])rect(ax+k*.26,by-.224,z,.047,.022,.27,'#a5916e');
    }
  }
  const stock=['#495524','#846124','#762f20','#68702d','#905125','#475d36'];
  for(let j=0;j<2;j++)for(let i=0;i<4;i++){
    const ac=(i-1.5)*w*.23, bc=(j-.5)*d*.45, cw=w*.216,cd=d*.408;
    const crate=['#5b6955','#966840','#a28658'][(j+i+index)%3];
    rect(ac,bc,deck+.02,cw,cd,.14,crate);
    for(const side of [-1,1])rect(ac,bc+side*cd*.49,deck+.13,cw,.025,.068,crate);
    for(let k=0;k<(low?3:12);k++){
      const a=ac+(random()-.5)*cw*.76,b=bc+(random()-.5)*cd*.79;
      const r=.048+random()*.022;
      const fruit=low?new THREE.IcosahedronGeometry(r,0):new THREE.SphereGeometry(r,8,5);
      fruit.rotateY(random()*Math.PI);fruit.scale(1,.75+random()*.4,.85);
      fruit.translate(...V(...at(a,b,deck+.18+random()*.036)).toArray());
      const tint=new THREE.Color(stock[(i+2*j+index)%stock.length]).multiplyScalar(.77+.37*random()).getHex();
      B.add('paint',fruit,tint);
    }
  }
}

export function* buildStalls(ctx,B){
  // assumed positions on the open plot and street verge, clear of the carriageways.
  const carts=[
    [26.8,4.45,1.36,2.69,1.39,'#e1ddca','#c5bfa9'],
    [28.14,11.0,1.60,2.22,1.27,'#ac9582','#956947'],
    [27.4,17.5,1.21,2.79,1.48,'#c9b88b','#8e9673'],
    [25.7,24.3,-.19,2.72,1.39,'#7c8f94','#827b69'],
    [-50,30.4,-.21,2.45,1.30,'#687e88','#97917d']
  ];
  cornerShop(ctx,B);yield;
  for(const [i,cartData] of carts.entries()){cart(ctx,B,cartData,i);yield;}
}
