const steel='#4d4c48', edge='#60615a', rail='#555650';

// An annular wedge with an open riser lets light through the stair, as in photo 3.
function stairTread(T,r,angle,low) {
  const s=new T.Shape(), inner=.107, outer=r-.027;
  s.moveTo(inner,0);s.lineTo(outer,0);
  s.absarc(0,0,outer,0,-angle,true);
  s.lineTo(inner*Math.cos(angle),-inner*Math.sin(angle));
  s.absarc(0,0,inner,-angle,0,false);s.closePath();
  const g=new T.ExtrudeGeometry(s,{depth:.031,bevelEnabled:false,curveSegments:low?2:4});
  return g.rotateX(-Math.PI/2);
}

function spiral(ctx,batch) {
  const T=ctx.THREE, {spiralStair:s,tower,floorLevels}=ctx.site.BUILDING;
  const el=batch.elevation(s.u,-s.v,0,'West spiral stair');
  const low=ctx.quality==='low', wall=tower.u0-s.u, radius=s.radius-.04;
  const point=(r,a,y)=>[r*Math.cos(a),y,r*Math.sin(a)];
  const post='#303133', hand='#343436', step='#3c3b3c';
  const tau=Math.PI*2, opening=.80, guard=.90; // assumed landing sweep and handrail height
  const ring=new T.TorusGeometry(1,.085,low?4:6,low?10:16);
  const up=new T.Vector3(0,1,0);
  // Photo 3: black pierced stair, upright spindles and small open loops against the red crown.
  el.rod('hardware',[0,s.z0-.15,0],[0,s.z1+guard,0],.073,post);
  el.box('hardware',[0,s.z0-.10,0],[.29,.10,.29],post);

  // Three and a half clockwise turns. The wider landing sectors consume part of each
  // revolution, so the last riser actually meets each floor and the rail opens there.
  const start=tau*3/8;
  const stops=[
    {y:floorLevels[1],centre:start-tau*.25,count:4},
    {y:floorLevels[2],centre:-325*tau/360,count:20}, // assumed approach over the tower condenser
    {y:s.z1,centre:start-tau*3.50+opening/2,count:32},
  ];
  let a=start, y=s.z0;
  for(const stop of stops) {
    const entry=stop.centre+opening/2, exit=stop.centre-opening/2;
    const da=(a-entry)/stop.count, dy=(stop.y-y)/stop.count;
    const tread=stairTread(T,s.radius,da*.99,low);
    const railPath=[];
    for(let i=0;i<stop.count;i++) {
      const angle=a-da*i, level=y+dy*i;
      const matrix=new T.Matrix4().makeRotationY(-(angle-da)).setPosition(0,level-.031,0);
      el.geometry('tread',tread,matrix,step);
      el.bar('hardware',point(.11,angle,level-.044),point(radius,angle,level-.044),.034,post,.052);
      el.rod('hardware',[0,level-.058,0],[0,level+.025,0],.116,post);
      const foot=point(radius,angle,level);
      el.bar('hardware',foot,point(radius,angle,level+guard),.018,post);
      railPath.push(point(radius,angle,level+guard));

      // Assumed welded oval centred on every spindle, in the tangent plane of the guard.
      const ornament=new T.Matrix4().makeRotationAxis(up,Math.PI/2-angle)
        .scale(new T.Vector3(.075,.111,.075)).setPosition(foot[0],level+.51,foot[2]);
      el.geometry('hardware',ring,ornament,hand);
    }
    railPath.push(point(radius,entry,stop.y+guard));
    el.curve('hardware',railPath,.025,hand,stop.count*(low?2:4));
    tread.dispose();

    // One continuous chequer plate from the column sleeve to the west face of the tower.
    const shoulder=[entry,exit].map(t=>point(radius,t,stop.y));
    const midZ=(shoulder[0][2]+shoulder[1][2])/2;
    const wallEnd=[midZ+.40,midZ-.40]; // assumed 800 mm doorway at the facade
    const plate=new T.Shape();
    plate.moveTo(0,0);
    plate.lineTo(shoulder[0][0],-shoulder[0][2]);
    plate.lineTo(wall+.025,-wallEnd[0]);
    plate.lineTo(wall+.025,-wallEnd[1]);
    plate.lineTo(shoulder[1][0],-shoulder[1][2]);
    plate.closePath();
    const deck=new T.ExtrudeGeometry(plate,{depth:.042,bevelEnabled:false});
    deck.rotateX(-Math.PI/2);
    el.geometry('tread',deck,new T.Matrix4().makeTranslation(0,stop.y-.042,0),step);
    deck.dispose();
    shoulder.forEach(([x,h,z],i)=>{
      el.bar('hardware',[x,h-.072,z],[wall+.025,h-.072,wallEnd[i]],.057,post,.083);
      if(stop.y===floorLevels[2]) {
        // Shallow bolted end plates keep the tower condenser below this bridge clear.
        el.box('hardware',[wall-.009,h-.062,wallEnd[i]],[.022,.096,.14],post);
      } else {
        el.bar('hardware',[wall,h-.37,wallEnd[i]],[x,h-.085,z],.037,post);
        el.box('hardware',[wall-.009,h-.27,wallEnd[i]],[.022,.32,.095],post);
      }
      el.bar('hardware',[x,h,z],[x,h+guard,z],.026,post);
      el.bar('hardware',[wall-.025,h,wallEnd[i]],[wall-.025,h+guard,wallEnd[i]],.026,post);
      el.rod('hardware',[x,h+guard,z],[wall-.025,h+guard,wallEnd[i]],.024,hand);
    });
    if(stop.y===s.z1) {
      // The upper flight ends here. Close its exposed radial edge back to the newel.
      const railZ=stop.y+guard;
      el.rod('hardware',[0,railZ,0],point(radius,exit,railZ),.024,hand);
    }
    a=exit;
    y=stop.y;
  }
  ring.dispose();
}

function platforms(ctx,batch,cabinet) {
  const b=ctx.site.BUILDING,p=b.servicePlatform;
  const frame=batch.elevation(0,-p.v1,0,'Rear platform structure');
  const el=batch.elevation(0,-p.v1,0,'Rear service equipment');
  const depth=p.v1-p.v0,centre=(p.u0+p.u1)/2, width=p.u1-p.u0;
  const x0=p.u0+.075,x1=p.u1-.075;
  // Assumed rolled-steel sections, inward toe plates and bolted base plates, from photo 1.
  for(const x of [x0,x1]) for(const d of [.16,depth-.085]){
    frame.box('hardware',[x,p.decks[1]/2,d],[.118,p.decks[1],.118],steel);
    frame.box('hardware',[x,.07,d],[.24,.09,.24],edge);
    frame.box('concrete',[x,.02,d],[.34,.08,.34],'#918d80');
  }
  for(const [level,y] of p.decks.entries()){
    frame.box('tread',[centre,y-.025,depth/2],[width,.05,depth],'#5e5d55');
    for(const d of [.11,depth-.082]){
      frame.box('hardware',[centre,y-.135,d],[width,.20,.098],steel);
      frame.box('hardware',[centre,y-.223,d],[width,.027,.139],edge);
    }
    for(let i=0;i<=5;i++){
      const x=x0+(x1-x0)*i/5;
      frame.box('hardware',[x,y-.109,depth/2],[.085,.153,depth-.10],steel);
    }
    for(const x of [x0,x1]){
      frame.bar('hardware',[x,y-.96,depth-.085],[x,y-.20,depth-.85],.055,edge);
      frame.bar('hardware',[x,y-.86,.16],[x,y-.20,.83],.055,edge);
    }
    // From photo 1: continuous outside rails, access opening on the east return.
    // Keep all rails off the upper wall-side aisle and away from the inverter cabinets.
    const far=depth-.065, entrance=1.43;
    for(const x of [x0,centre,x1])
      frame.bar('hardware',[x,y,far],[x,y+p.railing,far],.035,rail);
    for(const z of [.49,p.railing]){
      frame.rod('hardware',[x0,y+z,far],[x1,y+z,far],.023,rail);
      frame.rod('hardware',[x0,y+z,.12],[x0,y+z,far],.023,rail);
      if(level===0) frame.rod('hardware',[x1,y+z,.12],[x1,y+z,entrance],.023,rail);
      else frame.rod('hardware',[x1,y+z,1.27],[x1,y+z,entrance],.023,rail);
    }
    frame.bar('hardware',[x0,y,.12],[x0,y+p.railing,.12],.035,rail);
    frame.bar('hardware',[x1,y,entrance],[x1,y+p.railing,entrance],.035,rail);
    if(level===0) frame.bar('hardware',[x1,y,.12],[x1,y+p.railing,.12],.035,rail);
    else frame.bar('hardware',[x1,y,1.27],[x1,y+p.railing,1.27],.035,rail);
  }
  // Exterior ladder keeps the upper-deck access aisle unobstructed. Assumed rung pitch.
  const ladderX=p.u1+.18, lower=.28, top=p.decks[1];
  for(const d of [1.60,2.12]){
    el.bar('hardware',[ladderX,lower,d],[ladderX,top+.79,d],.042,steel,.056);
    for(const y of [.44,...p.decks]) el.bar('hardware',[x1,y-.11,d],[ladderX,y-.11,d],.035,edge);
  }
  for(let y=lower+.16;y<top+.06;y+=.285)
    el.rod('hardware',[ladderX,y,1.60],[ladderX,y,2.12],.018,edge);

  // ST-1 has 3.4 m of rear wall and a 2.5 m clear apron. Both upper units occupy the west strip.
  for(const [x,d] of [[p.u0+.57,.45],[centre,.45],[p.u1-.65,.45]])
    cabinet(el,x,p.decks[0],d,1,true);
  cabinet(el,p.u0+.54,p.decks[1],.44,.93,true);
  cabinet(el,p.u0+.54,p.decks[1],1.64,.93,true,true);
  for(const [x,y] of [[x0+.21,p.decks[1]],[centre,p.decks[0]],[x1-.35,p.decks[0]]]){
    el.curve('paint',[[x,y+.24,.33],[x-.22,y+.29,.15],[x-.27,y+.43,.073],
      [x-.27,y+1.46,.07],[x-.22,y+1.63,.062],[x-.21,y+1.95,.055]],.03,'#96988d');
  }
}

function rearWall(ctx,batch,flood) {
  const {hall,servicePlatform:p}=ctx.site.BUILDING, el=batch.elevation(0,-hall.v0,0,'Rear wall fittings');
  // From photo 1; balcony projects at the SW return, outside the reserved ST-1 frontage.
  const x=hall.u0+.32, y=9.43;
  el.box('concrete',[x,y,.40],[1.43,.14,.82],'#a19d8c');
  for(const off of [-.63,.63]){
    el.bar('hardware',[x+off,y+.07,.75],[x+off,y+.48,.75],.033,edge);
    el.rod('hardware',[x+off,y+.48,.05],[x+off,y+.48,.75],.026,rail);
  }
  el.rod('hardware',[x-.63,y+.48,.75],[x+.63,y+.48,.75],.027,rail);
  flood(el,p.u1+.88,9.65,2);
  const lineX=p.u1+1.03;
  el.rod('paint',[lineX,.10,.056],[lineX,9.74,.056],.027,'#757769');
  for(let y=.94;y<9.6;y+=1.64) el.box('hardware',[lineX,y,.067],[.092,.034,.065],'#88887c');
  // Assumed ground service door and ironmongery. The lower wall is partly hidden in photo 1.
  const doorX=3.05; // assumed between EP-1 and EP-3, east of the LT panel and lightning down-conductor
  el.box('paint',[doorX,1.13,.031],[1.13,2.26,.063],'#4b5050');
  el.box('hardware',[doorX,1.105,.066],[1.02,2.13,.037],'#758179');
  el.box('hardware',[doorX,.26,.092],[.97,.40,.016],'#68736d');
  el.box('hardware',[doorX+.38,1.04,.098],[.072,.19,.028],'#9a9e92');
  el.bar('hardware',[doorX+.24,1.08,.151],[doorX+.39,1.08,.151],.027,'#626760');
  el.box('concrete',[doorX,.044,.16],[1.22,.088,.35],'#a39f91');
}

export function buildServiceSteel(ctx,batch,cabinet,flood) {
  spiral(ctx,batch);
  platforms(ctx,batch,cabinet);
  rearWall(ctx,batch,flood);
}
