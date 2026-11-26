// All dimensions beyond site.BOS are assumed fabrication / termination allowances, in metres.
// Routes are built and measured in the same orthonormal building frame (u, v, z).
export const xyz = ({u, v, z}) => [u, v, z];
export const add = (a, b, k = 1) => a.map((v, i) => v + k * b[i]);
export const diff = (a, b) => add(a, b, -1);
export const distance = (a, b) => Math.hypot(...diff(a, b));
export const along = (a, b, t) => add(a, diff(b, a), t);
export const lengthOf = points => points.slice(1).reduce((sum, p, i) => sum + distance(points[i], p), 0);
export const roofHeight = (site, u) => site.BUILDING.roof.ridgeZ - Math.abs(u) * Math.tan(site.BUILDING.roof.pitchDeg * Math.PI / 180);

// Ease a cable into its gland and around each ladder elbow without folding its outer jacket.
export function easedCable(points, radius) {
  const path=[points[0]];
  for(let i=1;i<points.length-1;i++){
    const prev=points[i-1],corner=points[i],next=points[i+1];
    const a=distance(prev,corner),b=distance(corner,next),r=Math.min(radius,a*.42,b*.42);
    const enter=along(corner,prev,r/a),leave=along(corner,next,r/b);
    for(let j=0;j<=5;j++){
      const t=j/5;
      path.push(along(along(enter,corner,t),along(corner,leave,t),t));
    }
  }
  return [...path,points.at(-1)];
}

export function installedRoutes(site, modules) {
  const {dcTrays, acRoute, ltPanel, lightningArresters, earthPits} = site.BOS;
  const dc = dcTrays.map(t=>({id:t.id, width:t.width, points:t.route.map(xyz)}));
  const taps = site.STRINGS.map(string => {
    const members = modules.filter(m => m.string === string.id);
    const end = members.reduce((last, m) => m.index > last.index ? m : last);
    const [x, y] = site.p2b(...end.center);
    const tray=dcTrays.find(t=>t.plane===string.plane), trayX=tray.route[0].u;
    const side = Math.sign(x - trayX);
    const edge = x - side * end.sizeV * Math.cos(end.tiltDeg * Math.PI / 180) / 2;
    const at = (u, v, h) => [u, v, roofHeight(site, u) + h];
    // The 26 mm conduit passes beneath the access grating, then turns up into the tray return.
    return {id:string.id, module:end.id, points:[
      at(edge + side*.10, y, .073), at(edge, y, .016),
      at(trayX + side*(tray.width/2+.13), y, .016), at(trayX + side*tray.width/2, y, .083)
    ]};
  });
  const station = site.INVERTER_STATIONS[0], ac = acRoute.route.map(xyz);
  // Sweep the cable round the two ladder elbows. Short gland tails terminate at the cabinet sides.
  const start = ac[0], last = ac.at(-1);
  const lead = [start[0], station.v-.23, station.z+.894];
  const cable = easedCable([lead,[lead[0],lead[1],lead[2]-.095],...ac.slice(0,-1),
    [last[0]-.11,last[1],last[2]],[last[0]-.11,ltPanel.v,last[2]],
    [last[0]+.012,ltPanel.v,last[2]]],.13);
  const rear = site.BUILDING.hall.v0, verge = site.BUILDING.roof.v0;
  const earth = [];
  const frameEnds=modules.filter(m=>m.col===0).flatMap(m=>m.corners.map(c=>[...site.p2b(c[0],c[1]),c[2]]));
  for (const p of earthPits.slice(2,4)) {
    const u=p.u, z=roofHeight(site,u);
    const foot=[u,verge+.64,z+.055];
    const corner=frameEnds.reduce((best,q)=>distance(q,foot)<distance(best,foot)?q:best);
    earth.push({id:p.id, points:[[corner[0],corner[1],corner[2]-.018],foot,[u,verge-.04,z+.043],
      [u,verge-.04,z-.12],[u,rear-.035,z-.48],[u,rear-.035,.001],[u,p.v,.001]]});
  }
  // Two independent AC bonds leave the station earth bar and reach their own chambers.
  earthPits.slice(4).forEach((p,i) => {
    const x=station.u+.51+i*.08, y=rear-.049;
    earth.push({id:p.id, points:[[x,rear-.128,station.z+.67],[x,y,station.z+.61],[x,y,.001],
      [p.u,y,.001],[p.u,p.v,.001]]});
  });
  const lightning = lightningArresters.map((m,i) => {
    const p=m.down.map(xyz), a=p[0], b=p[1];
    // Bring the conductor out over the flashing and tuck back beneath it to the specified wall saddle.
    const edge = i===0 ? [a[0],verge-.04,a[2]+.032] : [b[0]+.04,b[1],b[2]+.032];
    const run = i===0 ? [a,edge,[edge[0],edge[1],a[2]-.12],...p.slice(1)]
      : [a,[b[0],b[1],b[2]+.032],edge,[edge[0],edge[1],b[2]-.11],...p.slice(2)];
    const knee=run.at(-2), pit=run.at(-1);
    run.splice(-1,1,[knee[0],knee[1],.001],[pit[0],pit[1],.001]);
    return {id:m.id, pit:m.pit, points:run};
  });
  const report = {
    dcTrayM:dc.reduce((n,t)=>n+lengthOf(t.points),0), acCableM:lengthOf(cable),
    earthStripM:[...earth,...lightning].reduce((n,r)=>n+lengthOf(r.points),0),
    earthPits:earthPits.length, lightningArresters:lightning.length, strings:taps.length
  };
  return {dc, ac, cable, taps, earth, lightning, report};
}
