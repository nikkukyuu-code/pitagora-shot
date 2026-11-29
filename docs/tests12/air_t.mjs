import { serve, launch, open, sleep } from './lib.mjs';
const s = await serve(8303); const b = await launch();
const page = await open(b, `http://localhost:8303/index.html?rankapi=off`, 900, 720); await sleep(1200);
console.log(JSON.stringify(await page.evaluate(async () => {
  const G = window.__game; G.startStage(1); await G.waitReady(); G.pause(true); const st = G.stage; const g = st.supports[0]; const leg = g.members.find(m => m.role === 'pillar');
  const tb = st.items.filter(i => i.kind === 'ball' && (String(i.type).startsWith('table') || i.type === 'dark_0.55')); const lt = leg.body.translation();
  const ball = st.addBall(lt.x + 6, 0.5, lt.z + 6, 'white'); ball.body.setLinvel({ x: -60, y: 0, z: -60 }, true); st.shotUsed = true;
  for (let k = 0; k < 360; k++) st.update(1 / 60);
  return tb.map(i => [+i.body.translation().y.toFixed(2), i.body.isSleeping()]);
})));
await b.close(); s.close();
