// UNPAUSED real-time proof: real mouse pull of the white ball nearest to the pillar, aimed at the pillar; screenshots + physics at each frame
import { serve, launch, open, sleep } from './lib.mjs';
const LIVE = process.env.URL; let s = null, url = LIVE; if (!LIVE) { s = await serve(8311); url = 'http://localhost:8311/index.html?rankapi=off'; }
const b = await launch(); const page = await open(b, url, 900, 720); await sleep(2500);
const TAG = process.env.TAG || 'a'; const FROM = process.env.FROM || 'front'; // front = ball comes from the player side, side = from the right
await page.evaluate(async () => { const G = window.__game; G.startStage(1); await G.waitReady(); G.pause(false); window.__st = G.stage; });
await sleep(1500);
const phys = () => page.evaluate(() => { const st = window.__st; const g = st.supports[0]; const leg = g.members.find(m => m.role === 'pillar'), top = g.members.find(m => m.role === 'platform'); const q = leg.body.rotation(); const l = leg.body.translation(), t = top.body.translation();
  const tb = st.items.filter(i => i.kind === 'ball' && (String(i.type).startsWith('table') || i.type === 'dark_0.55')).map(i => +i.body.translation().y.toFixed(1)); const ax = [2 * (q.x * q.y + q.w * q.z), 1 - 2 * (q.x * q.x + q.z * q.z), 2 * (q.y * q.z - q.w * q.x)].map(v => +v.toFixed(2));
  return { ver: document.body.innerText.match(/\d{4}-\d\d-\d\d \d\d:\d\d:\d\d/)?.[0], fell: g.done, legY: +l.y.toFixed(2), legAxis: ax, topY: +t.y.toFixed(2), tableBallsY: tb.join(','), shot: st.shotUsed }; });
const P = `/workspace/pitagora/shots/r13_proof_s1_${TAG}_`; const shot = async (n) => { await page.screenshot({ path: P + n + '.png' }); console.log(n, JSON.stringify(await phys())); };
await shot('0_before');
// real mouse: the ball nearest the pillar (in the chosen direction) is pulled away from the pillar, so it is launched into it
const pts = await page.evaluate((FROM) => { const G = window.__game, st = G.stage, V = G.cam.position.constructor; const leg = st.supports[0].members.find(m => m.role === 'pillar'); const lt = leg.body.translation();
  const cand = st.pickables().filter(i => i.kind === 'ball' && i.type === 'white');
  const it = cand.sort((a, c) => Math.hypot(a.body.translation().x - lt.x, a.body.translation().z - lt.z) - Math.hypot(c.body.translation().x - lt.x, c.body.translation().z - lt.z))[0];
  const p = it.body.translation(); let dx = p.x - lt.x, dz = p.z - lt.z; const L = Math.hypot(dx, dz); dx /= L; dz /= L;
  return { a: G.toScreen(new V(p.x, p.y, p.z)), b: G.toScreen(new V(p.x + dx * 8, 2.37, p.z + dz * 8)), L }; }, FROM);
await page.mouse.move(pts.a[0], pts.a[1]); await page.mouse.down(); for (let i = 1; i <= 8; i++) { await page.mouse.move(pts.a[0] + (pts.b[0] - pts.a[0]) * i / 8, pts.a[1] + (pts.b[1] - pts.a[1]) * i / 8); await sleep(30); }
await shot('1_pulled'); await page.mouse.up();
await sleep(500); await shot('2_hit'); await sleep(700); await shot('3_falling'); await sleep(5000); await shot('4_settled');
await b.close(); if (s) s.close();
