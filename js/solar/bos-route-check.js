// Offline acceptance check for the same routes used to build the meshes.
import assert from 'node:assert/strict';
import * as site from '../site-data.js';
import {installedRoutes,lengthOf,distance,xyz} from './bos-route.js';

const modules=site.computeLayout();
const routes=installedRoutes(site,modules),{report}=routes;
assert.deepEqual([report.strings,report.lightningArresters,report.earthPits],[10,2,6]);
assert(report.dcTrayM>=80 && report.dcTrayM<=95);
assert.deepEqual(routes.dc.map(t=>t.points),site.BOS.dcTrays.map(t=>t.route.map(xyz)));
for(const r of [...routes.dc,...routes.earth,...routes.lightning,...routes.taps]){
  for(let i=0;i<r.points.length;i++){
    assert(r.points[i].every(Number.isFinite),r.id);
    if(i)assert(distance(r.points[i-1],r.points[i])>1e-6,r.id);
  }
}
const [east,west,drop]=routes.dc;
assert.deepEqual(east.points.at(-1),west.points.at(-1));
assert.deepEqual(drop.points[0],west.points.at(-1));
assert.deepEqual(drop.points.at(-1),xyz(site.BOS.dcTrays.at(-1).route.at(-1)));
assert.equal(report.acCableM,lengthOf(routes.cable));
for(const tap of routes.taps){
  const last=modules.filter(m=>m.string===tap.id).at(-1);
  assert.equal(tap.module,last.id);
  const centerline=routes.dc[last.plane==='E'?0:1].points[0][0];
  assert(Math.abs(Math.abs(tap.points.at(-1)[0]-centerline)-.075)<1e-6);
}
for(const r of [...routes.lightning,...routes.earth]){
  const pit=site.BOS.earthPits.find(p=>p.id===(r.pit||r.id));
  assert.deepEqual(r.points.at(-1).slice(0,2),[pit.u,pit.v]);
}
console.log(JSON.stringify(report,null,2));
