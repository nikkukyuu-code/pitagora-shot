import { serve, launch, open, sleep } from './lib.mjs';
const s = await serve(8295); const b = await launch();
const page = await open(b, `http://localhost:8295/index.html?rankapi=off`, 900, 720); await sleep(1200);
await page.evaluate(async () => { const G = window.__game; G.startStage(1); await G.waitReady(); G.pause(true); });
// cancelled pull of the pillar (tiny movement) with the real mouse
const a = await page.evaluate(() => { const G = window.__game, st = G.stage; const leg = st.supports[0].members.find(m => m.role === 'pillar'); const t = leg.body.translation(); const V = G.cam.position.constructor; return G.toScreen(new V(t.x, t.y, t.z)); });
await page.mouse.move(a[0], a[1]); await page.mouse.down(); await page.mouse.move(a[0] + 2, a[1] + 2); await page.mouse.up();
const r = await page.evaluate(() => { const st = window.__game.stage; const g = st.supports[0]; const leg = g.members.find(m => m.role === 'pillar'); const top = g.members.find(m => m.role === 'platform'); const lt = leg.body.translation();
  const info = { relatched: leg.latent && !leg.dyn && leg.body.isFixed(), joint: !!leg.joint, shot: st.shotUsed };
  const ball = st.addBall(lt.x + 6, 0.5, lt.z + 6, 'white'); ball.body.setLinvel({ x: -60, y: 0, z: -60 }, true); st.shotUsed = true; for (let k = 0; k < 300; k++) st.update(1 / 60);
  const q = leg.body.rotation(); info.tilt = Math.round(Math.acos(1 - 2 * (q.x * q.x + q.z * q.z)) * 180 / Math.PI); info.topY = +top.body.translation().y.toFixed(2); return info; });
console.log(JSON.stringify(r)); await b.close(); s.close();
