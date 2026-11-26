import { GeoBuilder, addTube, rng, makeCanvas, canvasTexture, patchFoliage, softenSky } from './util.js';

const tau=2*Math.PI;
const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
// From photo 1; assumed plan position and spread beside the rear service platform.
const platformTree={id:'T-platform',x:-9.6,y:-22.4,r:2.75,h:7.15};

// Paint a pendulous terminal shoot with overlapping lance-shaped leaves, their folded midribs
// and warmer new growth. Transparent spaces between twigs remain visible after mip filtering.
function sprayMap(THREE, broad) {
  const size=512,c=makeCanvas(size,size),g=c.getContext('2d'),r=rng(broad?46:178);
  g.scale(size,size);g.lineCap='round';
  function leaf(x,y,dx,dy,len,w,light) {
    g.save();g.translate(x,y);g.rotate(Math.atan2(dy,dx));g.scale(len,w);
    const k=light+.18*r(), red=(broad?40:54)+53*k,green=(broad?60:66)+58*k,blue=(broad?37:31)+34*k;
    const col=(v)=>'rgb('+[red,green,blue].map((n,i)=>Math.round(n*v+(i===0?4:0))).join(',')+')';
    g.beginPath();g.moveTo(0,0);g.bezierCurveTo(.21,-.78,.64,-1.12,1,.14);
    g.bezierCurveTo(.64,.54,.30,.94,0,0);g.fillStyle=col(.87);g.fill();
    g.beginPath();g.moveTo(0,0);g.bezierCurveTo(.21,-.78,.64,-1.12,1,.14);
    g.quadraticCurveTo(.56,-.20,0,0);g.fillStyle=col(broad?1.25:1.09);g.fill();
    if(broad) {
      // A narrow, broken reflection follows the turned upper half of a waxy leaf.
      const gloss=g.createLinearGradient(.20,-.80,.57,.19);
      gloss.addColorStop(0,'rgba(255,242,185,0)');
      gloss.addColorStop(.52,'rgba(231,235,199,'+(.13+.37*r())+')');
      gloss.addColorStop(1,'rgba(255,242,185,0)');
      g.beginPath();g.moveTo(.11,-.13);g.bezierCurveTo(.3,-.72,.60,-.76,.90,.025);
      g.quadraticCurveTo(.55,-.28,.11,-.13);g.fillStyle=gloss;g.fill();
    }
    g.beginPath();g.moveTo(.02,0);g.quadraticCurveTo(.49,-.17,.92,.09);
    g.strokeStyle='rgba(197,194,132,.34)';g.lineWidth=.07;g.stroke();g.restore();
  }
  if(broad) {
    // From photo 1. Short terminal shoots carry separate, hanging, leathery leaves.
    // A few pale young tips break up the mass of shaded older growth.
    for(let i=0;i<25;i++) {
      const row=Math.floor(i/5),x=.10+.197*(i%5)+(r()-.5)*.10;
      const y=.08+row*.166+(r()-.5)*.10+.052*Math.cos(i*1.7);
      const lean=(r()-.5)*.12,shade=.05+.79*r(),length=.075+.046*r();
      g.beginPath();g.moveTo(x-lean,y-.025);g.quadraticCurveTo(x,y+.025,x+lean,y+.09);
      g.strokeStyle='#555a3d';g.lineWidth=.004;g.stroke();
      for(let j=0;j<9;j++) {
        const t=j/9,dir=j%2?1:-1,len=length*(.75+.54*r());
        leaf(x+lean*t,y+.095*t,dir*(.22+.86*r())+lean*2,.45+.9*r(),
          len,len*(.145+.085*r()),shade+(r()-.5)*.52);
      }
    }
  } else {
    // A woody axis carries staggered side shoots. Different fork lengths and heights break up
    // the edge of the crown when several sprays overlap in projection.
    g.strokeStyle='#71654c';g.lineWidth=.007;g.beginPath();g.moveTo(.05,.48);
    g.bezierCurveTo(.32,.21,.64,.28,.88,.59);g.stroke();
    for(let i=0;i<12;i++) {
      const f=(i+.3)/12,dir=i%2?1:-1;
      const root=[.06+.78*f,.29+.67*(f-.41)**2];
      const spread=dir*(.25+.60*r()),end=[root[0]+spread*.30,.47+.38*r()+.06*f];
      const ctrl=[root[0]+spread*.27,root[1]-(i%3?.11:.19)-r()*.09];
      g.beginPath();g.moveTo(...root);g.quadraticCurveTo(...ctrl,...end);
      g.lineWidth=.004;g.strokeStyle='#736745';g.stroke();
      const count=11,light=.12+.65*r();
      for(let j=1;j<=count;j++) {
        const f=(j-.12)/count,q=1-f;
        const x=q*q*root[0]+2*q*f*ctrl[0]+f*f*end[0];
        const y=q*q*root[1]+2*q*f*ctrl[1]+f*f*end[1];
        for(const sign of [-1,1]){
          const vx=sign*(.60+.40*r())+spread*.32,vy=.38+.9*f+.60*r();
          leaf(x,y,vx,vy,.085*(.73+.40*Math.sin(f*Math.PI)+.23*r()),
            .014*(.8+.4*r()),light+.12*r());
        }
      }
    }
  }
  const tex=canvasTexture(THREE,c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}

function barkMap(THREE) {
  const c=makeCanvas(128,256),g=c.getContext('2d'),r=rng(193);
  g.fillStyle='#6d6454';g.fillRect(0,0,128,256);
  for(let i=0;i<2800;i++){
    const x=128*r(),y=256*r(),h=1+r()**2*24;
    g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+1.4,y+h*.5,x+(r()-.5)*3,y+h);
    g.lineWidth=.4+1.9*r();g.strokeStyle=r()<.5?'rgba(28,28,21,.26)':'rgba(189,178,149,.22)';g.stroke();
  }
  const tex=canvasTexture(THREE,c);tex.colorSpace=THREE.SRGBColorSpace;
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  return tex;
}

function leafCard(g,p,width,height,az,tilt,slant,normal,tint) {
  const along=[Math.cos(az),slant,Math.sin(az)];
  const up=[-Math.sin(az)*Math.sin(tilt),Math.cos(tilt),Math.cos(az)*Math.sin(tilt)];
  const indices=[];
  for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]) {
    const point=p.map((c,i)=>c+(u-.5)*width*along[i]+(v-.5)*height*up[i]);
    indices.push(g.vert(point,normal,[u,v],tint));
  }
  g.quad(...indices);
}

// The outer leaves of the rear tree resolve at the street camera distance. The bend along the
// midrib and a different value on either side create small highlights against the interior shoots.
function outerShoots(geo,centre,rx,ry,quality,r) {
  const n=quality==='high'?20:quality==='medium'?12:6;
  for(let j=0;j<n;j++){
    const az=r()*tau, vertical=2*r()-1, side=Math.sqrt(1-vertical*vertical);
    const dx=Math.cos(az),dz=Math.sin(az), radius=.74+.28*r();
    const root=[centre[0]+rx*dx*side*radius,centre[1]+ry*vertical*radius,centre[2]+rx*dz*side*radius];
    const run=rx*(.35+.36*r()), lift=ry*(r()-.43)*.8, drop=.22+.51*r();
    const leaves=quality==='low'?9:13, warm=r()>.76, light=.70+.65*r()+.18*vertical;
    for(let l=0;l<leaves;l++){
      const t=(l+.6)/leaves, sign=l%2===0?1:-1;
      const x=root[0]+dx*run*t,y=root[1]+lift*t-drop*t*t,z=root[2]+dz*run*t;
      const theta=az+sign*(.56+.95*r()),ax=Math.cos(theta),bz=Math.sin(theta);
      const len=(.155+.115*r())*(quality==='low'?1.12:1), width=len*(.135+.063*r());
      const reach=len*(.56+.28*r()), sag=len*(.34+.65*r()),cant=(r()-.5)*width*1.7;
      const L=light*(.60+.63*r()), rgb=[(warm?.19:.061)*L,(warm?.21:.123)*L,(warm?.052:.044)*L];
      const normal=[ax*.54+dx*.41,.46+.36*r(),bz*.54+dz*.41];
      const base=geo.vert([x,y,z],normal,[0,0],rgb);
      const cx=x+ax*reach*.46,cy=y-sag*.30,cz=z+bz*reach*.46;
      const left=geo.vert([cx-bz*width,cy+cant,cz+ax*width],[normal[0]-.32*bz,normal[1],normal[2]+.32*ax],[0,.5],rgb.map(c=>c*.73));
      const ridge=geo.vert([cx,cy+width*.32,cz],normal,[.5,.5],rgb.map(c=>c*1.27));
      const right=geo.vert([cx+bz*width,cy-cant,cz-ax*width],[normal[0]+.32*bz,normal[1],normal[2]-.32*ax],[1,.5],rgb);
      const tip=geo.vert([x+ax*reach,y-sag,z+bz*reach],normal,[.5,1],rgb);
      geo.tri(base,left,ridge);geo.tri(ridge,left,tip);geo.tri(base,ridge,right);geo.tri(right,ridge,tip);
    }
  }
}

// Shoot clusters follow the tips of actual branches. The crown is broadest at mid-height,
// with several upper leaders and an open skirt rather than a single spherical surface.
function growTree(wood,leaves,tree,index,quality,shrub=false) {
  const r=rng(3763+index*193),h=tree.h,rad=tree.r;
  const x=tree.x,z=-tree.y;
  const leaders=3, forks=shrub?2:3, levels=shrub?3:5;
  const count=shrub?(quality==='low'?8:13):({low:13,medium:21,high:30})[quality];
  const radial=quality==='low'?5:8;
  const point=(dx,y,dz)=>[x+dx,y,z+dz];
  const fork=point(-.02*rad,h*.29,.02*rad);
  addTube(wood,[point(0,-.08,0),point(.015*rad,.35,.005*rad),fork],
    [.076*rad,.058*rad,.048*rad],radial,1.7);
  for(let k=0;k<leaders;k++) {
    const a=k*tau/leaders+r()*.44,lean=(.20+.16*r())*rad;
    const elbow=point(Math.cos(a)*lean*.58,h*(.41+.04*r()),Math.sin(a)*lean*.54);
    const top=point(Math.cos(a)*lean,h*(.82+.075*r()),Math.sin(a)*lean);
    addTube(wood,[fork,elbow,blend(elbow,top,.62),top],[rad*.041,rad*.031,rad*.019,rad*.006],radial,1.7);
    for(let j=0;j<levels;j++) {
      const t=(j+.3)/levels,branch= j<2?blend(fork,elbow,.4+j*.42):blend(elbow,top,(j-1.6)/(levels-1.4));
      const b=a+(j%2?1:-1)*(.25+.88*r());
      const reach=rad*(.62+.20*Math.sin(t*Math.PI)-.48*t**2)*(.84+.25*r());
      const cy=h*(.37+.51*t);
      const middle=point(Math.cos(b)*reach*.58,cy-.05*h,Math.sin(b)*reach*.58);
      const tip=point(Math.cos(b)*reach,cy,Math.sin(b)*reach);
      addTube(wood,[branch,middle,tip],[rad*.025,rad*.014,rad*.0055],radial,1.7);
      for(let f=0;f<forks;f++) {
        const random=rng(313+index*15467+k*2017+j*321+f*53);
        const b2=b+(f-(forks-1)/2)*.8+(r()-.5)*.5;
        const start=blend(middle,tip,.4+.6*r()), branchLen=rad*(.12+.13*r());
        const centre=[start[0]+Math.cos(b2)*branchLen,cy+h*(r()-.44)*.091,start[2]+Math.sin(b2)*branchLen];
        addTube(wood,[start,centre],[.013*rad,.003*rad],quality==='low'?3:5,1.7);
        const rx=rad*(.18+.09*r()),ry=h*(.072+.032*r());
        for(let n=0;n<count;n++) {
          const dir=random()*tau,s=random()*2-1,cs=Math.sqrt(1-s*s),shell=.24+.76*Math.cbrt(random());
          const nx=Math.cos(dir)*cs,nz=Math.sin(dir)*cs;
          const p=[centre[0]+nx*shell*rx,centre[1]+s*shell*ry,centre[2]+nz*shell*rx];
          const ox=(p[0]-x)/rad,oz=(p[2]-z)/rad;
          const normal=[nx*.50+ox*.68,.38+s*.48+(p[1]/h-.6)*.55,nz*.50+oz*.68];
          const light=.42+.35*p[1]/h+.19*shell+.24*random(), autumn=random()>.90;
          const size=.194*rad*(.76+.43*random())*(quality==='low'?1.30:quality==='medium'?1.12:1);
          leafCard(leaves,p,size*(.88+.23*random()),size,dir+Math.PI*.5+(random()-.5)*2,
            (random()-.42)*1.95,(random()-.5)*.85,normal,
            [light*(autumn?1.18:.94),light,light*(autumn?.76:.96)]);
        }
      }
    }
  }
}

// From photo 1: a low fork carries heavy spreading boughs, with rounded groups of drooping
// leaves on the tips. The upper leaders end at different heights and break the skyline.
function growRearTree(wood,cards,blades,tree,quality) {
  const {x,y,r:radius,h}=tree,r=rng(87604),radial=quality==='low'?7:11;
  const place=(a,d,z)=>[x+Math.cos(a)*d,z,-y+Math.sin(a)*d];
  const fork=place(.9,.18,h*.18),stem=place(1.04,.73,h*.49); // assumed trunk dimensions, photo 1
  const woodStart=wood.p.length;
  addTube(wood,[place(0,0,-.05),place(.5,.04,.48),fork,stem,place(1.2,1.02,h*.66)],
    [.51,.39,.33,.195,.086],radial);
  const count={high:34,medium:25,low:18}[quality];
  for(let k=0;k<6;k++){
    const a=k*tau/6+r()*.51,elbow=place(a,radius*(.20+.09*r()),h*(.32+.07*r()));
    const leader=place(a+.34,radius*(.15+.17*r()),h*(.80+.12*r()));
    const collar=blend(fork,stem,[.11,.36,.0,.21,.42,.57][k]);
    addTube(wood,[collar,elbow,blend(elbow,leader,.59),leader],[.203,.173,.113,.039],radial);
    for(let j=0;j<4;j++){
      const t=j/3,dir=a+(j%2?.55:-.41)+(r()-.5)*.56;
      const start=blend(elbow,leader,t*.84);
      const upperLeader=k===0||k===2;
      const d=radius*([.70,.74,.62,upperLeader?.56:.34][j]+(r()-.5)*.24);
      const lift=h*([.40,.54,.71,.85][j]+(r()-.5)*.10)+(j===3?(upperLeader?.72:-.59):0);
      const arched=place(dir,d*.76,lift+.29),end=place(dir,d,lift);
      addTube(wood,[start,arched,end],[.14-.017*j,.075,.022],radial);
      for(let f=0;f<4;f++){
        const a2=dir+(f-1.5)*.67+(r()-.5)*.42,offset=radius*(.08+.12*r());
        const centre=[end[0]+Math.cos(a2)*offset,lift+(r()-.48)*1.32,end[2]+Math.sin(a2)*offset];
        const rx=radius*(.204+.092*r()),ry=rx*(.89+.43*r());
        // From photo 1: camera-facing lower boughs sweep down under the weight of their shoots.
        const front=Math.max(0,Math.cos(a2)*.53+Math.sin(a2)*.85);
        if(j===0)centre[1]-=1.9*front;
        if(j>=2)centre[1]-=(j-1)*(.35+1.0*front);
        addTube(wood,[arched,centre],[.047,.009],5);
        const leafRng=rng(7312+k*803+j*76+f);
        outerShoots(blades,centre,rx*.89,ry*.86,quality,leafRng);
        const fresh=leafRng()>.77;
        for(let n=0;n<count;n++){
          const az=leafRng()*tau,sy=2*leafRng()-1,ring=Math.sqrt(1-sy*sy);
          const reach=.94*Math.cbrt(leafRng()),nx=Math.cos(az)*ring,nz=Math.sin(az)*ring;
          const p=[centre[0]+reach*rx*nx,centre[1]+reach*ry*sy,centre[2]+reach*rx*nz];
          const ox=(p[0]-x)/radius,oz=(p[2]+y)/radius;
          const normal=[ox*.74+nx*.42,.18+.51*sy+.45*p[1]/h,oz*.74+nz*.42];
          const west=Math.max(0,-ox);
          const sun=.44+.28*p[1]/h+.21*reach+.16*sy+.26*leafRng()+(fresh?.24:0);
          const tint=.90+.18*leafRng(),size=rx*(.92+.50*leafRng())*(quality==='low'?1.23:1);
          leafCard(cards,p,size,size*(.86+.22*leafRng()),az+1.57+(leafRng()-.5)*1.45,
            (leafRng()-.35)*1.70,(leafRng()-.5)*.62,normal,[sun*tint*((fresh?1.23:1.07)+.22*west),sun*(1+.09*west),sun*(1.79-tint)]);
        }
      }
    }
  }
  // From photo 1: two upright leaders rise above the older hanging canopy. Small lateral
  // shoots leave sky gaps between their tips and expose the pale undersides of new leaves.
  for(const [ox,oz,peak] of [[-.43,.18,1.04],[.27,-.08,.97]]) { // assumed leader positions within the surveyed crown
    const root=[x+ox*radius*.68,h*.70,-y+oz*radius*.68];
    const end=[x+ox*radius,h*peak,-y+oz*radius];
    addTube(wood,[root,blend(root,end,.67),end],[.10,.046,.012],radial);
    for(let j=0;j<9;j++){
      const a=j*2.40+.34, t=j/9, attach=blend(root,end,.32+.65*t);
      const reach=radius*(.28-.18*t), sprig=[attach[0]+Math.cos(a)*reach,attach[1]+.43,attach[2]+Math.sin(a)*reach];
      addTube(wood,[attach,sprig],[.029,.008],5);
      const n=quality==='low'?10:18;
      for(let i=0;i<n;i++){
        const az=r()*tau,d=.52*Math.sqrt(r())*(1.28-.38*t);
        const p=[sprig[0]+Math.cos(az)*d,sprig[1]+(r()-.57)*.92,sprig[2]+Math.sin(az)*d];
        const size=(.58+.44*r())*(quality==='low'?1.18:1),light=.73+.40*r();
        leafCard(cards,p,size,size*1.24,az,(r()-.47)*1.25,(r()-.5)*.59,
          [ox+.5*Math.cos(az),.42+.37*r(),oz+.5*Math.sin(az)],[light,light,light*.87]);
      }
    }
  }
  // From photo 1: the lower canopy overlaps the trunk, leaving small gaps between pendant sprays.
  for(let j=0;j<8;j++){
    const az=-.33+j*.39, tip=place(az,radius*(.47+.22*r()),2.35+r()*.65); // assumed skirt depth
    const origin=place(az,radius*.28,h*.43);
    const bend=place(az,radius*.64,h*.34);
    addTube(wood,[origin,bend,tip],[.088,.055,.014],radial);
    const count=quality==='low'?29:54;
    for(let n=0;n<count;n++){
      const t=r(),a=tau*r(),d=(.35+.62*Math.sin(Math.PI*t))*Math.sqrt(r());
      const p=blend(bend,tip,t);
      p[0]+=Math.cos(a)*d;p[2]+=Math.sin(a)*d;p[1]+=(r()-.5)*.61;
      const size=.89+.55*r(),light=.62+.36*r();
      leafCard(cards,p,size,size*1.23,a,(r()-.40)*1.55,(r()-.5)*.65,
        [Math.cos(az)*.6+Math.cos(a)*.4,.38,Math.sin(az)*.6+Math.sin(a)*.4],[light*1.11,light,light*.84]);
    }
  }
  // Preserve the surveyed height and radius. The lowest sprays are about two metres above grade.
  const skirt=1.95; // from photo 1
  let bottom=Infinity,top=-Infinity,reach=0;
  for(const geo of [cards,blades])for(let i=0;i<geo.p.length;i+=3){
    bottom=Math.min(bottom,geo.p[i+1]);top=Math.max(top,geo.p[i+1]);
    reach=Math.max(reach,Math.hypot(geo.p[i]-x,geo.p[i+2]+y));
  }
  for(const geo of [cards,blades])for(let i=0;i<geo.p.length;i+=3){
    geo.p[i]=x+(geo.p[i]-x)*radius/reach;
    geo.p[i+1]=skirt+(h-skirt)*(geo.p[i+1]-bottom)/(top-bottom);
    geo.p[i+2]=-y+(geo.p[i+2]+y)*radius/reach;
  }
  for(let i=woodStart;i<wood.p.length;i+=3){
    wood.p[i]=x+(wood.p[i]-x)*radius/reach;
    wood.p[i+2]=-y+(wood.p[i+2]+y)*radius/reach;
    const height=wood.p[i+1];
    wood.p[i+1]=height<=bottom?height*skirt/bottom:skirt+(h-skirt)*(height-bottom)/(top-bottom);
  }
  // From photo 1: upper leaders lean back toward the rear wall. The eastern one is shorter.
  for(const geo of [cards,blades,wood])for(let i=geo===wood?woodStart:0;i<geo.p.length;i+=3){
    const dx=geo.p[i]-x,dz=geo.p[i+2]+y;
    const upper=Math.max(0,(geo.p[i+1]/h-.50)/.50)**1.5;
    geo.p[i+2]-=1.30*upper;
    geo.p[i]-=.32*upper;
    const across=dx*.88-dz*.46;
    geo.p[i+1]-=upper*(Math.min(1,Math.max(0,(across+.4)/2.4))*.94+
      .78*Math.exp(-((across+.42)**2)/.62));
  }
  // Pendant boughs in the foreground overlap one another and conceal the lower trunk.
  // Their attachment heights and offsets are estimated from photo 1.
  for(const [dx,dz,low] of [[-2.8,3.0,2.12],[-1.2,3.75,1.98],[.8,3.65,2.04],
    [2.3,3.32,2.0],[3.65,2.15,2.30],[4.0,.52,2.10]]){
    const root=[x+dx*.55,5.9,-y+dz*.55],tip=[x+dx,low,-y+dz];
    addTube(wood,[root,[tip[0],4.65,tip[2]-.21],tip],[.087,.045,.009],radial);
    const sprays=quality==='low'?41:78;
    for(let j=0;j<sprays;j++){
      const t=r(),a=tau*r(),spread=(.53+.56*Math.sin(Math.PI*t))*Math.sqrt(r());
      const p=[tip[0]+Math.cos(a)*spread,low+.42+t*(5.4-low),tip[2]+Math.sin(a)*spread];
      const size=.85+.6*r(),light=.58+.41*r();
      leafCard(cards,p,size,size*1.19,a,(r()-.46)*1.42,(r()-.5)*.65,
        [.38*Math.cos(a)+dx*.13,.27+.35*t,.37*Math.sin(a)+dz*.14],[light*1.12,light,light*.82]);
    }
  }
}

function groundWeeds(ctx) {
  const {site,THREE,quality}=ctx,low=quality==='low',c=site.COMPOUND,r=rng(73425);
  const geo=new GeoBuilder(), colors=['#737a42','#596a3c','#68793f','#969052','#9b9265','#4e6037'].map(s=>new THREE.Color(s));
  // from photos 1 and 4: sparse low tussocks, spreading species and dry blades along sheltering walls
  const belts=[
    [c.eastWall.u+.12,c.eastWall.v0,c.eastWall.v1,1.1],
  ];
  const patches=[];
  for(const [u,v0,v1,spread] of belts) {
    for(let i=0;i<(v1-v0)*(low?7:15);i++){
      const v=v0+r()*(v1-v0);
      if(r()>.48+.45*Math.sin(v*.71)**2)continue;
      patches.push(site.b2p(u+r()**2*spread,v,0));
    }
  }
  for(let i=0;i<(low?100:230);i++)patches.push(site.b2p(-12+r()*23,c.rearYard.rearWallV+r()**2*2.1,0)); // assumed rear verge coverage
  // From photo 4: dry grass grows in isolated colonies extending out from the wall.
  for(let i=0;i<(low?16:30);i++){
    const u=c.eastWall.u+.42+r()**2*2.25,v=c.eastWall.v0+2+r()*(c.eastWall.v1-c.eastWall.v0-3);
    for(let j=0;j<4;j++)patches.push(site.b2p(u+(r()-.5)*.48,v+(r()-.5)*.73,0));
  }
  const wall=c.streetWall;
  for(let j=1;j<wall.points.length;j++){
    const [x0,y0]=wall.points[j-1],[x1,y1]=wall.points[j];
    if(x0>=wall.gate.x0&&x1<=wall.gate.x1)continue;
    for(let i=0;i<(x1-x0)*(low?3:7);i++){
      const t=r();patches.push([x0+t*(x1-x0),y0+t*(y1-y0)-.38-r()**2*.39]);
    }
  }
  for(const [x,y] of patches) {
    const h=.042+r()**1.6*.18,count=low?7:13;
    for(let i=0;i<count;i++){
      const angle=r()*tau,dx=Math.cos(angle),dz=Math.sin(angle),len=h*(.40+.8*r());
      const sx=x+(r()-.5)*.17,sz=-y+(r()-.5)*.17,w=.004+.010*r();
      const col=colors[Math.floor(r()*colors.length)],n=[dx*.5,.77,dz*.5],rgb=col.toArray();
      const rootA=geo.vert([sx-dz*w,0,sz+dx*w],n,[0,0],rgb);
      const rootB=geo.vert([sx+dz*w,0,sz-dx*w],n,[1,0],rgb);
      const mid=geo.vert([sx+dx*len*.24+dz*w*.5,len*.71,sz+dz*len*.24-dx*w*.5],n,[1,.7],rgb);
      const tip=geo.vert([sx+dx*len*.82,len*(.65+.43*r()),sz+dz*len*.82],n,[.5,1],rgb);
      geo.tri(rootA,rootB,mid);geo.tri(rootA,mid,tip);
    }
  }
  const mesh=new THREE.Mesh(geo.build(THREE,{color:true}),patchFoliage(new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,emissive:0x333920})));
  mesh.name='Spontaneous grasses along the compound walls';mesh.receiveShadow=true;return mesh;
}

export function addTreeProxies(ctx,parent) {
  const {THREE,site}=ctx;
  const mat=new THREE.MeshBasicMaterial();
  for(const tree of [...site.TREES,platformTree]){
    const geo=new GeoBuilder(), {r,h}=tree;
    const profile=tree.id==='T-SE'?[[.083,0],[.063,.14],[.52,.20],[.86,.40],[.96,.61],[.83,.76],[.49,.90],[.06,1]]:
      [[.05,0],[.042,.28],[.50,.32],[.83,.43],[.94,.61],[.75,.78],[.42,.91],[.08,.98]];
    const rings=profile.map(([radius,elevation])=>Array.from({length:12},(_,i)=>{
      const a=i*tau/12,dx=Math.cos(a),dz=Math.sin(a);
      return geo.vert([r*radius*dx,h*elevation,r*radius*dz],[dx,0,dz],[0,0]);
    }));
    for(let j=1;j<rings.length;j++)for(let i=0;i<12;i++){
      const next=(i+1)%12;
      geo.quad(rings[j-1][next],rings[j-1][i],rings[j][i],rings[j][next]);
    }
    for(let i=1;i<11;i++)geo.tri(rings.at(-1)[0],rings.at(-1)[i+1],rings.at(-1)[i]);
    const proxy=new THREE.Mesh(geo.build(THREE),mat);
    proxy.position.set(tree.x,0,-tree.y);proxy.name='tree-'+tree.id;
    Object.assign(proxy.userData,{tree:tree.id,occluderCategory:'vegetation',occluderCount:1,noPick:true});
    // Keep the proxy in its visible parent's frame for analysis with respectVisibility=true.
    // Its layer is excluded from all view cameras and shadow cameras.
    proxy.layers.set(31);
    parent.add(proxy);proxy.updateMatrixWorld();ctx.registerOccluder(proxy);
  }
}

export async function buildTrees(ctx,parent) {
  const {THREE,site}=ctx;
  const wood=new GeoBuilder(),mango=new GeoBuilder(),roadside=new GeoBuilder(),blades=new GeoBuilder();
  for(const [i,tree] of site.TREES.entries()){
    if(tree.id==='T-SE')growRearTree(wood,mango,blades,tree,ctx.quality);
    else growTree(wood,roadside,tree,i,ctx.quality);
    if(i%3===0)await ctx.breathe();
  }
  growTree(wood,roadside,platformTree,site.TREES.length,ctx.quality);
  // From photo 1: mixed scrub in front of the service decks. Assumed individual heights and spacing.
  for(const [i,[x,y,r,h]] of [[-8.7,-22.4,1.65,3.05],[-6.8,-22.8,1.7,3.65],
    [-4.6,-23,1.85,3.20],[-2.5,-22.8,1.65,3.55]].entries()){
    growTree(wood,roadside,{x,y,r,h},40+i,ctx.quality,true);
  }
  const trunk=new THREE.Mesh(wood.build(THREE),softenSky(new THREE.MeshStandardMaterial({map:barkMap(THREE),color:0xb6b0a6,roughness:1}),.23,.06));
  trunk.name='Forked trunks and branches';trunk.castShadow=trunk.receiveShadow=true;
  parent.add(trunk);
  for(const [geo,broad] of [[mango,true],[roadside,false]]) {
    const mat=softenSky(patchFoliage(new THREE.MeshStandardMaterial({map:sprayMap(THREE,broad),color:broad?0xd0d4b6:0xc9d2bf,roughness:broad?.66:1,vertexColors:true,alphaTest:.40,side:THREE.DoubleSide})),broad?.52:.45,broad?.18:.035);
    const mesh=new THREE.Mesh(geo.build(THREE,{color:true}),mat);
    mesh.name=broad?'Rear mango crown — T-SE':'Roadside tree crowns';
    mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);
  }
  const foliage=softenSky(patchFoliage(new THREE.MeshStandardMaterial({roughness:.58,vertexColors:true,side:THREE.DoubleSide})),.48,.21);
  const outer=new THREE.Mesh(blades.build(THREE,{color:true}),foliage);
  outer.name='Rear mango terminal shoots and folded leaves';
  outer.castShadow=outer.receiveShadow=true;parent.add(outer,groundWeeds(ctx));
}
