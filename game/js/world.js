import * as THREE from 'three';
import RAPIER from '../vendor/rapier.mjs';
import { px2w, FLOOR_W, FLOOR_L, F, DESIGN_W, DESIGN_H, CAM_H, CAM_Z } from './camera.js';
import * as T from './textures.js';
import { makeAnimal, walkCycle } from './models.js';

export const GRAVITY = 40;                    // d/s^2 (tuned against the video's fall/roll timing)
export const MAX_LAUNCH = 120;                 // d/s, measured top shot speed ~30
export const ROLL_RES = 0.35;                 // d/s^2 constant rolling-resistance deceleration, measured from the video (3.0 s roll-out of a 27 d/s shot)
export const TICK_HZ = 20;                    // timer ticks per second (measured 20.05/s)
export const SPIN_PERIOD = 5.0, SPIN_ON = 2.47, SPIN_OMEGA = 7.05; // measured per frame (stages 4/5/9): on for ~2.47 s every 5 s, 7.05 rad/s (403 deg/s); at the end of the on-phase the bar snaps back to its rest pose
export const HOLE_SIZE = 2.07, FLOOR_DEPTH = 6;
// Gentle dish around every hole (Round 10, measured from the floor shading + ball tracks near holes in the video):
// constant slope tan(10 deg) over the first 2.0 u outside the hole edge, then the slope fades to 0 at 3.7 u (dish radius from the hole centre ~4.7 u, rim depth 0.5 u).
export const DISH = { s: 0.176, flat: 2.0, ramp: 1.7 };
export function dishDepth(dm) { const R = DISH.flat + DISH.ramp; if (dm >= R) return 0; if (dm <= DISH.flat) return -(DISH.s * (DISH.flat - dm) + DISH.s * DISH.ramp / 2); const t = R - dm; return -(DISH.s * t * t / (2 * DISH.ramp)); }
export const DISH_RIM = dishDepth(0);
// shading baked from the video: darker on the NW side of a dish, brighter on the SE side (ratio of floor brightness, sRGB)
export function dishShade(dm, ang) { const R = DISH.flat + DISH.ramp; if (dm >= R) return 1; const f = dm <= 1.4 ? 1 : 0.5 * (1 + Math.cos(Math.PI * (dm - 1.4) / (R - 1.4))); return 1 + f * (0.10 * Math.cos(ang - Math.PI / 4) - 0.025); }
export const MARKER_R = 2.37;               // radius of the black pointer sphere (video: 82 px diameter at px y 412 = sphere resting on the floor)
export const DENS_BALL = 1, DENS_BOX = 1;                 // Round 11: objects are light (video); the Round-10 x3/x6 increase is reverted (balls and boxes back to the Round-9 masses, relative weights unchanged)

// Ball kinds: differ only by physical parameters (size, density, restitution, friction, damping) and colour.
export const BALL_TYPES = {
  white:  { r: 0.5,  dens: 1.0, rest: 0.55, fric: 0.05, ld: 0, ad: 0, color: 0xf6f6f6, shin: 70, label: 'white' },
  blue:   { r: 0.5,  dens: 4.0, rest: 0.60, fric: 0.05, ld: 0, ad: 0, color: 0xa6e6e2, shin: 90, label: 'light-blue' },
  dark:   { r: 0.5,  dens: 2.6, rest: 0.40, fric: 0.05, ld: 0, ad: 0, color: 0x3b3b3e, shin: 120, label: 'dark steel' },
  silver: { r: 0.85, dens: 2.0, rest: 0.45, fric: 0.05, ld: 0, ad: 0, color: 0xa4a6a8, shin: 12, label: 'silver' },
  big:    { r: 1.0,  dens: 1.0, rest: 0.50, fric: 0.05, ld: 0, ad: 0, color: 0xf2f2f2, shin: 60, label: 'big white' },
  table:  { r: 0.72, dens: 1.0, rest: 0.50, fric: 0.05, ld: 0, ad: 0, color: 0xf2f2f2, shin: 60, label: 'table white' },
  giant:  { r: 2.9,  dens: 0.9, rest: 0.50, fric: 0.05, ld: 0, ad: 0, color: 0xf6f6f6, shin: 50, label: 'giant', tex: 'dimple' },
  pearl:  { r: 0.72, dens: 1.0, rest: 0.50, fric: 0.05, ld: 0, ad: 0, color: 0xf2f2f2, shin: 60, label: 'x' }
};
const ballGeo = new THREE.SphereGeometry(1, 28, 18);

export async function initPhysics() { await RAPIER.init(); return RAPIER; }

// keyframes [t, x, z] -> retimed so no segment is faster than vmax (world units/s), plus Hermite tangents [.., vx, vz] (zero at the ends and at stops)
function smoothTrack(K, vmax) {
  const T = K.map(k => k.slice()); for (let i = 1; i < T.length; i++) { const d = Math.hypot(T[i][1] - T[i - 1][1], T[i][2] - T[i - 1][2]); const dtMin = d / (vmax * 0.6); if (T[i][0] - T[i - 1][0] < dtMin) T[i][0] = T[i - 1][0] + dtMin; }
  for (let i = 0; i < T.length; i++) {
    if (i === 0 || i === T.length - 1) { T[i][3] = 0; T[i][4] = 0; continue; }
    const p = T[i - 1], n = T[i + 1], dt = n[0] - p[0];
    const still = Math.hypot(T[i][1] - p[1], T[i][2] - p[2]) < 1e-6 || Math.hypot(n[1] - T[i][1], n[2] - T[i][2]) < 1e-6;
    let vx = still || dt <= 0 ? 0 : (n[1] - p[1]) / dt, vz = still || dt <= 0 ? 0 : (n[2] - p[2]) / dt; const sp = Math.hypot(vx, vz), cap = vmax * 0.7; if (sp > cap) { vx *= cap / sp; vz *= cap / sp; } T[i][3] = vx; T[i][4] = vz;
  }
  return T;
}
export class Stage {
  constructor(id, def, opt = {}) {
    this.id = id; this.def = def; this.physics = opt.physics !== false;
    this.group = new THREE.Group(); this.strip = new THREE.Group(); // strip: layer-1 only objects
    this.items = [];       // dynamic items {body, mesh, kind, pick, type, n, hit}
    this.movers = [];      // kinematic spinners
    this.animals = [];
    this.holes = [];
    this.popups = [];
    this.rand = (() => { let a = (0x9e3779b9 ^ (id * 2654435761)) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })(); // seeded: simulation is deterministic
    this.score = 0; this.shotUsed = false; this.ticks = 0; this.over = false; this.time = 0;
    this.restTimer = 0; this.spawnQueue = []; this.pendingLabels = [];
    this.holeEvents = []; this.drops = [];
    this.build();
  }
  W(px, py, H = 0) { return px2w(px, py, H); }
  build() {
    const d = this.def;
    if (this.physics) {
      this.world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
      this.world.timestep = 1 / 60;
      this.world.integrationParameters.numSolverIterations = 8;
    }
    this.buildFloor();
    this.buildBoundary();
    this.buildEnvironment();
    (d.holes || []).forEach(h => { const [x, z] = this.W(h[0], h[1], DISH_RIM); this.holes.push({ x: x, z: z, v: h[2] }); });
    this.holes.forEach(h => this.holePit(h));
    this.addDecals();
    if (d.ruins) this.buildRuins();
    if (d.pinball) this.buildPinball();
    if (d.pads) d.pads.forEach(p => { const [x, z] = this.W(p[0], p[1], 0.1); this.addBox({ x, y: 0.12, z, sx: 0.95, sy: 0.24, sz: 0.95, mat: 'white', dyn: false }); });
    if (d.blocks) d.blocks.forEach(b => this.addBlock(b));
    if (d.arcs) d.arcs.forEach(a => this.addArc(a));
    if (d.ringBalls) { const rb = d.ringBalls, [cx, cz] = this.W(rb.c[0], rb.c[1]); for (const deg of rb.angles) { const a = deg * Math.PI / 180; this.addBall(cx + Math.cos(a) * rb.R, 0.5, cz + Math.sin(a) * rb.R, 'white'); } }
    if (d.arcsPx) { const [cx, cz] = this.W(d.arcsPx.c[0], d.arcsPx.c[1]); this.addArc([cx, cz, d.arcsPx.R, d.arcsPx.a0, d.arcsPx.a1, 2.4, 0.8, 'dwood']); }
    if (d.crate) { const [x, z] = this.W(d.crate[0], d.crate[1], 0.6); this.addBox({ x, y: 0.4, z, sx: 4.4, sy: 0.8, sz: 3.0, ry: 0.35, mat: 'wood', dyn: false, ramp: true }); }
    (d.bars || []).forEach(b => this.addBar(b));
    (d.balls || []).forEach(b => this.addBallPx(b[0], b[1], b[2] || 'white'));

    if (d.player) this.addBallPx(d.player[0], d.player[1], d.player[2] || 'dark');
    this.buildMarker();
    (d.cubes || []).forEach(c => this.addCube(c));
    (d.animals || []).forEach(a => this.addAnimal(a));
    if (d.cubeStyle === 'float') this.addCubeShadows();
    if (this.physics) { this.holdAll(); this.findSupports(); }
  }
  // ---------- static scenery ----------
  mat(name) {
    const c = this._m || (this._m = {});
    if (c[name]) return c[name];
    let m;
    switch (name) {
      case 'white': m = new THREE.MeshLambertMaterial({ color: 0xf4f4f0 }); break;
      case 'wood': m = new THREE.MeshLambertMaterial({ map: T.woodTexture() }); break;
      case 'dwood': m = new THREE.MeshLambertMaterial({ map: T.darkWoodTexture() }); break;
      case 'stone': m = new THREE.MeshLambertMaterial({ map: T.stoneTexture(), color: 0xdddddd }); break;
      case 'grey': m = new THREE.MeshLambertMaterial({ color: 0x8d9080 }); break;
      case 'cream': m = new THREE.MeshLambertMaterial({ color: 0xfdf0b0 }); break;
      case 'beige': m = new THREE.MeshLambertMaterial({ color: 0xe8dcb8 }); break;
      case 'dark': m = new THREE.MeshLambertMaterial({ color: 0x4a4030 }); break;
      case 'yellow': m = new THREE.MeshLambertMaterial({ color: 0xe8d070 }); break;
      case 'barside': m = new THREE.MeshLambertMaterial({ color: 0x5b4a2c }); break;
      case 'rodside': m = new THREE.MeshLambertMaterial({ color: 0xcfc9b0 }); break;
      case 'pit': m = new THREE.MeshLambertMaterial({ color: 0x40281a, side: THREE.DoubleSide }); break;
      case 'pitbot': m = new THREE.MeshBasicMaterial({ color: 0x0e0804 }); break;
      case 'ring': m = new THREE.MeshBasicMaterial({ color: 0xffffff }); break;
      default: m = new THREE.MeshLambertMaterial({ color: 0xcccccc });
    }
    return c[name] = m;
  }
  buildFloor() {
    const d = this.def, ext = d.extendNear || 0;
    const zf = -FLOOR_L / 2, zn = FLOOR_L / 2 + ext, hw = FLOOR_W / 2;
    this.zFar = zf; this.zNear = zn; this.hw = hw;
    // floor = one grid mesh: holes cut out, smooth dish around every hole (visible mesh and physics trimesh are the same surface)
    const holesW = (d.holes || []).map(h => this.W(h[0], h[1], DISH_RIM)), SH = HOLE_SIZE / 2, DR = DISH.flat + DISH.ramp + SH + 0.1;
    const PAT = DISH.flat + DISH.ramp + SH + 0.06; // half size of the square patch that carries the dish (the rest of the floor stays flat and coarse)
    const hY = (x, z) => { let y = 0; for (const [hx, hz] of holesW) { y += dishDepth(Math.max(Math.hypot(x - hx, z - hz) - SH, 0)); } return y; };
    const hShade = (x, z) => { let m = 1; for (const [hx, hz] of holesW) { const dm = Math.max(Math.hypot(x - hx, z - hz) - SH, 0); if (dm < DISH.flat + DISH.ramp) m *= dishShade(dm, Math.atan2(z - hz, x - hx)); } return m; };
    // grid(step): flat floor as a few big quads + a fine lattice (spacing `step`) inside each dish patch; holes cut out exactly (all coplanar at the patch borders)
    const grid = (step, flat) => {
      const G = { v: [], c: [], u: [], n: [], i: [], id: new Map(), edges: holesW.map(() => ({})) };
      G.GV = (x, z) => { const k = x.toFixed(4) + '|' + z.toFixed(4); if (G.id.has(k)) return G.id.get(k); const y = flat ? 0 : hY(x, z), sh = Math.pow(hShade(x, z), 2.2), n = G.v.length / 3; G.v.push(x, y, z); G.c.push(sh, sh, sh); G.u.push(x, -z); G.n.push(0, 1, 0); G.id.set(k, n); return n; };
      const quad = (x0, z0, x1, z1) => { if (x1 - x0 < 0.01 || z1 - z0 < 0.01) return; const a0 = G.GV(x0, z0), b0 = G.GV(x1, z0), c0 = G.GV(x1, z1), d0 = G.GV(x0, z1); G.i.push(a0, d0, c0, a0, c0, b0); };
      const uniq = (arr, lo, hi) => [...new Set(arr.map(v => +Math.min(hi, Math.max(lo, v)).toFixed(4)))].sort((p, q) => p - q);
      const cx = uniq([-hw, hw, ...holesW.flatMap(([x]) => [x - PAT, x + PAT])], -hw, hw), cz = uniq([zf, zn, ...holesW.flatMap(([, z]) => [z - PAT, z + PAT])], zf, zn);
      const inPatch = (x, z) => holesW.findIndex(([hx, hz]) => Math.abs(x - hx) < PAT && Math.abs(z - hz) < PAT);
      for (let i = 0; i < cx.length - 1; i++) for (let j = 0; j < cz.length - 1; j++) if (inPatch((cx[i] + cx[i + 1]) / 2, (cz[j] + cz[j + 1]) / 2) < 0) quad(cx[i], cz[j], cx[i + 1], cz[j + 1]);
      const lat = (lo, hi, e0, e1) => { let a = [lo]; for (let k = 1; lo + k * step < hi - step * 0.3; k++) a.push(lo + k * step); a.push(hi); const tol = Math.min(0.12, step * 0.3); for (const e of [e0, e1]) { a = a.filter(v => Math.abs(v - e) > tol); a.push(e); } return uniq(a, lo, hi); };
      holesW.forEach(([hx, hz], k) => {
        const xs = lat(Math.max(hx - PAT, -hw), Math.min(hx + PAT, hw), hx - SH, hx + SH), zs = lat(Math.max(hz - PAT, zf), Math.min(hz + PAT, zn), hz - SH, hz + SH);
        G.edges[k] = { xs, zs };
        for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) { const mx = (xs[i] + xs[i + 1]) / 2, mz = (zs[j] + zs[j + 1]) / 2; if (Math.abs(mx - hx) < SH && Math.abs(mz - hz) < SH) continue; quad(xs[i], zs[j], xs[i + 1], zs[j + 1]); }
      });
      return G;
    };
    this.hY = hY; const vis = grid(0.25);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(vis.v, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(vis.c, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(vis.u, 2)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(vis.n, 3)); geo.setIndex(vis.i);
    const ft = T.floorTexture(d.floor === 'dark' ? 'dark' : 'olive').clone(); ft.needsUpdate = true; ft.repeat.set(0.18, 0.18);
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: ft, vertexColors: true }));
    mesh.position.y = 0; this.group.add(mesh);
    if (d.pinball) { // lighter ball-return strip at the near end, as in the video
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR_W, 1.6), new THREE.MeshLambertMaterial({ color: 0x57782f }));
      strip.rotation.x = -Math.PI / 2; strip.position.set(0, 0.01, zn - 0.8); this.group.add(strip);
    }
    if (this.physics) {
      this.holes0 = holesW;
      // physics floor: flat trimesh with real pit walls (a fine dish trimesh made fast balls stutter); the dish itself acts as the slope force g*grad(h) on everything resting in it (see dishForce)
      const ph = grid(1e6, true), verts = ph.v.slice(), idx = ph.i.slice(), vid = new Map();
      const V = (x, y, z) => { const k = x.toFixed(4) + '|' + y + '|' + z.toFixed(4); if (!vid.has(k)) { vid.set(k, verts.length / 3); verts.push(x, y, z); } return vid.get(k); };
      this.holes0.forEach(([hx, hz], hk) => {
        const sh = HOLE_SIZE / 2, D = FLOOR_DEPTH, C = [[hx - sh, hz - sh], [hx + sh, hz - sh], [hx + sh, hz + sh], [hx - sh, hz + sh]];
        const along = (arr, lo, hi) => arr.filter(v => v >= lo - 1e-4 && v <= hi + 1e-4);
        for (let k = 0; k < 4; k++) { // walls follow every floor-edge vertex (the dish rim height varies slightly along the edge)
          const [x0, z0] = C[k], [x1, z1] = C[(k + 1) % 4]; let pts;
          if (Math.abs(z0 - z1) < 1e-6) { pts = along(ph.edges[hk].xs, Math.min(x0, x1), Math.max(x0, x1)).map(x => [x, z0]); if (x1 < x0) pts.reverse(); }
          else { pts = along(ph.edges[hk].zs, Math.min(z0, z1), Math.max(z0, z1)).map(z => [x0, z]); if (z1 < z0) pts.reverse(); }
          for (let q = 0; q < pts.length - 1; q++) { const [ax, az] = pts[q], [bx, bz] = pts[q + 1]; const a = ph.GV(ax, az), b = ph.GV(bx, bz), c = V(bx, -D, bz), d = V(ax, -D, az); idx.push(a, b, c, a, c, d); }
        }
      });
      const tm = RAPIER.ColliderDesc.trimesh(new Float32Array(verts), new Uint32Array(idx), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES_TWO_SIDED);
      this.world.createCollider(tm.setFriction(0.4).setRestitution(0.3), this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()));
      const pb = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -FLOOR_DEPTH - 0.5, (zf + zn) / 2));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(hw, 0.5, (zn - zf) / 2).setFriction(0.8).setRestitution(0.1), pb);
      if (d.outerGround) { // the board sits in a larger meadow: solid ground beside the board (video f246: the matrix ball rests there)
        for (const sx of [-1, 1]) this.world.createCollider(RAPIER.ColliderDesc.cuboid(10, 0.5, (zn - zf) / 2 + 10).setTranslation(sx * (hw + 10), -0.5, (zf + zn) / 2).setFriction(0.6).setRestitution(0.3));
        this.world.createCollider(RAPIER.ColliderDesc.cuboid(hw + 20, 0.5, 6).setTranslation(0, -0.5, zf - 6).setFriction(0.6).setRestitution(0.3));
      }
    }
  }
  holePit(h) {
    const s = HOLE_SIZE / 2, D = FLOOR_DEPTH, g = this.group;
    const wy = (DISH_RIM - D) / 2, wh = D + DISH_RIM; // walls start at the dish rim
    const sides = [[0, wy, -s, HOLE_SIZE, wh, 0], [0, wy, s, HOLE_SIZE, wh, 0], [-s, wy, 0, HOLE_SIZE, wh, Math.PI / 2], [s, wy, 0, HOLE_SIZE, wh, Math.PI / 2]];
    sides.forEach(([dx, dy, dz, w, hgt, ry]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hgt), this.mat('pit'));
      m.position.set(h.x + dx, dy, h.z + dz); m.rotation.y = ry; g.add(m);
    });
    const bot = new THREE.Mesh(new THREE.PlaneGeometry(HOLE_SIZE, HOLE_SIZE), this.mat('pitbot'));
    bot.rotation.x = -Math.PI / 2; bot.position.set(h.x, -D, h.z); g.add(bot);
  }
  buildBoundary() {
    const hw = this.hw, zf = this.zFar, zn = this.zNear, H = 60, t = 3;
    const wall = (x, z, sx, sz) => {
      if (this.physics) {
        const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, H / 2 - FLOOR_DEPTH, z));
        this.world.createCollider(RAPIER.ColliderDesc.cuboid(sx / 2, H / 2, sz / 2).setFriction(0.3).setRestitution(0.55).setCollisionGroups(0x0002FFFB), b);
      }
      if (z > this.zNear) return; // the near wall is not drawn for the strip camera
      // tall dark-grass walls are only visible to the strip camera (layer 1)
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, 22, sz), new THREE.MeshBasicMaterial({ map: this.grassWall(sx, sz), color: 0xffffff }));
      m.position.set(x, 11, z); m.layers.set(1); this.strip.add(m);
    };
    wall(-hw - t / 2, (zf + zn) / 2, t, zn - zf + 2 * t); wall(hw + t / 2, (zf + zn) / 2, t, zn - zf + 2 * t);
    wall(0, zf - t / 2, FLOOR_W + 2 * t, t); wall(0, zn + t / 2, FLOOR_W + 2 * t, t);
    // wide lawn beyond walls + sky for the strip view
    const sh = new THREE.Shape(); sh.moveTo(-200, -200); sh.lineTo(200, -200); sh.lineTo(200, 200); sh.lineTo(-200, 200); sh.closePath();
    const hole = new THREE.Path(); const x0 = -hw - t, x1 = hw + t, y0 = -(zn + t), y1 = -(zf - t);
    hole.moveTo(x0, y0); hole.lineTo(x0, y1); hole.lineTo(x1, y1); hole.lineTo(x1, y0); hole.closePath(); sh.holes.push(hole);
    const lawn = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ map: this.grassWall(80, 80), color: 0xffffff }));
    lawn.rotation.x = -Math.PI / 2; lawn.position.set(0, 22, 0); lawn.layers.set(1); this.strip.add(lawn);
  }
  grassWall(sx, sz) {
    const t = T.darkGrassTexture().clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, Math.max(sx, sz) / 8), Math.max(1, 22 / 8)); return t;
  }
  buildEnvironment() {
    const col = this.def.env || 'L';
    const t = T.envTexture(col);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(80, 70), new THREE.MeshBasicMaterial({ map: t }));
    m.rotation.x = -Math.PI / 2; m.renderOrder = -1;
    // the photo-plane sits below the deepest point of the hole dishes (-0.5); it is scaled about the camera so the image stays pixel-aligned
    const EY = DISH_RIM - 0.15, sc = (CAM_H - EY) / (CAM_H + 0.03); m.scale.setScalar(sc); m.position.set(0, EY, CAM_Z + ((-44 + 26) / 2 - CAM_Z) * sc);
    this.env = m; this.group.add(m);
  }
  // ---------- generic bodies ----------
  addBox(o) {
    const { x, y, z, sx, sy, sz, ry = 0, mat = 'white', dyn = false, dens = 1, pick = true, kind = 'box', fric = 0.5, rest = 0.3, groups, rep } = o;
    const geo = new THREE.BoxGeometry(sx, sy, sz);
    let material = mat === 'brick' ? null : this.mat(mat);
    if (mat === 'stone') { material = material.clone(); material.map = material.map.clone(); material.map.needsUpdate = true; material.map.repeat.set(rep ? rep[0] : Math.max(1, sx / 2.2), rep ? rep[1] : Math.max(1, sy / 2.2)); }
    if (mat === 'stone' && o.faceTex !== undefined) { // giant slab: each face gets its own tile repeat/rotation (video: vertical stones on the side, horizontal courses on top)
      const mk = (w, h, rot) => { const m = this.mat('stone').clone(); m.map = m.map.clone(); m.map.needsUpdate = true; m.map.center.set(0.5, 0.5); m.map.rotation = rot; const q = Math.abs(rot) > 1; m.map.repeat.set(Math.max(0.5, (q ? h : w) / 8.5), Math.max(0.5, (q ? w : h) / 4.3)); return m; };
      const r = o.faceTex; material = [mk(sz, sy, r), mk(sz, sy, r), mk(sx, sz, r + Math.PI / 2), mk(sx, sz, r + Math.PI / 2), mk(sx, sy, r + Math.PI / 2), mk(sx, sy, r + Math.PI / 2)];
    }
    if (mat === 'brick') {
      const side = new THREE.MeshLambertMaterial({ map: T.brickTexture().clone() }); side.map.needsUpdate = true; side.map.repeat.set(Math.max(1, sx / 1.6), Math.max(1, sy / 1.6));
      const top = new THREE.MeshLambertMaterial({ map: T.stoneTopTexture() }), sideE = new THREE.MeshLambertMaterial({ map: T.brickTexture() });
      material = [sideE, sideE, top, sideE, side, side];
    }
    const mesh = new THREE.Mesh(geo, material); mesh.position.set(x, y, z); mesh.rotation.y = ry; this.group.add(mesh);
    if (!this.physics) return { mesh };
    const q = { x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) };
    const bd = (dyn ? RAPIER.RigidBodyDesc.dynamic().setLinearDamping(0.3).setAngularDamping(0.6).setCcdEnabled(true) : RAPIER.RigidBodyDesc.fixed())
      .setTranslation(x, y, z).setRotation(q);
    const body = this.world.createRigidBody(bd);
    const cd = RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setDensity(dens * DENS_BOX).setFriction(fric).setRestitution(rest); if (groups !== undefined) cd.setCollisionGroups(groups);
    this.world.createCollider(cd, body);
    // every box-like object is launchable: scenery that is fixed at rest ('latent') turns into a dynamic body only when the player takes it (see wake())
    const it = { body, mesh, kind, dyn, pick, latent: !dyn, type: mat, size: [sx, sy, sz], dens: dens * DENS_BOX };
    if (o.nopick) it.pick = false;
    this.items.push(it);
    return it;
  }
  addBlock(b) {
    const [px, py, w, dd, h, ang = 0, mat = 'white', dyn = false] = b; const [x, z] = this.W(px, py, h / 2);
    return this.addBox({ x, y: h / 2, z, sx: w, sy: h, sz: dd, ry: ang * Math.PI / 180, mat, dyn, dens: 1.2 });
  }
  addArc([cx, cz, R, a0, a1, h = 3, th = 0.7, mat = 'dwood']) {
    const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / 12)); const seg = (Math.abs(a1 - a0) * Math.PI / 180 * R) / n * 1.05;
    for (let i = 0; i < n; i++) {
      const a = (a0 + (a1 - a0) * (i + 0.5) / n) * Math.PI / 180;
      this.addBox({ x: cx + Math.cos(a) * R, y: h / 2, z: cz + Math.sin(a) * R, sx: seg, sy: h, sz: th, ry: -a - Math.PI / 2, mat, dyn: false, rest: 0.4 });
    }
  }
  addBar(b) {
    const [px, py, len, ang, mat = 'cream'] = b;
    const sty = mat === 'plank' ? { th: 0.9, hh: 1.5 } : mat === 'rod' ? { th: 0.22, hh: 0.45 } : mat === 'stick' ? { th: 0.6, hh: 0.8 } : (mat === 'grey' || mat === 'wood' || mat === 'dark') ? { th: 0.8, hh: 0.6 } : { th: 0.7, hh: 0.9 };
    const th = sty.th, hh = sty.hh; const [x, z] = this.W(px, py, hh / 2);
    const mats = (mat === 'cream' || mat === 'plank' || mat === 'rod' || mat === 'stick')
      ? (() => { const side = this.mat(mat === 'rod' ? 'rodside' : 'barside'), top = this.mat(mat === 'rod' ? 'ring' : 'cream'); return [side, side, top, side, side, side]; })()
      : this.mat(mat);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, hh, th), mats); mesh.position.set(x, hh / 2, z); this.group.add(mesh);
    const rec = { mesh, ang0: ang * Math.PI / 180, ang: ang * Math.PI / 180, x, z, hh, len, kind: 'bar' };
    mesh.rotation.y = rec.ang;
    if (this.physics) {
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, hh / 2, z));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(len / 2, hh / 2, th / 2).setFriction(0.3).setRestitution(0.6), body);
      rec.body = body; body.setNextKinematicRotation({ x: 0, y: Math.sin(rec.ang / 2), z: 0, w: Math.cos(rec.ang / 2) });
      rec.item = { body, mesh, kind: 'bar', dyn: false, latent: true, mover: rec, pick: true, type: 'bar', size: [len, hh, th], dens: DENS_BOX };
      this.items.push(rec.item);
    }
    this.movers.push(rec); return rec;
  }
  // flat painted decals (no physics): ovals with the hole cut-outs, rectangles
  addDecals() {
    const d = this.def, g = this.group;
    (d.ovals || []).forEach(o => {
      const [cx, cz, rx, rz, col, y = 0.02] = o; const sh = new THREE.Shape();
      sh.absellipse(cx, -cz, rx, rz, 0, Math.PI * 2, false);
      this.holes.forEach(h => { if (((h.x - cx) / rx) ** 2 + ((h.z - cz) / rz) ** 2 < 1.1) { const s = HOLE_SIZE / 2, p = new THREE.Path(); p.moveTo(h.x - s, -(h.z - s)); p.lineTo(h.x - s, -(h.z + s)); p.lineTo(h.x + s, -(h.z + s)); p.lineTo(h.x + s, -(h.z - s)); p.closePath(); sh.holes.push(p); } });
      const m = new THREE.Mesh(new THREE.ShapeGeometry(sh, 48), new THREE.MeshLambertMaterial({ color: col })); m.rotation.x = -Math.PI / 2; m.position.y = y; g.add(m);
    });
    (d.rects || []).forEach(r => {
      const [x0, z0, x1, z1, col, y = 0.03] = r;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshLambertMaterial({ color: col })); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); g.add(m);
    });
  }
  // The black patterned sphere is NOT an object: it is the pointer marker of the pull (video, all played stages). It pops in from the camera side
  // (diameter ~2.6x -> 1x in 0.2 s) at a rest spot, follows the pull of the player, and vanishes on release. No collider, never launched, never counted.
  buildMarker() {
    if (!this.physics) return; const d = this.def, R = MARKER_R, px = d.marker || [452, 330];
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 28), new THREE.MeshLambertMaterial({ map: T.matrixTexture(), color: 0xe0e0e0 }));
    mesh.rotation.x = 0.5; mesh.visible = false; mesh.renderOrder = 5; this.group.add(mesh); // pole tilted towards the camera as in the video
    const [x, z] = this.W(px[0], px[1], R);
    this.marker = { mesh, x, z, rx: x, rz: z, t: d.markerT || 1.5, state: 'wait', t0: 0, dur: 0.23, near: 0.55 };
  }
  markerDrag(x, z) { const m = this.marker; if (!m || m.state === 'gone') return; m.state = 'drag'; m.x = x; m.z = z; m.mesh.visible = true; m.mesh.position.set(x, MARKER_R, z); }
  markerRest() { const m = this.marker; if (!m || m.state === 'gone') return; m.state = 'rest'; m.x = m.rx; m.z = m.rz; m.mesh.visible = true; m.mesh.position.set(m.rx, MARKER_R, m.rz); }
  markerHide() { const m = this.marker; if (!m) return; m.state = 'gone'; m.mesh.visible = false; }
  updateMarker() {
    const m = this.marker; if (!m) return;
    if (m.state === 'wait' && this.time >= m.t) { m.state = 'pop'; m.t0 = this.time; }
    if (m.state === 'pop') {
      const k = Math.min(1, (this.time - m.t0) / m.dur), e = (1 - k) * (1 - k), c = [0.075, CAM_H, CAM_Z], f = m.near * e, y = MARKER_R;
      m.mesh.visible = true; m.mesh.position.set(m.rx + (c[0] - m.rx) * f, y + (c[1] - y) * f, m.rz + (c[2] - m.rz) * f);
      if (k >= 1) { m.state = 'rest'; m.mesh.position.set(m.rx, y, m.rz); }
    }
  }
  addBallPx(px, py, kind) {
    const bt = BALL_TYPES[kind] || BALL_TYPES.white; const [x, z] = this.W(px, py, bt.r);
    return this.addBall(x, bt.r, z, kind);
  }
  addBall(x, y, z, kind, vel) {
    const bt = Object.assign({}, BALL_TYPES[kind] || BALL_TYPES.white); if (this.def.ballRest && this.def.ballRest[kind] != null) bt.rest = this.def.ballRest[kind];
    if (this.def.ballDamp && this.def.ballDamp[kind]) { bt.ld = this.def.ballDamp[kind][0]; bt.ad = this.def.ballDamp[kind][1]; }
    const mat = new THREE.MeshPhongMaterial({ color: bt.color, shininess: bt.shin, specular: 0x888888 });
    if (bt.tex === 'matrix') mat.map = T.matrixTexture();
    if (bt.tex === 'dimple') mat.map = T.dimpleTexture();
    const mesh = new THREE.Mesh(ballGeo, mat); mesh.scale.setScalar(bt.r); mesh.position.set(x, y, z); this.group.add(mesh);
    if (!this.physics) return { mesh };
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(bt.ld).setAngularDamping(bt.ad).setCcdEnabled(true));
    if (vel) body.setLinvel(vel, true);
    this.world.createCollider(RAPIER.ColliderDesc.ball(bt.r).setDensity(bt.dens * DENS_BALL).setRestitution(bt.rest).setFriction(bt.fric).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min), body);
    const it = { body, mesh, kind: 'ball', type: kind, pick: true, dyn: true, r: bt.r, alive: true };
    this.items.push(it); return it;
  }
  addCube(c) {
    const [px, py, n] = c, float = this.def.cubeStyle === 'float';
    const size = float ? 3.0 : (this.def.cubeSize || 1.75), SYc = (!float && this.def.cubeFlat) ? this.def.cubeFlat : size, H = float ? 3.7 : SYc / 2;
    const [x, z] = this.W(px, py, H);
    const mats = [0, 1, 2, 3, 4, 5].map(i => (!float && i === 2) ? new THREE.MeshBasicMaterial({ map: T.numberTexture(n, false) }) : new THREE.MeshLambertMaterial({ map: T.numberTexture(n, false), emissive: 0x555555 }));
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, SYc, size), mats); mesh.position.set(x, H, z); this.group.add(mesh);
    if (!this.physics) return;
    const bd = float ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic().setLinearDamping(0.5).setAngularDamping(0.8).setCcdEnabled(true);
    const body = this.world.createRigidBody(bd.setTranslation(x, H, z));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(size / 2, SYc / 2, size / 2).setDensity(1.4 * DENS_BOX).setFriction(0.5).setRestitution(0.4), body);
    const it = { body, mesh, px: [px, py], float, kind: 'cube', n, hit: false, pick: true, latent: float, dyn: !float, size: [size, SYc, size], mats, half: size / 2 };
    this.items.push(it); if (float) (this.fixedCubes || (this.fixedCubes = [])).push(it);
    (this.cubes || (this.cubes = [])).push(it);
  }
  addCubeShadows() {
    const tex = T.shadowTexture();
    (this.cubes || []).forEach(c => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; const p = c.mesh.position; m.position.set(p.x + 1.6, 0.02, p.z - 0.1);
      // floating cubes: the video shadow sits below the cube, pulled toward the screen centre (least-squares fit over 6 cubes, stage 9 f4300, error <= 15 px)
      if (c.float) { const [cx, cy] = c.px; const [sx, sz] = this.W(cx - 0.257 * (cx - 450) + 2.3, cy * 0.802 + 140.6, 0.02); m.position.set(sx, 0.02, sz); }
      this.group.add(m);
    });
  }
  addAnimal(a) {
    const g = makeAnimal(a.kind); this.group.add(g); if (a.scale) { g.scale.multiplyScalar(a.scale); g.userData.hw *= a.scale; g.userData.hl *= a.scale; g.userData.hh *= a.scale; }
    const path = a.path.slice(); const [sx, sz] = this.W(a.px[0], a.px[1]);
    const rec = { g, path, i: 0, x: sx, z: sz, speed: a.speed, t: this.rand() * 5, ud: g.userData, kind: 'animal', moving: true };
    if (a.track) { // measured video track: [frame, px, py] keyframes, t0 = frame of play start; the kinematic body follows it (idle before the first key)
      rec.track = smoothTrack(a.track.map(([f, x, y]) => { const [wx, wz] = this.W(x, y, 0.4); return [(f - a.t0) / 30, wx, wz]; }), a.vmax || 7); rec.x = rec.track[0][1]; rec.z = rec.track[0][2]; rec.t = 0; if (a.rot0 != null) rec.rot = a.rot0; g.position.set(rec.x, 0, rec.z);
    }
    g.position.set(sx, 0, sz);
    if (this.physics) {
      const u = g.userData;
      rec.body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(sx, u.hh, sz));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(u.hw, u.hh, u.hl * 0.85).setFriction(0.4).setRestitution(0.3), rec.body);
    }
    this.animals.push(rec);
  }
  // ---------- special builders ----------
  buildRuins() {
    const d = this.def;
    const SH = d.stoneH || 3.0; const pts = d.stones.map(p => this.W(p[0], p[1], SH * 0.57));
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    this.ruinC = [cx, cz];
    const yaws = d.stones.map(p => p[2] || 0); let k = 0;
    pts.forEach(([x, z]) => {
      this.addBox({ x, y: SH / 2, z, sx: d.stones[k][3] || 3.1, sy: SH, sz: d.stones[k][4] || 0.85, ry: yaws[k++] * Math.PI / 180, mat: 'brick', dyn: true, dens: 1.3, groups: 0x0004FFFD, rest: 0.25 });
    });
    const ms = d.midStone, ds = d.diagStone;
    const [mx, mz] = this.W(ms[0], ms[1], SH * 0.57);
    this.addBox({ x: mx, y: SH / 2, z: mz, sx: ms[3] || 3.0, sy: SH, sz: ms[4] || 1.0, ry: (ms[2] || 0) * Math.PI / 180, mat: 'brick', dyn: true, dens: 1.3, groups: 0x0004FFFD });
    const [dx, dz] = this.W(ds[0], ds[1], SH * 0.57);
    this.addBox({ x: dx, y: SH / 2, z: dz, sx: ds[3] || 3.6, sy: SH, sz: ds[4] || 0.7, ry: (ds[2] === undefined ? 57.3 : ds[2]) * Math.PI / 180, mat: 'brick', dyn: true, dens: 1.3, groups: 0x0004FFFD });
    // white ring painted on the floor: runs through the ring stones (open towards the front)
    {
      const mat = this.mat('ring'); const order = pts.map((p, n) => ({ p, a: Math.atan2(p[1] - cz, p[0] - cx) })).sort((a, b) => a.a - b.a).map(o => o.p);
      // open gap at the bottom of the ring (largest angular gap)
      for (let n = 0; n < order.length - 1; n++) {
        const [x0, z0] = order[n], [x1, z1] = order[n + 1]; const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz);
        const a0 = Math.atan2(z0 - cz, x0 - cx), a1 = Math.atan2(z1 - cz, x1 - cx); if (a1 - a0 > 1.0) continue;
        const m = new THREE.Mesh(new THREE.BoxGeometry(len + 0.3, 0.04, 0.55), mat); m.position.set((x0 + x1) / 2, 0.03, (z0 + z1) / 2); m.rotation.y = -Math.atan2(dz, dx); this.group.add(m);
      }
    }
    // raised wooden table with its leg
    const tb = d.table, cs = tb.top.map(p => this.W(p[0], p[1], tb.H));
    const tx = cs.reduce((s, p) => s + p[0], 0) / 4, tz = cs.reduce((s, p) => s + p[1], 0) / 4;
    const tw = Math.abs(cs[1][0] - cs[0][0]), tl = Math.abs(cs[2][1] - cs[0][1]);
    const tableTop = this.addBox({ x: tx, y: tb.H - 0.2, z: tz, sx: tw, sy: 0.4, sz: tl, mat: 'wood', dyn: false, fric: 0.1 });
    const tableLeg = this.addBox({ x: tx + 0.2, y: (tb.H - 0.4) / 2, z: tz + tl / 2 - 0.2, sx: 1.2, sy: tb.H - 0.4, sz: 1.2, mat: 'dwood', dyn: false, fric: 0.1 });
    if (this.physics && tableTop && tableLeg) this.joinPair(tableLeg, tableTop); // the table is bolted to its pillar: once freed (hit) the whole table falls over together
    if (tableTop && tableLeg) tableLeg.wakeWith = [tableTop]; // the pillar carries the table: taking the pillar frees the top (and the balls on it) too
    d.tableBalls.forEach(b => { const [bx, bz] = this.W(b[0], b[1], tb.H + 0.8); this.addBallAt(bx, tb.H + 0.6, bz, b[2] === 'dark' ? 'dark' : 'table', 0.55); });
    // table balls sit on the table top
    this.tableTop = tb.H;
    // cream wall beside the slab, giant stone slab (right side) and the matrix ball standing on a low pillar
    const [px, pz] = this.W(d.pedestal[0], d.pedestal[1], 1.5);
    const cw = d.creamWall || [1.2, 3.0, 3.0, 0];
    this.addBox({ x: px, y: cw[1] / 2, z: pz, sx: cw[0], sy: cw[1], sz: cw[2], ry: cw[3] * Math.PI / 180, mat: 'beige', dyn: false });
    const SL = d.slabSize || [5.4, 6, 2.6]; const [sx2, sz2] = this.W(d.slab[0], d.slab[1], SL[1] / 2);
    this.addBox({ x: sx2, y: SL[1] / 2, z: sz2, sx: SL[0], sy: SL[1], sz: SL[2], ry: (d.slabYaw || 0) * Math.PI / 180, mat: 'stone', rep: d.slabRep, faceTex: d.slabTex, dyn: true, dens: 1.4, rest: 0.15, fric: 0.7 });
  }
  addBallAt(x, y, z, kind, r) {
    const bt = Object.assign({}, BALL_TYPES[kind]); if (r) bt.r = r; const key = kind + '_' + r; BALL_TYPES[key] = bt;
    return this.addBall(x, y, z, key);
  }
  buildPinball() {
    const d = this.def, g = this.group;
    // wooden arch: floor band plus two walls following the polyline
    const AO = (typeof window !== 'undefined' && window.__arch) || {}; const pts = d.arch.map(p => this.W(p[0], p[1] + (AO.dy || d.archDy || 0), 0)); const half = AO.half || d.archHalf || 1.75, wH = AO.h || d.archH || 2.2, wT = AO.t || d.archT || 0.5;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1]; const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), ang = Math.atan2(dz, dx);
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, nx = -dz / len, nz = dx / len;
      const band = new THREE.Mesh(new THREE.BoxGeometry(len + 0.3, 0.12, half * 2), this.mat('wood')); band.position.set(mx, 0.06, mz); band.rotation.y = -ang; g.add(band);
      for (const s of [-1, 1]) this.addBox({ x: mx + nx * half * s, y: wH / 2, z: mz + nz * half * s, sx: len + 0.35, sy: wH, sz: wT, ry: -ang, mat: s > 0 ? 'wood' : 'dwood', dyn: false, rest: 0.45 });
    }
    // pegs: short white cylinders lying flat on the board (measured from the video: [px,py,yawDeg,len])
    (d.pegs || []).forEach(p => {
      const R = 0.25, [x, z] = this.W(p[0], p[1], R); const yaw = (p[2] || 0) * Math.PI / 180, len = p[3] || 1.25;
      const geo = new THREE.CapsuleGeometry(R, Math.max(0.1, len - 2 * R), 3, 10); geo.rotateZ(Math.PI / 2);
      const m = new THREE.Mesh(geo, this.mat('white')); m.position.set(x, R, z); m.rotation.y = yaw; g.add(m);
      if (this.physics) {
        const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, R, z).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }));
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)); // capsule axis y -> x, then the body yaw
        this.world.createCollider(RAPIER.ColliderDesc.capsule(Math.max(0.05, (len - 2 * R) / 2), R).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setDensity(DENS_BOX).setRestitution(0.6).setFriction(0.2), b);
        this.items.push({ body: b, mesh: m, kind: 'peg', dyn: false, latent: true, pick: true, type: 'peg', size: [len, R * 2, R * 2], dens: DENS_BOX });
      }
    });
  }
  // ---------- simulation ----------
  spinOn(t) { return (t % SPIN_PERIOD) < SPIN_ON; }
  update(dt) {
    if (!this.physics) return;
    this.time += dt;
    const spin = this.spinOn(this.time + (this.def.spinPhase || 0));
    this.updateMarker();
    if (this.shotUsed && this.shotTime == null) this.shotTime = this.time;
    { const ph0 = (this.time + (this.def.spinPhase || 0)) % SPIN_PERIOD;
      this.movers.forEach(m => {
        // a bar whose sweep would hit a resting object waits at its rest pose until the shot, then starts its schedule from the beginning (nothing is pushed before the player acts)
        const gated = m.gate && this.shotTime == null, ph = m.gate && this.shotTime != null ? (this.time - this.shotTime + (this.def.spinPhase || 0)) % SPIN_PERIOD : ph0;
        const on = !gated && ph < SPIN_ON; m.ang = m.ang0 + (on ? SPIN_OMEGA * ph * (m.dir || 1) : 0);
        const q = { x: 0, y: Math.sin(m.ang / 2), z: 0, w: Math.cos(m.ang / 2) };
        if (m.wasOn && !on) m.body.setRotation(q, true); else m.body.setNextKinematicRotation(q); // the snap back is a teleport (no velocity)
        m.wasOn = on;
      }); }
    // rolling resistance: a ball rolling on the floor loses speed at a constant rate (linear and spin together)
    this.items.forEach(it => {
      if (it.kind !== 'ball' || !it.alive) return; const b = it.body, v = b.linvel(), p = b.translation(); const sp = Math.hypot(v.x, v.z);
      if (sp < 1e-3 || p.y > it.r + 0.2) return; const f = Math.max(0, sp - (it.rr || ROLL_RES) * dt) / sp;
      const nv = { x: v.x * f, y: v.y, z: v.z * f }; b.setLinvel(nv, true); const w = b.angvel(); b.setAngvel({ x: nv.z / it.r, y: w.y * f, z: -nv.x / it.r }, true); // spin follows the rolling condition (the engine clamps spin to ~47 rad/s, so friction cannot do it for fast balls)
    });
    this.animals.forEach(a => {
      if (a.track) {
        const T = a.track, tt = this.time; let k = 0; while (k < T.length - 1 && tt > T[k + 1][0]) k++;
        const A = T[k], B = T[Math.min(k + 1, T.length - 1)]; const h = B[0] - A[0], u = h > 0 ? Math.min(1, Math.max(0, (tt - A[0]) / h)) : 1;
        // cubic Hermite through the keyframes (tangents from the neighbours): smooth, no corners
        const u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
        const nx = h00 * A[1] + h10 * h * A[3] + h01 * B[1] + h11 * h * B[3], nz = h00 * A[2] + h10 * h * A[4] + h01 * B[2] + h11 * h * B[4], dx = nx - a.x, dz = nz - a.z;
        a.moving = Math.hypot(dx, dz) / dt > 0.15;
        if (Math.hypot(dx, dz) / dt > 0.3) { const want = Math.atan2(-dx, -dz); if (a.rot == null) a.rot = want; let d = want - a.rot; d = Math.atan2(Math.sin(d), Math.cos(d)); a.rot += d * Math.min(1, dt * 8); } // turn toward the direction of motion
        a.x = nx; a.z = nz;
        a.body.setNextKinematicTranslation({ x: a.x, y: a.ud.hh, z: a.z });
        if (a.rot != null) a.body.setNextKinematicRotation({ x: 0, y: Math.sin(a.rot / 2), z: 0, w: Math.cos(a.rot / 2) });
        return;
      }
      const tgt = a.path[a.i % a.path.length]; const dx = tgt[0] - a.x, dz = tgt[1] - a.z, dist = Math.hypot(dx, dz);
      if (dist < 0.2) { a.i++; } else { a.x += dx / dist * a.speed * dt; a.z += dz / dist * a.speed * dt; a.rot = Math.atan2(-dx, -dz); }
      a.body.setNextKinematicTranslation({ x: a.x, y: a.ud.hh, z: a.z });
      if (a.rot != null) a.body.setNextKinematicRotation({ x: 0, y: Math.sin(a.rot / 2), z: 0, w: Math.cos(a.rot / 2) });
    });
    // queued spawns (number cubes release balls)
    for (let i = this.spawnQueue.length - 1; i >= 0; i--) {
      const s = this.spawnQueue[i]; s.t -= dt;
      if (s.t <= 0) { s.n--; s.t += 0.11; const j = (this.rand() - 0.5) * 0.4; this.addBall(s.x + j, s.y, s.z + j * 0.5, 'white', { x: j * 2, y: 0, z: 0 }); if (s.n <= 0) this.spawnQueue.splice(i, 1); }
    }
    // dish: on a slope the ground pulls a resting body downhill with g*grad(h) (exactly the tangential part of gravity); the floor collider itself stays flat
    if (this.holes0 && this.holes0.length) this.items.forEach(it => {
      if (!it.dyn || it.alive === false || it.body.isSleeping && it.body.isSleeping()) return; const p = it.body.translation(), hh = it.kind === 'ball' ? it.r : it.size[1] / 2;
      if (p.y - hh > 0.3 || p.y < -0.2) return; const e = 0.05, H = this.hY;
      const gx = (H(p.x + e, p.z) - H(p.x - e, p.z)) / (2 * e), gz = (H(p.x, p.z + e) - H(p.x, p.z - e)) / (2 * e); if (gx === 0 && gz === 0) return;
      const v = it.body.linvel(); it.body.setLinvel({ x: v.x - GRAVITY * gx * dt, y: v.y, z: v.z - GRAVITY * gz * dt }, true);
    });
    this.checkSupports(dt);
    { const k = this.substeps || 1; this.world.timestep = dt / k; for (let i = 0; i < k; i++) this.world.step(); }
    if (this.shotUsed && !this.over) { this.ticks += dt * TICK_HZ; }
    this.checkHoles(); this.checkCubes();
    // mesh sync
    for (const it of this.items) {
      const t = it.body.translation(), r = it.body.rotation();
      const dy = this.hY && it.dyn && t.y > -0.2 && t.y - (it.kind === 'ball' ? it.r : it.size[1] / 2) < 0.3 ? this.hY(t.x, t.z) : 0; // drawn down in the dish
      it.mesh.position.set(t.x, t.y + dy, t.z); it.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
    this.movers.forEach(m => { m.mesh.rotation.y = m.ang; });
    this.animals.forEach(a => { const t = a.body.translation(); a.g.position.set(t.x, 0, t.z); if (a.rot != null) a.g.rotation.y = a.rot; walkCycle(a.g, this.time + a.t, a.moving !== false); });
    // the round ends only when the timer reaches 0 (verified in the video: result appears at timer 0)
    if (this.shotUsed && !this.over && this.ticks >= this.def.time) this.finish();
  }
  timeLeft() { return Math.max(0, this.def.time - Math.floor(this.ticks)); }
  finish() { this.over = true; this.ticks = Math.min(this.ticks, this.def.time); this.onOver && this.onOver(); }
  checkHoles() {
    const s = HOLE_SIZE / 2 - 0.12;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i]; if (it.kind !== 'ball' || !it.alive) continue;
      const t = it.body.translation();
      if (t.y > 0.05) continue;
      for (const h of this.holes) {
        if (Math.abs(t.x - h.x) < s && Math.abs(t.z - h.z) < s && t.y < -0.2) {
          it.alive = false; this.score += h.v; this.holeEvents.push({ v: h.v, x: h.x, z: h.z });
          this.world.removeRigidBody(it.body); this.items.splice(i, 1);
          it.sink = 0; (this.sinking || (this.sinking = [])).push(it); break;
        }
      }
    }
    if (this.sinking) for (let i = this.sinking.length - 1; i >= 0; i--) {
      const it = this.sinking[i]; it.sink += 1 / 60; it.mesh.scale.multiplyScalar(0.88);
      if (it.sink > 0.3) { this.group.remove(it.mesh); this.sinking.splice(i, 1); }
    }
  }
  checkCubes() {
    const cubes = this.cubes; if (!cubes) return;
    for (const c of cubes) {
      if (c.hit) continue;
      const p = c.body.translation(), h = c.half + 0.12;
      for (const it of this.items) {
        if (it.kind !== 'ball' || !it.alive) continue;
        const b = it.body.translation(); const r = it.r;
        if (Math.abs(b.x - p.x) < h + r && Math.abs(b.y - p.y) < h + r && Math.abs(b.z - p.z) < h + r) {
          c.hit = true; c.mats.forEach(m => { m.map = T.numberTexture(c.n, true); m.needsUpdate = true; });
          this.spawnQueue.push({ n: c.n, t: 0.05, x: p.x, y: p.y + c.half + 1.4, z: p.z });
          this.cubeHits = (this.cubeHits || 0) + 1; break;
        }
      }
    }
  }
  ballCount() { return this.items.filter(i => i.kind === 'ball' && i.alive && i.type === 'white').length; }
  // rigid joint between a pillar and the platform it carries (contacts between the two are off); removed when the player takes the pillar, restored when the pull is cancelled
  joinPair(a, b) {
    const pa = a.body.translation(), pb = b.body.translation(), hy = a.size[1] / 2; const I = { x: 0, y: 0, z: 0, w: 1 };
    const data = RAPIER.JointData.fixed({ x: 0, y: hy, z: 0 }, I, { x: pa.x - pb.x, y: pa.y + hy - pb.y, z: pa.z - pb.z }, I);
    const j = this.world.createImpulseJoint(data, a.body, b.body, true); j.setContactsEnabled(false); a.joint = j; b.joint = j; a.pairWith = b; b.pairWith = a;
  }
  // a latent (fixed) object becomes a real dynamic body when the player takes it; spinner bars stop their scripted spin for good
  wake(it, keepJoint) {
    if (!it.latent || !it.body) return; it.wasLatent = true; it.latent = false;
    if (it.joint && !keepJoint) { this.world.removeImpulseJoint(it.joint, true); it.brokenWith = it.pairWith; it.joint = it.pairWith.joint = null; } it.dyn = true; const b = it.body;
    b.setBodyType(RAPIER.RigidBodyType.Dynamic, true); b.setLinearDamping(it.kind === 'bar' ? 0.3 : 0.3); b.setAngularDamping(0.6); b.enableCcd(true);
    if (it.mover) { it.mover.stopped = true; this.movers = this.movers.filter(m => m !== it.mover); }
  }
  // objects that were put to sleep resting on a body that is now free (balls on the table top, bricks on a stone) must wake with it, or they would hang in the air
  wakeResting(it) {
    if (!it.size) return; const c = it.body.translation(), top = c.y + it.size[1] / 2;
    this.items.forEach(o => {
      if (o === it || !o.dyn || !o.body || o.alive === false || !o.body.isSleeping()) return; const p = o.body.translation(); const r = o.kind === 'ball' ? o.r : Math.max(...o.size) / 2;
      if (Math.abs(p.x - c.x) <= it.size[0] / 2 + r && Math.abs(p.z - c.z) <= it.size[2] / 2 + r && p.y >= top - 0.3 && p.y <= top + 10) o.body.wakeUp();
    });
  }
  // at the moment of the shot the things the object was carrying (the table top on its pillar) are freed as well
  wakeLinked(it) { this.wakeResting(it); if (it.wakeWith) it.wakeWith.forEach(o => this.wakeResting(o)); if (it.wakeWith) it.wakeWith.forEach(o => { this.wake(o); o.wasLatent = false; }); }
  // the player let go of a taken object without shooting: it goes back to being scenery (bars resume their spin)
  relatch(it) {
    if (!it.wasLatent) return; it.wasLatent = false; it.latent = true; it.dyn = false; const b = it.body;
    if (it.brokenWith && !it.joint && it.brokenWith.latent) { b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); b.setBodyType(RAPIER.RigidBodyType.Fixed, true); this.joinPair(it, it.brokenWith); it.brokenWith = null; return; }
    b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    if (it.mover) { b.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true); it.mover.stopped = false; if (!this.movers.includes(it.mover)) this.movers.push(it.mover); }
    else b.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  }
  // dynamic bodies sit exactly at their designed rest pose until something hits them (no settling, no sliding into the dish before the shot)
  // a pillar that carries a raised platform (stage 1 table leg under the table top): the pair forms a support group
  findSupports() {
    const L = this.items.filter(i => i.latent && i.size && i.kind === 'box'); this.supports = [];
    for (const pil of L) for (const plat of L) {
      if (pil === plat) continue; const a = pil.body.translation(), b = plat.body.translation(); const aTop = a.y + pil.size[1] / 2, bBot = b.y - plat.size[1] / 2;
      if (bBot < 0.3 || Math.abs(aTop - bBot) > 0.06) continue;
      if (Math.abs(a.x - b.x) > (pil.size[0] + plat.size[0]) / 2 || Math.abs(a.z - b.z) > (pil.size[2] + plat.size[2]) / 2) continue;
      let g = this.supports.find(s => s.members.includes(pil) || s.members.includes(plat)); if (!g) { g = { members: [], done: false }; this.supports.push(g); }
      [pil, plat].forEach(m => { if (!g.members.includes(m)) g.members.push(m); }); pil.role = 'pillar'; plat.role = 'platform';
    }
  }
  // before each step: a moving dynamic body that is about to strike a support group (the pillar from any side, the platform from the side or below,
  // not a ball rolling on top) frees the whole group, so the pillar can fall and the platform comes down with it
  checkSupports(dt) {
    if (!this.supports) return;
    for (const g of this.supports) {
      // a freed table stays bolted to its pillar until the pillar has leant past its tipping angle (~12 deg), then the bolt gives way: pillar and table fall on their own
      if (g.done && !g.unbolted) { const pil = g.members.find(m => m.role === 'pillar'); if (!pil.joint) g.unbolted = true; else { const q = pil.body.rotation(); if (1 - 2 * (q.x * q.x + q.z * q.z) < Math.cos(12 * Math.PI / 180)) { const pw = pil.pairWith; this.world.removeImpulseJoint(pil.joint, true); pil.joint = pw.joint = null; g.unbolted = true; } } }
      if (g.done) continue; if (g.members.some(m => !m.latent)) continue; // taken by the player: handled by wake/wakeLinked
      for (const it of this.items) {
        if (!it.dyn || it.alive === false || !it.body || it.kind === 'bar' || it.kind === 'peg') continue; if (it.body.isSleeping()) continue;
        const v = it.body.linvel(), sp = Math.hypot(v.x, v.y, v.z); if (sp < 1.5) continue; const p = it.body.translation(); const r = it.kind === 'ball' ? it.r : Math.max(...it.size) / 2;
        const q = { x: p.x + v.x * dt, y: p.y + v.y * dt, z: p.z + v.z * dt };
        for (const m of g.members) {
          const c = m.body.translation(), h = [m.size[0] / 2, m.size[1] / 2, m.size[2] / 2], pad = r + 0.12;
          if (Math.abs(q.x - c.x) > h[0] + pad || Math.abs(q.z - c.z) > h[2] + pad || Math.abs(q.y - c.y) > h[1] + pad) continue;
          if (m.role === 'platform' && q.y > c.y + h[1] - 0.05) continue; // on top of the platform: resting load, not a hit
          g.done = true; g.hitBy = it; g.members.forEach(o => { if (o.latent) { this.wake(o, true); o.wasLatent = false; } o.body.wakeUp(); this.wakeResting(o); }); this.supportFalls = (this.supportFalls || 0) + 1; break;
        }
        if (g.done) break;
      }
    }
  }
  holdAll() {
    const hold = this.items.filter(it => it.dyn && it.body && it.kind !== 'bar');
    // the engine wakes every new body on its first step, so do that step now and put everything back exactly where it was designed
    const g = this.world.gravity; this.world.gravity = { x: 0, y: 0, z: 0 }; this.world.step(); this.world.gravity = g;
    this.movers.forEach(m => { m.gate = hold.some(it => { const t = it.body.translation(), r = it.kind === 'ball' ? it.r : Math.max(...it.size) / 2; return Math.hypot(t.x - m.x, t.z - m.z) < m.len / 2 + r + 0.05; }); });
    hold.forEach(it => { it.body.setLinvel({ x: 0, y: 0, z: 0 }, false); it.body.setAngvel({ x: 0, y: 0, z: 0 }, false); it.body.sleep(); });
  }
  pickables() { return this.items.filter(i => i.pick && i.body); }
  dispose() {
    if (this.world) { this.world.free(); this.world = null; }
    this.group.traverse(o => { if (o.geometry && o.geometry !== ballGeo) o.geometry.dispose(); });
  }
}
