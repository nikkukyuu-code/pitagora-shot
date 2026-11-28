import * as THREE from 'three';
import RAPIER from '../vendor/rapier.mjs';
import { px2w, FLOOR_W, FLOOR_L, F, DESIGN_W, DESIGN_H } from './camera.js';
import * as T from './textures.js';
import { makeAnimal, walkCycle } from './models.js';

export const GRAVITY = 40;                    // d/s^2 (tuned against the video's fall/roll timing)
export const MAX_LAUNCH = 32;                 // d/s, measured top shot speed ~30
export const TICK_HZ = 20;                    // timer ticks per second (measured 20.05/s)
export const SPIN_PERIOD = 5.0, SPIN_ON = 2.5, SPIN_OMEGA = 6.3; // measured: 2.5 s on / 2.5 s off, ~1 rev/s
export const HOLE_SIZE = 2.0, FLOOR_DEPTH = 6;

// Ball kinds: differ only by physical parameters (size, density, restitution, friction, damping) and colour.
export const BALL_TYPES = {
  white:  { r: 0.5,  dens: 1.0, rest: 0.55, fric: 0.5, ld: 0.45, ad: 0.6, color: 0xf6f6f6, shin: 70, label: 'white' },
  blue:   { r: 0.5,  dens: 1.1, rest: 0.60, fric: 0.5, ld: 0.45, ad: 0.6, color: 0xa6e6e2, shin: 90, label: 'light-blue' },
  dark:   { r: 0.5,  dens: 2.6, rest: 0.40, fric: 0.5, ld: 0.40, ad: 0.5, color: 0x3b3b3e, shin: 120, label: 'dark steel' },
  silver: { r: 0.55, dens: 2.0, rest: 0.45, fric: 0.45, ld: 0.40, ad: 0.5, color: 0x9a9c9c, shin: 110, label: 'silver' },
  big:    { r: 1.0,  dens: 1.0, rest: 0.50, fric: 0.5, ld: 0.45, ad: 0.6, color: 0xf2f2f2, shin: 60, label: 'big white' },
  table:  { r: 0.72, dens: 1.0, rest: 0.50, fric: 0.5, ld: 0.45, ad: 0.6, color: 0xf2f2f2, shin: 60, label: 'table white' },
  matrix: { r: 1.75, dens: 0.8, rest: 0.45, fric: 0.45, ld: 0.35, ad: 0.5, color: 0xffffff, shin: 30, label: 'matrix', tex: 'matrix' },
  pearl:  { r: 0.72, dens: 1.0, rest: 0.50, fric: 0.5, ld: 0.45, ad: 0.6, color: 0xf2f2f2, shin: 60, label: 'x' }
};
const ballGeo = new THREE.SphereGeometry(1, 28, 18);

export async function initPhysics() { await RAPIER.init(); return RAPIER; }

export class Stage {
  constructor(id, def, opt = {}) {
    this.id = id; this.def = def; this.physics = opt.physics !== false;
    this.group = new THREE.Group(); this.strip = new THREE.Group(); // strip: layer-1 only objects
    this.items = [];       // dynamic items {body, mesh, kind, pick, type, n, hit}
    this.movers = [];      // kinematic spinners
    this.animals = [];
    this.holes = [];
    this.popups = [];
    this.score = 0; this.shotUsed = false; this.ticks = 0; this.over = false; this.time = 0;
    this.restTimer = 0; this.spawnQueue = []; this.pendingLabels = [];
    this.holeEvents = [];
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
    (d.holes || []).forEach(h => { const [x, z] = this.W(h[0], h[1]); this.holes.push({ x: x, z: z, v: h[2] }); });
    this.holes.forEach(h => this.holePit(h));
    if (d.ruins) this.buildRuins();
    if (d.pinball) this.buildPinball();
    if (d.pads) d.pads.forEach(p => { const [x, z] = this.W(p[0], p[1], 0.1); this.addBox({ x, y: 0.12, z, sx: 0.95, sy: 0.24, sz: 0.95, mat: 'white', dyn: false }); });
    if (d.blocks) d.blocks.forEach(b => this.addBlock(b));
    if (d.arcs) d.arcs.forEach(a => this.addArc(a));
    if (d.ringBalls) { const rb = d.ringBalls, [cx, cz] = this.W(rb.c[0], rb.c[1]); for (const deg of rb.angles) { const a = deg * Math.PI / 180; this.addBall(cx + Math.cos(a) * rb.R, 0.5, cz + Math.sin(a) * rb.R, 'white'); } }
    if (d.arcsPx) { const [cx, cz] = this.W(d.arcsPx.c[0], d.arcsPx.c[1]); this.addArc([cx, cz, d.arcsPx.R, d.arcsPx.a0, d.arcsPx.a1, 2.4, 0.8, 'dwood']); }
    if (d.crate) { const [x, z] = this.W(d.crate[0], d.crate[1], 0.6); this.addBox({ x, y: 0.7, z, sx: 4.4, sy: 1.4, sz: 3.0, ry: 0.35, mat: 'wood', dyn: false, ramp: true }); }
    (d.bars || []).forEach(b => this.addBar(b));
    (d.balls || []).forEach(b => this.addBallPx(b[0], b[1], b[2] || 'white'));
    if (d.player) this.addBallPx(d.player[0], d.player[1], d.player[2] || 'dark');
    if (d.matrixAt) this.addBallPx(d.matrixAt[0], d.matrixAt[1], 'matrix');
    (d.cubes || []).forEach(c => this.addCube(c));
    (d.animals || []).forEach(a => this.addAnimal(a));
    if (d.cubeStyle === 'float') this.addCubeShadows();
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
      case 'pit': m = new THREE.MeshLambertMaterial({ color: 0x40281a, side: THREE.DoubleSide }); break;
      case 'pitbot': m = new THREE.MeshBasicMaterial({ color: 0x120a05 }); break;
      case 'ring': m = new THREE.MeshBasicMaterial({ color: 0xffffff }); break;
      default: m = new THREE.MeshLambertMaterial({ color: 0xcccccc });
    }
    return c[name] = m;
  }
  buildFloor() {
    const d = this.def, ext = d.extendNear || 0;
    const zf = -FLOOR_L / 2, zn = FLOOR_L / 2 + ext, hw = FLOOR_W / 2;
    this.zFar = zf; this.zNear = zn; this.hw = hw;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, -zn); shape.lineTo(hw, -zn); shape.lineTo(hw, -zf); shape.lineTo(-hw, -zf); shape.closePath();
    (d.holes || []).forEach(h => {
      const [x, z] = this.W(h[0], h[1]); const s = HOLE_SIZE / 2;
      const p = new THREE.Path(); p.moveTo(x - s, -(z - s)); p.lineTo(x - s, -(z + s)); p.lineTo(x + s, -(z + s)); p.lineTo(x + s, -(z - s)); p.closePath(); shape.holes.push(p);
    });
    const geo = new THREE.ShapeGeometry(shape);
    const ft = T.floorTexture(d.floor === 'dark' ? 'dark' : 'olive').clone(); ft.needsUpdate = true; ft.repeat.set(0.18, 0.18);
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: ft }));
    mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0; this.group.add(mesh);
    if (d.pinball) { // lighter ball-return strip at the near end, as in the video
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR_W, 1.6), new THREE.MeshLambertMaterial({ color: 0x57782f }));
      strip.rotation.x = -Math.PI / 2; strip.position.set(0, 0.01, zn - 0.8); this.group.add(strip);
    }
    if (this.physics) {
      // thick floor slab built from boxes that leave the hole cut-outs open (real 3D pits)
      const xs = [-hw, hw], zs = [zf, zn];
      this.holes0 = (d.holes || []).map(h => this.W(h[0], h[1]));
      this.holes0.forEach(([x, z]) => { const s = HOLE_SIZE / 2; xs.push(x - s, x + s); zs.push(z - s, z + s); });
      xs.sort((a, b) => a - b); zs.sort((a, b) => a - b);
      for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
        const w = xs[i + 1] - xs[i], l = zs[j + 1] - zs[j]; if (w < 0.01 || l < 0.01) continue;
        const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
        if (this.holes0.some(([x, z]) => Math.abs(cx - x) < HOLE_SIZE / 2 && Math.abs(cz - z) < HOLE_SIZE / 2)) continue;
        const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(cx, -FLOOR_DEPTH / 2, cz));
        this.world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, FLOOR_DEPTH / 2, l / 2).setFriction(0.6).setRestitution(0.3), b);
      }
      const pb = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -FLOOR_DEPTH - 0.5, (zf + zn) / 2));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(hw, 0.5, (zn - zf) / 2).setFriction(0.8).setRestitution(0.1), pb);
    }
  }
  holePit(h) {
    const s = HOLE_SIZE / 2, D = FLOOR_DEPTH, g = this.group;
    const sides = [[0, -D / 2, -s, HOLE_SIZE, D, 0], [0, -D / 2, s, HOLE_SIZE, D, 0], [-s, -D / 2, 0, HOLE_SIZE, D, Math.PI / 2], [s, -D / 2, 0, HOLE_SIZE, D, Math.PI / 2]];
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
        this.world.createCollider(RAPIER.ColliderDesc.cuboid(sx / 2, H / 2, sz / 2).setFriction(0.3).setRestitution(0.55), b);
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
    m.rotation.x = -Math.PI / 2; m.position.set(0, -0.03, (-44 + 26) / 2); m.renderOrder = -1;
    this.env = m; this.group.add(m);
  }
  // ---------- generic bodies ----------
  addBox(o) {
    const { x, y, z, sx, sy, sz, ry = 0, mat = 'white', dyn = false, dens = 1, pick = true, kind = 'box', fric = 0.5, rest = 0.3 } = o;
    const geo = new THREE.BoxGeometry(sx, sy, sz);
    let material = this.mat(mat);
    if (mat === 'stone') { material = material.clone(); material.map = material.map.clone(); material.map.needsUpdate = true; material.map.repeat.set(Math.max(1, sx / 2.2), Math.max(1, sy / 2.2)); }
    const mesh = new THREE.Mesh(geo, material); mesh.position.set(x, y, z); mesh.rotation.y = ry; this.group.add(mesh);
    if (!this.physics) return { mesh };
    const q = { x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) };
    const bd = (dyn ? RAPIER.RigidBodyDesc.dynamic().setLinearDamping(0.3).setAngularDamping(0.6).setCcdEnabled(true) : RAPIER.RigidBodyDesc.fixed())
      .setTranslation(x, y, z).setRotation(q);
    const body = this.world.createRigidBody(bd);
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setDensity(dens).setFriction(fric).setRestitution(rest), body);
    const it = { body, mesh, kind, dyn, pick: dyn && pick, type: mat, size: [sx, sy, sz] };
    if (dyn) this.items.push(it);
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
    const [px, py, len, ang, mat = 'cream'] = b; const [x, z] = this.W(px, py, 0.4);
    const th = 0.7, hh = 0.9;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, hh, th), this.mat(mat)); mesh.position.set(x, hh / 2, z); this.group.add(mesh);
    const rec = { mesh, ang0: ang * Math.PI / 180, ang: ang * Math.PI / 180, x, z, hh, kind: 'bar' };
    mesh.rotation.y = rec.ang;
    if (this.physics) {
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, hh / 2, z));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(len / 2, hh / 2, th / 2).setFriction(0.3).setRestitution(0.6), body);
      rec.body = body; body.setNextKinematicRotation({ x: 0, y: Math.sin(rec.ang / 2), z: 0, w: Math.cos(rec.ang / 2) });
    }
    this.movers.push(rec); return rec;
  }
  addBallPx(px, py, kind) {
    const bt = BALL_TYPES[kind] || BALL_TYPES.white; const [x, z] = this.W(px, py, bt.r);
    return this.addBall(x, bt.r, z, kind);
  }
  addBall(x, y, z, kind, vel) {
    const bt = BALL_TYPES[kind] || BALL_TYPES.white;
    const mat = new THREE.MeshPhongMaterial({ color: bt.color, shininess: bt.shin, specular: 0x888888 });
    if (bt.tex === 'matrix') mat.map = T.matrixTexture();
    const mesh = new THREE.Mesh(ballGeo, mat); mesh.scale.setScalar(bt.r); mesh.position.set(x, y, z); this.group.add(mesh);
    if (!this.physics) return { mesh };
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(bt.ld).setAngularDamping(bt.ad).setCcdEnabled(true));
    if (vel) body.setLinvel(vel, true);
    this.world.createCollider(RAPIER.ColliderDesc.ball(bt.r).setDensity(bt.dens).setRestitution(bt.rest).setFriction(bt.fric), body);
    const it = { body, mesh, kind: 'ball', type: kind, pick: true, dyn: true, r: bt.r, alive: true };
    this.items.push(it); return it;
  }
  addCube(c) {
    const [px, py, n] = c, float = this.def.cubeStyle === 'float';
    const size = float ? 3.0 : 1.8, H = float ? 3.7 : size / 2;
    const [x, z] = this.W(px, py, H);
    const mats = [0, 1, 2, 3, 4, 5].map(() => new THREE.MeshLambertMaterial({ map: T.numberTexture(n, false) }));
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), mats); mesh.position.set(x, H, z); this.group.add(mesh);
    if (!this.physics) return;
    const bd = float ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic().setLinearDamping(0.5).setAngularDamping(0.8).setCcdEnabled(true);
    const body = this.world.createRigidBody(bd.setTranslation(x, H, z));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(size / 2, size / 2, size / 2).setDensity(1.4).setFriction(0.5).setRestitution(0.4), body);
    const it = { body, mesh, kind: 'cube', n, hit: false, pick: !float, dyn: !float, size: [size, size, size], mats, half: size / 2 };
    if (!float) this.items.push(it); else (this.fixedCubes || (this.fixedCubes = [])).push(it);
    (this.cubes || (this.cubes = [])).push(it);
  }
  addCubeShadows() {
    const tex = T.shadowTexture();
    (this.cubes || []).forEach(c => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; const p = c.mesh.position; m.position.set(p.x + 1.6, 0.02, p.z - 0.1); this.group.add(m);
    });
  }
  addAnimal(a) {
    const g = makeAnimal(a.kind); this.group.add(g);
    const path = a.path.slice(); const [sx, sz] = this.W(a.px[0], a.px[1]);
    const rec = { g, path, i: 0, x: sx, z: sz, speed: a.speed, t: Math.random() * 5, ud: g.userData, kind: 'animal' };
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
    const pts = d.stones.map(p => this.W(p[0], p[1], 1.7));
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    this.ruinC = [cx, cz];
    pts.forEach(([x, z]) => {
      const ang = Math.atan2(z - cz, x - cx);
      this.addBox({ x, y: 1.3, z, sx: 3.1, sy: 2.6, sz: 0.75, ry: -ang, mat: 'stone', dyn: true, dens: 1.3, rest: 0.25 });
    });
    const [mx, mz] = this.W(d.midStone[0], d.midStone[1], 1.4);
    this.addBox({ x: mx, y: 1.4, z: mz, sx: 3.0, sy: 2.8, sz: 1.0, ry: 0.0, mat: 'stone', dyn: true, dens: 1.3 });
    const [dx, dz] = this.W(d.diagStone[0], d.diagStone[1], 1.4);
    this.addBox({ x: dx, y: 1.4, z: dz, sx: 3.6, sy: 2.8, sz: 0.7, ry: 1.0, mat: 'stone', dyn: true, dens: 1.3 });
    // white broken ring painted on the floor
    const R = 8.4, mat = this.mat('ring');
    for (let i = 0; i < 22; i++) {
      if (i % 4 === 3) continue; const a = i / 22 * Math.PI * 2;
      const m = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.04, 0.34), mat); m.position.set(cx + Math.cos(a) * R * 0.98, 0.03, cz + Math.sin(a) * R * 1.12); m.rotation.y = -(a + Math.PI / 2); this.group.add(m);
    }
    // raised wooden table with its leg
    const tb = d.table, cs = tb.top.map(p => this.W(p[0], p[1], tb.H));
    const tx = cs.reduce((s, p) => s + p[0], 0) / 4, tz = cs.reduce((s, p) => s + p[1], 0) / 4;
    const tw = Math.abs(cs[1][0] - cs[0][0]), tl = Math.abs(cs[2][1] - cs[0][1]);
    this.addBox({ x: tx, y: tb.H - 0.2, z: tz, sx: tw, sy: 0.4, sz: tl, mat: 'wood', dyn: false, fric: 0.6 });
    this.addBox({ x: tx + 0.2, y: (tb.H - 0.4) / 2, z: tz + tl / 2 - 0.2, sx: 1.2, sy: tb.H - 0.4, sz: 1.2, mat: 'dwood', dyn: false });
    d.tableBalls.forEach(b => { const [bx, bz] = this.W(b[0], b[1], tb.H + 0.8); this.addBallAt(bx, tb.H + 0.6, bz, b[2] === 'dark' ? 'dark' : 'table', 0.55); });
    // table balls sit on the table top
    this.tableTop = tb.H;
    // cream wall beside the slab, giant stone slab (right side) and the matrix ball standing on a low pillar
    const [px, pz] = this.W(d.pedestal[0], d.pedestal[1], 1.5);
    this.addBox({ x: px, y: 1.5, z: pz, sx: 1.2, sy: 3.0, sz: 3.0, mat: 'beige', dyn: false });
    const [sx2, sz2] = this.W(d.slab[0], d.slab[1], 3.0);
    this.addBox({ x: sx2, y: 3.0, z: sz2, sx: 5.4, sy: 6, sz: 2.6, mat: 'stone', dyn: true, dens: 1.4, rest: 0.15, fric: 0.7 });
    { const [bx, bz] = this.W(d.pedestalBall[0], d.pedestalBall[1], 0); this.addBall(bx, BALL_TYPES.matrix.r, bz, 'matrix'); }
  }
  addBallAt(x, y, z, kind, r) {
    const bt = Object.assign({}, BALL_TYPES[kind]); if (r) bt.r = r; const key = kind + '_' + r; BALL_TYPES[key] = bt;
    return this.addBall(x, y, z, key);
  }
  buildPinball() {
    const d = this.def, g = this.group;
    // wooden arch: floor band plus two walls following the polyline
    const pts = d.arch.map(p => this.W(p[0], p[1], 0));
    const half = 1.75;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1]; const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), ang = Math.atan2(dz, dx);
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, nx = -dz / len, nz = dx / len;
      const band = new THREE.Mesh(new THREE.BoxGeometry(len + 0.3, 0.12, half * 2), this.mat('wood')); band.position.set(mx, 0.06, mz); band.rotation.y = -ang; g.add(band);
      for (const s of [-1, 1]) this.addBox({ x: mx + nx * half * s, y: 1.1, z: mz + nz * half * s, sx: len + 0.35, sy: 2.2, sz: 0.5, ry: -ang, mat: s > 0 ? 'wood' : 'dwood', dyn: false, rest: 0.45 });
    }
    // pegs
    (d.pegs || []).forEach(p => {
      const [x, z] = this.W(p[0], p[1], 0.6);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.2, 8), this.mat('white')); m.position.set(x, 0.6, z); g.add(m);
      if (this.physics) { const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, 0.6, z)); this.world.createCollider(RAPIER.ColliderDesc.cylinder(0.6, 0.2).setRestitution(0.6).setFriction(0.2), b); }
    });
  }
  // ---------- simulation ----------
  spinOn(t) { return (t % SPIN_PERIOD) < SPIN_ON; }
  update(dt) {
    if (!this.physics) return;
    this.time += dt;
    const spin = this.spinOn(this.time + (this.def.spinPhase || 0));
    this.movers.forEach(m => {
      if (spin) m.ang += SPIN_OMEGA * dt * (m.dir || 1);
      m.body.setNextKinematicRotation({ x: 0, y: Math.sin(m.ang / 2), z: 0, w: Math.cos(m.ang / 2) });
    });
    this.animals.forEach(a => {
      const tgt = a.path[a.i % a.path.length]; const dx = tgt[0] - a.x, dz = tgt[1] - a.z, dist = Math.hypot(dx, dz);
      if (dist < 0.2) { a.i++; } else { a.x += dx / dist * a.speed * dt; a.z += dz / dist * a.speed * dt; a.rot = Math.atan2(-dx, -dz); }
      a.body.setNextKinematicTranslation({ x: a.x, y: a.ud.hh, z: a.z });
      if (a.rot != null) a.body.setNextKinematicRotation({ x: 0, y: Math.sin(a.rot / 2), z: 0, w: Math.cos(a.rot / 2) });
    });
    // queued spawns (number cubes release balls)
    for (let i = this.spawnQueue.length - 1; i >= 0; i--) {
      const s = this.spawnQueue[i]; s.t -= dt;
      if (s.t <= 0) { s.n--; s.t += 0.11; const j = (Math.random() - 0.5) * 0.4; this.addBall(s.x + j, s.y, s.z + j * 0.5, 'white', { x: j * 2, y: 0, z: 0 }); if (s.n <= 0) this.spawnQueue.splice(i, 1); }
    }
    this.world.step();
    if (this.shotUsed && !this.over) { this.ticks += dt * TICK_HZ; }
    this.checkHoles(); this.checkCubes();
    // mesh sync
    for (const it of this.items) {
      const t = it.body.translation(), r = it.body.rotation();
      it.mesh.position.set(t.x, t.y, t.z); it.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
    this.movers.forEach(m => { m.mesh.rotation.y = m.ang; });
    this.animals.forEach(a => { const t = a.body.translation(); a.g.position.set(t.x, 0, t.z); if (a.rot != null) a.g.rotation.y = a.rot; walkCycle(a.g, this.time + a.t, true); });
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
  pickables() { return this.items.filter(i => i.pick && i.body); }
  dispose() {
    if (this.world) { this.world.free(); this.world = null; }
    this.group.traverse(o => { if (o.geometry && o.geometry !== ballGeo) o.geometry.dispose(); });
  }
}
