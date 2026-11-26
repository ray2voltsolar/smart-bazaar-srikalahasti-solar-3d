import * as THREE from 'three';
import { W, WD } from './geom.js';

export function buildStructure(ctx, modules) {
  const { site } = ctx;
  const { MOUNTING: mount, LAYOUT: layout } = site;
  const group = new THREE.Group();
  group.name = 'Flush mounting and access gratings';
  const low = ctx.quality === 'low';
  const batches = new Map();
  const box = new THREE.BoxGeometry();
  // At phone resolution only the upper and lower faces of the recessed ties resolve.
  const tie = box.clone();
  if (low) {
    const indices = box.index.array;
    tie.setIndex(box.groups.filter(g => [2, 3].includes(g.materialIndex))
      .flatMap(g => Array.from(indices.slice(g.start, g.start + g.count))));
  }
  const bolt = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
  const alloy = new THREE.MeshStandardMaterial({color: 0xc4c6c5, metalness: 0.64, roughness: 0.39});
  const pad = new THREE.MeshStandardMaterial({color: 0x333434, roughness: 0.94});
  const grating = new THREE.MeshStandardMaterial({color: 0x969b98, roughness: 0.79});
  const bases = {};
  for (const p of Object.values(site.ROOF_PLANES)) {
    bases[p.id] = new THREE.Matrix4().makeBasis(WD(p.u), WD(p.n), WD(p.v).negate());
  }
  function add(name, material, plane, a, b, h, length, height, width, geo = box) {
    if (!batches.has(name)) batches.set(name, {material, geo, matrices: []});
    const transform = bases[plane.id].clone().scale(new THREE.Vector3(length, height, width));
    transform.setPosition(W(site.planePoint(plane, a, b, h)));
    batches.get(name).matrices.push(transform);
  }

  // The shell fits a whole number of ribs between the two verges, with a half-pitch at each edge.
  function closestCrest(plane, a) {
    const pitch = plane.width / Math.round(plane.width / site.BUILDING.roof.sheet.ribPitch);
    return (Math.floor(a / pitch) + 0.5) * pitch;
  }
  const seats = new Map();
  for (const m of modules) {
    const plane = site.ROOF_PLANES[m.plane];
    const delta = W(m.corners[0]).sub(W(plane.eaveStart));
    const start = delta.dot(WD(m.u)), eave = delta.dot(WD(m.v));
    for (const fraction of [0.23, 0.77]) { // assumed clamp zones, snapped to the nearest sheet crest
      const nominal = start + fraction * m.sizeU;
      const a = closestCrest(plane, nominal);
      for (const side of [-1, 1]) {
        const edge = side === -1 ? eave : eave + m.sizeV;
        const b = edge + side * mount.gap / 2;
        const key = [m.plane, a.toFixed(3), b.toFixed(3)].join('/');
        if (seats.has(key)) seats.get(key).shared = true;
        else seats.set(key, {plane, a, b, side, shared: false});
      }
    }
  }
  const rubber = 0.004; // assumed compressed EPDM thickness
  const seat = mount.moduleUnderside - mount.railHeight - rubber;
  for (const {plane, a, b, shared, side} of seats.values()) {
    const part = (name, mat, dh, w, h, l, db = 0, da = 0, geo = box) =>
      add(name, mat, plane, a + da, b + db, dh, w, h, l, geo);
    const {railWidth: w, railHeight: h, railLength: l} = mount;
    part('EPDM strips', pad, rubber / 2, w, rubber, l);
    if (low) part('Mini-rails', alloy, rubber + h/2, w, h, l);
    else {
      // assumed open aluminium extrusion with a flange each side of its web
      const flange = 0.004;
      part('Mini-rails', alloy, rubber + flange/2, w, flange, l);
      part('Mini-rails', alloy, rubber + h/2, flange, h - flange*2, l);
      part('Mini-rails', alloy, rubber + h - flange/2, w, flange, l);
    }
    part('Clamp seats', alloy, rubber + h + seat/2, w, seat, 0.084); // assumed bridge seat
    const top = mount.moduleUnderside + site.MODULE.thickness;
    const capHeight = 0.005; // assumed formed clamp lip
    const kind = shared ? 'Mid clamps' : 'End clamps';
    part(kind, alloy, top + 0.002 + capHeight/2, 0.04, capHeight, shared ? 0.055 : 0.038, shared ? 0 : -side*0.006);
    if (!low) {
      part(kind, alloy, (top+mount.moduleUnderside)/2, 0.04, site.MODULE.thickness+0.004, 0.010);
      part('Hex fasteners', alloy, top + 0.011, 0.014, 0.008, 0.014, 0, 0, bolt);
    }
  }

  // assumed moulded grey FRP, 450 mm clear deck, 20 mm deep on 30 mm feet.
  const width = 0.45, depth = 0.020, foot = 0.030;
  for (const plane of Object.values(site.ROOF_PLANES)) {
    const b = (layout.walkway.t0 + layout.walkway.t1)/2;
    const cross = (layout.cross.s0 + layout.cross.s1)/2;
    const a = plane.id === 'E' ? cross : plane.width - cross;
    function deck(ac, bc, run, across) {
      function bar(name, along, transverse, z, len, h, w, geometry = box) {
        add(name, grating, plane, ac + (across ? transverse : along),
          bc + (across ? along : transverse), z, across ? w : len, h, across ? len : w, geometry);
      }
      const spacing = 0.05; // assumed nominal mesh pitch
      const panels = low ? 1 : Math.ceil(run / 1.5); // assumed modular grating panels
      const panelLength = run / panels;
      for (let bay = 0; bay < panels; bay++) {
        const mid = (bay + 0.5)*panelLength - run/2;
        for (let i=0; i<=9; i++) {
          bar('Grating bearing bars', mid, (i/9-0.5)*(width-0.006), foot+depth/2,
            panelLength - 0.004, depth, 0.006);
        }
      }
      const count = Math.ceil(run/spacing);
      for (let i=0; i<count; i++) {
        bar('Grating ties', ((i+0.5)/count-0.5)*run, 0, foot+0.013, 0.005, 0.012, width-0.008, tie);
      }
      const feet = Math.ceil(run / 1.1); // assumed support spacing
      for (let i=0; i<feet; i++) {
        const along = ((i+0.5)/feet-0.5)*run;
        const support = across ? along : closestCrest(plane, ac+along)-ac;
        bar('Grating supports', support, 0, foot/2, 0.055, foot, width);
      }
    }
    const rear = layout.setbacks.southVerge;
    const first = plane.id === 'E' ? rear : plane.width - rear - layout.arrayS;
    deck(first+layout.arrayS/2, b, layout.arrayS, false);
    const lower = b-width/2, upper = b+width/2;
    deck(a, lower/2, lower, true);
    const end = plane.length - layout.setbacks.ridge;
    deck(a, (upper + end)/2, end-upper, true);
  }
  for (const [name, {material, geo, matrices}] of batches) {
    const mesh = new THREE.InstancedMesh(geo, material, matrices.length);
    matrices.forEach((m, i) => mesh.setMatrixAt(i,m));
    mesh.name = name;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return {group};
}

