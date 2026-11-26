import { GeoBuilder, makeCanvas, canvasTexture, softenSky } from './util.js';
import { forecourtParking } from './forecourt.js';

class Kit {
  constructor(THREE, low) { this.low=low;
    this.THREE = THREE;

    this.gb = { paint: new GeoBuilder(), paintSolid: new GeoBuilder(), glass: new GeoBuilder(), rubber: new GeoBuilder(), steel: new GeoBuilder(),
      dark: new GeoBuilder(), lights: new GeoBuilder(), chrome: new GeoBuilder() };
    this.M = new THREE.Matrix4();
    this._v = new THREE.Vector3(); this._n = new THREE.Vector3();
  }
  add(geo, mat, color = [1, 1, 1], local = null) {
    const T = this.THREE;
    const L = local || new T.Matrix4();
    const W = new T.Matrix4().multiplyMatrices(this.M, L);
    const NW = new T.Matrix3().getNormalMatrix(W);
    const v = this._v, n = this._n;
    const part=this.gb[mat], base=part.count;
    const {position,normal,uv}=geo.attributes;
    for(let i=0;i<position.count;i++){
      v.fromBufferAttribute(position,i).applyMatrix4(W);
      n.fromBufferAttribute(normal,i).applyMatrix3(NW).normalize();
      part.p.push(v.x,v.y,v.z);part.n.push(n.x,n.y,n.z);
      part.uv.push(uv?.getX(i) ?? 0,uv?.getY(i) ?? 0);
      const tint=typeof color==='function'?color([v.x,v.y,v.z]):color;
      part.c.push(tint[0],tint[1],tint[2]);
    }
    if(geo.index) for(const index of geo.index.array) part.i.push(base+index);
    else for(let i=0;i<position.count;i++) part.i.push(base+i);
    geo.dispose();
  }
  box(mat, color, cx, cy, cz, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    const T = this.THREE;
    const L = new T.Matrix4().compose(new T.Vector3(cx, cy, cz), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(1, 1, 1));
    this.add(new T.BoxGeometry(sx, sy, sz), mat, color, L);
  }
  cyl(mat, color, cx, cy, cz, r0, r1, h, axis = 'z', seg = 12, open = false) {
    const T = this.THREE;
    const q = new T.Quaternion();
    if (axis === 'z') q.setFromEuler(new T.Euler(Math.PI / 2, 0, 0)); else if (axis === 'x') q.setFromEuler(new T.Euler(0, 0, Math.PI / 2));
    const L = new T.Matrix4().compose(new T.Vector3(cx, cy, cz), q, new T.Vector3(1, 1, 1));
    this.add(new T.CylinderGeometry(r1, r0, h, this.low ? Math.min(8,seg) : seg, 1, open), mat, color, L);
  }
  /** wheel with tyre (torus-ish profile via lathe), rim and hub; axle along Z */
  wheel(cx, cy, cz, r, w, rimColor = [0.52, 0.53, 0.55], seg = 12, solidRim = true) {
    const T = this.THREE;
    const pts = []; seg=this.low?Math.min(10,seg):seg;
    const ri = r * 0.64;
    const sections=this.low?3:4;
    for (let k = 0; k <= sections; k++) {
      const a = -Math.PI / 2 + (k / sections) * Math.PI;
      pts.push(new T.Vector2(r - w * 0.18 + Math.cos(a) * w * 0.18, Math.sin(a) * w * 0.5));
    }
    const prof = [new T.Vector2(ri, -w * 0.45), ...pts, new T.Vector2(ri, w * 0.45)];
    const L = new T.Matrix4().compose(new T.Vector3(cx, cy, cz), new T.Quaternion().setFromEuler(new T.Euler(Math.PI / 2, 0, 0)), new T.Vector3(1, 1, 1));
    // lathe around Y then rotate Y→Z
    const tyre = new T.LatheGeometry(prof.map((p) => new T.Vector2(p.x, p.y)), seg);
    this.add(tyre, 'rubber', [1, 1, 1], L);
    const side = Math.sign(cz) || 1;
    if (solidRim) this.cyl('steel', rimColor, cx, cy, cz + side * w * 0.12, ri * 1.02, ri * 1.02, w * 0.7, 'z', 16);
    else return;
    this.cyl('dark', [0.25, 0.25, 0.26], cx, cy, cz + side * w * 0.36, ri * 0.35, ri * 0.35, 0.02, 'z', 10);
  }
  /** extruded side profile (shape in XY), width along Z, optional top taper (tumblehome) */
  profile(mat, color, pts, width, { bevel = 0.05, taperY0 = null, taperY1 = null, taper = 1, zc = 0, curve = 6 } = {}) {
    const T = this.THREE;
    const sh = new T.Shape(); pts.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
    const depth = Math.max(0.01, width - 2 * bevel);
    const g = new T.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelSize: bevel * 0.8, bevelThickness: bevel, bevelSegments: this.low ? 1 : 2, curveSegments: curve });
    g.translate(0, 0, -depth / 2 + zc);
    if (taperY0 !== null) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i); const t = Math.max(0, Math.min(1, (y - taperY0) / (taperY1 - taperY0)));
        p.setZ(i, zc + (p.getZ(i) - zc) * (1 - (1 - taper) * t));
      }
      g.computeVertexNormals();
    }
    this.add(g, mat, color);
  }
  /** tube between two local points */
  rod(mat, color, a, b, r, seg = 8) {
    const T = this.THREE;
    const A = new T.Vector3(...a), B = new T.Vector3(...b);
    const d = B.clone().sub(A); const len = d.length();
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
    const L = new T.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), q, new T.Vector3(1, 1, 1));
    this.add(new T.CylinderGeometry(r, r, len, seg, 1, true), mat, color, L);
  }
  /** fender / mudguard shell: partial open cylinder about Z, angles from +X counter-clockwise */
  shell(mat, color, cx, cy, cz, R, w, a0, a1, seg = 18) {
    const T = this.THREE;
    // CylinderGeometry theta: x = sinθ, z = cosθ; after rotating X by -90°: (sinθ, cosθ) in XY → angle = 90° - θ
    const g = new T.CylinderGeometry(R, R, w, seg, 1, true, Math.PI / 2 - a1, a1 - a0);
    const L = new T.Matrix4().compose(new T.Vector3(cx, cy, cz), new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0)), new T.Vector3(1, 1, 1));
    this.add(g, mat, color, L);
  }
  /** ellipsoid */
  blob(mat, color, cx, cy, cz, sx, sy, sz, rz = 0, ws = 14, hs = 10) {
    const T = this.THREE;
    const L = new T.Matrix4().compose(new T.Vector3(cx, cy, cz), new T.Quaternion().setFromEuler(new T.Euler(0, 0, rz)), new T.Vector3(sx, sy, sz));
    this.add(new T.SphereGeometry(1, this.low ? Math.min(8,ws) : ws, this.low ? Math.min(4,hs) : hs), mat, color, L);
  }

}

// ---------------------------------------------------------------------------
// Road dust collects along sills and tyres.
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function dusty(col, { dust = [0.42, 0.33, 0.24], top = 0.75, amt = 0.55 } = {}) {
  return (p) => {
    const d = (1 - sstep(0.12, top, p[1])) * amt;
    const c = col.map((v, i) => v * (1 - d) + dust[i] * d);


    return c;
  };
}




// Smooth cross-sections carry the shoulder, bonnet crown and wheel openings through each body.
function skin(k,material,color,rows) {
  const p=[],idx=[],stride=rows[0].length;
  rows.forEach((row,i)=>row.forEach((v,j)=>{
    p.push(...v);
    if(i&&j){const d=i*stride+j;idx.push(d-stride-1,d-1,d,d-stride-1,d,d-stride);}
  }));
  const g=new k.THREE.BufferGeometry();
  g.setAttribute('position',new k.THREE.Float32BufferAttribute(p,3));g.setIndex(idx);g.computeVertexNormals();
  k.add(g,material,color);
}

function car(k) {
  // assumed: sub-four-metre hatchbacks and compact crossovers, nose along local +X.
  const width=1.72, w=width*.5, wheel=.300, rear=.67, front=3.15;
  const color=dusty([.90,.90,.90],{amt:.18,top:.65}),black=[.78,.79,.77], silver=[.50,.53,.55];
  const top=x=>x<.32?.92+x*.4:x<2.58?1.04+.018*Math.sin(x*1.27):1.05-.082*(x-2.58)-.051*(x-2.58)**2;
  const hw=x=>w*(1-.095*Math.exp(-x*4)-.16*Math.exp(-(3.94-x)*4.5));
  const sections=[];
  const stations=new Set([0,.06,.18,.33,1.22,1.37,1.85,2.35,2.60,3.48,3.66,3.79,3.89,3.94]);
  const arcSteps=k.low?8:12;
  for(const axle of [rear,front])for(let i=0;i<=arcSteps;i++)stations.add(axle+(wheel+.062)*Math.cos(i*Math.PI/arcSteps));
  for(const x of [...stations].sort((a,b)=>a-b)){
    const arch=Math.min(Math.abs(x-rear),Math.abs(x-front)), radius=wheel+.063;
    const bottom=arch<radius?wheel+Math.sqrt(Math.max(0,radius**2-arch**2)):.30;
    const h=top(x),r=hw(x);
    const flank=Math.max(bottom+.057,h*.72);
    const side=[[x,.28,0],[x,bottom,r*.925],[x,bottom+.038,r*.970],[x,flank,r*.995],
      [x,flank+.036,r*1.008],[x,h-.10,r],[x,h-.044,r*.966],[x,h-.015,r*.85],[x,h+.012,r*.64],[x,h+.032,0]];
    const other=side.slice(0,-1).reverse().map(([xx,yy,z])=>[xx,yy,-z]);
    sections.push([...side,...other].map(([xp,yp,zp])=>{
      const corner=Math.pow(Math.abs(zp/r),3);
      return [xp+corner*(.12*Math.exp(-xp*7)-.18*Math.exp(-(3.94-xp)*7)),yp,zp];
    }));
  }
  skin(k,'paint',color,sections);
  // Stitch the ends to the same cross-sections as the sides. The treatment
  // makes the shoulder roll into the tailgate without a crack in the sheet metal.
  const widthSteps=k.low?[-1,-.68,0,.68,1]:[-1,-.90,-.70,-.44,0,.44,.70,.90,1];
  for(const [section,x,sign] of [[sections[0],0,-1],[sections.at(-1),3.94,1]]){
    const rows=section.slice(0,(section.length+1)/2).map(([edgeX,y,half])=>{
      const bulge=.058*(1-.45*Math.min(1,Math.abs(y-.56)/.36));
      return widthSteps.map(u=>[x+(edgeX-x)*Math.abs(u)**3+sign*bulge*(1-u*u),y,half*u]);
    });
    if(sign<0)rows.reverse();
    skin(k,'paint',color,rows);
  }
  const height=1.482,tail=.54,gw=w*.955;
  // Every column pairs a waist point with its cant-rail point. Glazing and
  // pillars share their edges even where the A and C pillars rake inwards.
  const columns=[
    [.10,tail,height-.046,.800],[.33,tail+.132,height,.778],
    [1.23,1.22,height+.029,.770],[1.31,1.30,height+.030,.770],
    [1.365,1.355,height+.030,.770],[2.63,1.90,height-.007,.793],
    [2.76,1.99,height-.025,.802]
  ];
  const belt=1.029, crown=.034;
  const waist=c=>gw*(.948+.052*Math.sin(Math.PI*(c[0]-.10)/2.66));
  const glassTint=p=>{
    const sky=sstep(belt,height,p[1]);
    return [.72+sky*.57,.76+sky*.58,.79+sky*.61];
  };
  function sidePoint(c,t,side){
    const [xb,xt,yt,zt]=c;
    return [xb+(xt-xb)*t,belt+(yt-belt)*t,
      side*(waist(c)*(1-t)+gw*zt*t+.012*Math.sin(Math.PI*t))];
  }
  const columnsAcross=k.low?[-1,-.72,0,.72,1]:[-1,-.92,-.66,-.34,0,.34,.66,.92,1];
  function screenPoint(c,t,u,sign){
    const v=sidePoint(c,t,1),centre=1-u*u;
    return [v[0]+sign*.046*(1-t)*centre,v[1]+crown*centre,v[2]*u];
  }
  const ends=[[columns[0],-1],[columns.at(-1),1]];
  for(const [c,sign] of ends){
    const portal=(t,u)=>screenPoint(c,t,u,sign);
    for(const [ta,tb,surface] of [[0,.045,'dark'],[.045,.95,'glass'],[.95,.97,'dark'],[.97,1,'paint']]){
      const levels=[ta,(ta+tb)/2,tb];
      skin(k,surface,surface==='paint'?color:surface==='glass'?glassTint:black,
        levels.map(t=>columnsAcross.map(u=>portal(t,u))));
    }
    // The hatch and the scuttle meet the painted shoulder under the screen.
    skin(k,'paint',color,[
      columnsAcross.map(u=>[c[0]+sign*.11,belt-.142+.039*(1-u*u),u*waist(c)*1.028]),
      columnsAcross.map(u=>portal(0,u))
    ]);
    if(sign<0){
      const a=portal(.15,-.085),b=portal(.21,.66);a[0]-=.008;b[0]-=.008;
      k.rod('dark',black,a,b,.010,6);
      const rows=[.928,.952].map(t=>[-.23,.23].map(u=>{const v=portal(t,u);v[0]-=.005;return v;}));
      skin(k,'lights',[.21,.012,.009],rows);
      if(!k.low)for(const t of [.32,.46,.60,.74]){
        skin(k,'glass',[1.31,1.26,1.19],[t,t+.0035].map(f=>[-.89,-.5,0,.5,.89].map(u=>{
          const v=portal(f,u);v[0]-=.004;return v;
        })));
      }
    }else for(const u of [-.55,.32]){
      const a=portal(.055,u-.22),b=portal(.101,u+.34);a[0]+=.007;b[0]+=.007;
      k.rod('dark',black,a,b,.009,5);
    }
  }
  const roof=columns.map(c=>columnsAcross.map(u=>screenPoint(c,1,u,1)));
  skin(k,'paint',color,roof);
  for(const s of [-1,1]) {
    for(let i=0;i<columns.length-1;i++){
      const edges=columns.slice(i,i+2);
      const solid=i===0 || i===3 || i===5, pillar=i===2;
      for(const [lo,hi,trim] of [[0,.034,true],[.034,.50,false],[.50,.966,false],[.966,1,true]]){
        const mat=solid?'paint':pillar||trim?'dark':'glass';
        skin(k,mat,mat==='paint'?color:mat==='glass'?glassTint:black,edges.map(c=>[sidePoint(c,lo,s),sidePoint(c,hi,s)]));
      }
      // The belt returns into the side stamping below the base of the glass.
      skin(k,'paint',color,edges.map(c=>[
        [c[0],top(c[0])-.10,s*hw(c[0])*.99],
        [c[0],belt-.025,s*(waist(c)+.015)],sidePoint(c,0,s)
      ]));
    }
    for(const x of [.94,2.07]) k.blob('paint',color,x,.93,s*hw(x)*1.001,.094,.022,.021,0,8,4);
    for(const x of [1.34,2.57]) {
      k.rod('dark',[.48,.48,.45],[x,.999,s*hw(x)*.987],[x-.025,.82,s*hw(x)*1.009],.006,4);
      k.rod('dark',[.48,.48,.45],[x-.025,.82,s*hw(x)*1.009],[x-.05,.40,s*hw(x)*.992],.006,4);
    }
    k.box('dark',black,1.90,.349,s*w*.979,1.66,.049,.038);
    k.rod('dark',black,[2.45,1.047,s*gw],[2.43,1.083,s*(w+.09)],.031,7);
    k.blob('paint',color,2.43,1.108,s*(w+.13),.119,.059,.081,-.06,12,7);
    k.blob('glass',[1,1,1],2.338,1.11,s*(w+.131),.019,.043,.056,0,10,5);
    for(const axle of [rear,front]) {
      const z=s*(w-.088), edge=z+s*.095;
      k.cyl('dark',[.25,.25,.25],axle,wheel+.027,z-s*.08,wheel*1.065,wheel*1.065,.06,'z',18);
      k.wheel(axle,wheel,z,wheel,.184,[.23,.25,.26]);
      k.cyl('steel',[.47,.47,.44],axle,wheel,edge,wheel*.54,wheel*.54,.012,'z',k.low?12:22);
      k.cyl('steel',silver,axle,wheel,edge+s*.010,wheel*.28,wheel*.28,.015,'z',12);
      if(!k.low)for(let j=0;j<8;j++){
        const a=j*Math.PI/4+.19;
        k.cyl('dark',black,axle+.119*Math.cos(a),wheel+.119*Math.sin(a),edge+s*.008,.017,.017,.004,'z',6);
      }
    }

    // A wraparound lens follows the bumper into the front wing. Reflectors sit inside a graphite bezel.
    function lamp(a,b,inner,outer,thick,mat,col,offset,back=false){
      const xs=back?0:3.94,r=hw(xs),sign=back?-1:1;
      const rows=[];
      for(let j=0;j<7;j++){
        const f=j/6,t=a+(b-a)*f,yy=inner+(outer-inner)*f;
        const xx=xs+sign*(.055*(1-t*t)-(back?.12:.18)*Math.abs(t)**3+offset);
        const half=thick*(1-.62*f*f);
        rows.push([[xx,yy-half,s*r*t],[xx,yy+half,s*r*t]]);
      }
      if(s===sign)rows.reverse();
      skin(k,mat,col,rows);
    }
    lamp(.37,.985,.680,.734,.060,'dark',black,.014);
    lamp(.405,.967,.686,.739,.043,'lights',[.40,.45,.44],.019);
    lamp(.43,.94,.707,.747,.010,'lights',[.82,.85,.73],.022);
    lamp(.86,.95,.715,.729,.015,'lights',[.64,.237,.045],.026);
    lamp(.43,.998,.754,.840,.058,'dark',black,.018,true);
    lamp(.45,.993,.759,.843,.045,'lights',[.25,.012,.009],.023,true);
    lamp(.53,.983,.774,.848,.012,'lights',[.56,.028,.016],.027,true);
    lamp(.475,.69,.742,.775,.010,'lights',[.46,.41,.34],.028,true);
    const wrap=[[.095,.837,hw(0)*.99,.032],[.15,.835,hw(.15)*1.004,.046],
      [.24,.831,hw(.24)*1.008,.036],[.36,.841,hw(.36)*1.002,.012]];
    skin(k,'lights',[.29,.015,.010],wrap.map(([x,y,z,h])=>[[x,y-h,s*z],[x,y+h,s*z]]));
  }
  function intake(y,half,h,taper,offset,mat,col) {
    const r=hw(3.94);
    const edge=(u,v)=>{
      const z=u*half*(1-(1-v)*taper),t=z/r;
      const yy=y+(v-.5)*h*(1-.38*Math.abs(u)**4);
      const bulge=.058*(1-.45*Math.min(1,Math.abs(yy-.56)/.36));
      return [3.94-.18*Math.abs(t)**3+bulge*(1-t*t)+offset,yy,z];
    };
    skin(k,mat,col,widthSteps.map(u=>[edge(u,0),edge(u,1)]));
  }
  intake(.680,.348,.106,.16,.011,'dark',black);
  intake(.724,.337,.012,.02,.016,'steel',[.37,.38,.37]);
  intake(.431,.544,.143,.12,.011,'dark',black);
  for(const y of [.397,.438,.479])intake(y,.496,.010,.01,.017,'steel',[.17,.18,.17]);
  // A tucked lower valance, pressed hatch shutline and release above the plate.
  const fascia=(t,y)=>[-.058*(1-t*t)+.12*Math.abs(t)**3-.009,y,t*hw(0)];
  const span=[-.985,-.86,-.62,-.30,0,.30,.62,.86,.985];
  skin(k,'dark',black,span.map(t=>[fascia(t,.31),fascia(t,.364+.041*(1-t*t))]));
  skin(k,'dark',[.56,.55,.53],span.map(t=>[fascia(t,.486+.12*t*t),fascia(t,.494+.12*t*t)]));
  for(const side of [-1,1]){
    skin(k,'dark',black,[.68,.88,.94].map(t=>[fascia(t*side,.388),fascia(t*side,.418)]));
    skin(k,'lights',[.31,.013,.008],[.68,.86,.92].map(t=>{
      const lo=fascia(t*side,.393),hi=fascia(t*side,.413);lo[0]-=.003;hi[0]-=.003;return [lo,hi];
    }));
  }
  k.box('dark',black,-.063,.752,0,.018,.022,.204);


  for(const [x,y] of [[4.024,.539],[-.066,.651]]){
    k.box('dark',black,x,y,0,.015,.126,.482);
  }
  k.box('dark',[.41,.42,.41],1.88,.245,0,3.36,.115,width-.29);
  // The cabin behind the solar-control glass gives it depth at street level.
  k.box('dark',[.29,.30,.30],1.45,1.03,0,2.38,.075,1.37);
  k.box('dark',black,2.39,1.077,0,.45,.094,1.40,0,0,-.05);
  for(const x of [.88,1.69])for(const side of [-1,1]){
    const z=side*.36;
    if(k.low)k.box('dark',[.60,.63,.62],x,1.19,z,.13,.21,.22,0,0,-.1);
    else{
      k.blob('dark',[.60,.63,.62],x,1.092,z,.108,.151,.189,-.14,8,5);
      k.blob('dark',[.66,.69,.68],x-.035,1.25,z,.068,.081,.105,-.10,8,5);
    }
  }
}

// Fixed finishes share one batch; roughness and metalness are constant on each
// stamped panel, lens or tyre. Paint has its own instanced clear-coated material.
function finishMaterial(THREE) {
  const material=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide});
  material.onBeforeCompile=sh=>{
    sh.vertexShader='attribute vec2 finish; varying vec2 vFinish;\n'+sh.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vFinish=finish;');
    sh.fragmentShader='varying vec2 vFinish;\n'+sh.fragmentShader
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=vFinish.x;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=vFinish.y;');
  };
  return material;
}

function fixedParts(kit) {
  const merged=new GeoBuilder(), finishes=[];
  const surfaces={
    paintSolid:[.30,.31,[1,1,1]],
    rubber:[.91,.00,[.024,.025,.024]], steel:[.36,.64,[1,1,1]],
    dark:[.57,.06,[.036,.036,.034]], lights:[.20,.17,[1,1,1]], chrome:[.25,.79,[1,1,1]]
  };
  for(const [name,[roughness,metalness,tint]] of Object.entries(surfaces)){
    const part=kit.gb[name], first=merged.count;
    // Avoid large spreads for the merged motorcycle geometry on mobile browsers.
    for(let i=0;i<part.count;i++){
      const j=i*3, uv=i*2;
      merged.p.push(part.p[j],part.p[j+1],part.p[j+2]);
      merged.n.push(part.n[j],part.n[j+1],part.n[j+2]);
      merged.uv.push(part.uv[uv],part.uv[uv+1]);
      merged.c.push(tint[0]*part.c[j],tint[1]*part.c[j+1],tint[2]*part.c[j+2]);
      finishes.push(roughness,metalness);
    }
    for(const index of part.i)merged.i.push(first+index);
  }
  const geo=merged.build(kit.THREE,{color:true});
  geo.setAttribute('finish',new kit.THREE.Float32BufferAttribute(finishes,2));
  return geo;
}


const white=[1,1,1],chrome=[.58,.60,.61];
function bike(k,scooter) {
  // assumed generic two-wheeler dimensions, independent of any manufacturer's artwork
  const R=scooter?.235:.284,axle=scooter?1.21:1.29;
  for(const x of [0,axle]) {
    k.wheel(x,R,0,R,.104,chrome,12,false);
    k.cyl('chrome',chrome,x,R,0,R*.69,R*.69,.055,'z',12,true);
    k.cyl('steel',chrome,x,R,0,.06,.06,.104,'z',8);
    for(let i=0;i<6;i++) {
      const a=i*Math.PI/3;
      k.rod('steel',chrome,[x,R,.025],[x+.67*R*Math.cos(a),R+.67*R*Math.sin(a),.025],scooter?.016:.009,3);
    }
    k.shell('paint',white,x,R,0,R+.052,.145,.16*Math.PI,.89*Math.PI,9);
  }
  const shape=(key,color,profile,width,bevel=0)=>k.profile(key,color,profile,width,{bevel});
  if(scooter) {
    shape('paint',white,[[-.19,.41],[-.21,.57],[-.12,.73],[.28,.77],[.51,.66],[.55,.42],[.77,.41],[.98,.90],[1.12,.94],[1.18,.79],[.95,.34],[.82,.28],[.37,.28],[.26,.44]],.37,.025);
    k.box('dark',white,.69,.385,0,.40,.044,.35);
    shape('paint',white,[[.93,.91],[1.08,1.01],[1.17,.99],[1.22,.89],[1.04,.86]],.26,.018);
    k.box('lights',[.85,.86,.73],1.18,.94,0,.043,.079,.17,0,0,.16);
  } else {
    const frame=[[0,R],[.67,.38],[1.08,.97],[.42,.77],[-.10,.76],[0,R]];
    for(let j=1;j<frame.length;j++)k.rod('dark',white,[...frame[j-1],0],[...frame[j],0],.028,5);
    shape('paint',white,[[.51,.73],[.58,.89],[.73,.96],[.92,.96],[1.04,.85],[.98,.76],[.72,.71]],.29,.025);
    shape('paint',white,[[.15,.61],[.29,.74],[.63,.73],[.56,.57],[.33,.53]],.27,.014);
    k.cyl('steel',[.31,.32,.32],.56,.405,0,.138,.138,.235,'z',9);
    for(let i=0;i<4;i++)k.box('dark',[2,2,2],.70+i*.013,.45+.038*i,0,.141,.017,.18,0,0,-.28);
    k.cyl('chrome',chrome,1.12,.94,0,.081,.078,.105,'x',10);
    k.cyl('lights',[.78,.81,.73],1.18,.94,0,.068,.068,.009,'x',10);
    for(const s of [-1,1])k.rod('steel',chrome,[.03,R,s*.09],[.16,.71,s*.09],.025,6);
  }
  shape('dark',white,[[-.13,.73],[-.11,.797],[.07,.848],[.39,.84],[.53,.78],[.52,.73]],scooter?.365:.28,.017);
  k.rod('chrome',chrome,[-.15,.81,-.13],[-.15,.81,.13],.015,5);
  k.rod('chrome',chrome,[.63,.31,.14],[-.20,.41,.14],.04,7);
  k.box('lights',[.53,.025,.014],-.199,.66,0,.028,.068,.13);
  k.box('lights',[.78,.76,.66],-.20,.555,0,.015,.09,.16,0,0,.19);
  k.rod('dark',white,[.47,.38,-.10],[.36,.018,-.32],.013,5);
  k.rod('chrome',chrome,[1.035,1.03,-.31],[1.035,1.03,.31],.016,6);
  for(const s of [-1,1]){
    k.rod('steel',chrome,[axle,R,s*.068],[1.045,.976,s*.068],.020,6);
    k.rod('dark',white,[1.034,1.033,s*.28],[.98,1.046,s*.38],.022,6);
    k.rod('chrome',chrome,[1.035,1.05,s*.22],[.99,1.22,s*.29],.009,4);
    k.blob('dark',white,1,1.24,s*.30,.029,.041,.061,0,6,4);
    k.box('lights',[.72,.26,.034],1.12,.88,s*.157,.054,.035,.04);
  }
}

function autoRickshaw(k) {
  // assumed compact three-wheeler: open passenger doorway, single steered front wheel, fabric canopy
  const yellow=[.53,.237,.017], dark=[.027,.028,.024], rubber=[.82,.81,.75];
  k.wheel(1.00,.23,0,.23,.145,chrome,12);
  for(const s of [-1,1])k.wheel(-.72,.23,.54*s,.23,.135,chrome,12);
  k.box('dark',white,-.12,.31,0,2.03,.12,1.18);
  const rear=[[-1.19,.40],[-1.23,.89],[-1.10,1.04],[-.85,1.03],[-.72,.82],[-.24,.72],[-.21,.44],[-.52,.40]];
  k.profile('paintSolid',yellow,rear,1.23,{bevel:.046});
  k.box('dark',rubber,-.66,.688,0,.47,.125,1.07);
  k.box('dark',rubber,-.94,.891,0,.099,.37,1.05,0,0,-.12);
  k.box('dark',rubber,.31,.62,0,.34,.10,.46);
  k.box('dark',rubber,.15,.752,0,.073,.27,.46,0,0,-.12);
  const cowl=[[.43,.97,.38],[.54,1.12,.48],[.71,1.163,.53],[.88,1.12,.52],[1.025,.962,.47]];
  const widths=[-1,-.84,-.53,0,.53,.84,1];
  skin(k,'paintSolid',yellow,cowl.map(([h,nose,w])=>widths.map(u=>
    [nose-.30*Math.abs(u)**2,h+.015*(1-u*u),w*u])));
  for(const s of [-1,1]){
    skin(k,'paintSolid',yellow,cowl.map(([h,nose,w])=>
      [[nose-.30,h,w*s],[.63,h,w*s*.98],[.54,h,.78*w*s]]));
    skin(k,'paintSolid',dark,[[-1.12,1.52,.53],[-.96,1.61,.58],[-.62,1.64,.61]]
      .map(([x,h,w])=>[[x,h,s*w],[x,.99+(x+1.12)*.48,s*w]]));
  }
  k.shell('paintSolid',yellow,1,.23,0,.283,.21,.15*Math.PI,1.01*Math.PI,12);
  for(const s of [-1,1]) {
    const z=.56*s;
    k.rod('chrome',chrome,[-1.10,.98,z],[-1.06,1.62,z*.94],.021,6);
    k.rod('dark',white,[.94,.98,z*.76],[.70,1.59,z*.92],.025,6);
    k.rod('chrome',chrome,[-.37,.50,z],[-.35,1.60,z],.016,6);
    k.rod('steel',chrome,[-.25,.41,z*1.12],[.48,.41,z*1.10],.02,6);
    k.cyl('lights',[.88,.88,.75],1.167,.761,z*.57,.076,.076,.026,'x',10);
    k.box('lights',[.6,.036,.017],-1.23,.65,z*.91,.035,.115,.061);
    k.rod('dark',white,[.88,1.18,z*.84],[.85,1.29,z*1.30],.010,5);
    k.blob('dark',white,.85,1.32,z*1.3,.027,.061,.041,0,6,4);
  }
  const hoops=[[-1.18,1.52,.51],[-1.04,1.665,.602],[-.78,1.72,.63],[-.13,1.74,.64],[.49,1.68,.60],[.74,1.57,.52]];
  skin(k,'paintSolid',dark,hoops.map(([x,h,w])=>[-1,-.85,-.48,0,.48,.85,1].map(u=>[x,h-.12*Math.abs(u)**2,w*u])));
  skin(k,'paintSolid',dark,[[-1.13,1.01,.553],[-1.18,1.27,.55],hoops[0]].map(([x,h,w])=>[[x,h,-w],[x-.025,h+.02,0],[x,h,w]]));
  skin(k,'glass',white,[[.94,1.033,.43],[.71,1.555,.50]].map(([x,h,w])=>[[x,h,-w],[x+.045,h,0],[x,h,w]]));
  k.rod('dark',white,[.97,1.066,-.16],[.88,1.27,.19],.011,5);
  k.box('lights',[.84,.58,.11],1.164,.57,0,.019,.105,.28);
}

function streetPoint(road,x,offset,reverse=false) {
  const line=road.centerline;
  let j=1;
  while(j<line.length-1&&line[j][0]<x) j++;
  const [a,b]=[line[j-1],line[j]],slope=(b[1]-a[1])/(b[0]-a[0]),angle=Math.atan(slope);
  return {x:x-offset*Math.sin(angle),y:a[1]+(x-a[0])*slope+offset*Math.cos(angle),
    yaw:angle+(reverse?Math.PI:0)};
}

function batchModel(ctx,parent,kit,places,name,center) {
  const {THREE}=ctx;
  const fixed=finishMaterial(THREE),paint=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.30,roughness:.32,side:THREE.DoubleSide});
  const glass=new THREE.MeshPhysicalMaterial({color:0x45545a,roughness:.17,metalness:.13,transparent:true,
    opacity:.83,side:THREE.DoubleSide,forceSinglePass:true,depthWrite:false});
  for(const [mat,gloss] of [[fixed,.28],[paint,.50],[glass,.73]]) softenSky(mat,.38,gloss);
  const parts=[
    [fixedParts(kit),fixed,'trim and tyres'],[kit.gb.paint.build(THREE,{color:true}),paint,'bodywork'],
    [kit.gb.glass.build(THREE),glass,'glazing']
  ];
  for(const [g,mat,label] of parts){
    if(!g.index.count) {g.dispose();mat.dispose();continue;}
    const mesh=new THREE.InstancedMesh(g,mat,places.length),o=new THREE.Object3D();
    for(const [i,p] of places.entries()){
      o.position.set(p.x,.012,-p.y);o.rotation.set(p.roll||0,p.yaw,0,'YXZ');o.translateX(-center);
      o.updateMatrix();mesh.setMatrixAt(i,o.matrix);
      if(mat===paint)mesh.setColorAt(i,new THREE.Color(p.color||0x56616a));
    }
    mesh.name=name+' '+label;mesh.castShadow=mat!==glass;mesh.receiveShadow=true;
    mesh.computeBoundingSphere();parent.add(mesh);
  }
}

export function buildVehicles(ctx,parent) {
  const {THREE,site}=ctx,road=site.ROAD;
  const parking=forecourtParking(site);
  const axis=site.b2p(1,0,0), heading=Math.atan2(axis[1],axis[0]);
  function parked({u,v,angle}){
    const [x,y]=site.b2p(u,v,0);
    return {x,y,yaw:heading+angle};
  }
  const colors=[0x63332d,0x333a3b,0x415263,0xaaa79a,0x364b48,0x613c44];
  // From photos 3 and 4: a few two-wheelers stand on the dusty shoulder, outside the gate.
  const bikes=[...parking.bikes.map(parked),streetPoint(road,-29.2,-3.73),
    streetPoint(road,-13.7,-3.65),streetPoint(road,-10.2,-3.88,true)].map((p,i)=>
    ({...p,yaw:p.yaw+.085*Math.sin(i*2.9),color:colors[i%colors.length],roll:-.085-.03*(i%2)}));
  const contacts=[];
  for(const scooter of [false,true]){
    const sites=bikes.filter((_,i)=>(i%3!==0)===scooter);
    const k=new Kit(THREE,true);bike(k,scooter);
    batchModel(ctx,parent,k,sites,scooter?'Step-through scooters':'Commuter motorcycles',.60);
    sites.forEach(p=>contacts.push([p,1.93,.61]));
  }
  const cars=[{...parked(parking.cars[0]),color:0xc7c7c0},
    {...streetPoint(road,-46,1.65,true),color:0x8d9697},{...streetPoint(road,26.4,-1.56),color:0x5d6f7a}]; // assumed traffic away from gate and photo cameras
  const compact=new Kit(THREE,true);car(compact);
  batchModel(ctx,parent,compact,cars,'Compact hatchbacks',1.97);
  cars.forEach(p=>contacts.push([p,4.06,1.83]));
  const autos=[streetPoint(road,-21.9,-1.82),streetPoint(road,16.7,2.21,true),streetPoint(road,44.1,-1.64)];
  const auto=new Kit(THREE,true);autoRickshaw(auto);batchModel(ctx,parent,auto,autos,'Passenger auto-rickshaws',0);
  autos.forEach(p=>contacts.push([p,2.62,1.38]));
  const canvas=makeCanvas(64,64),g=canvas.getContext('2d');
  g.translate(32,32);g.scale(32,32);
  const gradient=g.createRadialGradient(0,0,.12,0,0,1);
  gradient.addColorStop(0,'rgba(37,31,27,.60)');gradient.addColorStop(.55,'rgba(37,31,27,.39)');gradient.addColorStop(1,'rgba(37,31,27,0)');
  g.fillStyle=gradient;g.fillRect(-1,-1,2,2);
  const tex=canvasTexture(THREE,canvas);tex.colorSpace=THREE.SRGBColorSpace;
  const geo=new THREE.PlaneGeometry(1,1);geo.rotateX(-Math.PI/2);
  const stamps=new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}),contacts.length);
  const o=new THREE.Object3D();
  contacts.forEach(([p,length,width],i)=>{
    o.position.set(p.x,.014,-p.y);o.rotation.y=p.yaw;o.scale.set(length*1.18,1,width*1.28);
    o.updateMatrix();stamps.setMatrixAt(i,o.matrix);
  });
  stamps.name='Vehicle contact shadows';stamps.renderOrder=-1;parent.add(stamps);
}
