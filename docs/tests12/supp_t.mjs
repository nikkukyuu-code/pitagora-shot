// Round 13: hit the supporting pillar / platform with a ball and see them fall
import { serve, launch, open, sleep } from './lib.mjs';
const s = await serve(8281); const b = await launch();
const page = await open(b, `http://localhost:8281/index.html?rankapi=off`, 900, 720); await sleep(1200);
for (const stg of [1,2,3,4,5,6,7,8,9]) {
  const info = await page.evaluate(async (stg) => { const G = window.__game; G.startStage(stg); await G.waitReady(); G.pause(true); const st = G.stage; return (st.supports || []).map(g => g.members.map(m => [m.role, m.type])); }, stg);
  console.log('stage', stg, 'support groups', JSON.stringify(info));
}
for (const mode of ['leg', 'top-side']) {
  const r = await page.evaluate(async (mode) => {
    const G = window.__game; G.startStage(1); await G.waitReady(); G.pause(true); const st = G.stage; const g = st.supports[0]; const leg = g.members.find(m => m.role === 'pillar'), top = g.members.find(m => m.role === 'platform');
    const lt = leg.body.translation(), tt = top.body.translation(); const t0 = { leg: [lt.x, lt.y, lt.z], top: [tt.x, tt.y, tt.z] };
    // a ball launched at the target from the open side
    const tgt = mode === 'leg' ? lt : { x: tt.x - 4.5, y: 4.2, z: tt.z - 1 }; const start = { x: tgt.x + 6, y: mode === 'leg' ? 0.5 : 4.2, z: tgt.z + 6 };
    const ball = st.addBall(start.x, start.y, start.z, 'white'); const dx = tgt.x - start.x, dz = tgt.z - start.z, L = Math.hypot(dx, dz);
    ball.body.setLinvel({ x: dx / L * 60, y: 0, z: dz / L * 60 }, true); ball.body.setGravityScale(mode === 'leg' ? 1 : 0, true); st.shotUsed = true; const out = [];
    for (let k = 0; k < 240; k++) { st.update(1 / 60); if (k % 30 === 0 || k === 239) { const a = leg.body.translation(), c = top.body.translation(); out.push([k, g.done, +a.y.toFixed(2), +c.y.toFixed(2), +c.x.toFixed(1)]); } }
    return { t0, out, falls: st.supportFalls };
  }, mode);
  console.log(mode, JSON.stringify(r));
}
await b.close(); s.close();
