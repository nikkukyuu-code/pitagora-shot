import * as THREE from 'three';
const cache = {};
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, rep) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]);
  t.anisotropy = 4; return t;
}
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function noiseFill(ctx, w, h, base, amp, seed) {
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  const r = rng(seed);
  for (let i = 0; i < w * h / 6; i++) {
    const x = r() * w, y = r() * h, a = (r() - 0.5) * amp;
    ctx.fillStyle = `rgba(${a > 0 ? 255 : 0},${a > 0 ? 255 : 0},${a > 0 ? 200 : 0},${Math.abs(a) / 255})`;
    ctx.fillRect(x, y, 2, 2);
  }
}
export function floorTexture(kind) {
  const k = 'floor' + kind; if (cache[k]) return cache[k];
  const c = canvas(256, 256), x = c.getContext('2d');
  noiseFill(x, 256, 256, kind === 'dark' ? '#2d3c17' : '#57782f', 14, 7);
  const t = tex(c, [6, 12]); cache[k] = t; return t;
}
export function woodTexture() {
  if (cache.wood) return cache.wood;
  const c = canvas(128, 128), x = c.getContext('2d');
  x.fillStyle = '#a8895a'; x.fillRect(0, 0, 128, 128);
  const r = rng(3);
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(80,55,25,${0.08 + r() * 0.12})`; x.fillRect(0, r() * 128, 128, 1 + r() * 2); }
  return cache.wood = tex(c, [1, 1]);
}
export function darkWoodTexture() {
  if (cache.dwood) return cache.dwood;
  const c = canvas(128, 128), x = c.getContext('2d');
  x.fillStyle = '#5c4630'; x.fillRect(0, 0, 128, 128);
  const r = rng(5);
  for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(20,10,0,${0.1 + r() * 0.15})`; x.fillRect(0, r() * 128, 128, 1 + r() * 2); }
  return cache.dwood = tex(c);
}
export function stoneTexture(onload) {
  if (cache.stone) return cache.stone;
  const t = new THREE.TextureLoader().load('assets/stone.jpg', () => onload && onload());
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return cache.stone = t;
}
export function darkGrassTexture() {
  if (cache.dgrass) return cache.dgrass;
  const t = new THREE.TextureLoader().load('assets/darkgrass.jpg');
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return cache.dgrass = t;
}
export function envTexture(name) {
  const k = 'env' + name; if (cache[k]) return cache[k];
  const t = new THREE.TextureLoader().load(`assets/env_${name}.jpg`);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return cache[k] = t;
}
// white cube face with a number (black, or red once a ball has hit it)
export function numberTexture(n, red) {
  const k = 'num' + n + (red ? 'r' : ''); if (cache[k]) return cache[k];
  const c = canvas(256, 256), x = c.getContext('2d');
  x.fillStyle = '#f4f4f2'; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = '#bbb'; x.lineWidth = 6; x.strokeRect(3, 3, 250, 250);
  x.fillStyle = red ? '#e01010' : '#111'; x.font = 'italic bold 150px Arial, Helvetica, sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), 128, 140);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return cache[k] = t;
}
// the black "matrix letters" ball used as the pull handle
export function matrixTexture() {
  if (cache.matrix) return cache.matrix;
  const c = canvas(512, 256), x = c.getContext('2d');
  x.fillStyle = '#050505'; x.fillRect(0, 0, 512, 256);
  const r = rng(11), chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789ｱｲｳｴｵﾅﾆﾇﾈ';
  x.fillStyle = '#f2f2f2'; x.font = 'bold 22px monospace';
  for (let row = 0; row < 11; row++) for (let col = 0; col < 24; col++) {
    if (r() < 0.62) x.fillText(chars[(r() * chars.length) | 0], col * 21 + (row % 2) * 8, row * 23 + 20);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return cache.matrix = t;
}
export function creamTexture() {
  if (cache.cream) return cache.cream;
  const c = canvas(64, 64), x = c.getContext('2d');
  x.fillStyle = '#fff4b4'; x.fillRect(0, 0, 64, 64);
  return cache.cream = tex(c);
}
export function labelTexture(text) {
  const c = canvas(128, 128), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#111'; x.font = 'bold 80px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function shadowTexture() {
  if (cache.shadow) return cache.shadow;
  const c = canvas(64, 64), x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, 'rgba(0,0,0,0.92)'); g.addColorStop(0.7, 'rgba(0,0,0,0.85)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return cache.shadow = new THREE.CanvasTexture(c);
}
