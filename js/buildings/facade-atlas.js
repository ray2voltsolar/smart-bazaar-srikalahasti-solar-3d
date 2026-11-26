// Rasterise the building's own signs at runtime so the script can use the local Telugu shaper.
// Both atlases have gutters. All faces using an atlas share a single material.
function canvasAtlas(ctx,w,h) {
  const canvas=document.createElement('canvas');
  const scale=ctx.textureQuality==='medium'||ctx.quality==='low'?.75:1;
  canvas.width=w*scale; canvas.height=h*scale;
  const g=canvas.getContext('2d'), regions={};
  g.scale(scale,scale);
  const texture=new ctx.THREE.CanvasTexture(canvas);
  texture.colorSpace=ctx.THREE.SRGBColorSpace;
  texture.anisotropy=Math.min(8,ctx.maxAnisotropy || 1);
  function region(key,x,y,rw,rh,paint) {
    g.save(); g.translate(x,y);
    g.beginPath(); g.rect(0,0,rw,rh); g.clip();
    paint(g,rw,rh);
    g.restore();
    regions[key]=[(x+.5)/w,1-(y+rh-.5)/h,(x+rw-.5)/w,1-(y+.5)/h];
  }
  return { texture,regions,region };
}

// Fit actual ink bounds: Telugu vowel marks and script capitals can overhang the advance width.
function ink(g,str,x,y,w,h,font,fill,edge,stroke=2,depth=3) {
  g.save();
  g.font=font; g.textAlign='left'; g.textBaseline='alphabetic'; g.lineJoin='round';
  const m=g.measureText(str), left=m.actualBoundingBoxLeft, top=m.actualBoundingBoxAscent;
  g.translate(x,y);
  g.scale(w/Math.max(1,left+m.actualBoundingBoxRight),h/Math.max(1,top+m.actualBoundingBoxDescent));
  g.lineWidth=stroke;
  g.fillStyle='#392b24'; g.strokeStyle='#382935';
  if (depth) { g.strokeText(str,left+depth,top+depth); g.fillText(str,left+depth,top+depth); }
  g.fillStyle=fill; g.strokeStyle=edge;
  if(stroke) g.strokeText(str,left,top);
  g.fillText(str,left,top);
  g.restore();
}

export function makeSignAtlas(ctx) {
  const a=canvasAtlas(ctx,2048,2048);
  const tel='bold 160px "Nirmala UI","Noto Sans Telugu",Gautami,sans-serif';
  const block='900 138px "Arial Black",Arial,sans-serif';
  a.region('plaza',8,8,1880,286,(g,w,h)=>{
    ink(g,'Ikon Gokul Plaza',15,15,w-38,h-42,'144px "Brush Script MT","URW Chancery L","Segoe Script",cursive,serif','#e8a824','#b27c1a',1.8,2.6);
  });
  a.region('retail',8,310,1972,335,(g,w,h)=>{
    ink(g,'స్మార్ట్',16,13,1080,h-37,tel,'#184baf','#f3f0d8',5,4);
    ink(g,'బజార్',1160,116,w-1190,h-173,tel,'#e1ded3','#35415f',2,4);
  });
  a.region('bakery',8,660,1152,400,(g,w,h)=>{
    g.fillStyle='#29292b'; g.fillRect(0,0,w,h);
    ink(g,'అమిగోస్',24,19,146,44,tel,'#dedad3','',0,0);
    ink(g,'AMIGOS',89,81,w*.69,174,'bold 160px "Segoe Print","Comic Sans MS","Trebuchet MS",sans-serif','#e7e2da','#e7e2da',1,0);
    ink(g,'SWEETS & BAKERY',193,291,w*.53,55,block,'#dedbd1','',0,0);
    ink(g,'Srikalahasti',w*.37,366,w*.16,20,block,'#c5c4bb','',0,0);
    for(const x of [18,w*.73]) { g.fillStyle='#c58a40'; g.fillRect(x,310,72,35); }
  });
  // From photos 3 and 4: raised storey-height lettering with unbroken Telugu clusters.
  function blade(key,x,lines,widths,rows,telugu=false) {
    a.region(key,x,1090,360,930,(g,w,h)=>{
      lines.forEach((line,i)=>{
        const [y0,y1]=rows[i],width=w*widths[i];
        ink(g,line,(w-width)/2,h*y0,width,h*(y1-y0),telugu?tel:block,
          i===0&&!telugu?'#f5ecdd':'#ffc214','#88571c',1.7,3);
      });
    });
  }
  const westRows=[[.010,.060],[.083,.129]];
  for(let i=0;i<8;i++)westRows.push([.153+i*.081,.211+i*.081]);
  westRows.push([.811,.878]);
  blade('west',8,['IKON','GOKUL',...'FUNCTION','HALL'],[.86,.89,.30,.33,.35,.35,.32,.14,.36,.35,.78],westRows);
  blade('east',390,['ఐకాన్','గోకుల్','క','ళ్యా','ణ','మం','డ','ప','ము'],
    [.82,.86,.36,.58,.40,.65,.41,.41,.61],
    [[.008,.071],[.081,.151],[.178,.26],[.277,.396],[.410,.50],[.535,.663],[.682,.767],[.794,.876],[.896,.991]],true);
  return a;
}

export function makeRoomAtlas(ctx) {
  const a=canvasAtlas(ctx,1536,1536);
  let seed=6719;
  function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
  const colours=['#a39562','#6d8997','#dfc46c','#a8ae79','#bd8276','#607d87','#c0a580','#c8c0b4','#998aac'];
  const pick=()=>colours[Math.floor(random()*colours.length)];
  a.region('grocery',4,4,1528,365,(g,w,h)=>{
    g.fillStyle='#6d675b';g.fillRect(0,0,w,h);
    for(let row=0;row<3;row++) {
      const y=16+row*116;
      let x=-5;
      while(x<w) {
        const compartment=100+random()*125, tint=pick(), pw=14+random()*22;
        const extent=x+compartment, ph=48+random()*42;
        for(;x<extent;x+=pw+2) {
          const by=y+94-ph+random()*4;
          g.fillStyle=tint;g.fillRect(x,by,pw,ph);
          g.fillStyle='rgba(255,252,228,.34)'; g.fillRect(x+1,by+4,pw-3,4);
          g.fillStyle='rgba(48,42,42,.21)'; g.fillRect(x+pw*.70,by, pw*.27,ph);
          g.fillStyle='#e1d9b9';g.fillRect(x+3,by+ph*.44,pw*.64,ph*.24);
          g.fillStyle='#706859';g.fillRect(x+5,by+ph*.50,pw*.4,2);
        }
      }
      g.fillStyle='#b0aba0';g.fillRect(0,y+96,w,6);
      g.fillStyle='#484747';g.fillRect(0,y+103,w,8);
      for(let x=8;x<w;x+=53){g.fillStyle='#dacb9f';g.fillRect(x,y+98,14,6);}
    }
  });
  a.region('garments',4,378,1528,373,(g,w,h)=>{
    g.fillStyle='#a29a88';g.fillRect(0,62,w,5);
    for(let i=0,x=-10;x<w;i++) {
      const width=39+random()*23, y=85+random()*7, length=139+random()*102;
      g.strokeStyle='#b5a38d';g.lineWidth=3;
      g.beginPath();g.moveTo(x+width*.48,64);g.lineTo(x+width*.49,77);g.lineTo(x+3,y+9);g.lineTo(x+width-3,y+9);g.closePath();g.stroke();
      g.fillStyle=i%6<4?['#bbbeb8','#d6d4c7','#b0bac1','#bdb5a7'][i%6]:pick();
      g.beginPath();g.moveTo(x+width*.32,y);g.lineTo(x+width*.51,y+7);g.lineTo(x+width*.67,y);g.lineTo(x+width*.95,y+14);g.lineTo(x+width+5,y+70);g.lineTo(x+width*.79,y+78);g.lineTo(x+width*.84,y+length);g.lineTo(x+width*.12,y+length+3);g.lineTo(x+width*.14,y+75);g.lineTo(x-4,y+65);g.lineTo(x+3,y+16);g.closePath();g.fill();
      g.fillStyle='rgba(53,55,58,.16)';g.fillRect(x+width*.30,y+21,3,length-21);
      g.strokeStyle='rgba(58,56,53,.21)';g.lineWidth=1.5;
      for(let j=1;j<5;j++){
        const k=x+width*(.14+j*.12);
        g.beginPath();g.moveTo(k,y+28);g.bezierCurveTo(k+4,y+length*.48,k-3,y+length*.75,k+1,y+length);g.stroke();
      }
      x+=width*(.61+random()*.20);
    }
  });
  a.region('ceiling',4,760,758,258,(g,w,h)=>{
    g.fillStyle='#a49f95';g.fillRect(0,0,w,h);
    for(let i=0;i<18000;i++){g.fillStyle=random()>.5?'rgba(255,250,220,.07)':'rgba(12,18,23,.07)';g.fillRect(random()*w,random()*h,2,1);}
    for(let i=0;i<w;i+=95){g.fillStyle='#767672';g.fillRect(i,0,2,h);}
    for(let j=0;j<h;j+=86){g.fillStyle='#787772';g.fillRect(0,j,w,2);}
  });
  a.region('membrane',778,760,754,258,(g,w,h)=>{
    g.fillStyle='#999590';g.fillRect(0,0,w,h);
    for(let i=0;i<28000;i++) {
      const k=random();g.fillStyle=k>.57?'rgba(224,216,204,.09)':'rgba(86,77,70,.065)';
      g.fillRect(random()*w,random()*h,1+random()*10,1+random()*2);
    }
    for(let y=26;y<h;y+=28) {
      g.fillStyle='rgba(56,52,48,.14)';g.fillRect(0,y,w,1);
      for(let x=Math.floor(random()*180);x<w;x+=204) g.fillRect(x,y,1,28);
    }
  });
  a.region('stock',4,1030,1528,494,(g,w,h)=>{
    g.fillStyle='#786e60';g.fillRect(0,210,w,h-210);
    // From photo 2: taped cartons beneath groups of standing pouches and bottles.
    for(let row=0;row<2;row++){
      let x=-row*61;
      while(x<w){
        const width=94+Math.floor(random()*91), y=210+row*140+random()*8;
        g.fillStyle=pickCardboard();g.fillRect(x+2,y,width-4,137);
        g.fillStyle='rgba(68,52,40,.20)';g.fillRect(x+width*.82,y,width*.16,137);
        g.fillStyle='rgba(230,212,169,.55)';g.fillRect(x+width*.39,y,10,134);
        g.fillStyle='#c3baa5';g.fillRect(x+9,y+44,30,22);
        g.fillStyle='#5e5a54';g.fillRect(x+12,y+48,21,3);g.fillRect(x+12,y+55,16,2);
        g.fillStyle='#706558';g.fillRect(x+width*.55,y+99,width*.20,3);
        x+=width;
      }
    }
    for(let x=-4,i=0;x<w;i++) {
      const width=32+random()*18,height=106+random()*55,top=211-height;
      const c=['#4a8da0','#759baf','#698ab3','#bd9e49','#8da8b6','#938460','#b98b89'][Math.floor(i/4)%7];
      g.fillStyle=c;
      g.beginPath();g.moveTo(x,211);g.bezierCurveTo(x+5,top+52,x-2,top+36,x+8,top+22);g.lineTo(x+width*.29,top+16);g.lineTo(x+width*.32,top+3);g.lineTo(x+width*.67,top+2);g.lineTo(x+width*.69,top+15);g.quadraticCurveTo(x+width,top+21,x+width-2,top+44);g.lineTo(x+width,211);g.closePath();g.fill();
      g.fillStyle='#c6c4ad';g.fillRect(x+width*.32,top,width*.35,6);
      g.fillStyle='rgba(235,232,204,.7)';g.beginPath();g.ellipse(x+width*.49,top+height*.64,width*.34,height*.18,-.2,0,Math.PI*2);g.fill();
      g.fillStyle='rgba(55,63,72,.62)';g.fillRect(x+width*.25,top+height*.66,width*.48,3);
      x+=width+1;
    }
    function pickCardboard(){return ['#ada08e','#b7ab98','#a89a81','#c5b8a1','#a59887'][Math.floor(random()*5)];}
  });
  return a;
}
