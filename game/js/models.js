import * as THREE from 'three';
const M = (c, o = {}) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, o));
function box(w, h, d, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; }
function sph(r, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 10) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, seg - 2), mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; }
// Animals face -z (forward). No text labels on creatures.
export function makeAnimal(kind) {
  const g = new THREE.Group(), legs = [];
  let hw = 0.8, hl = 1.8, hh = 0.9;
  if (kind === 'cat') {
    const fur = M(0x8d867a), dark = M(0x3a342c), red = M(0xc0301f);
    g.add(sph(1, fur, 0, 0.9, 0, 0.7, 0.55, 1.5));
    g.add(sph(0.62, fur, 0, 1.15, -1.6, 1, 0.9, 0.95));
    g.add(box(0.2, 0.3, 0.2, dark, -0.35, 1.7, -1.55)); g.add(box(0.2, 0.3, 0.2, dark, 0.35, 1.7, -1.55));
    g.add(box(1.0, 0.18, 0.2, red, 0, 0.95, -1.15));
    for (let i = 0; i < 5; i++) { const seg = box(0.26, 0.26, 0.32, i % 2 ? M(0xc9c2b2) : dark, 0, 0.98 + i * 0.05, 1.65 + i * 0.3); g.add(seg); }
    for (const [x, z] of [[-0.35, -0.9], [0.35, -0.9], [-0.35, 0.9], [0.35, 0.9]]) { const l = box(0.22, 0.7, 0.22, dark, x, 0.35, z); g.add(l); legs.push(l); }
    hw = 0.8; hl = 1.9; hh = 1.0;
  } else if (kind === 'trike') {
    const skin = M(0x17181b), horn = M(0xd8d4c8);
    g.add(sph(1, skin, 0, 1.4, 0.6, 1.1, 0.95, 2.2));
    g.add(sph(0.8, skin, 0, 1.55, -1.9, 0.95, 0.85, 1.1));
    const frill = box(2.2, 0.15, 0.9, skin, 0, 1.9, -1.1); frill.rotation.x = -0.35; g.add(frill);
    for (const x of [-0.45, 0.45]) { const h = box(0.14, 0.14, 0.9, horn, x, 2.0, -2.8); h.rotation.x = 0.35; g.add(h); }
    const nose = box(0.12, 0.12, 0.45, horn, 0, 1.75, -2.9); nose.rotation.x = 0.3; g.add(nose);
    const tail = box(0.7, 0.55, 3.2, skin, 0, 0.95, 3.4); tail.rotation.x = 0.12; g.add(tail);
    for (const [x, z] of [[-0.8, -0.6], [0.8, -0.6], [-0.8, 1.9], [0.8, 1.9]]) { const l = box(0.55, 1.1, 0.55, skin, x, 0.55, z); g.add(l); legs.push(l); }
    hw = 1.3; hl = 3.6; hh = 1.2;
  } else if (kind === 'raptor') {
    const skin = M(0x141416);
    g.add(sph(0.8, skin, 0, 1.3, 0, 0.8, 0.8, 1.6)); g.add(sph(0.5, skin, 0, 1.9, -1.4, 0.8, 0.8, 1.1));
    const beak = box(0.14, 0.14, 0.7, M(0xcfc9b0), 0, 1.85, -2.1); g.add(beak);
    g.add(box(0.5, 0.4, 2.2, skin, 0, 1.2, 1.9));
    for (const x of [-0.35, 0.35]) { const l = box(0.2, 1.0, 0.2, skin, x, 0.5, 0.2); g.add(l); legs.push(l); }
    hw = 0.9; hl = 2.5; hh = 1.2;
  } else if (kind === 'armadillo') {
    const shell = M(0x7b7466), skin = M(0x5a5246);
    const body = sph(1, shell, 0, 0.85, 0, 0.95, 0.7, 1.45); g.add(body);
    for (let i = -3; i <= 3; i++) g.add(box(1.85 * (1 - Math.abs(i) * 0.1), 0.06, 0.12, M(0x4c463c), 0, 1.45 - Math.abs(i) * 0.1, i * 0.38));
    g.add(sph(0.55, skin, 0, 0.8, -1.7, 0.9, 0.8, 1.2)); g.add(box(0.14, 0.3, 0.14, skin, -0.3, 1.3, -1.8)); g.add(box(0.14, 0.3, 0.14, skin, 0.3, 1.3, -1.8));
    const tail = box(0.25, 0.25, 1.4, skin, 0, 0.55, 1.9); g.add(tail);
    for (const [x, z] of [[-0.55, -0.7], [0.55, -0.7], [-0.55, 0.8], [0.55, 0.8]]) { const l = box(0.28, 0.5, 0.28, skin, x, 0.25, z); g.add(l); legs.push(l); }
    hw = 1.0; hl = 1.9; hh = 1.0;
  }
  g.scale.setScalar(0.8); hw *= 0.8; hl *= 0.8; hh *= 0.8;
  g.userData = { legs, hw, hl, hh, kindName: kind };
  return g;
}
export function walkCycle(g, t, moving) {
  const legs = g.userData.legs;
  legs.forEach((l, i) => { const ph = (i % 2 ? Math.PI : 0) + (i > 1 ? 0.8 : 0); l.rotation.x = moving ? Math.sin(t * 7 + ph) * 0.45 : 0; });
}
// large black ceratopsian shown only in the stage-5 top strip (video f2322-f2650: it stands still, seen from behind-right). Faces -z.
export function makeBigTrike() {
  const g = new THREE.Group(), legs = [];
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#1b1c1f'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 16; i++) { x.fillStyle = `rgba(95,98,104,${0.10 + (i % 3) * 0.05})`; x.fillRect(i * 8 + 1, 0, 3, 128); }
  for (let i = 0; i < 60; i++) { x.fillStyle = 'rgba(120,125,132,0.10)'; x.fillRect((i * 37) % 128, (i * 53) % 128, 6, 2); }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
  const skin = new THREE.MeshLambertMaterial({ map: tex, color: 0xd0d0d0 }), horn = M(0xe6e0cf), dark = M(0x101114);
  g.add(sph(1, skin, 0, 1.55, 0.3, 1.05, 1.0, 2.1, 22));
  g.add(sph(0.8, skin, 0, 1.75, -1.5, 0.95, 0.95, 1.0, 18));
  g.add(sph(0.78, skin, 0, 1.95, -2.35, 0.8, 0.75, 1.0, 18));
  const frill = sph(1, skin, 0, 2.45, -1.95, 1.25, 1.05, 0.16, 20); frill.rotation.x = -0.55; g.add(frill);
  for (const sx of [-0.55, 0.55]) { const h = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.3, 10), horn); h.position.set(sx, 2.35, -3.25); h.rotation.x = -1.2; g.add(h); }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5, 10), horn); nose.position.set(0, 1.95, -3.2); nose.rotation.x = -1.5; g.add(nose);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.62, 4.4, 14), skin); tail.position.set(0, 0.95, 4.1); tail.rotation.x = Math.PI / 2 + 0.38; g.add(tail);
  for (const [lx, lz] of [[-0.85, -0.9], [0.85, -0.9], [-0.85, 1.7], [0.85, 1.7]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 1.45, 10), skin); leg.position.set(lx, 0.72, lz); g.add(leg); legs.push(leg);
    g.add(sph(0.42, dark, lx, 0.1, lz - 0.1, 1, 0.45, 1.4, 10));
  }
  g.userData = { legs };
  return g;
}
