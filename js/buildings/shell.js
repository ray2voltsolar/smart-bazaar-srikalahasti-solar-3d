import { wallAtlas, sheetAtlas, ribNormals } from './shell-textures.js';

// Geometry is authored as (u, v, height) in metres and uploaded in the building frame.
class Faces {
  constructor(THREE) {
    this.THREE = THREE;
    this.positions = [];
    this.indices = [];
    this.uvs = [];
    this.profileUVs = [];
    this.colours = [];
    this.palette = new Map();
  }

  face(points, { uv, profileUV, colour } = {}) {
    const base = this.positions.length / 3;
    if (colour && !this.palette.has(colour)) this.palette.set(colour, new this.THREE.Color(colour));
    for (let i = 0; i < points.length; i++) {
      const [u, v, z] = points[i];
      this.positions.push(u, z, -v);
      if (uv) this.uvs.push(...uv[i]);
      if (profileUV) this.profileUVs.push(...profileUV[i]);
      if (colour) {
        const c = this.palette.get(colour);
        this.colours.push(c.r, c.g, c.b);
      }
    }
    for (let i = 1; i + 1 < points.length; i++) this.indices.push(base, base + i, base + i + 1);
  }

  // Fold a sheet or extrude a steel section between two corresponding cross-sections.
  fold(start, end, colours) {
    for (let i = 1; i < start.length; i++) {
      this.face([start[i - 1], start[i], end[i], end[i - 1]], { colour: colours[i - 1] });
    }
  }

  geometry() {
    const T = this.THREE, g = new T.BufferGeometry();
    for (const [key, values, size] of [['position', this.positions, 3], ['uv', this.uvs, 2],
      ['uv1', this.profileUVs, 2], ['color', this.colours, 3]]) {
      if (values.length) g.setAttribute(key, new T.Float32BufferAttribute(values, size));
    }
    g.setIndex(this.indices);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

function hallWalls(ctx, crest) {
  const { THREE, site } = ctx, b = site.BUILDING, { hall: h, roof: r } = b;
  const atlas = wallAtlas(ctx), faces = new Faces(THREE);
  const base = b.floorLevels[0], plate = b.wallTopZ;
  const top = u => crest(u) - r.sheet.ribHeight - 0.012; // assumed clearance below the sheet pans
  const south = h.v0, north = h.v1;
  // The 16.1 m frontage closes the entire north elevation, including the gable.
  const boundaries = [
    ['rear', [h.u0, south], [h.u1, south]], ['east', [h.u1, south], [h.u1, north]],
    ['west', [h.u0, north], [h.u0, south]],
  ];
  for (const [face, a, d] of boundaries) {
    const [ax, ay] = a, [dx, dy] = d, uv = atlas.faces[face];
    const edge = [[ax, ay, base], [dx, dy, base], [dx, dy, plate], [ax, ay, plate]];
    faces.face(edge, { uv: [uv(0, base), uv(1, base), uv(1, plate), uv(0, plate)] });
    const outline = [[ax, ay, plate], [dx, dy, plate], [dx, dy, top(dx)]];
    const coords = [uv(0, plate), uv(1, plate), uv(1, top(dx))];
    if (ay === dy) {
      outline.push([r.ridgeU, ay, top(r.ridgeU)]);
      coords.push(uv(0.5, top(r.ridgeU)));
    }
    outline.push([ax, ay, top(ax)]); coords.push(uv(0, top(ax)));
    faces.face(outline, { uv: coords });
  }
  // Close the building body under the sheet pans, including the short eave-wall closure.
  for (const [left, right] of [[h.u0, r.ridgeU], [r.ridgeU, h.u1]]) {
    const p = [[left, south, top(left)], [right, south, top(right)], [right, north, top(right)], [left, north, top(left)]];
    faces.face(p, { uv: p.map(() => atlas.faces.rear(0.5, plate)) });
  }
  faces.face([[h.u0, north, base], [h.u1, north, base], [h.u1, south, base], [h.u0, south, base]],
    { uv: Array(4).fill(atlas.faces.rear(0.5, base)) });
  const material = new THREE.MeshStandardMaterial({ map: atlas.map, aoMap: atlas.aoMap, roughness: 0.97 });
  return new THREE.Mesh(faces.geometry(), material);
}

function roofSheets(ctx, crest, rows, slopeLength) {
  const { THREE } = ctx, r = ctx.site.BUILDING.roof, low = ctx.quality === 'low';
  const faces = new Faces(THREE), length = r.v1 - r.v0;
  const ribs = Math.round(length / r.sheet.ribPitch), pitch = length / ribs, depth = r.sheet.ribHeight;
  const crown = 0.038, ramp = 0.027; // assumed folded trapezoid crown width and flank run
  const map = sheetAtlas(ctx, rows, pitch, slopeLength);
  const profile = [[0, -depth]];
  if (!low) {
    for (let i = 0; i < ribs; i++) {
      const mid = (i + 0.5) * pitch;
      profile.push([mid - crown / 2 - ramp, -depth], [mid - crown / 2, 0],
        [mid + crown / 2, 0], [mid + crown / 2 + ramp, -depth]);
    }
  } else {
    profile[0][1] = 0;
  }
  profile.push([length, low ? 0 : -depth]);
  for (const [plane, edge] of [r.u1, r.u0].entries()) {
    const [left, right] = edge > 0 ? [r.ridgeU, edge] : [edge, r.ridgeU];
    for (let i = 1; i < profile.length; i++) {
      const [s0, h0] = profile[i - 1], [s1, h1] = profile[i];
      const strip = [[left, s0, h0], [right, s0, h0], [right, s1, h1], [left, s1, h1]];
      const point = ([u, s, offset]) => [u, r.v0 + s, crest(u) + offset];
      const height = map.image.height / 2;
      faces.face(strip.map(point), {
        uv: strip.map(([u, s]) => [s / length, 1 - (plane + (0.5 + Math.abs(u / edge) * (height - 1)) / height) / 2]),
        profileUV: low ? strip.map(([u, s]) => [s / pitch, (1 - Math.abs(u / edge)) * slopeLength / pitch]) : null,
      });
    }
  }
  const material = new THREE.MeshStandardMaterial({
    map, color: '#d5d4ce', metalness: 0.32, roughness: 0.68, side: THREE.DoubleSide,
    normalMap: low ? ribNormals(ctx, pitch, depth, crown, ramp) : null,
  });
  // One shell for both sides: the underside is unpainted zinc, sheltered from direct sun and dirt.
  const zinc = new THREE.Color(r.sheet.underside);
  material.onBeforeCompile = shader => {
    shader.uniforms.undersideTint = { value: zinc };
    shader.fragmentShader = 'uniform vec3 undersideTint;\n' + shader.fragmentShader.replace(
      '#include <map_fragment>', '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = undersideTint * (0.38 + 0.16 * diffuseColor.g);');
  };
  return new THREE.Mesh(faces.geometry(), material);
}

function steelwork(ctx, crest, rows, cosPitch) {
  const { THREE, site } = ctx, b = site.BUILDING, r = b.roof;
  const trims = new Faces(THREE), supports = new Faces(THREE);
  const zinc = '#a0a9ad', lip = '#b4bdc0', deep = '#65737a', inner = '#64645c'; // from photo 1
  const profileAlongV = (u, z, start, end, profile, colours, caps = false) => {
    const at = v => profile.map(([du, dz]) => [u + du, v, z + dz]);
    const a = at(start), d = at(end);
    trims.fold(a, d, colours);
    if (caps) {
      trims.face(a, { colour: zinc });
      trims.face(d.slice().reverse(), { colour: zinc });
    }
  };
  // From photo 1: shallow silver crown with returned hems narrowly clears the sheet.
  const half = r.ridgeCapWidth / 2;
  const crown = [[-half, 0.004], [-half + 0.012, 0.013], [-0.09, 0.013], [-0.045, 0.043],
    [0, 0.048], [0.045, 0.043], [0.09, 0.013], [half - 0.012, 0.013], [half, 0.004]];
  profileAlongV(0, 0, r.v0, r.v1, crown.map(([u, z]) => [u, crest(u) + z]),
    [deep, zinc, lip, zinc, zinc, lip, zinc, deep]);

  for (const side of [-1, 1]) {
    const edge = side < 0 ? r.u0 : r.u1;
    // The verge covers only a narrow strip; the open tube ends remain visible behind it.
    for (const [v, front] of [[r.v0, false], [r.v1 - 0.006, true]]) {
      const folded = front ? [[-0.16, 0.008], [0, 0.012], [0, 0.14], [-0.015, 0.145]]
        : [[0.105, 0.006], [0, 0.010], [-0.009, -0.045], [0.012, -0.053]];
      const at = u => folded.map(([dv, dz]) => [u, v + dv, crest(u) + dz]);
      // The north upstand folds against the band. Its outer tip must stay behind the end cassette.
      const end = front ? THREE.MathUtils.clamp(edge, b.frontBlock.u0, b.frontBlock.u1) : edge;
      trims.fold(at(0), at(end), front ? [zinc, zinc, lip] : [lip, zinc, deep]);
    }
    // From photo 1: a white fascia against the wall, set in from projecting steel.
    const fascia = (u) => [[u, b.hall.v0 - 0.018, crest(u) - 0.095], [u, b.hall.v0 - 0.018, crest(u) - 0.24],
      [u, b.hall.v0 + 0.003, crest(u) - 0.24]]; // assumed fascia height
    trims.fold(fascia(0), fascia(side > 0 ? b.hall.u1 : b.hall.u0), ['#e0dacf', '#999389']);

    const width = r.gutter.width, depth = r.gutter.depth;
    const gutterSection = [[-0.055, -0.029], [-0.058, -depth + 0.028], [-0.035, -depth],
      [width - 0.08, -depth], [width - 0.054, -depth + 0.028], [width - 0.054, -0.018],
      [width - 0.069, -0.013]]; // assumed folded box-gutter hems
    const gutterEnd = r.v1 - 0.04; // assumed stop-end clearance against the cladding return
    profileAlongV(edge, r.eaveZ, r.v0 + 0.014, gutterEnd, gutterSection.map(([u, z]) => [side * u, z]),
      [deep, deep, '#697174', deep, r.gutter.color, lip], true);
    // Assumed standard folded gutter lengths, with narrow wrap-around splice straps.
    for (let v = r.v0 + 3.05; v + 0.017 < gutterEnd; v += 3.05) {
      const strap = gutterSection.slice(1, 6).map(([u, z]) => [side * (u + (u < 0 ? -0.003 : 0.003)), z - 0.003]);
      profileAlongV(edge, r.eaveZ, v - 0.017, v + 0.017, strap, ['#737c7e', '#7e898b', zinc, '#929b9e']);
    }

    // Hollow purlin ends. A darker cavity and a narrow cut edge survive in the ground-level view.
    for (const row of rows) {
      const u = side * row * cosPitch;
      const top = crest(u) - r.sheet.ribHeight - 0.003;
      const [width, height] = r.purlins.section;
      const far = r.v0 - 0.22, end = r.v1 - 0.015; // assumed projection of the exposed tube tips in photo 1
      const section = (v, inset) => [[-1, 0], [1, 0], [1, 1], [-1, 1], [-1, 0]].map(([s, t]) =>
        [u + s * (width / 2 - inset), v, top - inset - t * (height - 2 * inset)]);
      const outer = section(far, 0), inside = section(far, 0.004); // assumed tube wall thickness
      supports.fold(outer, section(end, 0), [r.purlins.color, '#b3b0a7', '#adaaa1', r.purlins.color]);
      supports.fold(outer, inside, Array(4).fill('#d6cfc0'));
      const back = section(far + 0.09, 0.004);
      supports.fold(inside, back, Array(4).fill(inner));
      supports.face(back.slice(0, 4), { colour: '#4a4b46' });
    }
    // Rafter tails under the outside purlin, running across the eave overhang.
    const bayCount = Math.round((b.hall.v1 - b.hall.v0) / 3); // assumed truss centres
    for (let i = 0; i <= bayCount; i++) {
      const v = b.hall.v0 + (b.hall.v1 - b.hall.v0 - 0.15) * i / bayCount;
      const at = u => {
        const z = crest(u) - r.sheet.ribHeight - r.purlins.section[1];
        return [[v - 0.042, z], [v + 0.042, z], [v + 0.042, z - 0.098], [v - 0.042, z - 0.098], [v - 0.042, z]]
          .map(([v, z]) => [u, v, z]); // assumed tail section
      };
      const a = at(edge - side * 0.09), d = at(edge - side * (r.eaveOverhang + 0.04));
      supports.fold(a, d, ['#c2bfb4', '#a19f96', '#a09c92', '#b8b6ab']);
      supports.face(a.slice(0, 4), { colour: '#918d80' });
    }

    const outlets = side > 0 ? b.eastWall.downpipes : [...b.westWall.downpipes, -3.0]; // assumed third west outlet
    for (const v of outlets) {
      const z = r.eaveZ - depth, centre = edge + side * 0.035;
      const ring = (radius, dz) => Array.from({ length: 13 }, (_, i) => {
        const theta = 2 * Math.PI * i / 12;
        return [centre + radius * Math.cos(theta), v + radius * Math.sin(theta), z + dz];
      });
      // Assumed short swaged outlet sockets; wall-mounted downpipes belong to the sides builder.
      for (const [a, d, col] of [[ring(0.067, 0.004), ring(0.056, -0.046), zinc],
        [ring(0.056, -0.046), ring(0.052, -0.19), r.gutter.color],
        [ring(0.052, -0.19), ring(0.046, -0.19), lip]]) {
        trims.fold(a, d, Array(12).fill(col));
      }
    }
  }
  const material = (metalness, roughness) => new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, color: '#d4d2cd', metalness, roughness,
  });
  return [new THREE.Mesh(trims.geometry(), material(0.38, 0.62)),
    new THREE.Mesh(supports.geometry(), material(0.22, 0.74))];
}

// The sky probe has no building in it. Sheltered steel and vertical walls see
// much less of that sky than the top of the roof, while direct sun stays dynamic.
function skyVisibility(material, diffuse, specular) {
  const compile = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = shader => {
    compile(shader);
    shader.uniforms.skyVisibility = { value: [diffuse, specular] };
    shader.fragmentShader = 'uniform vec2 skyVisibility;\n' + shader.fragmentShader.replace('#include <aomap_fragment>',
      '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= skyVisibility.x;\nreflectedLight.indirectSpecular *= skyVisibility.y;');
  };
  material.customProgramCacheKey = () => material.name;
}

export async function buildShell(ctx, frame) {
  const { THREE, site } = ctx, { roof } = site.BUILDING;
  const group = new THREE.Group();
  group.name = 'Ikon Gokul Plaza hall shell';
  group.userData = { kind: 'building', occluderCategory: 'buildings' };
  const run = roof.u1 - roof.ridgeU, rise = roof.ridgeZ - roof.eaveZ;
  const length = Math.hypot(run, rise), cosPitch = run / length;
  const crest = u => roof.ridgeZ - Math.abs(u - roof.ridgeU) * rise / run;
  const inset = 0.15; // assumed first and last purlin line inset
  const bays = Math.round((length - 2 * inset) / roof.purlins.spacing);
  const rows = Array.from({ length: bays + 1 }, (_, i) => inset + i * (length - 2 * inset) / bays);
  const walls = hallWalls(ctx, crest);
  const roofMesh = roofSheets(ctx, crest, rows, length);
  const [trim, steel] = steelwork(ctx, crest, rows, cosPitch);
  const parts = [[walls, 'Hall plaster and rear gable'], [roofMesh, 'Galvalume roof sheets'],
    [trim, 'Ridge, flashings, gutters and outlets'], [steel, 'Steel purlins and rafter tails']];
  let triangles = 0;
  frame.add(group);
  for (const [mesh, name] of parts) {
    mesh.name = name;
    mesh.material.name = name;
    mesh.userData.kind = 'building';
    mesh.userData.label = name;
    mesh.castShadow = mesh.receiveShadow = true;
    triangles += mesh.geometry.index.count / 3;
    group.add(mesh);
    ctx.registerOccluder(mesh);
  }
  skyVisibility(walls.material, 0.88, 0.6);
  skyVisibility(roofMesh.material, 0.68, 0.61);
  skyVisibility(trim.material, 0.53, 0.58);
  skyVisibility(steel.material, 0.34, 0.42);
  return { group, roofMesh, occluders: group.children.slice(), stats: { triangles, drawCalls: parts.length } };
}
