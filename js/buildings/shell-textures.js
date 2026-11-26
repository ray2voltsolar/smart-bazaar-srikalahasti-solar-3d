// The wall atlas uses one uninterrupted elevation per face, so runoff and repairs
// stay at their architectural heights and never tile around a corner.
function random(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function surface(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d');
}

function noiseLayer(g, rnd, nx, ny, alpha) {
  const small = surface(nx, ny);
  const pixels = small.createImageData(nx, ny);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const value = rnd() * 255;
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
    pixels.data[i + 3] = 255;
  }
  small.putImageData(pixels, 0, 0);
  g.save();
  g.globalCompositeOperation = 'soft-light';
  g.globalAlpha = alpha;
  g.drawImage(small.canvas, 0, 0, g.canvas.width, g.canvas.height);
  g.restore();
}

function patch(g, rnd, x, y, rx, ry, colour) {
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8, r = 0.75 + rnd() * 0.35;
    const px = x + rx * Math.cos(a) * r, py = y + ry * Math.sin(a) * r;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fillStyle = colour;
  g.fill();
}

function plaster(g, face, building, length, seed) {
  const { hall, floorLevels, wallTopZ, ridgeZ } = building;
  const w = g.canvas.width, h = g.canvas.height, px = w / length, py = h / ridgeZ;
  const rnd = random(seed), y = z => h - z * py;
  const upper = y(floorLevels[3]), frameTop = y(wallTopZ);
  const rear = face === 'rear';
  // From photos 1, 3, 4: paint and cement albedos fitted under the 15:30 sun.
  const coats = {
    west: ['#d6b18c', '#756a5d'], east: ['#c5b9aa', '#8f7f6f'], rear: ['#e5d7be', '#826c57'],
  };
  const [paint, cement] = coats[face];
  g.fillStyle = paint;
  g.fillRect(0, 0, w, h);
  g.fillStyle = cement;
  g.fillRect(0, 0, w, upper);

  // From photos 1, 3, 4: dust below the ledge, rain trails and uneven splashback.
  const wash = (start, depth, opacity) => {
    const ramp = g.createLinearGradient(0, start, 0, start + depth);
    const dust = start === frameTop ? '80,67,49' : '78,75,69';
    ramp.addColorStop(0, 'rgba(' + dust + ',' + opacity + ')');
    ramp.addColorStop(1, 'rgba(' + dust + ',0)');
    g.fillStyle = ramp;
    g.fillRect(0, Math.min(start, start + depth), w, Math.abs(depth));
  };
  wash(upper, py * 0.85, 0.21);
  wash(h, -py * 1.25, 0.3);
  if (!rear) wash(frameTop, py * 0.70, 0.35);
  for (let i = 0; i < length * 5; i++) {
    const x = rnd() * w, breadth = (0.018 + rnd() ** 2 * 0.24) * px;
    const top = rnd() < 0.68 ? upper : frameTop;
    const depth = py * (0.1 + rnd() ** 2 * (top === upper ? 3.4 : 2.1)); // from photos 3, 4
    const stain = g.createLinearGradient(0, top, 0, top + depth);
    stain.addColorStop(0, 'rgba(71,65,56,' + (0.045 + rnd() * 0.13) + ')');
    stain.addColorStop(1, 'rgba(105,91,72,0)');
    g.fillStyle = stain;
    g.fillRect(x, top, breadth, depth);
  }

  // From photos 1 and 3: cement was finished by hand in scaffold lifts.
  g.save();
  g.beginPath(); g.rect(0, 0, w, upper); g.clip();
  for (let i = 0; i < length * 7; i++) {
    const x = rnd() * w, z = frameTop + rnd() * (upper - frameTop);
    patch(g, rnd, x, z, (0.06 + rnd() * 0.32) * px, (0.14 + rnd() * 0.48) * py,
      rnd() < 0.5 ? 'rgba(235,225,205,0.052)' : 'rgba(74,64,53,0.055)');
  }
  if (rear) {
    // From photo 1: an old scaffold lift and a narrow upright repair remain
    // exposed at the west end. Short overlapping marks break up both edges.
    for (let i = 0; i < 240; i++) {
      const along = rnd(), upright = i % 3 === 0;
      const x = upright ? 1.5 + rnd() * 0.32 : along * 6.2;
      const z = upright ? 11.2 + along * 1.97 : 13.14 + rnd() * 0.24;
      patch(g, rnd, x * px, y(z), (0.055 + rnd() * 0.19) * px, (0.04 + rnd() * 0.10) * py,
        i % 4 ? 'rgba(80,66,49,.12)' : 'rgba(203,180,145,.19)');
    }
    // Old render survives in broad rectangles with irregular broken edges.
    for (let i = 0; i < 18; i++) {
      const x = rnd() * w, z = y(11.15 + rnd() * 3.35);
      const width = px * (0.4 + rnd() * 2.4), depth = py * (0.12 + rnd() * 0.75);
      g.fillStyle = i % 3 ? 'rgba(96,81,60,.10)' : 'rgba(240,230,203,.12)';
      g.beginPath(); g.moveTo(x, z);
      for (let j = 1; j <= 9; j++) g.lineTo(x + j * width / 9, z + rnd() * depth * 0.14);
      for (let j = 9; j >= 0; j--) g.lineTo(x + j * width / 9, z + depth * (0.8 + rnd() * 0.2));
      g.fill();
    }
  }
  // Fine run edges and occasional form-tie repairs interrupt the otherwise planar render.
  for (let i = 0; i < length * 0.7; i++) {
    const x = rnd() * w, top = y(12.3 + rnd() * 1.36); // from photos 3, 4
    patch(g, rnd, x, top, px * (0.035 + rnd() * 0.09), py * (0.05 + rnd() * 0.075),
      rnd() < 0.55 ? 'rgba(75,69,59,.23)' : 'rgba(200,190,170,.18)');
  }
  noiseLayer(g, rnd, Math.ceil(length * 0.8), 16, rear ? 0.15 : 0.10);
  noiseLayer(g, rnd, Math.ceil(length * 6.5), 19, 0.065);
  noiseLayer(g, rnd, Math.ceil(length * 12), 130, 0.065);
  g.restore();

  if (rear) {
    // From photo 1: the paint stops at a ragged construction joint. Runoff
    // gathers below the broken patches, leaving small fans on the cream paint.
    for (let i = 0; i < length * 7; i++) {
      const x = rnd() * w, ry = (0.02 + rnd() ** 2 * 0.105) * py;
      patch(g, rnd, x, upper, (0.04 + rnd() * 0.16) * px, ry, 'rgba(108,87,65,.42)');
      if (i % 4 === 0) {
        const depth = (0.18 + rnd() ** 2 * 1.45) * py;
        const trail = g.createLinearGradient(0, upper, 0, upper + depth);
        trail.addColorStop(0, 'rgba(97,83,68,.42)');
        trail.addColorStop(1, 'rgba(125,109,88,0)');
        g.fillStyle = trail;
        g.fillRect(x, upper, (0.04 + rnd() ** 2 * 0.15) * px, depth);
      }
    }
  }

  if (!rear) {
    // From photos 3 and 4: pale rectangular repairs left by successive coats of render.
    for (const cement of [true, false]) {
      const count = Math.round(length * (cement ? 0.62 : 0.35)); // assumed repair density
      for (let i = 0; i < count; i++) {
        const z = cement ? floorLevels[3] + rnd() * (wallTopZ - floorLevels[3]) : 0.6 + rnd() * (floorLevels[3] - 0.65);
        const x = rnd() * w, yy = y(z);
        const rw = px * (cement ? 0.18 + rnd() * 0.77 : 0.09 + rnd() * 0.24);
        const rh = Math.min(py * (0.09 + rnd() * (cement ? 0.42 : 0.21)), (cement ? upper : h) - yy);
        g.fillStyle = cement
          ? (i % 3 ? 'rgba(217,207,189,.09)' : 'rgba(83,78,70,.13)')
          : (i % 3 ? 'rgba(127,125,115,.26)' : 'rgba(226,217,195,.17)');
        g.beginPath(); g.moveTo(x, yy); g.lineTo(x + rw * 0.92, yy + rh * 0.05);
        g.lineTo(x + rw, yy + rh * 0.89); g.lineTo(x + rw * 0.15, yy + rh);
        g.lineTo(x + rw * 0.03, yy + rh * 0.75); g.fill();
      }
    }
  }

  for (const level of floorLevels.slice(1, 3)) {
    // Interrupted fine edges of plaster lifts, not projecting floor slabs.
    const yy = y(level);
    for (let x = -px; x < w;) {
      const run = (0.8 + rnd() * 4) * px, offset = rnd() * py * 0.035;
      g.fillStyle = 'rgba(102,87,66,0.13)'; g.fillRect(x, yy + offset, run, 0.017 * py);
      g.fillStyle = 'rgba(250,242,218,0.17)'; g.fillRect(x, yy + offset + 1, run * 0.85, 0.021 * py);
      x += run + rnd() * px * 1.4;
    }
  }
  if (face === 'west') {
    // From photo 3: old fixing holes at the street end, some still unpainted.
    for (const [v, z] of [[15.7, 9.45], [15.6, 7.55], [15.0, 6.35], [13.85, 7.54], [13.86, 6.34]]) {
      patch(g, rnd, (hall.v1 - v) * px, y(z), 0.12 * px, 0.14 * py, 'rgba(108,101,82,.64)');
    }
  }
  if (face === 'east') {
    // From photo 4: lime touch-ups around the mounting points on the blank wall.
    for (const { v, z } of building.eastWall.floodlights) {
      patch(g, rnd, (v - hall.v0) * px, y(z), 0.23 * px, 0.25 * py, 'rgba(228,227,215,.46)');
    }
  }
  noiseLayer(g, rnd, Math.ceil(length * 0.75), 17, 0.075);
  noiseLayer(g, rnd, Math.ceil(length * 4.5), 40, 0.055);
  g.fillStyle = '#787873'; // assumed 0.3 m cement plinth
  g.fillRect(0, y(0.3), w, h);
  noiseLayer(g, rnd, Math.ceil(length * 16), 200, 0.09);
  noiseLayer(g, rnd, w, h, 0.15);
}

function texture(ctx, canvas) {
  const tex = new ctx.THREE.CanvasTexture(canvas);
  tex.colorSpace = ctx.THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, ctx.maxAnisotropy || 1);
  return tex;
}

export function wallAtlas(ctx) {
  const b = ctx.site.BUILDING, { hall } = b;
  const s = ctx.textureQuality === 'high' ? 2048 : 1024;
  const atlas = surface(s, s), row = Math.floor(s / 3);
  const faces = {};
  for (const [i, face] of ['east', 'west', 'rear'].entries()) {
    const side = i < 2, y = i * row;
    const w = side ? s : s / 2;
    const panel = surface(w, row);
    plaster(panel, face, b, side ? hall.v1 - hall.v0 : hall.u1 - hall.u0, 2459 + i * 179);
    atlas.drawImage(panel.canvas, 0, y);
    // Half-texel inset keeps neighbouring elevations out of samples at the corners.
    faces[face] = (s0, z) => [(0.5 + s0 * (w - 1)) / s,
      1 - (y + 0.5 + (1 - z / b.ridgeZ) * (row - 1)) / s];
  }
  // The static sky probe cannot see the underside of a ledge. Approximate its
  // blocked sky angle in a small linear AO atlas. The moving sun casts its own shadow.
  const ao = surface(96, 384), pixels = ao.createImageData(96, 384);
  const skyBlocked = (distance, projection) => distance < 0 ? 0 :
    1 - distance / Math.hypot(distance, projection);
  for (let y = 0; y < ao.canvas.height; y++) {
    const atlasY = (y + 0.5) / ao.canvas.height * s, band = Math.min(2, Math.floor(atlasY / row));
    const z = b.ridgeZ * (1 - (atlasY - band * row) / row);
    for (let x = 0; x < ao.canvas.width; x++) {
      let shelter;
      if (band === 2) {
        const u = hall.u0 + (hall.u1 - hall.u0) * (x + 0.5) / (ao.canvas.width / 2);
        const vergeZ = b.ridgeZ - Math.abs(u) * Math.tan(b.roof.pitchDeg * Math.PI / 180);
        shelter = skyBlocked(vergeZ - z, b.roof.rearVergeOverhang);
      } else {
        shelter = Math.max(skyBlocked(b.wallTopZ - z, b.roof.eaveOverhang),
          skyBlocked(b.ledge.z - z, b.ledge.projection));
      }
      const value = Math.round(255 * (1 - 0.56 * shelter)); // assumed diffuse sky fraction at the wall
      pixels.data.set([value, value, value, 255], (y * ao.canvas.width + x) * 4);
    }
  }
  ao.putImageData(pixels, 0, 0);
  const aoMap = new ctx.THREE.CanvasTexture(ao.canvas);
  return { map: texture(ctx, atlas.canvas), aoMap, faces };
}

export function sheetAtlas(ctx, fastenerRows, pitch, slopeLength) {
  const roof = ctx.site.BUILDING.roof, length = roof.v1 - roof.v0;
  const w = ctx.textureQuality === 'high' ? 2048 : 1024, h = w / 4;
  const atlas = surface(w, 2 * h);
  for (let plane = 0; plane < 2; plane++) {
    const g = surface(w, h), rnd = random(46791 + 251 * plane);
    const px = w / length, py = h / slopeLength;
    g.fillStyle = roof.sheet.color; g.fillRect(0, 0, w, h);
    // Assumed one-metre cover widths and a six-metre upper course. The
    // two newer sections on the west face are estimated from the satellite.
    const lap = 6 * py, panelWidth = 4 * pitch;
    for (let s = 0; s < length; s += panelWidth) {
      const x = s * px;
      for (const [top, bottom] of [[0, lap], [lap, h]]) {
        const dark = rnd() > 0.56;
        g.fillStyle = dark ? 'rgba(73,70,61,' + (0.03 + rnd() * 0.08) + ')' :
          'rgba(210,221,224,' + (rnd() * 0.15) + ')';
        g.fillRect(x, top, panelWidth * px + 0.5, bottom - top);
      }
    }
    if (plane === 1) {
      for (const [start, inset] of [[13, 4.95], [21, 5.30]]) { // assumed from the west-slope satellite trace
        g.fillStyle = '#c8ced0';
        g.fillRect(start * panelWidth * px, inset * py, 3 * panelWidth * px, 5 * py);
      }
    }
    for (let x = 0; x < w; x += panelWidth * px) {
      g.fillStyle = 'rgba(60,69,71,.21)'; g.fillRect(x, 0, 0.018 * px, h);
    }
    // A darkened crease at the base of each fold survives distant normal-map
    // filtering on phones. The smooth crown retains the original zinc finish.
    for (let s = 0.5 * pitch; s < length; s += pitch) {
      const x = s * px;
      g.fillStyle = ctx.quality === 'low' ? 'rgba(69,78,81,.29)' : 'rgba(69,78,81,.085)';
      g.fillRect(x - 0.047 * px, 0, 0.028 * px, h);
      g.fillStyle = ctx.quality === 'low' ? 'rgba(230,234,231,.27)' : 'rgba(230,234,231,.06)';
      g.fillRect(x - 0.018 * px, 0, 0.035 * px, h);
    }
    for (let i = 0; i < length * 22; i++) {
      const x = rnd() * w, top = rnd() * h, depth = (0.25 + rnd() * 3) * py;
      const fade = g.createLinearGradient(0, top, 0, top + depth);
      fade.addColorStop(0, 'rgba(81,77,66,' + (0.025 + rnd() * 0.09) + ')');
      fade.addColorStop(1, 'rgba(81,77,66,0)');
      g.fillStyle = fade;
      g.fillRect(x, top, (0.014 + rnd() * 0.055) * px, depth);
    }
    g.fillStyle = 'rgba(75,77,75,.31)'; g.fillRect(0, lap, w, 0.025 * py);
    g.fillStyle = 'rgba(238,239,229,.46)'; g.fillRect(0, lap - 0.02 * py, w, 0.02 * py);
    for (const row of fastenerRows) {
      for (let s = pitch * 0.5; s < length; s += 2 * pitch) {
        const x = s * px, y = row * py;
        g.fillStyle = 'rgba(62,63,60,.82)';
        g.beginPath(); g.ellipse(x, y, 0.019 * px, 0.022 * py, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#c1c3be'; g.fillRect(x - 0.008 * px, y - 0.012 * py, 0.016 * px, 0.015 * py);
      }
    }
    noiseLayer(g, rnd, 80, 9, 0.07);
    noiseLayer(g, rnd, 420, 21, 0.13);
    noiseLayer(g, rnd, w, h, 0.09);
    atlas.drawImage(g.canvas, 0, plane * h);
  }
  return texture(ctx, atlas.canvas);
}

// Tangent-space slope along a single trapezoid. Only the low geometry uses it.
export function ribNormals(ctx, pitch, depth, crest, flank) {
  const n = 32, bytes = new Uint8Array(n * n * 4), slope = depth / flank;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n * pitch - pitch / 2;
    const nx = Math.abs(t) > crest / 2 && Math.abs(t) < crest / 2 + flank ? Math.sign(t) * slope : 0;
    const d = Math.hypot(1, nx);
    bytes.set([127.5 * (1 + nx / d), 128, 127.5 * (1 + 1 / d), 255], i * 4);
  }
  for (let row = 1; row < n; row++) bytes.copyWithin(row * n * 4, 0, n * 4);
  const tex = new ctx.THREE.DataTexture(bytes, n, n);
  tex.wrapS = tex.wrapT = ctx.THREE.RepeatWrapping;
  tex.magFilter = ctx.THREE.LinearFilter;
  tex.minFilter = ctx.THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.channel = 1;
  tex.anisotropy = Math.min(8, ctx.maxAnisotropy || 1);
  tex.needsUpdate = true;
  return tex;
}
