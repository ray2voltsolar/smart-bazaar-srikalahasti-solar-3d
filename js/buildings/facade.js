import { geometryWriter } from './facade-geometry.js';
import { makeRoomAtlas, makeSignAtlas } from './facade-atlas.js';
import { refineFinishes } from './facade-finishes.js';

export async function buildFacade(ctx, frame) {
  const { THREE:T, site }=ctx;
  const {frontBlock:f,tower:t,hall,pylons}=site.BUILDING;
  const group=new T.Group();group.name='Ikon Gokul Plaza street frontage';frame.add(group);
  const geom=geometryWriter(T), {box,face,quad}=geom;
  const signs=makeSignAtlas(ctx), rooms=makeRoomAtlas(ctx);
  const low=ctx.quality==='low';
  function finish(name,colour,roughness,metalness,shadowCaster,params={}) {
    const m=new T.MeshStandardMaterial({name,color:colour,vertexColors:true,roughness,metalness,...params});
    m.userData.shadowCaster=shadowCaster; return m;
  }
  const clad=finish('Folded aluminium composite cassettes',0xe1c7dc,.36,.26,true);
  const walls=finish('Concrete, plaster and recessed linings',0xffffff,.86,.02,true);
  const metal=finish('Extruded frames, handrails and flashings',0xffffff,.32,.46,false);
  const fixtures=finish('Interior fittings and display plinths',0xffffff,.71,.04,false);
  const lettering=finish('Plaza, retail and pylon lettering',0xffffff,.53,.12,false,{map:signs.texture,alphaTest:.28});
  const interior=finish('Retail displays and roof membrane',0xffffff,.85,.02,false,{map:rooms.texture,alphaTest:.34});
  const lights=finish('Shop battens and floodlight lenses',0xffffff,.46,.06,false,{emissive:0xfff8d6,emissiveIntensity:1.65});
  const glazing=finish('Cool neutral architectural glazing',0xffffff,.115,.46,false,{
    transparent:true,opacity:.30,depthWrite:false,envMapIntensity:1.15
  });
  refineFinishes({clad,walls,metal,fixtures,interior,glazing},f,t,hall);
  const white='#ffffff', red=f.acpRed, charcoal=f.acpCharcoal;
  const rail='#83898a', gaskets='#383539';
  const colours=new Map();
  function shade(hex,k) {
    const key=hex+k;
    if (!colours.has(key)) colours.set(key,'#'+new T.Color(hex).multiplyScalar(k).getHexString());
    return colours.get(key);
  }
  const outward=s=>s==='E'||s==='N'?1:-1;
  // Skin depth extends inwards, with the finished face at 'plane'.
  function skin(m,s,plane,l,r,b,h,d,c) {
    const back=plane-outward(s)*d, lo=Math.min(plane,back), hi=Math.max(plane,back);
    if(s==='N'||s==='S') box(m,l,r,lo,hi,b,h,c);
    else box(m,lo,hi,l,r,b,h,c);
  }
  // From photos 2–4: fine routed joints, folded red reveals and very slight sheet-to-sheet tone changes.
  function cassettes(s,plane,l,r,b,h,colour,depth=.32,pitch=.76,rowHeight=2.7) {
    if(r<=l||h<=b)return;
    skin(clad,s,plane,l,r,b,h,depth,shade(colour,.40));
    const joint=.012, d=plane+outward(s)*.004;
    for(let i=Math.floor(l/pitch);i*pitch<r;i++) {
      const x0=Math.max(l,i*pitch)+joint/2,x1=Math.min(r,(i+1)*pitch)-joint/2;
      for(let j=Math.floor((b+.01)/rowHeight);j*rowHeight<h;j++){
        const y0=Math.max(b,j*rowHeight)+joint/2,y1=Math.min(h,(j+1)*rowHeight)-joint/2;
        if(x1<=x0||y1<=y0)continue;
        const k=.975+.012*((Math.abs(i*13+j*7))%5);
        face(clad,s,d,x0,x1,y0,y1,shade(colour,k));
        if(!low && x1-x0>.06) {
          // The narrow bare fold catches light on one side of each routed cassette joint.
          face(clad,s,d+outward(s)*.001,x0,x0+.008,y0,y1,shade(colour,k*1.15));
        }
      }
    }
  }
  function sign(key,s,plane,l,r,b,h,raised=false) {
    if(raised)face(lettering,s,plane,l+.032,r+.032,b-.034,h-.034,'#4a3936',signs.regions[key]);
    const tint=key==='east'?'#967f65':key==='west'?'#ddbe91':white; // from photos 3–4, weathered side lettering
    face(lettering,s,plane+outward(s)*(raised?.055:.009),l,r,b,h,tint,signs.regions[key]);
  }
  // From photo 2: panes are butt-glazed, held in continuous top and bottom aluminium channels.
  function glass(s,plane,l,r,b,h,bay=1.7,railHeight=.84) {
    const dir=outward(s), n=Math.max(1,Math.round((r-l)/bay)), back=plane-dir*.008;
    face(glazing,s,plane,l,r,b,h,'#adc4d1');
    for(const z of [b,h-.037]) skin(metal,s,plane+dir*.012,l,r,z,z+.037,.047,'#727a7c');
    for(let i=0;i<=n;i++) {
      const x=l+(r-l)*i/n, e=i===0||i===n?.018:.0055;
      skin(metal,s,back,x-e,x+e,b,h,.022,i===0||i===n?gaskets:'#77828a');
    }
    if(railHeight) railing(s,plane-dir*.23,l+.03,r-.03,b,railHeight);
  }
  function railing(s,d,l,r,b,h) {
    const n=Math.max(1,Math.round((r-l)/1.4)); // assumed post spacing
    for(const q of [.33,.64,1]) {
      const z=b+h*q, radius=q===1?.026:.014;
      skin(metal,s,d,l,r,z-radius,z+radius,radius*2,rail);
    }
    for(let i=0;i<=n;i++){
      const x=l+(r-l)*i/n;
      skin(metal,s,d,x-.018,x+.018,b,b+h,.036,rail);
    }
  }
  function roomCeiling(l,r,v0,v1,z,lit) {
    quad(interior,[[l,v1,z],[r,v1,z],[r,v0,z],[l,v0,z]],'#828486',rooms.regions.ceiling);
    if(!lit)return;
    for(let v=v0+.42;v<v1-.10;v+=1.67) {
      for(let u=l+.24;u<r-.5;u+=1.86) {
        const end=Math.min(r-.18,u+1.48);
        // From photo 2, battens follow the aisles on the lower retail floor.
        if(z>3 && z<6 && v1-v0>.75) {
          box(fixtures,u-.043,u+.043,v0+.10,v1-.09,z-.055,z-.020,'#605e55');
          box(lights,u-.036,u+.036,v0+.12,v1-.11,z-.066,z-.055,'#fffae1');
        } else {
          box(fixtures,u-.016,end+.016,v-.035,v+.035,z-.048,z-.015,'#5b605e');
          box(lights,u,end,v-.031,v+.031,z-.059,z-.048,'#fffae1');
        }
      }
    }
  }
  // The signage and window heights are scaled from photo 2. The back wall and shop furniture depths are assumed.
  const N=f.v1, left=t.u1, right=f.u1, glassV=N-.22;
  const bays=[[left+.06,-.64],[.38,right-2.06]]; // from photo 2
  const openings=[[3.14,5.24],[7.02,9.10]]; // from photo 2, clear opening heights
  const balcony=[f.bandBottomZ,13.84]; // from photo 2, soffit below the gold lettering
  const roomBack=f.v0+.085, eastPier=right-2.08; // assumed lining clearance; pier from photo 2
  const ribbon=N+.64; // from photos 2 and 4, folded red eyebrow shades the upper row of glass
  // Close the shallow extension within the hall footprint below the floating west sign.
  const westBlade=pylons.find(p=>p.side==='W');
  box(walls,hall.u0,left,hall.v1,N,0,westBlade.z0,'#b7a17d'); // from photo 3, continuation of the cream end wall (tone matched to the hall wall)
  const roomEnd=hall.u1; // The shop slab terminates inside the folded east pier.
  box(walls,left,roomEnd,roomBack,N,.01,.15,'#a29788');
  function retailRoom(b,h,key,stockRoom=false) {
    box(walls,left,roomEnd,roomBack,N-.10,b-.23,b,'#88827c');
    box(walls,left,roomEnd,roomBack,N-.10,h,h+.15,'#8b847c');
    roomCeiling(left,roomEnd,roomBack+.008,glassV,h-.025,true);
    face(walls,'N',roomBack+.009,left+.03,roomEnd-.03,b,h,'#625f56');
    const displayHead=stockRoom?b+(h-b)*.63:h; // from photo 2, open headroom above the stock displays
    face(interior,'N',roomBack+.015,left+.03,roomEnd-.03,b,displayHead,'#b8afa1',rooms.regions[key]);
    if(key==='garments') { // from photo 2, racks hang below a dark slotted display wall
      for(let x=left+.4;x<roomEnd;x+=.84) skin(metal,'N',roomBack+.027,x,x+.022,b,h,.011,'#76746f');
    }
    // Shallow, staggered display runs provide parallax and leave sightlines to the rear fittings.
    const widths=key==='garments'?[1.80,1.25,1.48]:[2.65,3.18,2.3];
    const pos=[left+1.12,1.40,6.16];
    pos.forEach((u,i)=>{
      const v=glassV-.37-(i%2)*.23, top=b+(key==='garments'?1.70:1.35)+i*.055;
      const atlas=rooms.regions[stockRoom?'stock':key], span=atlas[2]-atlas[0], start=.21*(i%3);
      const crop=[atlas[0]+span*start,atlas[1],atlas[0]+span*(start+.34),atlas[3]];
      if(key==='garments') {
        for(const x of [u+.035,u+widths[i]-.035])box(metal,x-.015,x+.015,v-.06,v-.03,b,top-.27,'#999a97');
        box(metal,u,u+widths[i],v-.06,v-.029,top-.28,top-.25,'#a6a29b');
      } else box(fixtures,u,u+widths[i],v-.36,v,b,stockRoom?b+(top-b)*.54:top,'#9b907e');
      face(interior,'N',v+.008,u,u+widths[i],b+.09,top,white,crop);
      if(!stockRoom && key==='grocery'&&!low) {
        for(let j=0;j<5;j++){
          const x=u+.05+j*(widths[i]-.10)/5, w=(widths[i]-.18)/5;
          box(fixtures,x,x+w,v-.30,v-.03,top,top+.21+(j%2)*.08,['#ad9874','#a39686','#b5a385'][j%3]);
          face(fixtures,'N',v-.027,x+w*.41,x+w*.53,top+.01,top+.21,'#bdae94');
        }
      }
    });
  }
  for(let i=0;i<openings.length;i++){
    const [b,h]=openings[i];
    retailRoom(b,h,i===0?'grocery':'garments',i===0);
    for(const [l,r] of bays)glass('N',glassV,l,r,b,h,1.62,i===0?0:.53);
    for(const [l,r] of [[left,bays[0][0]],[bays[0][1],bays[1][0]],[bays[1][1],right]]) {
      // The east jamb steps in behind the projecting red ribbons (photos 2 and 4).
      const east=l===bays[1][1], end=east?right-.63:r;
      cassettes('N',N,l,end,b,h,red,.48);
      if(east) {
        // The red front pier terminates at a right-angle return of the shop glass.
        glass('E',end-.06,f.v0+.30,N-.48,b,h,1.25,.58);
        skin(walls,'E',end-.11,N-.48,N-.035,b,h,.08,'#675650');
      }
    }
  }
  for(const [b,h] of [[2.88,openings[0][0]],[openings[0][1],openings[1][0]],[openings[1][1],balcony[0]]]){
    const upper=h===balcony[0], plane=upper?ribbon:N;
    const end=upper?right:right-.63; // from photo 2, only the upper lintel overhangs the east jamb
    cassettes('N',plane,left,end,b,h,red,upper?ribbon-N+.05:.56,.76,30);
    if(upper) cassettes('E',right,N+.014,ribbon,b,h,red,.12,.76,30);
    skin(metal,'N',plane-.012,left+.018,end-.018,b-.018,b,.13,'#75363d');
  }
  sign('retail','N',N+.015,-1.70,6.84,5.28,6.90,true); // from photo 2

  // Photo 2: recessed doors, shaded soffit and railing stay within the shallow cladding zone.
  const [sill,soffit]=balcony, back=N-1.20;
  box(walls,f.u0,right,back,N,sill-.12,sill,'#53494a');
  skin(walls,'N',back,f.u0,eastPier,sill,soffit,.16,'#30313a');
  box(walls,f.u0,eastPier,back,ribbon,soffit,soffit+.10,'#403d43');
  for(let u=left+.55;u<eastPier;u+=2.50) {
    skin(metal,'N',back+.09,u-.035,u+.035,sill,soffit,.08,'#887f73');
  }
  glass('N',back+.14,left+.05,eastPier,sill+.04,soffit-.12,2.5,0);
  skin(metal,'N',back+.16,left,eastPier,soffit-.28,soffit-.21,.10,'#928779');
  glass('N',N-.18,left+.06,eastPier,sill+.04,sill+.74,1.65,.74);
  for(let u=left+.46;u<eastPier;u+=1.21) {
    box(metal,u-.03,u+.03,N-.05,N+.10,sill,sill+.14,'#35363a');
    box(metal,u-.13,u+.13,N+.07,N+.14,sill+.10,sill+.21,'#22252b');
    face(fixtures,'N',N+.142,u-.103,u+.103,sill+.122,sill+.187,'#c3bca4');
  }
  cassettes('N',N,eastPier,right,sill,soffit,charcoal,.38,1.16,2.55);
  cassettes('N',N,f.u0,left,sill,soffit,charcoal,.38,1.16,2.55);
  // This infill lies behind the tower. It also closes the seam at the west soffit.
  skin(walls,'N',N-.018,hall.u0,left,pylons[0].z0,sill,.15,'#7a7069');
  const top=f.parapetTopZ;
  cassettes('N',N,f.u0,right,soffit,top,charcoal,.40,1.16,2.55);
  sign('plaza','N',N+.016,-4.15,4.65,14.24,15.53,true); // from photos 2 and 3
  // The roof verge butts the rear of this capped box. Its back skin clears the hall gable.
  cassettes('S',f.v0+.005,hall.u0,hall.u1,sill,top,charcoal,.15,1.16,2.55);
  closeRoof(f.u0,right,f.v0,N,top,charcoal,.065);

  // Assumed: neither the ground-floor doors nor the interior are documented in the photos.
  const doorV=N-.32;
  box(walls,left,roomEnd,roomBack,roomBack+.11,.12,2.88,'#494641');
  roomCeiling(left,roomEnd,roomBack+.12,doorV,2.87,true);
  box(walls,left,roomEnd,roomBack,N,.04,.13,'#958e83');
  glass('N',doorV,left+.1,roomEnd-.1,.17,2.88,1.55,0);
  for(const u of [1.12,2.14,2.22,3.22])skin(metal,'N',doorV+.028,u-.026,u+.026,.18,2.59,.055,'#91918b');
  skin(metal,'N',doorV+.034,1.10,3.25,2.58,2.64,.065,'#a4a39e');
  for(const u of [2.08,2.28]) skin(metal,'N',doorV+.096,u-.017,u+.017,.91,1.40,.086,rail);

  // The side signs are the outside skins of the frontage box itself.
  skin(metal,'N',N-.04,right-.65,hall.u1+.01,0,sill,.045,'#453c3b');
  for(const p of pylons) {
    const s=p.side, outer=s==='E'?right:f.u0, inner=s==='E'?hall.u1:hall.u0;
    const lo=Math.min(inner,outer), hi=Math.max(inner,outer);
    const bladeBottom=s==='E'?p.splitZ-1.60:p.z0; // from photo 4, short crimson apron beneath the dark blade
    const courses=s==='E'?[[p.z0,bladeBottom,shade(red,.72)],[bladeBottom,p.splitZ,shade(red,.78)],[p.splitZ,p.z1,charcoal]]:
      [[p.z0,p.splitZ,red],[p.splitZ,p.z1,charcoal]];
    for(const [b,h,c] of courses) {
      const inset=s==='E' && b<bladeBottom?.23:0; // from photo 4, inset red ground-floor pier
      cassettes(s,outer-inset,p.v0,p.v1,b,h,c,.09,.95,2.85);
      cassettes('S',p.v0,lo,hi-inset,b,h,c,.10,.95,2.85);
      // The north panels above the balcony already run through both corners.
      if(b<sill) cassettes('N',N,lo,hi-inset,b,Math.min(h,sill),c,.09,.95,2.85);
    }
    if(s==='W') {
      quad(clad,[[lo,p.v0,p.z0],[lo,p.v1,p.z0],[hi,p.v1,p.z0],[hi,p.v0,p.z0]],shade(red,.48));
      sign('west',s,outer-.012,p.v0+.085,p.v1-.085,p.z0+.08,p.z1-.08,true);
    } else {
      quad(clad,[[lo,p.v0,bladeBottom],[lo,p.v1,bladeBottom],[hi,p.v1,bladeBottom],[hi,p.v0,bladeBottom]],shade(red,.40));
      sign('east',s,outer+.012,p.v0+.09,p.v1-.09,p.splitZ-.76,p.z1-.08,true);
      skin(metal,s,outer+.012,p.v0+.23,p.v1-.23,bladeBottom+.21,bladeBottom+.65,.025,'#a9a39a');
    }
  }

  // Photo 2: keep both north corners glazed, with a red pier on each return and an opaque rear wall.
  const [[lowerSill,lowerHead],[upperFloor,crown]]=t.bays.map(b=>[b.z0,b.z1]);
  const upperSill=upperFloor+.50; // from photos 2–3, red upstand covers the foot of the upper glazing
  const board=t.signBoard;
  const sideRed=shade(red,.70); // from photos 3–4, darker red folded returns
  for(const [b,h] of [[0,lowerSill],[lowerHead,upperSill],[crown,t.topZ]]) {
    for(const [s,d] of [['W',t.u0],['E',t.u1]]) cassettes(s,d,t.v0,t.v1,b,h,sideRed,.16,.76,20);
    if(b>0) cassettes('N',t.v1,t.u0,t.u1,b,h,red,.23,.76,20);
    if(b>0) face(clad,'S',t.v0+.02,t.u0,t.u1,b,h,sideRed);
    if(h<t.topZ) box(walls,t.u0+.02,t.u1-.02,t.v0+.02,t.v1-.02,h-.15,h,'#81786f');
    if(b>0)box(walls,t.u0+.03,t.u1-.03,t.v0+.02,t.v1-.025,b,b+.06,'#575253');
  }
  for(const [b,h] of [[lowerSill,lowerHead],[upperSill,crown]]) {
    const sidePier=t.v0+.94;
    glass('N',t.v1-.043,t.u0+.035,t.u1-.035,b,h,2.10,.87);
    glass('E',t.u1-.043,sidePier,t.v1-.04,b,h,1.94,.87);
    cassettes('E',t.u1,t.v0,sidePier,b,h,sideRed,.19);
    cassettes('E',t.u1,t.v0+2.59,t.v0+2.84,b,h,sideRed,.13);
    // Photo 3: the upper corner light and the wider stair light are separated by a red masonry pier.
    const corner=t.v1-.95, pier=corner-.36, jamb=t.v0+1.43;
    glass('W',t.u0+.043,corner,t.v1-.018,b,h,2,.75);
    if(b===upperSill) {
      cassettes('W',t.u0,t.v0,jamb,b,h,sideRed,.16);
      cassettes('W',t.u0,pier,corner,b,h,sideRed,.16);
      glass('W',t.u0+.043,jamb,pier,b,h,3,0);
      // Diagonal stairwell steel is visible behind the right-hand glass light.
      for(const [z0,z1] of [[b+.06,h-.10],[h-.10,b+.06]]) {
        quad(metal,[[t.u0+.31,pier,z0],[t.u0+.31,jamb,z1],[t.u0+.31,jamb,z1+.065],[t.u0+.31,pier,z0+.065]],'#666d69');
      }
    } else {
      const w0=t.v1-2.16,w1=w0+.89,wb=b+.82,wh=h-.15; // from photo 3
      cassettes('W',t.u0,t.v0,w0,b,h,sideRed,.16);
      cassettes('W',t.u0,w1,corner,b,h,sideRed,.16);
      cassettes('W',t.u0,w0,w1,b,wb,sideRed,.16);
      cassettes('W',t.u0,w0,w1,wh,h,sideRed,.16);
      skin(walls,'W',t.u0+.10,w0,w1,wb,wh,.05,'#4a4843');
      for(const z of [wb,wh-.052,(wb+wh)*.5])skin(fixtures,'W',t.u0-.012,w0,w1,z,z+.052,.075,'#dfdcca');
      for(const v of [w0,w1-.055])skin(fixtures,'W',t.u0-.012,v,v+.055,wb,wh,.075,'#dfdcca');
    }
    // A recessed landing wall prevents a straight view into the adjacent retail displays.
    box(walls,t.u0+.17,t.u1-.17,t.v0+.02,t.v0+.86,b,h,'#625c58');
    roomCeiling(t.u0+.06,t.u1-.06,t.v0+.12,t.v1-.08,h-.014,false);
    // Assumed: the returning stair and its rail are visible through the corner glass.
    const run=2.95, rise=1.58, count=10, start=t.v0+.25, u=t.u0+2.08;
    for(let j=0;j<count;j++) {
      const v=start+j*run/count,z=b+.05+(count-j)*rise/count;
      box(fixtures,u-1.14,u,v,v+run/count+.004,z-.17,z,'#948c7f');
      if(!low)box(metal,u-1.13,u-.01,v+run/count-.025,v+run/count,z,z+.012,'#bbb4a7');
    }
    quad(metal,[[u,start,b+rise+.92],[u,start+run,b+.92],[u,start+run,b+.965],[u,start,b+rise+.965]],rail);
    for(let j=0;j<=4;j++){
      const v=start+run*j/4,z=b+.05+rise*(1-j/4);
      box(metal,u-.017,u+.017,v-.017,v+.017,z,z+.87,rail);
    }
  }
  closeRoof(t.u0,t.u1,t.v0,t.v1,t.topZ,red,.17); // from photo 3
  // From photo 3: wall-mounted condenser and its slotted grille between the glazed bays.
  const acV=t.v1-2.71, acZ=lowerHead-.74; // from photo 3, condenser beside the lower window
  for(const v of [acV-.30,acV+.30]) {
    box(metal,t.u0-.43,t.u0+.006,v-.025,v+.025,acZ-.065,acZ-.018,'#6c6b65');
  }
  box(fixtures,t.u0-.40,t.u0-.06,acV-.45,acV+.45,acZ,acZ+.55,'#d9d7c9');
  const fanU=t.u0-.404;
  face(fixtures,'W',fanU,acV-.37,acV+.13,acZ+.053,acZ+.497,'#7b7d78');
  for(let j=0;j<11;j++) skin(metal,'W',fanU-.006,acV-.37,acV+.13,acZ+.07+j*.039,acZ+.080+j*.039,.012,'#c9c9be');

  // Assumed bakery entry behind the sign. The sign box has a splayed east end (photo 2).
  box(walls,t.u0+.095,t.u1-.095,t.v0+.01,t.v1-1.34,.01,board.z0,'#7d7469');
  box(walls,t.u0,t.u1,t.v1-1.34,t.v1,0,.13,'#9c968d');
  glass('N',t.v1-.23,t.u0+.09,t.u1-.09,.13,board.z0,1.24,0);
  face(interior,'N',t.v1-1.33,t.u0+.13,t.u1-.13,.18,board.z0,white,rooms.regions.grocery);
  cassettes('N',t.v1,t.u0,t.u1,board.z1,lowerSill,red,.18);
  for(const u of [t.u0,t.u1-.15]) cassettes('N',t.v1,u,u+.15,0,board.z0,red,.18);
  const out=t.v1+board.projection, bevel=.38, signEnd=t.u1+.39; // from photo 2, folded fascia projects past the glazed jamb
  const profile=[[t.u0,t.v1],[signEnd,t.v1],[signEnd,out-bevel],[signEnd-bevel,out],[t.u0,out]];
  for(let i=0;i<profile.length;i++) {
    const a=profile[i],b=profile[(i+1)%profile.length];
    quad(metal,[[...a,board.z0],[...b,board.z0],[...b,board.z1],[...a,board.z1]],board.color);
  }
  for(const [z,reverse] of [[board.z0,true],[board.z1,false]]) {
    const bevelStart=[signEnd-bevel,t.v1];
    for(const corners of [[profile[0],bevelStart,profile[3],profile[4]],
                          [bevelStart,profile[1],profile[2],profile[3]]]) {
      if(reverse)corners.reverse();
      quad(metal,corners.map(p=>[...p,z]),board.color);
    }
  }
  sign('bakery','N',out+.004,t.u0+.02,signEnd-bevel-.02,board.z0+.035,board.z1-.015);
  // From photo 3, the bakery has a narrow lettered fascia below the west windows as well.
  skin(metal,'W',t.u0-.11,t.v0+.40,t.v1,board.z0,board.z1-.20,.15,board.color);
  sign('bakery','W',t.u0-.12,t.v0+.46,t.v1-.08,board.z0+.04,board.z1-.24);

  // Assumed flashing widths: inward roof pans sit below the four coping lips.
  function closeRoof(l,r,v0,v1,z,colour,drop) {
    const w=.095, level=z-drop;
    box(walls,l+.018,r-.018,v0+.018,v1-.018,level-.06,level,'#a8a39c');
    quad(interior,[[l+w,v0+w,level+.002],[r-w,v0+w,level+.002],[r-w,v1-w,level+.002],[l+w,v1-w,level+.002]],'#e2dfd7',rooms.regions.membrane);
    for(const [s,d,a,b] of [['N',v1,l,r],['S',v0,l,r],['W',l,v0+w,v1-w],['E',r,v0+w,v1-w]]) {
      skin(clad,s,d+outward(s)*.009,a,b,level-.008,z,w+.012,shade(colour,.84));
    }
  }
  const visible=geom.meshes(group);
  // Only the band and its end faces stand above the eaves. Glazing, sign textures and interior fittings are render-only.
  const proxyGeometry=geometryWriter(T), proxyMaterial=new T.MeshBasicMaterial({name:'Front block solar-shading envelope'});
  for(const o of site.OBSTACLES.filter(o=>o.zTop>site.BUILDING.eaveZ)) proxyGeometry.box(proxyMaterial,o.u0,o.u1,o.v0,o.v1,o.z0,o.zTop,white);
  const [proxy]=proxyGeometry.meshes(group);
  proxy.visible=false;proxy.userData.occluderCategory='buildings';ctx.registerOccluder(proxy);
  return {group,occluders:[proxy],stats:{
    triangles:visible.reduce((n,m)=>n+m.geometry.index.count/3,0),drawCalls:visible.length,
    shadingTriangles:proxy.geometry.index.count/3
  }};
}
