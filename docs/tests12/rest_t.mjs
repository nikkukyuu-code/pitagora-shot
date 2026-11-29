import { serve, launch, open, sleep } from './lib.mjs';
const PORT = +process.env.PORT || 8251; const s = await serve(PORT); const b = await launch();
const page = await open(b, `http://localhost:${PORT}/index.html?rankapi=off`, 900, 720); await sleep(1200);
let fails = 0; const SECS = +(process.env.SECS || 8);
for (let stg = 1; stg <= 9; stg++) {
  const r = await page.evaluate(async (stg, SECS) => {
    const G = window.__game; G.startStage(stg); await G.waitReady(); G.pause(true); const st = G.stage;
    const snap = () => st.items.filter(i => i.body && i.alive !== false).map(i => { const t = i.body.translation(), q = i.body.rotation(); return [t.x, t.y, t.z, q.x, q.y, q.z, q.w]; });
    const a = snap(); const ang0 = st.movers.map(m => m.ang); let angMoved = 0; const items = st.items.slice(); const first = new Map(); const n0 = items.length;
    for (let k = 0; k < 60 * SECS; k++) { st.update(1 / 60); st.movers.forEach((m, j) => { if (Math.abs(m.ang - ang0[j]) > 0.1) angMoved++; }); if (k % 6 === 0) items.forEach((it, i) => { if (it.alive === false || first.has(i)) return; const t = it.body.translation(); const d = Math.hypot(t.x - a[i][0], t.y - a[i][1], t.z - a[i][2]); if (d > 0.05) first.set(i, [k / 60, d]); }); }
    const out = {}; items.forEach((it, i) => { if (first.has(i)) { const key = it.kind + ':' + it.type; (out[key] = out[key] || []).push(first.get(i).map(v => +v.toFixed(2))); } });
    return { stg, n: n0, moved: Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length + ' e.g. ' + JSON.stringify(v.slice(0, 3))])), score: st.score, movers: st.movers.length, gated: st.movers.filter(m => m.gate).length, mechMoving: angMoved > 0 };
  }, stg, SECS);
  const bad = Object.keys(r.moved).length > 0 || r.score !== 0 || (r.movers > r.gated && !r.mechMoving); if (bad) fails++;
  console.log((bad ? 'FAIL ' : 'OK   ') + JSON.stringify(r));
}
console.log(`start-rest audit: ${9 - fails}/9 stages clean`); await b.close(); s.close(); process.exit(fails ? 1 : 0);
