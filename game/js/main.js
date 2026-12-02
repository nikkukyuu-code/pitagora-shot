import * as THREE from 'three';
import * as WORLD from './world.js?v=r300124';
import { STAGES } from './stages.js';
import * as C from './camera.js';
import { LANGS, t, setLang, getLang, detectLang } from './i18n.js?v=20261202131417';
import * as R from './ranking.js';
import { VERSION } from './version.js?v=20261202131417';
import { makeBigTrike } from './models.js';
import * as T from './textures.js';

const $ = id => document.getElementById(id);
const ENV = { 1: 'L', 4: 'L', 7: 'L', 2: 'M', 5: 'M', 8: 'M', 3: 'R', 6: 'R', 9: 'R' };
const MAX_PULL = 10, MIN_PULL = 0.9, LAUNCH_EXP = 1.5;
const CELL_X = 26, CELL_Z = 32.2, MENU_SCALE_Z = 0.72, MENU_PX = 4.9;
const cellOff = id => { const i = (id - 1) % 3, j = Math.floor((id - 1) / 3); return new THREE.Vector3((i - 1) * CELL_X, 0, (j - 1) * CELL_Z); };

// ---------- storage ----------
const store = {
  best: (() => { try { return JSON.parse(localStorage.getItem('pitagora.best.v1')) || {}; } catch (e) { return {}; } })(),
  last: (() => { try { return JSON.parse(localStorage.getItem('pitagora.last.v1')) || { score: 0, left: 0 }; } catch (e) { return { score: 0, left: 0 }; } })(),
  name: localStorage.getItem('pitagora.name') || 'Player',
  save() { localStorage.setItem('pitagora.best.v1', JSON.stringify(this.best)); localStorage.setItem('pitagora.last.v1', JSON.stringify(this.last)); localStorage.setItem('pitagora.name', this.name); }
};
const bestOf = id => store.best[id] || 0;
const totalBest = () => Object.values(store.best).reduce((a, b) => a + b, 0);

// ---------- renderer / scene ----------
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.localClippingEnabled = true;
renderer.setClearColor(0x000064, 1); renderer.autoClear = false; renderer.setScissorTest(true);
const scene = new THREE.Scene();
scene.add(new THREE.AmbientLight(0xffffff, 1.55));
const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(-12, 40, 18); scene.add(sun);
const cam = new THREE.PerspectiveCamera(30, 1, 0.5, 2000);
const stripCam = new THREE.PerspectiveCamera(60, 6, 0.3, 2000); stripCam.layers.enable(0); stripCam.layers.enable(1);
const GAME_POS = new THREE.Vector3(0, C.CAM_H, C.CAM_Z), GAME_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-C.PHI, 0, 0));
const MENU_POS = new THREE.Vector3(0, C.F / MENU_PX, -13.5), MENU_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
// strip camera fitted to the video's top strip (hole/corner homography, stage 4 f3440): camera above the near edge of the board, 9.2 high, 11 deg down, vertical fov ~50 deg
let STRIP_F = 154.5; const STRIP_POS = new THREE.Vector3(-0.1, 9.23, 16.0), STRIP_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.192, 0, 0));
let W = 1, H = 1, S = 1, stripH = 100;
function layout() {
  W = innerWidth; H = innerHeight;
  S = Math.min(W / 460, H / 720);
  { const dd = Math.min(Math.max(S, 0.78), (W - 8) / 436); $('app').style.setProperty('--hs', Math.max(0, Math.min(12 * dd, W / 2 - 218 * dd - 4)) + 'px'); } $('app').style.setProperty('--s', S); $('app').style.setProperty('--d', Math.min(Math.max(S, 0.78), (W - 8) / 436));
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(W, H, false);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  stripH = Math.round(144 * S);
  cam.aspect = W / H; cam.fov = 2 * Math.atan((H / 2) / (C.F * S)) * 180 / Math.PI;
  cam.updateProjectionMatrix();
  const cy = 360 * S; cam.projectionMatrix.elements[9] = 2 * cy / H - 1; cam.projectionMatrix.elements[8] = 0;
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  stripCam.aspect = W / stripH; stripCam.fov = 2 * Math.atan((stripH / 2) / (STRIP_F * S)) * 180 / Math.PI;
  stripCam.updateProjectionMatrix();
  placeMenu(); placeLabels();
}
// stage 5: the top strip is a scripted picture (video f2322-f2650): olive corridor between hedges and a large black dinosaur, static
const decoScene = new THREE.Scene(), decoCam = new THREE.PerspectiveCamera(50, 6, 0.1, 500); let decoBuilt = false, decoBig = null; const decoSmall = [];
const dpx = (u, v, D) => [(u - 450) / STRIP_F * D, -(v - 72) / STRIP_F * D];
function poly(pts, D, mat) { const sh = new THREE.Shape(); pts.forEach(([u, v], i) => { const [x, y] = dpx(u, v, D); i ? sh.lineTo(x, y) : sh.moveTo(x, y); }); const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), mat); m.position.z = -D; return m; }
function buildDeco() {
  decoBuilt = true;
  decoScene.add(new THREE.AmbientLight(0xffffff, 1.4)); const l = new THREE.DirectionalLight(0xffffff, 1.6); l.position.set(-6, 10, 8); decoScene.add(l);
  const gt = new THREE.TextureLoader().load('assets/darkgrass.jpg'); gt.colorSpace = THREE.SRGBColorSpace; gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(10, 2);
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(900, 90), new THREE.MeshBasicMaterial({ map: gt, color: 0xffffff })); bg.position.z = -60; decoScene.add(bg);
  const wallR = poly([[505, 0], [1400, 0], [1400, 144], [840, 144], [500, 60]], 40, new THREE.MeshBasicMaterial({ color: 0x0f4318 })); decoScene.add(wallR);
  decoScene.add(poly([[-600, 150], [-600, 144], [110, 144], [470, 56], [500, 60], [840, 144], [840, 150]], 30, new THREE.MeshBasicMaterial({ color: 0x6c9238 })));
  const tan = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.25), new THREE.MeshBasicMaterial({ color: 0xcdbb88 })); const [tx, ty] = dpx(490, 54, 29); tan.position.set(tx, ty, -29); decoScene.add(tan);
  const pit = new THREE.Mesh(new THREE.CircleGeometry(0.25, 14), new THREE.MeshBasicMaterial({ color: 0x3b2a18 })); const [px2, py2] = dpx(518, 80, 29.5); pit.position.set(px2, py2, -29.5); pit.scale.set(1.2, 0.5, 1); decoScene.add(pit);
  const d = makeBigTrike(); const D = 13, [dx, dy] = dpx(375, 120, D); d.position.set(dx, dy, -D); d.rotation.set(0.1, -1.1, 0, 'YXZ'); d.scale.setScalar(2.1); decoScene.add(d); decoBig = d;
  for (let i = 0; i < 2; i++) { const sd = makeBigTrike(); sd.scale.setScalar(0.5); sd.visible = false; decoScene.add(sd); decoSmall.push(sd); }
}
// scripted strip scenery (video f2314-f3368, t0 = f2314; kinematic-style scripted motion, decorative only):
// big triceratops stands (f2330-2800), walks toward the strip camera and leaves at the left (f2810-2874), two small ones wander at the far end (f2878-3312), the big one is back at f3320.
const DECO_CYCLE = (3376 - 2314) / 30;
function updateDeco(tt) {
  const f = 2314 + (tt % DECO_CYCLE) * 30, ph = tt * 4.4;
  const ref = { x: 385, y: 120, D: 13 };
  const big = decoBig; if (!big) return;
  let show = true, x = ref.x, y = ref.y, D = ref.D, yaw = -1.1, mv = false;
  if (f >= 2800 && f < 2878) { // approach, huge, gone
    const k = Math.min(1, (f - 2800) / 74), e = k * k; mv = true;
    x = ref.x - 120 * k; y = ref.y + 55 * e; D = ref.D - 9 * e; yaw = -1.1 + 1.1 * k;
    if (f >= 2874) show = false;
  } else if (f >= 2878 && f < 3318) show = false;
  big.visible = show; const [dx, dy] = dpx(x, y, D); big.position.set(dx, dy + (mv ? Math.abs(Math.sin(ph)) * 0.05 : 0), -D); big.rotation.set(0.1, yaw, 0, 'YXZ'); big.scale.setScalar(2.1);
  const lg = big.userData.legs; lg.forEach((l, i) => { l.rotation.x = Math.sin(ph + (i % 2 ? Math.PI : 0)) * (mv ? 0.5 : 0.07); });
  const far = f >= 2878 && f < 3318;
  decoSmall.forEach((s, i) => {
    s.visible = far; if (!far) return; const tf = (f - 2878) / 30, w = i ? 1.7 : 1.1;
    const px = (i ? 468 : 446) + Math.sin(tf * 0.5 * w + i * 2) * 14, py = (i ? 56 : 54) + Math.cos(tf * 0.4 * w + i) * 2.5, D2 = 30; const [sx, sy] = dpx(px, py, D2);
    s.position.set(sx, sy, -D2); s.rotation.set(0.1, -0.9 + Math.cos(tf * 0.5 * w + i * 2) * 0.6, 0, 'YXZ'); s.scale.setScalar(1.3);
    s.userData.legs.forEach((l, j) => { l.rotation.x = Math.sin(tf * 5 + (j % 2 ? Math.PI : 0)) * 0.3; });
  });
}
function render() {
  const pr = renderer.getPixelRatio();
  renderer.setViewport(0, 0, W, H); renderer.setScissor(0, 0, W, Math.max(0, H - stripH));
  renderer.clear(); renderer.render(scene, cam);
  renderer.setViewport(0, H - stripH, W, stripH); renderer.setScissor(0, H - stripH, W, stripH);
  renderer.clearDepth();
  if (stage && stage.def.stripDeco && (mode === 'play' || mode === 'result')) { if (!decoBuilt) buildDeco(); decoCam.aspect = stripCam.aspect; decoCam.fov = stripCam.fov; decoCam.updateProjectionMatrix(); updateDeco(stage.time || 0); renderer.render(decoScene, decoCam); }
  else renderer.render(scene, stripCam);
}

// ---------- state ----------
let mode = 'menu';            // menu | trans | play | result
let stage = null, stageId = 0, previews = {}, previewStrip = null;
let trans = null, drag = null, myEntry = null, pendingRank = 0;
let physicsReady = false;

function stageDef(id) { const d = STAGES[id]; d.env = d.env || ENV[id]; return d; }

// ---------- menu previews ----------
function buildMenu() {
  const rim = new THREE.MeshLambertMaterial({ color: 0x167a16 }), rim2 = new THREE.MeshLambertMaterial({ color: 0x0c4f0c }), inner = new THREE.MeshBasicMaterial({ color: 0x021402 });
  for (let id = 1; id <= 9; id++) {
    const g = new THREE.Group(); const off = cellOff(id);
    const st = new WORLD.Stage(id, stageDef(id), { physics: false });
    st.env.visible = false; st.group.scale.set(1, 1, MENU_SCALE_Z);
    const box = new THREE.Group();
    const hx = CELL_X / 2 - 1.2, hz = CELL_Z / 2 - 1.2, th = 1.7, hgt = 4;
    const bt = (w, d, x, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), m); b.position.set(x, hgt / 2 - 0.1, z); box.add(b); };
    bt(2 * hx, th, 0, -hz + th / 2, rim); bt(2 * hx, th, 0, hz - th / 2, rim); bt(th, 2 * hz, -hx + th / 2, 0, rim2); bt(th, 2 * hz, hx - th / 2, 0, rim2);
    const bottom = new THREE.Mesh(new THREE.PlaneGeometry(2 * hx, 2 * hz), inner); bottom.rotation.x = -Math.PI / 2; bottom.position.y = -0.15; box.add(bottom);
    // clip everything of the preview to the interior of its box (video: each thumbnail stays inside its green frame)
    { const ix = hx - th, iz = hz - th, pl = [new THREE.Plane(new THREE.Vector3(1, 0, 0), -(off.x - ix)), new THREE.Plane(new THREE.Vector3(-1, 0, 0), off.x + ix), new THREE.Plane(new THREE.Vector3(0, 0, 1), -(off.z - iz)), new THREE.Plane(new THREE.Vector3(0, 0, -1), off.z + iz)];
      st.group.traverse(o => { if (!o.isMesh) return; const cl = m => { const c = m.clone(); c.clippingPlanes = pl; c.clipShadows = true; return c; }; o.material = Array.isArray(o.material) ? o.material.map(cl) : cl(o.material); }); }
    g.add(box); g.add(st.group); g.position.copy(off); scene.add(g);
    previews[id] = { g, st };
    if (id === 1) { st.strip.position.copy(off); scene.add(st.strip); previewStrip = st.strip; }
  }
}
function placeMenu() {
  const layer = $('menuLayer'); if (!layer.children.length) return;
  const rect = canvas.getBoundingClientRect();
  for (let id = 1; id <= 9; id++) {
    const off = cellOff(id), el = layer.children[id - 1];
    const px = (x, z) => { const v = new THREE.Vector3(x, 0, z).project(menuCamTmp()); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
    const [x0, y0] = px(off.x - 10.5, off.z - 13), [x1, y1] = px(off.x + 10.5, off.z + 13);
    const cx = (x0 + x1) / 2 - (W / 2 - 450 * S), cy = (y0 + y1) / 2, w = Math.max(50, (x1 - x0) * 0.98), h = Math.max(38, (y1 - y0) * 0.72); el.style.left = (cx - w / 2) + 'px'; el.style.top = (cy - h / 2) + 'px'; el.style.width = w + 'px'; el.style.height = h + 'px';
  }
}
let _mc; function menuCamTmp() { if (!_mc) _mc = cam.clone(); _mc.position.copy(MENU_POS); _mc.quaternion.copy(MENU_Q); _mc.updateMatrixWorld(true); _mc.projectionMatrix.copy(cam.projectionMatrix); _mc.projectionMatrixInverse.copy(cam.projectionMatrixInverse); return _mc; }

function buildMenuButtons() {
  const layer = $('menuLayer'); layer.innerHTML = '';
  for (let id = 1; id <= 9; id++) {
    const b = document.createElement('button'); b.className = 'cellbtn'; b.dataset.id = id; b.innerHTML = `<b></b><b></b>`;
    b.addEventListener('click', () => { if (mode === 'menu' && physicsReady) startStage(id); });
    layer.appendChild(b);
  }
}
function refreshText() {
  document.title = t('title');
  $('title').textContent = t('title'); $('btnHome').textContent = t('home'); $('btnReset').textContent = t('reset');
  $('btnRetry').textContent = t('retry'); $('btnToMenu').textContent = t('menu'); $('nameSave').textContent = t('save'); $('nameIn').placeholder = t('name');
  $('howto').textContent = t('howto'); $('ver').textContent = t('version') + ' ' + VERSION; $('featHhFull').textContent = t('featHh'); $('featHhShort').textContent = t('featHhShort'); $('featStbFull').textContent = t('featStb'); $('featStbShort').textContent = t('featStbShort');
  [...$('menuLayer').children].forEach((b, i) => { b.children[0].textContent = t('hole', { n: i + 1 }); b.children[1].textContent = bestOf(i + 1); });
  $('rpBack').textContent = '← ' + t('back'); $('rpTitle').textContent = t('rankingBtn') + ' / ' + t('title'); $('rpSelLbl').textContent = t('selHole'); $('rpMenu').textContent = t('menu');
  const sel = $('rpHole'), cur = sel.value || '1'; sel.innerHTML = ''; for (let i = 1; i <= 9; i++) { const o = document.createElement('option'); o.value = i; o.textContent = t('hole', { n: i }); sel.appendChild(o); } sel.value = cur;
  hudRefresh();
  if (!$('rankpage').hidden) loadRankPage();
  if (mode === 'result') fillResult();
}
function hudRefresh() {
  if (mode === 'menu' || mode === 'trans' && trans && trans.toMenu) {
    $('scoreBox').textContent = store.last.score; $('bn1').textContent = t('total'); $('bn2').textContent = totalBest();
    const tb = $('timerBox'); tb.className = 'box btn'; tb.textContent = t('rankingBtn');
  } else if (stage) {
    $('bn1').textContent = t('clear'); $('bn2').textContent = t('cond', { n: stage.def.clear });
    const tb = $('timerBox'); tb.className = 'box'; tb.textContent = stage.timeLeft();
    $('scoreBox').textContent = stage.score;
  }
  const showBtns = mode !== 'menu';
  $('btnHome').style.display = $('btnReset').style.display = showBtns ? '' : 'none';
  $('howto').style.display = mode === 'menu' ? 'block' : 'none';
  $('nkFeat').style.display = mode === 'menu' ? '' : 'none';
  $('menuLayer').style.display = mode === 'menu' ? '' : 'none';
}

// ---------- language ----------
function buildLangs() {
  for (const sel of [$('lang'), $('lang2')]) {
    sel.innerHTML = ''; LANGS.forEach(([c, n]) => { const o = document.createElement('option'); o.value = c; o.textContent = n; sel.appendChild(o); });
    sel.addEventListener('change', () => { setLang(sel.value); $('lang').value = $('lang2').value = sel.value; refreshText(); });
  }
  $('lang').value = $('lang2').value = getLang();
}

// ---------- stage lifecycle ----------
function newStage(id) {
  const st = new WORLD.Stage(id, stageDef(id));
  st.onOver = () => roundOver();
  scene.add(st.group); scene.add(st.strip);
  return st;
}
function disposeStage() {
  if (!stage) return; scene.remove(stage.group); scene.remove(stage.strip); stage.dispose(); stage = null;
  $('pops').innerHTML = ''; clearArrow(); drag = null;
}
function setView(base, off) { // base: game pose shift
  cam.position.copy(GAME_POS).add(off); cam.quaternion.copy(GAME_Q);
  stripCam.position.copy(STRIP_POS).add(off); stripCam.quaternion.copy(STRIP_Q);
}
function startStage(id) {
  stageId = id; const off = cellOff(id);
  disposeStage(); stage = newStage(id);
  stage.group.position.copy(off); stage.group.scale.z = MENU_SCALE_Z; stage.strip.position.copy(off); stage.env.visible = false;
  previews[id].g.visible = false;
  hideResult(); $('labels').innerHTML = ''; $('counter').style.display = 'none';
  trans = { t: 0, dur: 1.3, from: { p: MENU_POS.clone(), q: MENU_Q.clone() }, to: { p: GAME_POS.clone().add(off), q: GAME_Q.clone() }, sFrom: { p: STRIP_POS.clone().add(cellOff(1)), q: STRIP_Q.clone() }, sTo: { p: STRIP_POS.clone().add(off) }, off, toMenu: false, id };
  mode = 'trans'; hudRefresh();
}
function endIntoPlay() {
  const off = trans.off; stage.group.position.set(0, 0, 0); stage.group.scale.z = 1; stage.strip.position.set(0, 0, 0); stage.env.visible = true;
  Object.values(previews).forEach(p => p.g.visible = false); if (previewStrip) previewStrip.visible = false;
  setView(0, new THREE.Vector3()); trans = null; mode = 'play'; hudRefresh(); buildLabels();
  $('counter').style.display = stageId === 5 ? 'flex' : 'none'; placeCounter();
}
function goMenu() {
  if (mode === 'trans') return;
  const id = stageId, off = cellOff(id);
  hideResult(); drag = null; clearArrow(); $('labels').innerHTML = ''; $('counter').style.display = 'none';
  Object.values(previews).forEach(p => p.g.visible = true); previews[id].g.visible = false; if (previewStrip) previewStrip.visible = true;
  stage.group.position.copy(off); stage.strip.position.copy(off); stage.env.visible = false;
  cam.position.copy(GAME_POS).add(off);
  trans = { t: 0, dur: 1.1, from: { p: GAME_POS.clone().add(off), q: GAME_Q.clone() }, to: { p: MENU_POS.clone(), q: MENU_Q.clone() }, off, toMenu: true, id, sFrom: { p: STRIP_POS.clone().add(off) }, sTo: { p: STRIP_POS.clone().add(cellOff(1)) } };
  mode = 'trans'; hudRefresh();
}
function endIntoMenu() {
  previews[trans.id].g.visible = true; disposeStage(); trans = null; mode = 'menu';
  cam.position.copy(MENU_POS); cam.quaternion.copy(MENU_Q);
  stripCam.position.copy(STRIP_POS).add(cellOff(1)); stripCam.quaternion.copy(STRIP_Q);
  hudRefresh(); refreshText(); placeMenu();
}
function resetStage() { // same stage again, no result (the video's リセット button)
  if (mode === 'trans') return; const id = stageId; hideResult(); disposeStage(); stage = newStage(id); stage.env.visible = true; mode = 'play';
  setView(0, new THREE.Vector3()); $('labels').innerHTML = ''; buildLabels(); hudRefresh();
}
const ease = x => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
function stepTrans(dt) {
  trans.t += dt; const k = ease(Math.min(1, trans.t / trans.dur));
  cam.position.lerpVectors(trans.from.p, trans.to.p, k); cam.quaternion.slerpQuaternions(trans.from.q, trans.to.q, k);
  stripCam.position.lerpVectors(trans.sFrom.p, trans.sTo.p, k);
  stripCam.quaternion.copy(STRIP_Q);
  if (stage) stage.group.scale.z = trans.toMenu ? MENU_SCALE_Z + (1 - MENU_SCALE_Z) * (1 - k) : MENU_SCALE_Z + (1 - MENU_SCALE_Z) * k;
  if (trans.t >= trans.dur) { trans.toMenu ? endIntoMenu() : endIntoPlay(); }
}

// ---------- labels, counter, popups ----------
function toScreen(v) { cam.updateMatrixWorld(true); const p = v.clone().project(cam); return [(p.x + 1) / 2 * W - (W / 2 - 450 * S), (1 - p.y) / 2 * H]; }
function buildLabels() {
  const box = $('labels'); box.innerHTML = ''; if (!stage) return;
  stage.holes.forEach(h => { const d = document.createElement('div'); d.className = 'hl'; d.textContent = h.v; d.dataset.x = h.x; d.dataset.z = h.z; box.appendChild(d); });
  placeLabels();
}
function placeLabels() {
  const box = $('labels'); if (!box.children.length || mode === 'menu') return;
  [...box.children].forEach(d => { const [x, y] = toScreen(new THREE.Vector3(+d.dataset.x, WORLD.DISH_RIM, +d.dataset.z)); d.style.left = (x / S) * S + 'px'; d.style.top = (y - 25 * S) + 'px'; });
  placeCounter();
}
function placeCounter() { const c = $('counter'); if (c.style.display === 'none') return; const [x, y] = toScreen(new THREE.Vector3(0, 0, 13.6)); c.style.left = (x - 33 * S) + 'px'; c.style.top = (y - 17 * S) + 'px'; }
// video: no '+N' popup exists. A scored hole's number box shows its digit in red, goes blank for ~0.25 s, then shows the digit again
function holeFlash(e) { [...$('labels').children].forEach(d => { if (Math.abs(+d.dataset.x - e.x) < 0.01 && Math.abs(+d.dataset.z - e.z) < 0.01) { d.classList.remove('lf'); void d.offsetWidth; d.classList.add('lf'); } }); }
function popup(x, z, v) {
  const [sx, sy] = toScreen(new THREE.Vector3(x, 0.5, z)); const d = document.createElement('div'); d.className = 'pop' + (v >= 10 ? ' big' : ''); d.textContent = '+' + v;
  d.style.left = sx + 'px'; d.style.top = (sy - 10 * S) + 'px'; $('pops').appendChild(d); setTimeout(() => d.remove(), 1200);
}

// ---------- input (drag & launch) ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let arrow = null;
function clearArrow() { if (arrow) { scene.remove(arrow); arrow = null; } }
function setNdc(e) { const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, cam); }
function pickItem(e) {
  if (!stage || stage.shotUsed || mode !== 'play') return null;
  const r = canvas.getBoundingClientRect(); if (e.clientY - r.top < stripH) return null;
  setNdc(e); const items = stage.pickables(); const meshes = items.map(i => i.mesh);
  const hit = ray.intersectObjects(meshes, false)[0]; if (!hit) return null;
  return items[meshes.indexOf(hit.object)];
}
function planePoint(e, y) {
  setNdc(e); const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), out = new THREE.Vector3();
  return ray.ray.intersectPlane(pl, out) ? out : null;
}
canvas.addEventListener('pointerdown', e => {
  const it = pickItem(e); if (!it) return;
  canvas.setPointerCapture(e.pointerId);
  stage.wake(it); // scenery (pillars, planks, bars, pads, stones...) becomes a real dynamic body when taken
  const p = it.body.translation(); const origin = new THREE.Vector3(p.x, p.y, p.z);
  // the dragged object itself stays where it is (video: the real object does not move during the pull); the black sphere is the pointer marker
  const col = it.body.collider(0); col.setSensor(true); it.body.setGravityScale(0, true); it.body.setLinvel({ x: 0, y: 0, z: 0 }, true); it.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  drag = { it, origin, pull: new THREE.Vector3(), id: e.pointerId };
  stage.markerDrag(origin.x, origin.z);
  e.preventDefault();
});
canvas.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const P = planePoint(e, WORLD.MARKER_R); if (!P) return;
  const pull = P.sub(drag.origin); pull.y = 0; if (pull.length() > MAX_PULL) pull.setLength(MAX_PULL);
  const cx = Math.max(-stage.hw + 0.1, Math.min(stage.hw - 0.1, drag.origin.x + pull.x)), cz = Math.max(stage.zFar + 0.1, Math.min(stage.zNear - 0.1, drag.origin.z + pull.z));
  pull.set(cx - drag.origin.x, 0, cz - drag.origin.z);
  drag.pull.copy(pull); updateDragVisual();
});
function updateDragVisual() {
  const { it, origin, pull } = drag; const pos = origin.clone().add(pull);
  it.body.setTranslation({ x: origin.x, y: origin.y, z: origin.z }, true); it.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  stage.markerDrag(pos.x, pos.z);
  const len = pull.length();
  if (len < 0.5) { clearArrow(); return; }
  // video: dark-red cone, narrow tip at the dragged object, wide end at the sphere; only while pulling
  if (!arrow) { arrow = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1, 20), new THREE.MeshBasicMaterial({ color: 0x6e0a0a })); scene.add(arrow); }
  const dir = pull.clone().normalize(); // from the object toward the marker; the cone apex (+y) points at the object
  arrow.scale.set(1, len, 0.6); arrow.position.copy(origin).addScaledVector(dir, len / 2); arrow.position.y = origin.y;
  arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().multiplyScalar(-1));
}
function release(e) {
  if (!drag || (e && e.pointerId !== drag.id)) return;
  const { it, pull, origin } = drag; drag = null; clearArrow();
  it.body.collider(0).setSensor(false); it.body.setGravityScale(1, true);
  if (pull.length() < MIN_PULL) { it.body.setTranslation({ x: origin.x, y: origin.y, z: origin.z }, true); it.body.setLinvel({ x: 0, y: 0, z: 0 }, true); stage.relatch(it); stage.markerRest(); return; }
  stage.wakeLinked(it); stage.markerHide(); // video: sphere and cone vanish at once on release
  const v = pull.clone().setLength(WORLD.MAX_LAUNCH * Math.pow(pull.length() / MAX_PULL, LAUNCH_EXP)).multiplyScalar(stage.def.launchToward ? 1 : -1); // speed = 120 u/s * (pull/10)^1.5 (video: 34 / ~100 / ~115 u/s at arrow lengths 7 / 8.1 / 11.5)
  it.body.setLinvel({ x: v.x, y: 0, z: v.z }, true); if (it.r) it.body.setAngvel({ x: v.z / it.r, y: 0, z: -v.x / it.r }, true); /* launched rolling (no initial slip) */ stage.shotUsed = true; stage.shotItem = it; stage.shotInfo = { pull: pull.length(), v: v.length(), dir: [v.x, v.z] };
}
canvas.addEventListener('pointerup', e => release(e));
canvas.addEventListener('pointercancel', e => release(e));

// ---------- round end / result ----------
async function roundOver() {
  const st = stage; mode = 'result';
  const sc = st.score, id = stageId, cleared = sc >= st.def.clear;
  store.last = { score: sc, left: st.timeLeft() }; if (sc > bestOf(id)) store.best[id] = sc; store.save();
  const entry = { id: R.newId(), name: store.name, score: sc, cleared, hole: id, list: [], online: false };
  myEntry = entry; // shown immediately; the online list is merged in when it arrives
  fillResult(); $('result').classList.add('show'); $('labels').style.visibility = 'hidden'; hudRefresh();
  const j = await R.fetchList(id);
  entry.list = j.entries.slice(); entry.online = j.online;
  if (stage === st && myEntry === entry) fillResult(); // (reset / home may have been pressed meanwhile; the score is still sent)
  R.submit(id, entry).then(ok => { entry.sent = ok; });
}
function fillResult() {
  if (!myEntry) return;
  const all = myEntry.list.filter(e => e.id !== myEntry.id).concat([{ id: myEntry.id, name: myEntry.name, score: myEntry.score }]);
  const { rows, myRank } = R.rankRows(all, myEntry.id);
  $('rscore').textContent = myEntry.score; $('rrank').textContent = t('rankN', { n: myRank }); $('rclear').textContent = myEntry.cleared ? t('cleared') : '';
  $('rlist').firstChild.textContent = t('recent');
  const box = $('rlist').querySelector('.rrows'); box.innerHTML = '';
  const shown = rows.slice(0, 60); if (!shown.some(r => r.id === myEntry.id)) shown.splice(59, 1, rows.find(r => r.id === myEntry.id)); // own row always listed
  shown.forEach(r => { const d = document.createElement('div'); d.className = 'rr' + (r.id === myEntry.id ? ' me' : ''); d.innerHTML = `<span></span><span></span><span></span>`; d.children[0].textContent = r.rank; d.children[1].textContent = r.score; d.children[2].textContent = r.name; box.appendChild(d); if (r.id === myEntry.id) setTimeout(() => d.scrollIntoView({ block: 'nearest' }), 50); });
  $('nameIn').value = myEntry.name;
}
function hideResult() { $('result').classList.remove('show'); $('labels').style.visibility = ''; myEntry = null; }
$('nameForm').addEventListener('submit', async e => {
  e.preventDefault(); if (!myEntry) return; const nm = ($('nameIn').value.trim() || 'Player').slice(0, 14); store.name = nm; store.save(); myEntry.name = nm;
  await R.submit(myEntry.hole, myEntry); fillResult();
  $('nameSave').textContent = t('saved'); setTimeout(() => $('nameSave').textContent = t('save'), 1200);
});

// ---------- ranking page ----------
async function loadRankPage() {
  const h = +$('rpHole').value || 1; const ul = $('rpList'); ul.innerHTML = '';
  const j = await R.fetchList(h); const ids = R.mine(); (JSON.parse(localStorage.getItem('pitagora.rank.v1') || '{}')[h] || []).forEach(e => ids.add(e.id)); const { rows } = R.rankRows(j.entries, ids);
  $('rpNote').textContent = j.online ? t('online') : t('offline');
  if (!rows.length) { const li = document.createElement('li'); li.textContent = t('noData'); li.style.display = 'block'; ul.appendChild(li); return; }
  rows.slice(0, 100).forEach(r => { const li = document.createElement('li'); if (r.me) li.className = 'me'; li.innerHTML = '<span></span><span></span><span></span>'; li.children[0].textContent = r.rank; li.children[1].textContent = r.score; li.children[2].textContent = r.name; ul.appendChild(li); });
}
function openRankPage() { $('rankpage').hidden = false; loadRankPage(); }
$('rpHole').addEventListener('change', loadRankPage);
$('rpBack').addEventListener('click', () => $('rankpage').hidden = true);
$('rpMenu').addEventListener('click', () => $('rankpage').hidden = true);
$('timerBox').addEventListener('click', () => { if (mode === 'menu') openRankPage(); });
$('btnHome').addEventListener('click', () => { if (mode === 'play' || mode === 'result') goMenu(); });
$('btnToMenu').addEventListener('click', () => { if (mode === 'result') goMenu(); });
$('btnReset').addEventListener('click', () => { if (mode === 'play' || mode === 'result') resetStage(); });
$('btnRetry').addEventListener('click', () => { if (mode === 'result') resetStage(); });

// ---------- main loop ----------
let acc = 0, prev = performance.now(), lastScore = 0, paused = false;
function frame(now) {
  const dt = Math.min(0.1, (now - prev) / 1000); prev = now;
  if (mode === 'trans') stepTrans(dt);
  else if ((mode === 'play' || mode === 'result') && stage && !paused) {
    acc += dt; let n = 0; while (acc >= 1 / 60 && n++ < 5) { stage.update(1 / 60); acc -= 1 / 60; } if (n >= 5) acc = 0;
    const ev = stage.holeEvents.splice(0); ev.forEach(e => holeFlash(e));
    if (stage.score !== lastScore) { lastScore = stage.score; const sb = $('scoreBox'); sb.classList.remove('flash'); void sb.offsetWidth; sb.classList.add('flash'); }
    $('scoreBox').textContent = stage.score; $('timerBox').textContent = stage.timeLeft();
    if (stageId === 5) $('counter').textContent = stage.ballCount();
  }
  render(); requestAnimationFrame(frame);
}
window.__game = { setStrip(f, x, y, z, p) { STRIP_F = f; STRIP_POS.set(x, y, z); STRIP_Q.setFromEuler(new THREE.Euler(-p * Math.PI / 180, 0, 0)); stripCam.position.copy(STRIP_POS); stripCam.quaternion.copy(STRIP_Q); layout(); }, pause(b) { paused = b; }, render() { render(); }, forceEnd(score) { stage.shotUsed = true; if (score != null) stage.score = score; stage.ticks = stage.def.time - 1; stage.update(1 / 60); stage.update(1 / 60); }, ff(sec) { for (let i = 0; i < sec * 60; i++) { stage.update(1 / 60); } const ev = stage.holeEvents.splice(0); ev.forEach(e => holeFlash(e)); }, get stage() { return stage; }, get scene() { return scene; }, get previews() { return previews; }, get mode() { return mode; }, startStage, goMenu, resetStage, store, release: () => release(), get cam() { return cam; }, get stripCam() { return stripCam; }, toScreen, S: () => S, async waitReady() { while (!physicsReady || mode === 'trans') await new Promise(r => setTimeout(r, 50)); } };

(async function init() {
  setLang(detectLang()); buildLangs(); buildMenuButtons(); buildMenu(); layout(); refreshText();
  cam.position.copy(MENU_POS); cam.quaternion.copy(MENU_Q); stripCam.position.copy(STRIP_POS).add(cellOff(1)); stripCam.quaternion.copy(STRIP_Q);
  addEventListener('resize', layout); addEventListener('orientationchange', () => setTimeout(layout, 200));
  requestAnimationFrame(frame);
  await WORLD.initPhysics(); physicsReady = true;
  if (location.hash.startsWith('#stage')) startStage(+location.hash.slice(6) || 1);
})();
