// Round 12: on every stage take and launch one object of every kind with the real mouse (pointerdown -> pull -> pointerup)
import { serve, launch, open, sleep } from './lib.mjs';
const PORT = +process.env.PORT || 8261; const s = await serve(PORT); const b = await launch();
const page = await open(b, `http://localhost:${PORT}/index.html?rankapi=off`, 900, 720); await sleep(1200);
const only = process.env.STAGES ? process.env.STAGES.split(',').map(Number) : [1,2,3,4,5,6,7,8,9];
const shots = process.env.SHOTS; // e.g. "1:dwood" save pull/release screenshots for stage:type
let fail = 0, total = 0; const table = {};
for (const stg of only) {
  const groups = await page.evaluate(async (stg) => { const G = window.__game; G.startStage(stg); await G.waitReady(); G.pause(true); const g = {};
    G.stage.pickables().forEach((it, i) => { const k = it.kind + ':' + (it.type || '-'); (g[k] = g[k] || []).push(i); }); return g; }, stg);
  for (const [key, idxs] of Object.entries(groups)) {
    total++; let ok = false, info = null;
    // try several members and several screen points until the mouse really grabs one of this kind
    outer: for (const idx of idxs.slice(0, 6)) {
      await page.evaluate(async (stg) => { const G = window.__game; G.startStage(stg); await G.waitReady(); G.pause(true); }, stg);
      const pts = await page.evaluate((idx) => { const G = window.__game, st = G.stage; const V = G.cam.position.constructor; const it = st.pickables()[idx]; const m = it.mesh; const t = it.body.translation(); const c = new V(t.x, t.y, t.z);
        const P = [G.toScreen(c)]; try { m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox; for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) { const w = m.localToWorld(new V(x, y, z)); P.push(G.toScreen(new V(c.x + (w.x - c.x) * 0.6, c.y + (w.y - c.y) * 0.6, c.z + (w.z - c.z) * 0.6))); } } catch (e) {}
        const e = st.pickables()[idx].body.translation(); const side = (st.zNear - e.z) >= (e.z - st.zFar) ? 1 : -1; const q = new V(e.x, 2.37, Math.max(st.zFar + 0.2, Math.min(st.zNear - 0.2, e.z + side * 7))); return { P, to: G.toScreen(q) }; }, idx);
      for (const p of pts.P) {
        if (p[0] < 0 || p[1] < 0 || p[0] > 900 || p[1] > 720) continue;
        await page.mouse.move(p[0], p[1]); await page.mouse.down();
        const grabbed = await page.evaluate((idx) => { const st = window.__game.stage; const it = st.pickables()[idx]; return it.body.gravityScale() === 0; }, idx);
        if (!grabbed) { await page.mouse.up(); continue; }
        const before = await page.evaluate((idx) => { const it = window.__game.stage.pickables()[idx]; const t = it.body.translation(); return [t.x, t.y, t.z]; }, idx);
        for (let i = 1; i <= 6; i++) await page.mouse.move(p[0] + (pts.to[0] - p[0]) * i / 6, p[1] + (pts.to[1] - p[1]) * i / 6);
        const during = await page.evaluate((idx) => { const it = window.__game.stage.pickables()[idx]; const t = it.body.translation(); return [t.x, t.y, t.z]; }, idx);
        if (shots && shots.split(',').includes(stg + ':' + (key.split(':')[1]))) await page.screenshot({ path: `/workspace/pitagora/shots/r12/pull_s${stg}_${key.replace(':', '_')}.png` });
        await page.mouse.up();
        const r = await page.evaluate((idx) => { const st = window.__game.stage; const it = st.shotItem; const V0 = it ? it.body.linvel() : null; const t0 = it && it.body.translation(); const o = { used: st.shotUsed, same: it === st.pickables()[idx] || (it && it.kind) , sp: V0 && Math.hypot(V0.x, V0.z), dyn: it && it.dyn, y0: t0 && t0.y }; return o; }, idx);
        if (shots && shots.split(',').includes(stg + ':' + (key.split(':')[1]))) { await page.evaluate(() => { const st = window.__game.stage; for (let k = 0; k < 6; k++) st.update(1 / 60); }); await sleep(200); await page.screenshot({ path: `/workspace/pitagora/shots/r12/launch_s${stg}_${key.replace(':', '_')}.png` }); }
        const after = await page.evaluate((idx) => { const st = window.__game.stage; let mx = null, b0 = null; const it = st.shotItem; for (let k = 0; k < 60; k++) { st.update(1 / 60); if (!it.body || it.alive === false) return [0, -9, 0]; const t = it.body.translation(); if (!b0) b0 = [t.x, t.z]; const d = Math.hypot(t.x - b0[0], t.z - b0[1]); if (mx == null || d > mx[3]) mx = [t.x, t.y, t.z, d]; } return mx; }, idx);
        const held = Math.hypot(during[0] - before[0], during[2] - before[2]) < 0.05;
        const moved = after && after[1] > -0.2 ? Math.hypot(after[0] - before[0], after[2] - before[2]) : 99; // 99 = fell into a hole
        ok = r.used && held && r.sp > 5 && moved > 0.5; info = { held, used: r.used, sp: r.sp && +r.sp.toFixed(1), moved: +moved.toFixed(1) };
        break outer;
      }
    }
    if (!ok) fail++; console.log(`${ok ? 'OK  ' : 'FAIL'} stage ${stg} ${key} x${idxs.length} ${JSON.stringify(info)}`);
  }
}
console.log(`launch kinds: ${total - fail}/${total}`);
await b.close(); s.close();
