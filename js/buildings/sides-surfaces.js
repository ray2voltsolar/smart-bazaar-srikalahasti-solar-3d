// Printed and manufactured surfaces on the service elevations. All drawings are local.
function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function canvasMap(ctx, width, height, draw, tiled = false) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const t = new ctx.THREE.CanvasTexture(canvas);
  t.colorSpace = ctx.THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, ctx.maxAnisotropy || 1);
  if (tiled) t.wrapS = t.wrapT = ctx.THREE.RepeatWrapping;
  return t;
}

function circle(c, x, y, r, fill) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

function noise(c, width, height, seed, strength) {
  const random = seeded(seed), img = c.getImageData(0, 0, width, height);
  for (let i = 0; i < img.data.length; i += 4) {
    const d = (random() - 0.5) * strength;
    for (let k = 0; k < 3; k++) img.data[i+k] += d;
  }
  c.putImageData(img, 0, 0);
}

// A pressed orifice, three swept blades, welded circular wire guard and cast hub.
// A painted face holds up at grazing angles without aliasing dozens of little toruses.
function fan(c, x, y, r) {
  c.save(); c.translate(x,y); c.scale(r,r);
  circle(c,0,0,1,'#a4a9a6'); circle(c,0,0,.956,'#737a77');
  circle(c,0,.009,.912,'#303c40');
  for (let i = 0; i < 3; i++) {
    c.rotate(2*Math.PI/3);
    c.beginPath(); c.moveTo(-.14,.05);
    c.bezierCurveTo(-.39,-.1,-.87,-.13,-.81,-.38);
    c.bezierCurveTo(-.7,-.68,-.4,-.86,-.21,-.85);
    c.bezierCurveTo(-.07,-.84,-.42,-.49,.11,-.09);
    c.closePath(); c.fillStyle = '#67716e'; c.fill();
  }
  for (let i = 2; i < 13; i++) {
    const radius = i * .071;
    c.beginPath(); c.arc(0,.01,radius,0,Math.PI*2); c.strokeStyle='#3c4240'; c.lineWidth=.027; c.stroke();
    c.beginPath(); c.arc(0,0,radius,0,Math.PI*2); c.strokeStyle='#a1a59f'; c.lineWidth=.013; c.stroke();
  }
  for (let i=0; i<8; i++) {
    c.rotate(Math.PI/4);
    c.fillStyle='#8e9690'; c.fillRect(-.01,-.91,.02,.77);
  }
  circle(c,0,0,.184,'#535956'); circle(c,0,-.015,.15,'#838a83');
  c.restore();
}

function condenser(c, width, height, twin) {
  c.save(); c.scale(width/512,height/(twin ? 700 : 350));
  const h = twin ? 700 : 350;
  c.fillStyle = '#d4d6ce'; c.fillRect(0,0,512,h);
  c.fillStyle = '#b4b9b3'; c.fillRect(4,5,504,2); c.fillRect(6,h-8,498,3);
  c.fillStyle = '#9fa6a1'; c.fillRect(372,10,2,h-20);
  c.fillStyle = '#ecece2'; c.fillRect(375,10,2,h-20);
  for (const y of twin ? [175,525] : [175]) fan(c,185,y,151);
  for (const x of [11,363,497]) for (const y of [15,h-16]) {
    circle(c,x,y,3.1,'#858b84'); c.fillStyle='#535957'; c.fillRect(x-1.8,y-.5,3.6,1);
  }
  for (let i=0; i<4; i++) {
    c.fillStyle='#c3c7bf'; c.fillRect(394,46+i*5,93,1.7);
  }
  // Service specification plate, too small to carry lettering at this scale.
  c.fillStyle='#b5bab4'; c.fillRect(393,h-72,71,42);
  c.fillStyle='#687271'; c.fillRect(397,h-68,62,5);
  for (let i=0; i<5; i++) c.fillRect(398,h-55+i*3,42+i%3*6,1);
  c.restore(); noise(c,width,height,42,5);
}

function coil(c,w,h) {
  c.fillStyle='#596463'; c.fillRect(0,0,w,h);
  for(let i=0;i<w;i+=3) { c.fillStyle='#8d9791'; c.fillRect(i,0,1,h); }
  for(let j=0;j<h;j+=16) {
    c.fillStyle='#b7bdb5'; c.fillRect(0,j,w,5);
    c.fillStyle='#404b4b'; c.fillRect(0,j+5,w,2);
  }
  for(const i of [0,w*.52,w-8]) { c.fillStyle='#cdd0c7'; c.fillRect(i,0,8,h); }
}

function streaks(c,w,h) {
  const r=seeded(733);
  const img=c.createImageData(w,h);
  const stain=new Float32Array(w);
  for(let n=0;n<110;n++){
    const x=r()*w, radius=1+r()*18, amount=.05+r()*.20;
    for(let i=Math.max(0,Math.floor(x-radius*3));i<Math.min(w,x+radius*3);i++)
      stain[i]+=amount*Math.exp(-Math.pow((i-x)/radius,2));
  }
  for(let x=0;x<w;x++) for(let y=0;y<h;y++){
    const d=y/h, k=(y*w+x)*4;
    img.data.set([70,60,46,Math.min(155,(34+stain[x]*130)*Math.exp(-d*(4.4-2*stain[x]))*(1-d)*(0.75+.45*r()))],k);
  }
  c.putImageData(img,0,0);
}

// A long strip of chipped galvanising, stippled oxidation and dark bleed from lap joints.
function flashing(c,w,h) {
  const r=seeded(428), img=c.createImageData(w,h);
  for(let x=0;x<w;x++){
    let lap=(x+7)%Math.floor(w/7);
    const seam=lap<2?-.26:lap<4?.11:0;
    const ripple=Math.sin(x*.018)*.047+Math.cos(x*.047)*.024;
    for(let y=0;y<h;y++){
      const v=y/h,top=Math.max(0,1-v*7.5),bottom=Math.max(0,(v-.78)*4.54);
      const val=.59+top*.32-bottom*.22+ripple+seam+(r()-.5)*.17;
      img.data.set([139*val,123*val,110*val,255],(y*w+x)*4);
    }
  }
  c.putImageData(img,0,0);
  for(let i=0;i<740;i++) {
    const x=r()*w,y=r()*h;
    c.fillStyle=i%3?'rgba(188,178,158,.45)':'rgba(78,46,29,.63)';
    c.fillRect(x,y,.65+3*r(),.4+1.6*r());
  }
}

function patch(c,w,h) {
  const r=seeded(310), img=c.createImageData(w,h);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const a=Math.atan2(y-h/2,x-w/2);
    const edge=.84+.068*Math.sin(3*a)+.043*Math.cos(7*a)+.028*Math.sin(13*a);
    const d=Math.hypot((x/w-.5)*2,(y/h-.5)*2);
    const alpha=Math.max(0,Math.min(1,(edge-d)*9 + (r()-.5)*.45));
    const tint=(r()-.5)*22;
    img.data.set([202+tint,200+tint,187+tint,alpha*(130+r()*65)],(y*w+x)*4);
  }
  c.putImageData(img,0,0);
}

// Faded anonymous print: blue sky, pale colonnade and sunlit paving. From photo 4.
function hoarding(c,w,h) {
  c.save(); c.scale(w/720,h/432);
  c.fillStyle='#94aebc'; c.fillRect(0,0,720,432);
  c.fillStyle='#587e94'; c.fillRect(0,0,276,244);
  c.fillStyle='#cec4ac'; c.fillRect(0,246,720,186);
  const poly=(points,color)=>{
    c.fillStyle=color; c.beginPath(); c.moveTo(...points[0]);
    for(const p of points.slice(1)) c.lineTo(...p);
    c.closePath(); c.fill();
  };
  poly([[247,79],[720,8],[720,57],[247,104]],'#bb8c78');
  poly([[245,97],[720,45],[720,264],[245,210]],'#e0c7a8');
  for(const [x,y,width,height] of [[290,111,31,100],[350,106,47,114],[437,90,64,153],[561,73,93,184]]) {
    c.fillStyle='#997969'; c.fillRect(x,y,width,height);
    c.fillStyle='#ebe0c6'; c.fillRect(x+width-5,y,12,height+4);
  }
  poly([[0,351],[256,228],[720,285],[720,321],[248,246],[0,393]],'#bdab94');
  poly([[174,432],[277,256],[303,260],[241,432]],'#cebaa1');
  // From photo 4: a cool blue area at left, warm masonry above the steps, and shade at the base.
  for(let i=0;i<5;i++) {
    const y=334+i*18;
    poly([[305-i*23,y],[720,y+15],[720,y+20],[299-i*23,y+4]],'#aa9e8d');
  }
  poly([[0,308],[125,274],[188,284],[244,259],[263,271],[0,365]],'#6e796b');
  c.fillStyle='rgba(221,207,184,.08)'; c.fillRect(0,0,720,432);
  c.restore(); noise(c,w,h,807,13);
}

export function sideMaterials(ctx) {
  const T=ctx.THREE;
  const size=ctx.textureQuality==='high'?512:256;
  const std=(options)=>new T.MeshStandardMaterial({vertexColors:true,roughness:.82,...options});
  const map=(w,h,draw,tiled)=>canvasMap(ctx,w,h,draw,tiled);
  const paint=std({});
  const concrete=map(256,256,(c,w,h)=>{
    c.fillStyle='#e7e5e1'; c.fillRect(0,0,w,h); noise(c,w,h,31,29);
    const r=seeded(873);
    for(let i=0;i<700;i++) { c.fillStyle='rgba(61,52,45,.16)';c.fillRect(r()*w,r()*h,r()*2+.5,r()*2+.5); }
  },true);
  const tread=map(128,128,(c,w,h)=>{
    c.fillStyle='#c3c4bd';c.fillRect(0,0,w,h);noise(c,w,h,71,18);
    for(let row=0;row<8;row++) for(let col=0;col<8;col++) {
      c.save();c.translate(8+col*16,8+row*16);c.rotate((row+col)%2?.66:-.66);
      c.fillStyle='#969891';c.fillRect(-5,-.4,10,2.5);c.fillStyle='#e1dfd4';c.fillRect(-5,-1.4,10,1.5);c.restore();
    }
  },true);
  const decal=(tex)=>std({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  return {
    paint, hardware:std({metalness:.30,roughness:.59}),
    panel:std({metalness:.14,roughness:.64}),
    // Dark tinted windows beneath the eaves retain a subdued reflection in the morning sun.
    glass:new T.MeshPhysicalMaterial({vertexColors:true,roughness:.32,specularIntensity:.22,envMapIntensity:.32}),
    flashing:std({map:map(2048,40,flashing),roughness:.87,metalness:.15}),
    concrete:std({map:concrete,bumpMap:concrete,bumpScale:.014}),
    tread:std({map:tread,bumpMap:tread,bumpScale:.004,roughness:.74,metalness:.40}),
    fan:std({map:map(size,size/2,(c,w,h)=>condenser(c,w,h,false))}),
    twin:std({map:map(size,size*1.5,(c,w,h)=>condenser(c,w,h,true))}),
    coil:std({map:map(128,256,coil),metalness:.16}),
    stain:decal(map(2048,96,streaks)), patch:decal(map(96,96,patch)),
    hoarding:std({map:map(size*1.5,size,hoarding),roughness:.89}),
    placard:std({map:map(128,128,(c,w,h)=>{
      c.fillStyle='#28603f';c.fillRect(0,0,w,h);c.strokeStyle='#d0dbc7';c.lineWidth=2;c.strokeRect(7,7,114,114);
      c.fillStyle='#e4e4cc';c.font='bold 18px sans-serif';c.textAlign='center';c.fillText('EXIT',64,97);
      c.beginPath();c.moveTo(30,48);c.lineTo(73,48);c.lineTo(73,36);c.lineTo(98,56);c.lineTo(73,76);c.lineTo(73,63);c.lineTo(30,63);c.fill();
    })}),
  };
}
