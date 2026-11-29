import { serve, launch, open, sleep } from './lib.mjs';
const s = await serve(8282); const b = await launch();
const page = await open(b, `http://localhost:8282/index.html?rankapi=off`, 900, 720); await sleep(1200); await page.evaluate((f) => { window.__FR = f; }, process.env.FR ? +process.env.FR : null);
let fails = 0;
for (const [type, y, v, nt] of [['white', 0.5, 100], ['white', 3.0, 100], ['white', 3.0, 40], ["big", 1.0, 70], ['big', 2.0, 70]]) {
  const r = await page.evaluate(async (type, y, v, nt) => { window.__notop = nt; window.__fr = window.__FR;
    const G = window.__game; G.startStage(1); await G.waitReady(); G.pause(true); const st = G.stage; const g = st.supports[0]; const leg = g.members.find(m => m.role === 'pillar'), top = g.members.find(m => m.role === 'platform');
    const lt = leg.body.translation(); if (window.__notop) top.body.setEnabled(false); if (window.__fr != null) { top.body.collider(0).setFriction(window.__fr); leg.body.collider(0).setFriction(window.__fr); } const start = { x: lt.x + 6, y, z: lt.z + 6 };
    const ball = st.addBall(start.x, start.y, start.z, type); const dx = lt.x - start.x, dz = lt.z - start.z, L = Math.hypot(dx, dz);
    ball.body.setLinvel({ x: dx / L * v, y: 0, z: dz / L * v }, true); ball.body.setGravityScale(0, true); st.shotUsed = true;
    for (let k = 0; k < 300; k++) { st.update(1 / 60); if (k === 20) ball.body.setGravityScale(1, true); }
    const q = leg.body.rotation(); const up = new G.cam.position.constructor(0, 1, 0).applyQuaternion(new G.cam.quaternion.constructor(q.x, q.y, q.z, q.w));
    const a = leg.body.translation(), c = top.body.translation(); return { done: g.done, legY: +a.y.toFixed(2), legTiltDeg: +(Math.acos(Math.min(1, up.y)) * 180 / Math.PI).toFixed(0), topY: +c.y.toFixed(2), hanging: st.items.filter(i => i.kind === 'ball' && i.alive !== false && i.body.translation().y > 1.5 && i.body.isSleeping()).length };
  }, type, y, v, nt);
  const good = r.done && r.legTiltDeg > 45 && r.topY < 1.0 && r.hanging === 0; if (!good) fails++; console.log(good ? 'OK  ' : 'FAIL', type, y, v, JSON.stringify(r));
}
console.log(`support-hit audit: ${fails ? 'FAIL' : 'all fall'}`); await b.close(); s.close(); process.exit(fails ? 1 : 0);
