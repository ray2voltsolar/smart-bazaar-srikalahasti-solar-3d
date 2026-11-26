import { makeSideBatch } from './sides-geometry.js';
import { sideMaterials } from './sides-surfaces.js';
import { buildServiceSteel } from './sides-steel.js';

// From photos 1 and 4. The smaller centre cabinet in the rear cluster presents its coil end.
const EAST={
  windows:[-10.07,-3.86,5.15,14.17],
  units:[[-11.48,.78],[-10.34,.76],[-8.39,1],[-1.68,1],[3.19,1],[7.04,1],[12.33,1]],
  lights:[[-10.37,10.13],[-1.26,6.80],[7.54,6.97],[-11.74,3.09],[-1.53,3.13],[5.85,3.15],[15.29,3.17]],
  risers:[[-9.89,3.02],[-3.21,6.53],[3.77,2.94],[5.54,6.55],[12.59,3.02]],
};
// From photo 3. The empty run from the projecting sign to the first condenser is conspicuous.
const WEST={
  windows:[4.91,-4.42,-10.38],
  units:[[7.46,1],[5.77,1],[3.9,1],[-1.46,1],[-7.44,1],[-10.68,.73]],
  lights:[[9.18,10.12],[7.03,10],[6.14,9.93],[.48,9.86],[-8.87,9.81],[.79,6.29]],
  risers:[[9.18,9.81],[6.14,9.64]],
};
const dark='#434442', iron='#5c5550', aluminium='#cccec5', pvc='#c4c2b5';

function ledge(el,site,side) {
  const {hall,ledge:l,pylons}=site.BUILDING;
  const a=hall.v0, b=pylons.find(p=>p.side===(side===1?'E':'W')).v0;
  const x=(a+b)*side/2, length=b-a, z=l.z, d=l.projection;
  // From photos 1 and 3: exposed beam ends below a thin pale cap and dark oxidised outer lip.
  el.box('concrete',[x,z-l.thickness/2,d/2],[length,l.thickness,d],'#a4a198');
  el.box('hardware',[x,z-.098,d-.009],[length,.104,.041],'#463a33');
  el.face('flashing',[x,z-.093,d+.015],length,.097);
  el.box('concrete',[x,z-.018,d+.014],[length,.041,.032],'#a19d8d');
  // From photo 1: sheltered soffit and formwork joints are much darker than the exposed cap.
  el.face('concrete',[x,z-l.thickness-.003,d/2],length,d,'#6b6860',[Math.PI/2,0,0]);
  el.box('hardware',[x,z-l.thickness-.019,.19],[length,.038,.032],iron);
  const bays=Math.round(length/l.bracketSpacing);
  for(let i=0;i<=bays;i++){
    const s=(a+.10+(length-.20)*i/bays)*side;
    const beamTone=['#898475','#8c887a','#817d70','#908a7a'][i%4];
    el.box('concrete',[s,z-l.thickness-l.bracket[1]/2,d*.485],[l.bracket[0],l.bracket[1],d*.97],beamTone);
    el.box('hardware',[s+.087*side,z-l.thickness-.009,d*.54],[.021,.012,d*.90],'#51483e');
    el.box('hardware',[s,z-l.thickness-.041,d+.015],[.075,.085,.024],iron);
    el.box('hardware',[s,z-l.thickness-.016,d*.52],[.033,.03,d*.92],'#655e55');
  }
  el.face('stain',[x,z-.7,.018],length,1.4);
  return [a,b];
}

function windowBay(el,x,window,index) {
  const {w,h,sill}=window, y=sill+h/2-.13; // from photos 3 and 4, the sill sits just above the cabinets
  // Assumed frame sections. The glass sits behind the meeting stiles and the proud plaster return.
  const trim=.049, reveal=.096;
  el.box('concrete',[x,y,.024],[w+.19,h+.18,.053],'#a09c91');
  el.box('paint',[x,y,.055],[w+.046,h+.055,.038],'#383c3a');
  el.box('paint',[x,y,.072],[w,h,.014],'#414744');
  for(const s of [-1,1]){
    el.box('hardware',[x+s*(w/2-trim/2),y,.101],[trim,h,.043],aluminium);
    el.box('hardware',[x,y+s*(h/2-trim/2),.102],[w-.075,trim,.044],aluminium);
    const paneW=(w-3*trim)/2;
    el.face('glass',[x+s*(paneW/2+trim/2),y,reveal+s*.005],paneW,h-2*trim,
      (index+(s+1)/2)%3===0?'#212c36':'#18212b');
  }
  el.box('hardware',[x-.015,y,.113],[.037,h-.061,.033],'#d1d3ca');
  el.box('paint',[x+.018,y,.101],[.014,h-.074,.019],'#676d69');
  el.box('concrete',[x,y-h/2-.037,.083],[w+.16,.052,.18],'#ada99e');
  el.box('hardware',[x-.04,y-.08,.125],[.017,.091,.018],'#636966');
}

function cabinetShell(T){
  // Assumed folded steel casing with a rolled perimeter rather than sharp box corners.
  const shape=new T.Shape(), r=.034;
  shape.moveTo(-.5+r,-.5); shape.lineTo(.5-r,-.5); shape.quadraticCurveTo(.5,-.5,.5,-.5+r);
  shape.lineTo(.5,.5-r); shape.quadraticCurveTo(.5,.5,.5-r,.5);
  shape.lineTo(-.5+r,.5);shape.quadraticCurveTo(-.5,.5,-.5,.5-r);
  shape.lineTo(-.5,-.5+r);shape.quadraticCurveTo(-.5,-.5,-.5+r,-.5);
  const g=new T.ExtrudeGeometry(shape,{depth:.96,bevelEnabled:true,bevelThickness:.02,bevelSize:.009,bevelSegments:1,curveSegments:2});
  return g.translate(0,0,-.48);
}

function makeCabinet(T,geometry) {
  return function cabinet(el,x,floor,d,scale=1,twin=false,endOn=false){
    // Assumed manufacturer's dimensions and service feet; no branded artwork.
    const w=(twin?.94:.87)*scale,h=(twin?1.30:.62)*scale,depth=(twin?.37:.34)*scale;
    const y=floor+.083+h/2;
    const yaw=endOn?Math.PI/2:0;
    const point=(a,b,c)=>[x+a*Math.cos(yaw)+c*Math.sin(yaw),y+b,d-a*Math.sin(yaw)+c*Math.cos(yaw)];
    const shell=new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(w,h,depth)).setPosition(x,y,d);
    el.geometry('panel',geometry,shell,'#d6d6cc');
    el.face(twin?'twin':'fan',point(0,0,depth*.51),w*.983,h*.97,'#e2e1d7',[0,yaw,0]);
    for(const s of [-1,1]) {
      el.face('coil',point(s*w*.517,0,0),depth*.86,h*.82,'#d4d5c9',[0,yaw+s*Math.PI/2,0]);
      el.box('hardware',point(s*w*.31,-h/2-.047,0),[.067,.075,depth+.073],'#737774',[0,yaw,0]);
      el.box('paint',point(s*w*.31,-h/2-.073,depth*.28),[.088,.018,.09],'#413f3a',[0,yaw,0]);
    }
    for(const fraction of [-.27,.27]){
      el.box('panel',point(0,h*.504,depth*fraction),[w*.83,.008,.011],'#c2c5b9',[0,yaw,0]);
    }
    el.face('coil',point(0,0,-depth*.501),w*.87,h*.8,'#dde1d8',[0,yaw+Math.PI,0]);
    el.box('panel',point(w*.36,0,-depth*.49),[w*.19,h*.88,.038],'#c5c8bd',[0,yaw,0]);
  };
}

function services(el,building,side,data,ends,cabinet) {
  const z=building.ledge.z, high=building.wallTopZ;
  const [a,b]=ends;
  const start=side===1?a+3.0:a+1.9, end=b-(side===1?4.7:.33); // from photos 3 and 4
  const pipeY=z+.57;
  el.rod('paint',[side*start,pipeY,.11],[side*end,pipeY,.11],.028,pvc);
  for(let v=start+.39;v<end;v+=2.1) { // assumed pipe saddle spacing
    el.box('hardware',[side*v,pipeY,.118],[.027,.074,.067],'#878980');
  }
  data.units.forEach(([v,scale],index)=>{
    const x=side*v, endOn=side===1&&index===1;
    const seat=endOn?.72:.94; // from photo 1: fan faces sit near the outside of the slab
    cabinet(el,x,z,seat,scale,false,endOn);
    const light=side===1&&index<2;
    const drift=light?-(3.9-index*.5)*side:.15*Math.sin(index*3.8); // from photo 4, pale sleeves sweep rearward
    for(let j=0;j<2;j++) {
      const s=x+.28*side+j*.069;
      // From photos 1 and 4: separate soft insulation sleeves, entering alongside the gutter.
      el.curve('paint',[[s,z+.21,seat-.11],[s+.08,z+.24,.44],[s+.08,z+.30,.13],[s+.11,z+.62,.09],
        [s+drift*.57+.055*j,z+1.10,.074],[s+drift+.045*j,high-.41,.061],
        [s+drift,high-.16,.089]],j?.017:.026,light?'#9e9d8e':j?'#494a46':'#353734');
    }
    el.curve('paint',[[x+.32*side,z+.18,seat-.10],[x+.43*side,z+.20,.20],[x+.48*side,pipeY-.08,.11],[x+.55*side,pipeY,.11]],
      .018,pvc);
  });
  // Bare cable and empty penetrations near the ends of the grey plaster (photos 1, 3 and 4).
  for(const v of (side===1?[-13.2,.75,7.8]:[11.7,9.4,-14.2])) {
    el.box('concrete',[side*v,high-.46,.025],[.13,.15,.05],'#625f54');
    el.box('paint',[side*v,high-.46,.054],[.091,.11,.016],'#43423c');
  }
  if(side<0){
    // From photo 3: the paired drops emerge below the ledge ahead of the front cluster.
    for(const v of [11.1,11.32,building.westWall.downpipes[1]]) {
      const x=side*v;
      el.rod('paint',[x,.18,.12],[x,z,.12],.049,'#bdbeb5');
      // The exposed run is pale below the slab. The old upper sleeves blend into the plaster.
      el.rod('paint',[x,z,.09],[x,high-.49,.09],.032,'#928e80');
      el.curve('paint',[[x,high-.54,.09],[x,high-.43,.10],[x,high-.29,.28],[x,high-.13,.56]],.032,'#928e80');
      el.curve('paint',[[x,.24,.12],[x,.16,.12],[x,.10,.21],[x,.10,.32]],.051,pvc);
      for(let y=.46;y<z;y+=1.82) el.rod('hardware',[x,y,.12],[x,y+.053,.12],.059,'#959990');
    }
    el.curve('paint',[[-15.9,12.85,.06],[-11.0,12.0,.065],[-7.8,11.71,.068],[-6.1,11.7,.07]],.014,'#817d71');
  }
}

function flood(el,x,y,variant){
  const tilt=.52, twist=(variant%3-1)*.17; // from photos 1 and 4, housings tip down and slightly sideways
  el.face('patch',[x,y,.027],.62,.63,'#dedbda',[0,0,.37*(variant%5)]);
  el.box('hardware',[x,y,.061],[.13,.17,.083],'#777973');
  for(const s of [-1,1]) el.bar('hardware',[x+s*.115,y+.025,.07],[x+s*.115,y-.019,.267],.024,'#6a6e68');
  el.box('hardware',[x,y-.039,.25],[.239,.242,.092],'#424b49',[tilt,twist,0]);
  el.face('paint',[x+.049*Math.sin(twist),y-.066,.295],.191,.196,'#465052',[tilt,twist,0]);
  for(let i=0;i<4;i++)
    el.box('hardware',[x,y+.014+i*.029,.207-i*.015],[.197,.014,.037],'#5b615b',[tilt,twist,0]);
}

function lowerWall(el,building,side,data,ends) {
  data.lights.forEach(([v,z],i)=>flood(el,side*v,z,i));
  data.risers.forEach(([v,z],i)=>{
    const x=side*v;
    el.rod('hardware',[x,.06,.054],[x,z,.054],.025,dark);
    el.face('patch',[x,z+.035,.019],.36,.32,'#dddaca',[0,0,i*.52]);
    for(let y=1.18;y<z;y+=1.71) el.box('hardware',[x,y,.066],[.084,.026,.044],'#828077');
  });
  if(side<0) return;
  const [a,b]=ends;
  // From photo 4: an insulated feeder in unequal suspended spans just above ground level.
  const cable=[[a+.10,1.48],[-12.8,1.43],[-7,1.46],[-1.6,1.38],[4.9,1.55],[7.4,1.60],[10.5,.86],[13.3,.58],[15.2,.37],[b-.10,1.30]];
  el.curve('paint',cable.map(([x,y])=>[x,y,.12]),.048,'#27292a',48);
  const {hoarding:h}=building.eastWall;
  const right=b-.06, width=3.78, height=2.44; // from photo 4, using the adjacent window as a scale
  const x=right-width/2, y=h.z0+height/2+.13; // from photo 4
  el.box('hardware',[x,y,.084],[width+.09,height+.09,.115],'#6c625a');
  el.face('hoarding',[x,y,.149],width,height);
  for(const s of [-1,1]) {
    el.box('hardware',[x+s*width/2,y,.158],[.027,height+.03,.036],'#95857a');
    el.box('hardware',[x,y+s*height/2,.158],[width,.032,.034],'#998c80');
  }
  el.face('placard',[b-.72,1.46,.046],.49,.49);
  el.box('hardware',[b-.72,1.46,.022],[.51,.51,.034],'#778276');
}

export async function buildSideDetails(ctx,frame){
  const building=ctx.site.BUILDING, batch=makeSideBatch(ctx,sideMaterials(ctx));
  const shell=cabinetShell(ctx.THREE), cabinet=makeCabinet(ctx.THREE,shell);
  for(const side of [1,-1]){
    const wall=side===1?building.eastWall:building.westWall, data=side===1?EAST:WEST;
    const el=batch.elevation(side===1?building.hall.u1:building.hall.u0,0,side*Math.PI/2);
    const ends=ledge(el,ctx.site,side);
    data.windows.forEach((v,i)=>windowBay(el,side*v,wall.windows[i],i));
    services(el,building,side,data,ends,cabinet);
    lowerWall(el,building,side,data,ends);
  }
  buildServiceSteel(ctx,batch,cabinet,flood); shell.dispose();
  const result=batch.finish();frame.add(result.group);
  return result;
}
