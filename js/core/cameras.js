// ============================================================================
//  Camera rig: perspective + orthographic cameras sharing one OrbitControls,
//  framing-preserving projection toggle, animated preset views, drone orbit.
//  View state = { target: Vector3, theta, phi, dist, fov } where `dist` is the
//  perspective-equivalent distance (ortho half-height = dist·tan(fov/2)).
// ============================================================================
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { SITE, BUILDING, BLOCKS, PHOTO_VIEWS, INVERTER_STATIONS, BOS, LAYOUT, b2p, rectB } from '../site-data.js';

const ORTHO_H0 = 50;        // base half-height of the ortho frustum (zoom 1)
const ORTHO_STANDOFF = 210; // ortho camera distance from the target
export const ORTHO_FAR = 1700;
// elevations: only ≈ 140 m of depth behind the section line — in ortho every far context tree is drawn full size and
// thousands of them merged into a flat green-grey wall behind the site (and differed per direction)
const ELEV_DEPTH = 140;
const DEG = Math.PI / 180;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const P = (a) => new THREE.Vector3(a[0], a[2], -a[1]); // plan → world

const { x, y } = SITE.center;
const roof = BUILDING.roof;
const z = roof.ridgeZ;
const width = roof.u1 - roof.u0;
const rear = BUILDING.servicePlatform.v0;
const front = BUILDING.tower.v1;
const depth = front - rear;
const middleV = (front + rear) / 2;
const height = Math.max(BUILDING.frontBlock.parapetTopZ, ...BOS.lightningArresters.map(a => a.z + a.mast));
const outline = rectB(roof.u0, roof.v0, roof.u1, BUILDING.tower.v1);
const pose = (cam, target, fov) => ({cam: b2p(...cam), target: b2p(...target), fov});
const overview = pose([43,-55,52], [0,5,8], 38);

// A phone can change its available frame while the preset stays selected.
// Fit the silhouette in camera space once, then adjust only the lens as the sheet moves.
function fitSilhouette(target, dir, dist, footprint, base, topZ = BUILDING.frontBlock.parapetTopZ) {
  const right = new THREE.Vector3(dir.z, 0, -dir.x).normalize();
  const up = new THREE.Vector3().crossVectors(dir, right);
  const delta = new THREE.Vector3();
  let sx, sy;
  for (let pass = 0; pass < 3; pass++) {
    let left = Infinity, rightmost = -Infinity, bottom = Infinity, top = -Infinity;
    for (const [east,north] of footprint) for (const height of [base, topZ]) {
      delta.set(east,height,-north).sub(target);
      const depth = dist - delta.dot(dir);
      const u = delta.dot(right)/depth, v = delta.dot(up)/depth;
      left = Math.min(left,u); rightmost = Math.max(rightmost,u);
      bottom = Math.min(bottom,v); top = Math.max(top,v);
    }
    sx = rightmost-left; sy = top-bottom;
    if (pass < 2) target.addScaledVector(right,dist*(left+rightmost)/2).addScaledVector(up,dist*(bottom+top)/2);
  }
  return { target, sx, sy };
}

// North-up projects the rotated plan onto both screen axes.
const xs = outline.map(p => p[0]), ys = outline.map(p => p[1]);
const extent = a => Math.max(...a) - Math.min(...a);
const plan = {ortho:true, plan:true, target:b2p(0, (roof.v0+front)/2, z), span:[extent(xs), extent(ys)]};
const st = INVERTER_STATIONS[0], la = BOS.lightningArresters[0], pit = BOS.earthPits[0];
const rearPits = BOS.earthPits.filter(p => p.v < BUILDING.hall.v0);
const pitFootprint = rearPits.flatMap(p => rectB(p.u-.4,p.v-.4,p.u+.4,p.v+.4));
const walkAcross = (LAYOUT.walkway.t0 + LAYOUT.walkway.t1) / 2;
const pitch = roof.pitchDeg * DEG;
const walk = {u:roof.u1 - walkAcross * Math.cos(pitch), z:roof.eaveZ + walkAcross * Math.sin(pitch)};
export function inverterView(station) {
  return pose([station.u+.5, station.v-4, station.z+1.7], [station.u, station.v, station.z+1.3], 51);
}

export const VIEWS = {
  overview: {...overview, label:'Overview', key:'1', group:'main'},
  hero: {...pose([22,-39,36],[0,2,11],43), label:'South-east aerial', group:'main'},
  heroNW: {...pose([-31,49,42],[0,3,9],43), label:'North-west aerial', group:'main'},
  plan: {...plan, label:'Plan', key:'2', group:'main'},
  top: {...plan, label:'Plan', alias:'plan'},
  drone: {...overview, label:'Drone orbit', key:'0', group:'main', drone:true},
  ...Object.fromEntries(PHOTO_VIEWS.map((v,i) => [v.id, {...v,label:v.name,key:String(5+i),group:'photo'}])),
  ...Object.fromEntries(Object.values(BLOCKS).map((p,i) => {
    const sign = p.id === 'E' ? 1 : -1;
    return ['plane'+p.id,{...pose([29*sign,-9,39],[5*sign,0,roof.eaveZ],43), label:p.name,key:String(3+i),group:'roof'}];
  })),
  detailArray: {...pose([walk.u,-7,walk.z+1.7],[7,-2,roof.eaveZ+.6],52), label:'Array close-up', group:'roof'},
  detailStructure: {...pose([roof.u1+.25,-15,roof.eaveZ+.36],[roof.u1-1,-12,roof.eaveZ+.17],40),label:'Mounting detail',group:'roof'},
  walkway: {...pose([walk.u,-15,walk.z+1.6],[walk.u,12,walk.z],55),label:'Maintenance walkway',group:'roof'},
  inverter: {...inverterView(st),label:'Inverter station',key:'9',group:'detail'},
  lightning: {...pose([la.u+3,la.v-4,la.z+2],[la.u,la.v,la.z+la.mast/2],45),label:'Lightning arrester',group:'detail'},
  earthing: {...pose([pit.u+.7,pit.v-1.85,8.3],[pit.u,pit.v,.05],60),label:'Earth pits',group:'detail'},
  ...Object.fromEntries([['N','North',0,1],['S','South',0,-1],['E','East',1,0],['W','West',-1,0]].map(([key,name,u,v]) =>
    ['elev'+key,{label:key,title:name+' elevation',ortho:true,dir:b2p(u,v),target:b2p(0,middleV,height/2),
      span:[(u ? depth : width)+3, height+.5], ground:.15,clip:(u ? width : depth)/2+2,group:'elev'}])),
};

export class CameraRig {
  constructor(domElement) {
    this.persp = new THREE.PerspectiveCamera(40, 1, 0.05, 1700);
    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, ORTHO_FAR);
    this.persp.position.set(80, 50, 30);
    this.camera = this.persp;
    this.mode = 'persp';
    this.fov = 40; // fov used for ortho-equivalent distance
    this.w = 1; this.h = 1; this.offsetPx = 0;
    this.listeners = new Set();
    this.phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
    if (this.phone) {
      // Opening the title card moves the compass down without resizing the canvas.
      let tucked = document.body.classList.contains('brand-collapsed');
      new MutationObserver(() => {
        const next = document.body.classList.contains('brand-collapsed');
        if (next !== tucked && this.h > this.w) this.setSize(this.w, this.h);
        tucked = next;
      }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
      this.viewbar = document.querySelector('#viewbar');
      this.viewbar.addEventListener('transitionend', e => {
        if (e.target === this.viewbar && e.propertyName === 'bottom' && this.h > this.w) this.setSize(this.w, this.h);
      });
    }

    const c = new OrbitControls(this.persp, domElement);
    c.enableDamping = true; c.dampingFactor = 0.085;
    c.zoomToCursor = true;
    c.screenSpacePanning = true;
    c.minDistance = .45; c.maxDistance = 680;
    c.minZoom = 0.25; c.maxZoom = 60;
    c.maxPolarAngle = Math.PI - .08; // street views look slightly up; ground clamp prevents going under
    c.rotateSpeed = 0.7; c.panSpeed = 0.9; c.zoomSpeed = 1.0;
    c.autoRotateSpeed = 0.48;
    c.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    c.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controls = c;
    this.anim = null;
    this.currentView = null;
    this.installGestures(domElement);
    let interacting = false;
    c.addEventListener('start', () => {
      interacting = true;
      this.cancelAnim();
      if (c.autoRotate) { c.autoRotate = false; this._emit('drone', false); }
      if (this.ortho.near !== 1 || this.ortho.far !== ORTHO_FAR) { this.ortho.near = 1; this.ortho.far = ORTHO_FAR; this.ortho.updateProjectionMatrix(); }
    });
    c.addEventListener('change', () => {
      if (interacting && this.currentView) {
        this.currentView = null;
        this._emit('view', null);
      }
    });
    c.addEventListener('end', () => { interacting = false; });
  }

  installGestures(canvas) {
    const c = this.controls;
    const fingers = new Set();
    let tap = null, last = null, lastTouch = -Infinity;
    canvas.addEventListener('pointerdown', e => {
      // The vendored r170 controls expose no public damping reset. Clear only
      // the outstanding rotation and pan, preserving the current camera pose.
      c._sphericalDelta.set(0, 0, 0);
      c._panOffset.set(0, 0, 0);
      this.cancelAnim();
      if (e.pointerType !== 'touch') return;
      fingers.add(e.pointerId);
      tap = fingers.size === 1 ? {id:e.pointerId, x:e.clientX, y:e.clientY, t:e.timeStamp} : null;
      if (!tap) last = null;
    }, true);
    canvas.addEventListener('pointermove', e => {
      if (tap?.id === e.pointerId && Math.hypot(e.clientX-tap.x, e.clientY-tap.y) > 5) tap = last = null;
    });
    const release = e => {
      if (!fingers.delete(e.pointerId)) return;
      lastTouch = e.timeStamp;
      if (e.type === 'pointerup' && tap?.id === e.pointerId && e.timeStamp-tap.t <= 300 &&
          Math.hypot(e.clientX-tap.x,e.clientY-tap.y) <= 5) {
        if (last && e.timeStamp-last.t <= 300 && Math.hypot(e.clientX-last.x,e.clientY-last.y) <= 24) {
          last = null;
          this.onDoubleTap?.(e.clientX, e.clientY);
        } else last = {x:e.clientX, y:e.clientY, t:e.timeStamp};
      } else last = null;
      tap = null;
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('lostpointercapture', release);
    canvas.addEventListener('dblclick', e => {
      if (e.button === 0 && e.timeStamp-lastTouch > 500) this.onDoubleTap?.(e.clientX, e.clientY);
    });
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  _emit(type, v) { for (const fn of this.listeners) fn(type, v); }

  /** offsetPx: width covered by the side panel (right); offsetY: height covered by the phone sheet (bottom). */
  setSize(w, h, offsetPx = this.offsetPx, offsetY = this.offsetY || 0) {
    const resized = w !== this.w || h !== this.h;
    // Rotation can report the old landscape offset while the view bar is still
    // sliding into its portrait position. Use its painted edge for the closed sheet.
    if (this.phone && h > w && document.body.matches('.panel-collapsed:not(.bottom-hidden):not(.clean)')) {
      offsetY = Math.max(0, h - this.viewbar.getBoundingClientRect().top);
    }
    this.w = w; this.h = h; this.offsetPx = offsetPx; this.offsetY = offsetY;
    if (this.phone) {
      this.controls.dampingFactor = .18;
      this.controls.rotateSpeed = .5 * h / w;
      this.topInset = document.body.classList.contains('clean') ? 0 :
        Math.ceil(document.querySelector(document.body.classList.contains('brand-collapsed') ? '#brandOpen' : '#brand')?.getBoundingClientRect().bottom || 0);
      this.bottomInset = offsetY;
      if (h > w && !document.body.classList.contains('clean')) {
        this.topInset = Math.max(this.topInset, document.querySelector('#compass').getBoundingClientRect().bottom);
        const restore = getComputedStyle(document.querySelector('#bottomOpen'));
        const restoreHeight = Math.max(parseFloat(restore.height), parseFloat(restore.minHeight));
        this.bottomInset = Math.max(offsetY, restoreHeight + parseFloat(restore.bottom));
      }
    }
    this.updateProjection();
    // Resize events can arrive ahead of the panel-offset easing in main.
    // Refit until the new orientation has settled, unless the user takes over.
    if (this.phone && resized) this.refitUntil = performance.now() + 1500;
    const needsFit = VIEWS[this.currentView]?.ortho || this.phone &&
      ((this.currentView === 'overview' && h > w) || performance.now() < this.refitUntil);
    if (this.currentView && !this.controls.autoRotate && needsFit) {
      if (!this.anim) this.applyState(this.viewState(this.currentView));
      else if (this.currentView === 'overview') {
        this.anim.to = this.viewState('overview');
        const delta = this.anim.to.theta - this.anim.from.theta;
        this.anim.dTheta = Math.atan2(Math.sin(delta), Math.cos(delta));
      }
    }
  }

  /** Virtual full frame: the visible area (w-off)×(h-offY) is centred in a (w+off)×(h+offY) frustum. */
  updateProjection() {
    const w = this.w, h = this.h, off = Math.max(0, Math.round(this.offsetPx)), offY = Math.max(0, Math.round(this.offsetY || 0));
    const fullW = w + off, fullH = h + offY;
    const aspect = fullW / fullH;
    const p = this.persp;
    p.aspect = aspect;
    const originY = (offY + Math.round(this.bottomInset ?? offY) - (this.topInset || 0)) / 2;
    if (off || originY) p.setViewOffset(fullW, fullH, off, originY, w, h); else p.clearViewOffset();
    p.updateProjectionMatrix();
    const o = this.ortho;
    o.left = -ORTHO_H0 * aspect; o.right = ORTHO_H0 * aspect; o.top = ORTHO_H0; o.bottom = -ORTHO_H0;
    if (off || originY) o.setViewOffset(fullW, fullH, off, originY, w, h); else o.clearViewOffset();
    o.updateProjectionMatrix();
  }

  /**
   * Lens scale so a preset (composed for a 16:10 window) still
   * fits the visible area (window minus side panel / bottom sheet). 1 on a normal desktop.
   */
  fitFactor() {
    const off = Math.max(0, this.offsetPx || 0), offY = Math.max(0, this.offsetY || 0);
    const fullH = this.h + offY;
    const visW = Math.max(1, this.w - off), visH = Math.max(1, this.h - offY);
    // content spans ≈1.2 frame-heights wide and ≈0.8 high (in units of the full-frustum height)
    const f = Math.max(1, 1.2 * fullH / visW, 0.8 * fullH / visH);
    return Math.min(3.4, f);
  }

  /** Metres per CSS pixel at the target (ortho exact; persp at target distance). */
  metresPerPixel() {
    if (this.mode === 'ortho') return (2 * ORTHO_H0 / this.ortho.zoom) / (this.h + (this.offsetY || 0));
    const d = this.camera.position.distanceTo(this.controls.target);
    return (2 * d * Math.tan(this.persp.fov * DEG / 2)) / (this.h + (this.offsetY || 0));
  }

  getState() {
    const t = this.controls.target.clone();
    const off = this.camera.position.clone().sub(t);
    const s = new THREE.Spherical().setFromVector3(off);
    const fov = this.mode === 'persp' ? this.persp.fov : this.fov;
    const dist = this.mode === 'persp' ? s.radius : (ORTHO_H0 / this.ortho.zoom) / Math.tan(fov * DEG / 2);
    return { target: t, theta: s.theta, phi: s.phi, dist, fov };
  }

  applyState(st) {
    const cam = this.camera;
    const dir = new THREE.Vector3().setFromSpherical(new THREE.Spherical(1, Math.max(1e-4, st.phi), st.theta));
    this.controls.target.copy(st.target);
    if (this.mode === 'persp') {
      if (Math.abs(this.persp.fov - st.fov) > 1e-3) { this.persp.fov = st.fov; this.persp.updateProjectionMatrix(); }
      cam.position.copy(st.target).addScaledVector(dir, st.dist);
    } else {
      this.fov = st.fov;
      cam.position.copy(st.target).addScaledVector(dir, ORTHO_STANDOFF);
      this.ortho.zoom = ORTHO_H0 / (st.dist * Math.tan(st.fov * DEG / 2));
      this.ortho.updateProjectionMatrix();
    }
    cam.lookAt(st.target);
  }

  /** Switch projection, keeping the view direction & framing. */
  setMode(mode) {
    if (mode === this.mode) return;
    const st = this.getState();
    this.mode = mode;
    this.camera = mode === 'ortho' ? this.ortho : this.persp;
    if (mode === 'persp') {
      // From a straight-down plan view, tilt a touch so orbiting feels natural
      st.fov = this.fov;
    }
    if (mode === 'ortho') { this.ortho.near = 1; this.ortho.far = ORTHO_FAR; this.ortho.updateProjectionMatrix(); }
    this.controls.object = this.camera;
    this.applyState(st);
    this.controls.update();
    this._emit('mode', mode);
  }

  viewState(name) {
    const v = VIEWS[name]; if (!v) return null;
    const target = P(v.target);
    let fov = v.fov || 40;
    let dir, dist;
    if (v.ortho) {
      if (v.plan) dir = new THREE.Vector3(0, 1, 0.0001).normalize();
      else dir = P(v.dir).normalize();
      const fullH = this.h + (this.offsetY || 0);
      const visW = Math.max(1, this.w - this.offsetPx);
      let bottom = this.bottomInset ?? this.offsetY ?? 0;
      const top = this.topInset || 0;
      // On desktop the bar overlays the canvas. Leave the southern module row clear of its buttons.
      if (v.plan && !this.phone && !document.body.matches('.clean, .bottom-hidden')) {
        bottom = Math.max(bottom, this.h - document.querySelector('#viewbar').getBoundingClientRect().top);
      }
      const visH = Math.max(1, this.h - bottom - top);
      const ground = v.plan ? 0 : v.ground;
      const halfH = .5 * fullH * Math.max(1.1*v.span[0]/visW, 1.1*v.span[1]/((1-ground)*visH));
      dist = halfH / Math.tan(fov * DEG / 2);
      if (!v.plan) target.y = halfH * visH / fullH * (1 - 2*ground);
      else target.z += (bottom - (this.bottomInset ?? this.offsetY ?? 0)) * halfH / fullH;
    } else {
      const off = P(v.cam).sub(target);
      dist = off.length(); dir = off.normalize();
      if (name === 'hero' || name === 'heroNW' || name === 'earthing' || this.phone && (name === 'overview' || name.startsWith('plane'))) {
        const portrait = name === 'overview' && this.h > this.w;
        const b = name.startsWith('plane') ? BLOCKS[name.slice(5)].bounds : null;
        const footprint = name === 'earthing' ? pitFootprint : b ? rectB(b.u0,b.v0,b.u1,b.v1) : outline;
        const fit = portrait
          ? (this.portraitFit ??= fitSilhouette(target.clone(), dir, dist, outline, 0))
          : fitSilhouette(target, dir, dist, footprint, b ? roof.eaveZ : 0, name === 'earthing' ? .15 : undefined);
        target.copy(fit.target);
        const freeW = Math.max(1,this.w-this.offsetPx), freeH = Math.max(1,this.h-(this.bottomInset ?? this.offsetY ?? 0)-(this.topInset || 0));
        const tan = .5 * (this.h+this.offsetY) * Math.max(fit.sx/((portrait ? .905 : .85)*freeW), fit.sy/(.84*freeH));
        fov = 2 * Math.atan(tan) / DEG;
      } else if (v.group !== 'photo' && (v.group !== 'detail' || name === 'inverter')) {
        // Widen the lens in portrait. Moving hundreds of metres away would put the
        // mobile overview inside the satellite terrain's atmospheric fade.
        fov = 2 * Math.atan(Math.tan(fov * DEG / 2) * this.fitFactor()) / DEG;
      }
    }
    const s = new THREE.Spherical().setFromVector3(dir);
    return { target, theta: s.theta, phi: Math.max(1e-4, s.phi), dist, fov, ortho: !!v.ortho, clip: v.clip || 0, drone: !!v.drone };
  }

  cancelAnim() {
    if (this.anim) { const a = this.anim; this.anim = null; this.controls.enabled = true; a.resolve && a.resolve(false); }
  }

  /** Animate to a preset view. Returns a Promise resolved when arrived. */
  flyTo(name, { duration = 1.2, instant = false } = {}) {
    const v = VIEWS[name];
    const to = this.viewState(name);
    if (!to) return Promise.resolve(false);
    this.cancelAnim();
    if (this.controls.autoRotate && !to.drone) { this.controls.autoRotate = false; this._emit('drone', false); }
    // Residual drag or drone damping would rotate a calibrated pose after arrival.
    this.controls._sphericalDelta.set(0,0,0);
    this.controls._panOffset.set(0,0,0);
    this.setMode(to.ortho ? 'ortho' : 'persp');
    this.currentView = name; this._emit('view', name);
    const from = this.getState();
    if (this.mode === 'ortho') {
      this.ortho.near = to.clip ? Math.max(1, ORTHO_STANDOFF - to.clip) : 1;
      this.ortho.far = to.clip ? ORTHO_STANDOFF + ELEV_DEPTH : ORTHO_FAR;
      this.ortho.updateProjectionMatrix();
    }
    // shortest theta path
    let dTheta = to.theta - from.theta;
    while (dTheta > Math.PI) dTheta -= 2 * Math.PI;
    while (dTheta < -Math.PI) dTheta += 2 * Math.PI;
    // plan view: theta is irrelevant at phi≈0 — force north-up (theta 0)
    if (v.plan) dTheta = -from.theta + Math.round(from.theta / (2 * Math.PI)) * 2 * Math.PI;
    return new Promise((resolve) => {
      const a = { from, to, dTheta, t: 0, duration: instant ? 0 : duration, resolve, drone: to.drone };
      this.anim = a;
      this.controls.enabled = false;
      if (instant) this._step(1e9);
    });
  }

  _step(dt) {
    const a = this.anim; if (!a) return;
    a.t = a.duration > 0 ? Math.min(1, a.t + dt / a.duration) : 1;
    const k = easeInOut(a.t);
    const f = a.from, t = a.to;
    // arc the camera up a little during long moves for a nicer "flight"
    const st = {
      target: f.target.clone().lerp(t.target, k),
      theta: f.theta + a.dTheta * k,
      phi: f.phi + (t.phi - f.phi) * k,
      dist: Math.exp(Math.log(f.dist) + (Math.log(t.dist) - Math.log(f.dist)) * k),
      fov: f.fov + (t.fov - f.fov) * k,
    };
    this.applyState(st);
    if (a.t >= 1) {
      this.anim = null;
      this.controls.enabled = true;
      this.controls.update();
      if (a.drone) { this.controls.autoRotate = true; this._emit('drone', true); }
      a.resolve(true);
    }
  }

  stopDrone() { if (this.controls.autoRotate) { this.controls.autoRotate = false; this._emit('drone', false); } }

  /** Fly to an arbitrary point (e.g. a module), looking from the current direction. */
  focusOn(worldPoint, dist, { duration = 0.5 } = {}) {
    this.cancelAnim();
    this.stopDrone();
    if (this.mode === 'ortho' && this.camera.position.clone().sub(this.controls.target).normalize().y < 0.95) this.setMode('persp');
    const from = this.getState();
    const to = { ...from, target: worldPoint.clone(), dist: dist ?? Math.max(12, from.dist / 2),
      phi: dist === undefined ? from.phi : Math.min(from.phi, 1.05) };
    this.currentView = null; this._emit('view', null);
    return new Promise((resolve) => {
      this.anim = { from, to, dTheta: 0, t: 0, duration, resolve };
      this.controls.enabled = false;
    });
  }

  /** Returns true while the camera is moving. */
  update(dt) {
    let moving = false;
    if (this.anim) { this._step(dt); moving = true; } else moving = this.controls.update(dt);
    // never go below ground
    const cam = this.camera;
    if (cam.position.y < 0.45) { cam.position.y = 0.45; cam.lookAt(this.controls.target); }
    if (this.controls.target.y < -2) this.controls.target.y = -2;
    // keep the target near the site
    const t = this.controls.target;
    const R = 120;
    if (Math.abs(t.x - x) > R || Math.abs(t.z + y) > R) { t.x = THREE.MathUtils.clamp(t.x, x - R, x + R); t.z = THREE.MathUtils.clamp(t.z, -y - R, -y + R); }
    return moving || this.controls.autoRotate;
  }

  /** Heading of the view (deg clockwise from north) for the compass. */
  heading() {
    const e = this.camera.matrixWorld.elements;
    const fwd = new THREE.Vector3(-e[8], -e[9], -e[10]);
    const up = new THREE.Vector3(e[4], e[5], e[6]);
    const g = Math.abs(fwd.y) < 0.97 ? fwd : up;
    return Math.atan2(g.x, -g.z) / DEG;
  }
}
