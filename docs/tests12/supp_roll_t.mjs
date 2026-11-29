// rolling white ball (gravity on, on the floor) hits the pillar from several directions/speeds
import { serve, launch, open, sleep } from './lib.mjs';
const s = await serve(8291); const b = await launch();
const page = await open(b, `http://localhost:8291/index.html?rankapi=off`, 900, 720); await sleep(1200);
let bad = 0, n = 0;
for (const v of [30, 60, 86, 120]) for (const ang of [30, 90, 150, 210, 270, 330]) {
  const r = await page.evaluate(async (v, ang) => {
    const G = window.__game; G.startStage(1); await G.waitReady(); G.pause(true); const st = G.stage; const g = st.supports[0]; const leg = g.members.find(m => m.role === 'pillar'), top = g.members.find(m => m.role === 'platform');
    const lt = leg.body.translation(); const a = ang * Math.PI / 180; const d = 6; const ball = st.addBall(lt.x + Math.cos(a) * d, 0.5, lt.z + Math.sin(a) * d, 'white');
    ball.body.setLinvel({ x: -Math.cos(a) * v, y: 0, z: -Math.sin(a) * v }, true); st.shotUsed = true;
    for (let k = 0; k < 300; k++) st.update(1 / 60);
    const q = leg.body.rotation(); const up = 1 - 2 * (q.x * q.x + q.z * q.z); const t = top.body.translation(); const l = leg.body.translation();
    return { done: g.done, tilt: Math.round(Math.acos(Math.max(-1, Math.min(1, up))) * 180 / Math.PI), legY: +l.y.toFixed(2), topY: +t.y.toFixed(2), hanging: st.items.filter(i => i.kind === 'ball' && i.alive !== false && i.body.translation().y > 1.5 && i.body.isSleeping()).length };
  }, v, ang);
  n++; const good = r.done && r.tilt > 45 && r.topY < 1 && r.hanging === 0; if (!good) bad++; console.log(good ? 'OK  ' : 'BAD ', v, ang, JSON.stringify(r));
}
console.log(`rolling hits: ${n - bad}/${n} topple`); await b.close(); s.close();
