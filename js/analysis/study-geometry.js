// Study coordinates are east, north, up. All supplied footprint polygons are convex.
const EPS = 1e-10;

function bounds(points) {
  const extent = axis => points.map(p => p[axis]);
  return { x0: Math.min(...extent(0)), x1: Math.max(...extent(0)),
    y0: Math.min(...extent(1)), y1: Math.max(...extent(1)) };
}

export function prism(id, kind, ring, z0, z1) {
  const signedArea = ring.reduce((s, [x, y], i) => {
    const [u, v] = ring[(i + 1) % ring.length];
    return s + x * v - y * u;
  }, 0);
  const sign = Math.sign(signedArea);
  const planes = ring.map(([x, y], i) => {
    const [u, v] = ring[(i + 1) % ring.length];
    const a = sign * (y - v), b = sign * (u - x);
    return [a, b, a * x + b * y];
  });
  return { id, kind, ring, planes, ...bounds(ring), z0, z1 };
}

export function crown(tree, h = tree.h) {
  const { id, x, y, r } = tree;
  const rz = Math.min(r, h * 0.38); // assumed vertical radius of opaque ellipsoidal crown
  return { id, kind: 'tree', x, y, z: h - rz, r, rz, x0: x - r, x1: x + r, y0: y - r, y1: y + r, z0: h - 2 * rz, z1: h };
}

export function siteOccluders(site, { treeHeight, bandRise = 0 } = {}) {
  // A convex gable lies below the extension of either receiver plane. A front-lit
  // ray starts above that plane and moves further above it, even beyond the ridge.
  return [
    ...site.OBSTACLES.map(o => {
      const rise = o.type === 'parapet' || o.type === 'pylon' ? bandRise : 0;
      return prism(o.id, o.type, o.polygon, o.z0, o.zTop + rise);
    }),
    ...site.NEIGHBOURS.map(o => prism(o.id, 'neighbour', o.polygon, 0, o.h)),
    ...site.TREES.map(t => crown(t, t.id === 'T-SE' ? treeHeight ?? t.h : t.h)),
  ];
}

export function hitDistance(o, x, y, z, dir) {
  const [dx, dy, dz] = dir;
  if (dz <= 0 || o.z1 < z) return Infinity;
  if (o.kind === 'tree') {
    const px = (x - o.x) / o.r, py = (y - o.y) / o.r, pz = (z - o.z) / o.rz;
    const vx = dx / o.r, vy = dy / o.r, vz = dz / o.rz;
    const a = vx * vx + vy * vy + vz * vz;
    const b = px * vx + py * vy + pz * vz, c = px * px + py * py + pz * pz - 1;
    const disc = b * b - a * c;
    if (disc < 0 || (b >= 0 && c > 0)) return Infinity;
    return Math.max(0, (-b - Math.sqrt(disc)) / a);
  }
  let lo = Math.max(0, (o.z0 - z) / dz), hi = (o.z1 - z) / dz;
  for (const [a, b, c] of o.planes) {
    const rate = a * dx + b * dy, gap = c - a * x - b * y;
    if (Math.abs(rate) < EPS) { if (gap > EPS) return Infinity; }
    else if (rate > 0) lo = Math.max(lo, gap / rate);
    else hi = Math.min(hi, gap / rate);
    if (hi < lo) return Infinity;
  }
  return lo;
}

export function receiver(module, nu, nv) {
  const { corners } = module, [start, along, , up] = corners;
  const samples = new Float64Array(nu * nv * 3);
  let i = 0;
  for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) {
    for (let k = 0; k < 3; k++) samples[i++] = start[k] + (along[k] - start[k]) * (u + 0.5) / nu + (up[k] - start[k]) * (v + 0.5) / nv;
  }
  return { ...module, ...bounds(corners), z0: Math.min(...corners.map(p => p[2])), z1: Math.max(...corners.map(p => p[2])), samples };
}

export function makeTracer(receivers, objects) {
  const low = Math.min(...receivers.map(m => m.z0)), high = Math.max(...receivers.map(m => m.z1));
  const potential = objects.filter(o => o.z1 >= low);
  return (dir, visit) => {
    if (dir[2] <= 0) return;
    const boxes = potential.map(o => {
      const lo = Math.max(0, (o.z0 - high) / dir[2]), hi = (o.z1 - low) / dir[2];
      const ax = -dir[0] * lo, bx = -dir[0] * hi, ay = -dir[1] * lo, by = -dir[1] * hi;
      return { o, x0: o.x0 + Math.min(ax, bx), x1: o.x1 + Math.max(ax, bx), y0: o.y0 + Math.min(ay, by), y1: o.y1 + Math.max(ay, by) };
    });
    for (const m of receivers) {
      if (m.n[0] * dir[0] + m.n[1] * dir[1] + m.n[2] * dir[2] <= 0) continue;
      const candidates = boxes.filter(b => b.o.z1 >= m.z0 && b.x1 >= m.x0 && b.x0 <= m.x1 && b.y1 >= m.y0 && b.y0 <= m.y1);
      if (candidates.length) visit(m, candidates.map(b => b.o));
    }
  };
}

export function traceSamples(m, candidates, dir, onHit) {
  let hits = 0;
  for (let i = 0; i < m.samples.length; i += 3) {
    let closest, distance = Infinity;
    for (const o of candidates) {
      const t = hitDistance(o, m.samples[i], m.samples[i + 1], m.samples[i + 2], dir);
      if (t < distance) { closest = o; distance = t; }
    }
    if (closest) { hits++; onHit?.(closest); }
  }
  return hits / (m.samples.length / 3);
}
