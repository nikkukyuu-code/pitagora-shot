import { serve, launch, sleep } from './lib.mjs';
import fs from 'fs';
const BASE = process.env.QA_URL; // e.g. https://nikkukyuu-code.github.io/pitagora-shot/game/  (or local)
const TAG = process.env.QA_TAG || 'live';
let local = null; let URL = BASE;
if (!BASE) { local = await serve(8160); URL = 'http://localhost:8160/index.html'; }
const b = await launch();
const results = []; const ok = (n, c, i = '') => { results.push({ n, pass: !!c }); console.log(c ? 'PASS' : 'FAIL', n, i); };
const cfgs = [['phone', 412, 780, true], ['pc', 1280, 720, false]];
for (const [dn, w, h, touch] of cfgs) {
  const page = await b.newPage();
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch });
  const errs = [], bad = [], reqs = [];
  await page.setRequestInterception(true);
  page.on('request', r => { const u = r.url(); reqs.push(u); if (/abacus\.jasoncameron\.dev|visit/i.test(u)) r.abort(); else r.continue(); });
  page.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  await page.goto(URL + (URL.includes('?') ? '&' : '?') + 'rankapi=test', { waitUntil: 'load' }); await sleep(2500);
  const ver = await page.evaluate(() => document.getElementById('ver')?.textContent);
  ok(`${dn} version label`, /\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(ver || ''), ver);
  const lang = await page.evaluate(() => document.querySelector('.langwrap select')?.value);
  const picker = await page.evaluate(() => { const r = document.querySelector('.langwrap')?.getBoundingClientRect(); const t = document.getElementById('title')?.getBoundingClientRect(); return r && t ? { l: r.left, w: r.width, h: r.height, titleLeft: t.left, right: r.right } : null; });
  ok(`${dn} picker visible, left of title`, picker && picker.w > 60 && picker.h >= 18 && picker.right <= picker.titleLeft + 2, JSON.stringify(picker) + ' lang=' + lang);
  await page.screenshot({ path: `/workspace/pitagora/shots/qa_${TAG}_${dn}_menu.png` });
  for (let k = 1; k <= 9; k++) {
    const tag = `${dn} stage${k}`;
    // enter the stage from the menu with a real tap / click
    const cell = await page.evaluate(k => { const r = document.querySelectorAll('.cellbtn')[k - 1].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, k);
    if (touch) await page.touchscreen.tap(cell[0], cell[1]); else await page.mouse.click(cell[0], cell[1]);
    await sleep(1500); await page.evaluate(() => window.__game.waitReady());
    const st0 = await page.evaluate(() => ({ mode: window.__game.mode, id: window.__game.stage.id }));
    ok(`${tag} entered`, st0.mode === 'play' && st0.id === k, JSON.stringify(st0));
    await sleep(2600); // matrix ball drop-in
    const pos = await page.evaluate(() => { const G = window.__game, st = G.stage; const it = st.items.find(i => i.type === 'matrix' && i.pick) || st.pickables()[0]; if (!it) return null; const p = it.body.translation(); let tx = 0, tz = 0, n = 0; st.items.filter(i => i.type === 'white' && i.alive).forEach(w => { const q = w.body.translation(); tx += q.x; tz += q.z; n++; }); if (n) { tx /= n; tz /= n; } let dx = tx - p.x, dz = tz - p.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; const V = G.cam.position.constructor; const a = G.toScreen(new V(p.x, p.y, p.z)), bb = G.toScreen(new V(p.x - dx * 7, p.y, p.z - dz * 7)); const fr = document.getElementById('frame').getBoundingClientRect(); return { a: [a[0] + fr.left, a[1]], b: [bb[0] + fr.left, bb[1]], vis: it.mesh.visible }; });
    ok(`${tag} launchable object present`, pos && pos.vis, JSON.stringify(pos));
    if (!pos) continue;
    if (touch) { const t = await page.touchscreen.touchStart(pos.a[0], pos.a[1]); await t.move((pos.a[0] + pos.b[0]) / 2, (pos.a[1] + pos.b[1]) / 2); await t.move(pos.b[0], pos.b[1]); await sleep(150); if (k === 4 || k === 9) await page.screenshot({ path: `/workspace/pitagora/shots/qa_${TAG}_${dn}_s${k}_aim.png` }); await t.end(); }
    else { await page.mouse.move(pos.a[0], pos.a[1]); await page.mouse.down(); await page.mouse.move((pos.a[0] + pos.b[0]) / 2, (pos.a[1] + pos.b[1]) / 2, { steps: 4 }); await page.mouse.move(pos.b[0], pos.b[1], { steps: 4 }); await sleep(150); if (k === 4 || k === 9) await page.screenshot({ path: `/workspace/pitagora/shots/qa_${TAG}_${dn}_s${k}_aim.png` }); await page.mouse.up(); }
    await sleep(300);
    const sh = await page.evaluate(() => { const st = window.__game.stage; return { used: st.shotUsed, v: st.shotInfo && st.shotInfo.v }; });
    ok(`${tag} shot accepted (${touch ? 'touch' : 'mouse'} drag)`, sh.used && sh.v > 4, JSON.stringify(sh));
    await sleep(2500); await page.screenshot({ path: `/workspace/pitagora/shots/qa_${TAG}_${dn}_s${k}.png` });
    await page.evaluate(() => { window.__game.ff(12); window.__game.forceEnd(); }); await sleep(2500);
    const fin = await page.evaluate(() => ({ mode: window.__game.mode, shown: document.getElementById('result').classList.contains('show'), score: document.getElementById('rscore').textContent, rows: document.querySelectorAll('#rlist .rr').length, me: document.querySelectorAll('#rlist .rr.me').length, note: document.getElementById('rpNote')?.textContent || '' }));
    ok(`${tag} result + ranking list`, fin.mode === 'result' && fin.shown && fin.rows >= 1 && fin.me >= 1, JSON.stringify(fin));
    if (k === 4) await page.screenshot({ path: `/workspace/pitagora/shots/qa_${TAG}_${dn}_result.png` });
    // back to the menu via the bottom button
    const btn = await page.evaluate(() => { const r = document.getElementById('btnToMenu').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width]; });
    if (touch) await page.touchscreen.tap(btn[0], btn[1]); else await page.mouse.click(btn[0], btn[1]);
    await sleep(1800); const m = await page.evaluate(() => window.__game.mode);
    ok(`${tag} back to menu`, m === 'menu', m);
  }
  // ranking page (the timer box doubles as the ranking button in the menu)
  const rk = await page.evaluate(() => { const r = document.getElementById('timerBox').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (touch) await page.touchscreen.tap(rk.x, rk.y); else await page.mouse.click(rk.x, rk.y);
  await sleep(3000);
  const rp = await page.evaluate(() => ({ open: !document.getElementById('rankpage').hidden, rows: document.querySelectorAll('#rpList li').length, note: document.getElementById('rpNote')?.textContent }));
  await page.screenshot({ path: `/workspace/pitagora/shots/qa_${TAG}_${dn}_rank.png` });
  ok(`${dn} ranking page opens with rows (test API)`, rp.open && rp.rows >= 1, JSON.stringify(rp));
  const mb = await page.evaluate(() => { const r = document.getElementById('rpMenu').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (touch) await page.touchscreen.tap(mb.x, mb.y); else await page.mouse.click(mb.x, mb.y);
  await sleep(500); ok(`${dn} ranking page closes`, await page.evaluate(() => document.getElementById('rankpage').hidden));
  ok(`${dn} console/page errors = 0`, errs.length === 0, JSON.stringify(errs.slice(0, 5)));
  ok(`${dn} no HTTP>=400`, bad.length === 0, JSON.stringify(bad.slice(0, 5)));
  const prod = reqs.filter(u => /pitagora-ranking\./.test(u) && !/-test/.test(u)).length;
  ok(`${dn} 0 production ranking requests`, prod === 0, 'prod=' + prod + ' test=' + reqs.filter(u => /-test/.test(u)).length);
  await page.close();
}
const f = results.filter(r => !r.pass).length; console.log(`QA ${results.length - f}/${results.length} passed`);
await b.close(); if (local) local.close();
