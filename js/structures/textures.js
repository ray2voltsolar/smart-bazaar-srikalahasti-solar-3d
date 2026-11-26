import * as THREE from 'three';
import { rng } from './kit.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c.getContext('2d');
}

function texture(g, repeat, anisotropy) {
  const map = new THREE.CanvasTexture(g.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(...repeat);
  map.anisotropy = Math.min(8, anisotropy);
  return map;
}

// Periodic value noise gives mineral bloom and oxidation soft, irregular edges at several scales.
function noiseField(random) {
  const tiles = Float32Array.from({ length: 128 * 128 }, random);
  return (x,y) => {
    const ix=Math.floor(x), iy=Math.floor(y);
    let u=x-ix, v=y-iy;
    u=u*u*(3-2*u); v=v*v*(3-2*v);
    const at=(a,b)=>tiles[(a&127)+((b&127)<<7)];
    const a=at(ix,iy), b=at(ix,iy+1);
    return a+(at(ix+1,iy)-a)*u+(b-a)*v+(at(ix+1,iy+1)-b-at(ix+1,iy)+a)*u*v;
  };
}

export function surface(kind, high, anisotropy) {
  const random=rng(7253), noise=noiseField(random);
  const g=canvas(high?768:384, high?384:192), {width:w,height:h}=g.canvas;
  const im=g.createImageData(w,h);
  for(let y=0,k=0;y<h;y++){
    for(let x=0;x<w;x++,k+=4){
      const u=x/w, v=y/h;
      const cloud=noise(8*u,4*v), vein=noise(34*u,13*v), grain=random();
      let r,gc,b;
      if(kind==='zinc'){
        const ribs=Math.cos(v*Math.PI*2*24);
        const crust=.32*noise(9*u,5*v)+.32*noise(8*u,52*v)+.17*noise(34*u,83*v)+.13*grain+.06*vein+.039*ribs;
        const rust=THREE.MathUtils.smoothstep(crust,.573,.646);
        const grey=154+24*vein+19*cloud+16*grain+11*ribs;
        r=grey*(1-rust)+(137+57*vein)*rust;
        gc=grey*(1-rust)+(74+43*vein)*rust;
        b=(grey-6)*(1-rust)+(45+40*vein)*rust;
      }else{
        const damp=noise(65*u,2*v);
        const mottling=20*(cloud-.5)+20*(vein-.5)+26*(grain-.5);
        let level=222+mottling;
        if(kind==='cloth'||kind==='marketTarp'){
          // Woven polyethylene fades between the reinforced hems. Long pale creases
          // and ingrained dust still read where the awning falls into shade.
          const hem=Math.min(u,1-u,v,1-v),crease=Math.sin(27*u+11*v+6*cloud);
          level=196+36*(cloud-.5)+19*(grain-.5)+12*(vein-.5)+16*Math.max(0,crease)**11
            -24*(1-THREE.MathUtils.smoothstep(hem,0,.075))*damp;
          if(hem<.010 || Math.abs(u-.47)<.004)level-=27;
          if((x%3===0)!==(y%3===0))level-=5;
          if(Math.abs(u-.47)<.002 && y%6<2)level+=40;
        }
        if(kind==='elevation'){
          const trail=noise(93*u,3*v), upper=Math.max(0,1-v/(.06+.22*damp));
          level=205+1.23*mottling-45*upper*trail-43*v**8*cloud;
          if(grain>.96 && vein>.53)level-=17;
        }
        if(kind==='limewash'){
          const erosion=.51*noise(12*u,7*v)+.28*vein+.21*grain;
          const peel=THREE.MathUtils.smoothstep(erosion,.67-.16*v**4,.72-.16*v**4);
          level+=12*(noise(2*u,3*v)-.5)-peel*(24+17*damp)-59*Math.max(0,1-v/(.09+.14*cloud))*damp-33*Math.max(0,(v-.76)/.24)*cloud;
        }
        if(kind==='boards'){
          // from photo 4: runoff starts at the crest, while ground splash accumulates at the foot.
          level=178+1.8*mottling-110*Math.max(0,1-v/(.13+.34*damp))*damp
            -49*Math.max(0,(v-.68)/.32)*vein;
          const course=(v*6)%1, joint=(u*3+Math.floor(v*6)*.37)%1;
          if(course<.025+.02*vein || joint<.004) level-=30;
          if(course>.96) level+=9;
          level-=32*THREE.MathUtils.smoothstep(noise(20*u,5*v)*.7+grain*.3,.58,.75);
          level+=7*Math.sin(v*550+5*cloud)*vein;
        }
        r=level+3; gc=level+1; b=level-4;
      }
      im.data[k]=r; im.data[k+1]=gc; im.data[k+2]=b; im.data[k+3]=255;
    }
  }
  g.putImageData(im,0,0);
  if(kind==='boards'){
    for(let i=0;i<15;i++){
      let x=(i%5+.38)*w/5, y=(Math.floor(i/5)+.53)*h/3;
      g.fillStyle='rgba(55,53,49,.58)'; g.beginPath();g.ellipse(x,y,w*.0025,h*.005,0,0,2*Math.PI);g.fill();
      g.fillStyle='rgba(70,63,48,.09)';g.fillRect(x-1,y,2,h*(.035+random()*.1));
    }
  }
  if(kind==='marketTarp'){
    // from photo 4: reused printed packing sheets with worn ink, patched seams and eyelets.
    const ink=['#997138','#526d42','#9b5039','#788845'];
    g.save();g.scale(w/768,h/384);
    for(let panel=0;panel<3;panel++){
      const left=panel*256;
      g.save();g.beginPath();g.rect(left,0,256,384);g.clip();
      g.fillStyle=['rgba(231,219,188,.67)','rgba(213,176,64,.65)','rgba(151,166,103,.65)'][panel];
      g.fillRect(left,0,256,384);
      for(let row=0;row<3;row++)for(let i=0;i<3;i++){
        g.save();g.translate(left+i*95+(row%2)*42,44+row*143);g.rotate(-.33+.17*row);
        g.globalAlpha=.61;g.fillStyle=ink[(i+row+panel)%4];
        g.beginPath();g.ellipse(0,0,20,28,.3,0,Math.PI*2);g.fill();
        g.fillStyle=ink[1];g.beginPath();g.ellipse(11,-28,14,5,-.55,0,Math.PI*2);g.fill();
        g.fillStyle='#e6d6ac';g.fillRect(-22,6,44,4);g.restore();
      }
      g.fillStyle=ink[panel];g.fillRect(left,295,256,11);g.fillRect(left,316,256,4);
      g.fillStyle='#c9bb9b';g.fillRect(left+251,0,5,384);g.restore();
    }
    for(let i=0;i<8000;i++){g.fillStyle=i%3?'rgba(240,228,207,.22)':'rgba(72,65,50,.13)';g.fillRect(random()*768,random()*384,1+random()*4,1);}
    g.restore();
  }
  const repeat={boards:[1/4.8,1],limewash:[1/3.87,1],zinc:[1,1],cloth:[1,1],marketTarp:[1,1],elevation:[1/7.3,1]};
  return texture(g,repeat[kind]??[.30,.49],anisotropy);
}

export function notice(anisotropy) {
  const g=canvas(512,352);
  g.fillStyle='#d8d4c9';g.fillRect(0,0,512,352);
  g.strokeStyle='#38352e';g.lineWidth=4;g.strokeRect(10,10,492,332);
  g.fillStyle='#171714';g.textAlign='center';
  g.font='bold 58px Arial, sans-serif';g.fillText('NO PARKING',256,99,463);
  g.font='bold 42px "Nirmala UI", sans-serif';
  g.fillText('ఇచ్చట వాహనములు',256,198,468);g.fillText('పెట్టరాదు',256,286);
  return texture(g,[1,1],anisotropy);
}

export function posterStrip(anisotropy) {
  const g=canvas(1536,256), random=rng(331);
  g.fillStyle='#9a9082';g.fillRect(0,0,1536,256);
  let left=0;
  for(const [i,width] of [355,256,353,184,388].entries()){
    g.save();g.translate(left+3,4+random()*4);left+=width;
    g.beginPath();g.rect(0,0,width-5,243);g.clip();
    g.fillStyle=['#982f32','#a13936','#983039','#b0553c','#9a3034'][i];g.fillRect(0,0,width,245);
    // from photo 3: flat, two-ink figures with anonymous profiles on red film bills.
    for(let j=0;j<(i%2?2:1);j++){
      g.save();g.translate(width*(j?.68:.31),73+11*j);g.rotate((i%3-1)*.07);
      g.fillStyle='#513338';
      g.beginPath();g.ellipse(0,0,20,27,-.09,0,Math.PI*2);g.fill();
      g.beginPath();g.moveTo(-12,18);g.bezierCurveTo(-14,28,-32,24,-41,38);
      g.lineTo(-60,100);g.lineTo(-45,106);g.lineTo(-26,65);g.lineTo(-29,171);
      g.lineTo(35,171);g.lineTo(28,58);g.lineTo(45,87);g.lineTo(58,79);
      g.lineTo(34,34);g.lineTo(12,21);g.closePath();g.fill();
      g.fillStyle='#cf966e';g.beginPath();g.moveTo(-13,27);g.lineTo(2,42);g.lineTo(-7,83);g.lineTo(-24,118);g.lineTo(-20,46);g.fill();
      g.restore();
    }
    for(let k=0;k<4;k++){
      const x=width*(i%2?.10:.61)+k*7;
      g.fillStyle=k%2?'#b17359':'#75282a';g.fillRect(x,47,3,102+k*7);
    }
    for(const s of [10,width-52]){
      g.fillStyle='#ccb29b';g.fillRect(s,10,40,14);
      g.fillStyle='#8c5550';for(let n=0;n<6;n++)g.fillRect(s+3+n*5,13,2,7);
    }
    g.fillStyle='#693739';g.fillRect(0,217,width,26);
    for(let j=0;j<13;j++){g.fillStyle=j%2?'#b28575':'#86594b';g.fillRect(9+j*10,225,3+random()*6,4);}
    g.fillStyle='rgba(220,192,155,.17)';g.fillRect(width*.48,1,2,235);
    for(let j=0;j<1350;j++){
      g.fillStyle=random()>.5?'rgba(216,193,160,.34)':'rgba(55,35,34,.17)';
      g.fillRect(random()*width,random()*246,1+2.3*random(),1+random()*2);
    }
    g.fillStyle='#c1b7a1';g.beginPath();g.moveTo(width-5,0);g.lineTo(width-5,14+i*2);g.lineTo(width-21,0);g.fill();
    g.restore();
  }
  return texture(g,[1,1],anisotropy);
}

// Shallow pressed ribs remain legible as area-filtered strokes on distant roofs and shutters.
export function pressedMetal(roof,anisotropy) {
  const g=canvas(256,256), noise=rng(836),im=g.createImageData(256,256);
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const rib=roof?x%32:y%8;
    const shade=220+(roof?(rib<2?-34:rib<5?14:0):[-33,-16,3,9,6,1,0,-4][rib])+noise()*12;
    const i=4*(256*y+x);
    im.data[i]=shade;im.data[i+1]=shade;im.data[i+2]=shade-2;im.data[i+3]=255;
  }
  g.putImageData(im,0,0);
  return texture(g,[1,1],anisotropy);
}


export function yardMesh(anisotropy) {
  const g=canvas(128,128);
  for(const dir of [-1,1])for(let i=-2;i<=2;i++){
    g.strokeStyle='#6f7266';g.lineWidth=5;g.beginPath();
    g.moveTo(i*128,0);g.lineTo((i+dir)*128,128);g.stroke();
    g.strokeStyle='#a2a196';g.lineWidth=1.4;g.stroke();
  }
  return texture(g,[10,10],anisotropy); // assumed 10 cm repeat of galvanised diamond wire
}

export function printedBanner(anisotropy) {
  const g=canvas(1024,256),random=rng(654);
  g.fillStyle='#d6ac59';g.fillRect(0,0,1024,256);
  g.fillStyle='#994f40';g.fillRect(0,0,1024,18);g.fillRect(0,224,1024,32);
  g.strokeStyle='#8c6944';g.lineWidth=3;g.strokeRect(12,25,1000,191);
  g.textAlign='center';g.fillStyle='#974f34';
  g.font='bold 72px "Nirmala UI", sans-serif';g.fillText('శ్రీకాళహస్తి వస్త్రాలయం',513,113,930);
  g.fillStyle='#5f6353';g.font='bold 51px "Nirmala UI", sans-serif';
  g.fillText('చీరలు  •  దుస్తులు  •  వస్త్రాలు',510,192,870);
  for(let i=0;i<4800;i++){
    g.fillStyle=i%2?'rgba(248,223,164,.23)':'rgba(91,73,48,.09)';
    g.fillRect(random()*1024,random()*256,2+random()*3,1+random()*2);
  }
  for(let i=0;i<6;i++){g.fillStyle='rgba(103,77,49,.1)';g.fillRect(35+i*173,15,3,213);}
  return texture(g,[1,1],anisotropy);
}
