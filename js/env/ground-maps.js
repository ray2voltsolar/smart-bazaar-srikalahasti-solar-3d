import { canvasTexture, makeCanvas, rng, completeMips, valueNoise } from './util.js';

export const coverage = 192; // assumed extent of high-frequency ground survey, metres
const half = coverage / 2;

// A plan-space canvas uses metres for all drawing. Row zero is north.
function planCanvas(size) {
  const canvas = makeCanvas(size, size);
  const g = canvas.getContext('2d', {willReadFrequently: true});
  const scale = size/coverage;
  g.setTransform(scale,0,0,-scale, size/2,size/2);
  g.lineJoin = g.lineCap = 'round';
  return {canvas, g};
}

function trace(g, points, close = false) {
  g.beginPath();
  points.forEach(([x,y], i) => i ? g.lineTo(x,y) : g.moveTo(x,y));
  if (close) g.closePath();
}

function feather(g, ring, colour, width) {
  trace(g, ring, true);
  g.strokeStyle = colour;
  for (let i=8; i>0; --i) {
    g.globalAlpha = .17;
    g.lineWidth = width*i/4;
    g.stroke();
  }
  g.globalAlpha = 1;
  g.fillStyle = colour;
  g.fill();
}

function extended(line, before, after) {
  function end(a,b,d) {
    const dx=a[0]-b[0], dy=a[1]-b[1], k=d/Math.hypot(dx,dy);
    return [a[0]+k*dx,a[1]+k*dy];
  }
  return [end(line[0],line[1],before), ...line,
    end(line.at(-1),line.at(-2),after)];
}

// The two patchy open strips south of the shed are visible in the trace. Their edges are approximate.
const rearPlot=[[5,-24],[24,-24],[20.8,-42],[3.5,-40.4]]; // assumed from the aerial survey
function maskMap(ctx) {
  const {site} = ctx, c = site.COMPOUND;
  const {g,canvas} = planCanvas(1024);
  g.fillStyle = '#000';
  g.fillRect(-half,-half,coverage,coverage);
  const soil = '#00ff00', cement = '#0000ff', tar = '#ff0000';
  for (const field of [c.eastPlot,c.westYard,{polygon:rearPlot}]) feather(g,field.polygon,soil,1.3);
  // The aerial exposure contains the leaning shop canopy and vehicles between the plots and street.
  // Carry the surveyed yard and plot surfaces across that margin up to the dusty road shoulder.
  const back=c.rearYard.polygon,front=c.forecourt.polygon,street=c.streetWall.points,shed=c.westShed.polygon;
  const shoulder=x=>{
    const line=site.ROAD.centerline;
    const j=line.findIndex((p,i)=>i>0&&p[0]>=x);
    const a=line[j-1],b=line[j];
    return [x,a[1]+(x-a[0])*(b[1]-a[1])/(b[0]-a[0])-site.ROAD.width/2];
  };
  feather(g,[street.at(-1),shoulder(front[2][0]),front[2],front[3],
    back[0],shed[2],shed[1]],soil,.73); // assumed earth/service lane east of the shed
  feather(g,[street[1],street.at(-1),shed[1],shed[2],c.westYard.polygon[3],
    c.westYard.polygon[2],c.westYard.polygon[7]],soil,.55); // assumed compacted strip beneath the shed and beside the drive
  const [nearEast,farEast]=c.eastPlot.polygon;
  feather(g,[front[2],shoulder(front[2][0]),shoulder(farEast[0]),farEast,nearEast],soil,.74);
  const gate=c.streetWall.gate;
  const [west,east]=[gate.x0,gate.x1].map(x=>c.streetWall.points.find(p=>p[0]===x));
  // From photo 3: the ground follows the fan of the concrete threshold between the gate's inner walls.
  const angle=Math.atan2(east[1]-west[1],east[0]-west[0]);
  const driveway=[[gate.x0+.30,0],[gate.x1-.30,0],[gate.x1+.24,6],[gate.x1+.7,18.2],
    [gate.x0-1.65,18.2],[gate.x0-.60,6]]; // assumed fan-out matching the gate slab
  feather(g,driveway.map(([x,d])=>[x+d*Math.sin(angle),
    west[1]+(x-west[0])*Math.tan(angle)-d*Math.cos(angle)]),cement,.18);
  feather(g,c.polygon,cement,.7);
  feather(g,c.rearYard.polygon,soil,.56);
  feather(g,c.forecourt.polygon,cement,.16);
  for (const road of [site.SIDE_ROAD,site.ROAD]) {
    const line = road===site.ROAD ? extended(road.centerline,40,34) : extended(road.centerline,0,42); // assumed tangents to the edge of the detailed area
    trace(g,line);
    for (let j=12; j>=0; j--) {
      g.lineWidth = road.width+1.9*j/12; // assumed dust and broken edges of the wearing course
      g.globalAlpha = j ? .18 : 1;
      g.strokeStyle = j>2 ? soil : tar;
      g.stroke();
    }
  }
  // At the T-junction the two wearing courses meet, with no shoulder across the mouth.
  trace(g,site.SIDE_ROAD.centerline.slice(0,2));g.lineWidth=site.SIDE_ROAD.width*.98;g.strokeStyle=tar;g.stroke();
  const tex=canvasTexture(ctx.THREE,canvas);
  tex.anisotropy = Math.min(8,ctx.maxAnisotropy||1);
  return tex;
}

// Transparent paint records individual repairs, wheel ruts, drainage stains and weed beds.
// The micro-texture stays in a small repeating tile; these larger marks occur only once.
function wearMap(ctx) {
  const {site,THREE}=ctx, {g,canvas}=planCanvas(ctx.textureQuality==='high'?1536:1024);
  const r=rng(12061);
  function blemish(x,y,rx,ry,angle,col) {
    g.save(); g.translate(x,y); g.rotate(angle); g.scale(rx,ry);
    const points=[];
    for (let i=0;i<12;i++) {
      const a=i*Math.PI/6, radius=.77+.3*r();
      points.push([Math.cos(a)*radius,Math.sin(a)*radius]);
    }
    trace(g,points,true); g.fillStyle=col; g.fill(); g.restore();
  }
  const c=site.COMPOUND;
  for (const {polygon} of [c.eastPlot,c.rearYard,c.westYard,{polygon:rearPlot}]) {
    g.save(); trace(g,polygon,true); g.clip();
    const xs=polygon.map(p=>p[0]), ys=polygon.map(p=>p[1]);
    const xmin=Math.min(...xs), xmax=Math.max(...xs), ymin=Math.min(...ys), ymax=Math.max(...ys);
    for(let i=0;i<480;i++) {
      const x=xmin+r()*(xmax-xmin), y=ymin+r()*(ymax-ymin);
      blemish(x,y,.09+r()**3*1.8,.05+r()**2*.63,r()*3,
        r()<.55?'rgba(79,66,45,.075)':'rgba(198,175,137,.072)');
    }
    // Faded paired wheel ruts on compacted soil, with loose pale gravel between them.
    for(let i=0;i<4;i++) {
      const x=xmin+r()*(xmax-xmin), y=ymin+r()*(ymax-ymin);
      for(const offset of [-.65,.65]) {
        g.beginPath();g.moveTo(x+offset,y-7);
        g.bezierCurveTo(x-.2+offset,y-2,x+offset,y+2,x+2+offset,y+8);
        g.strokeStyle='rgba(207,185,148,.095)';g.lineWidth=.22;g.stroke();
      }
    }
    g.restore();
  }
  // from photo 4: small discontinuous green patches at the foot of the east wall
  for(let i=0;i<1100;i++) {
    const v=c.eastWall.v0+r()*(c.eastWall.v1-c.eastWall.v0);
    const width=.30+1.50*Math.max(0,Math.sin(v*.84)+.3*Math.sin(v*1.76));
    const [x,y]=site.b2p(c.eastWall.u+.15+r()**1.6*width,v,0);
    blemish(x,y,.08+r()*.32,.06+r()*.26,r()*3,
      r()<.56?'rgba(73,82,36,.60)':'rgba(126,126,57,.48)');
  }
  for(let i=0;i<540;i++) {
    const v=c.eastWall.v0+r()*(c.eastWall.v1-c.eastWall.v0);
    const u=c.eastWall.u+.04+r()**2*(.28+.85*Math.sin(v*.23)**2);
    const [x,y]=site.b2p(u,v,0);
    blemish(x,y,.07+r()*.42,.08+r()*.36,r()*3,'rgba(68,78,38,.68)');
  }
  // From photo 4: discrete dry leaves, brick flakes and gravel break up the open plot.
  // Assumed chip sizes in metres. A second fine-grained pass is sampled in the ground shader.
  g.save();trace(g,c.eastPlot.polygon,true);g.clip();
  const spoil=['#8d7655','#b39468','#71543c','#a88158','#766c56','#a89f83'];
  for(let i=0;i<2300;i++){
    const x=10+r()*24,y=-16+r()*42;
    const len=.019+.061*r()**2,theta=r()*Math.PI;
    g.save();g.translate(x,y);g.rotate(theta);
    g.fillStyle=spoil[Math.floor(r()*spoil.length)];g.globalAlpha=.52+.32*r();
    trace(g,[[-len,.16*len],[-.24*len,-.51*len],[.76*len,-.35*len],[len,.19*len],[0,.51*len]],true);
    g.fill();g.restore();
  }
  g.restore();
  for(const road of [site.ROAD,site.SIDE_ROAD]) {
    const line=road.centerline;
    for(let j=1;j<line.length;j++) {
      const a=line[j-1], b=line[j], dx=b[0]-a[0],dy=b[1]-a[1], len=Math.hypot(dx,dy);
      g.save();g.translate(...a);g.rotate(Math.atan2(dy,dx));
      for(let i=0;i<12;i++) {
        const x=r()*len,y=(r()-.5)*(road.width-.9);
        blemish(x,y,.18+r()**2*1.52,.08+r()*.52,(r()-.5)*.7,
          r()<.52?'rgba(54,54,50,.21)':'rgba(167,150,122,.10)');
        if(i%3===0) {
          const pts=[[x,y]];
          for(let k=1;k<=9;k++) pts.push([x+k*.19,y+Math.sin(k*.6)*.22+(r()-.5)*.21]);
          trace(g,pts);g.strokeStyle='rgba(42,40,36,.5)';g.lineWidth=.044;g.stroke();
        }
      }
      for(const side of [-1,1]) for(let i=0;i<120;i++)
        blemish(r()*len,side*(road.width*.5+(r()-.46)*1.08),.10+r()*.57,.05+r()*.18,0,'rgba(198,167,124,.31)');
      g.restore();
    }
  }
  const tex=canvasTexture(THREE,canvas);
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=Math.min(8,ctx.maxAnisotropy||1);
  return tex;
}

function mineralTile(ctx) {
  const {THREE}=ctx, size=256, r=rng(78532);
  const data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const u=x/size,v=y/size,k=4*(y*size+x),grain=r();
    data[k]=42+grain*142+(r()>.963?63:0);
    data[k+1]=255*(valueNoise(u*8,v*8,41,8)*.58+valueNoise(u*19,v*19,21,19)*.42);
    data[k+2]=255*(valueNoise(u*4,v*4,53,4)*.65+valueNoise(u*12,v*12,71,12)*.35);
    data[k+3]=255;
  }
  const t=new THREE.DataTexture(data,size,size);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;
  t.anisotropy=Math.min(ctx.maxAnisotropy||1,8);
  return completeMips(t);
}

export function makeGroundMaps(ctx) {
  return {mask:maskMap(ctx), mineral:mineralTile(ctx), makeWear:()=>wearMap(ctx)};
}
