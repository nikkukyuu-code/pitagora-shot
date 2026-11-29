import { serve, launch, open, sleep } from './lib.mjs';
const s = await serve(8296); const b = await launch();
const page = await open(b, `http://localhost:8296/index.html?rankapi=off`, 900, 720); await sleep(1200);
for (let stg = 1; stg <= 9; stg++) console.log(stg, JSON.stringify(await page.evaluate(async (stg) => {
  const G = window.__game; G.startStage(stg); await G.waitReady(); G.pause(true); const st = G.stage;
  const raised = st.items.filter(i => i.size && i.kind !== 'cube' && i.kind !== 'ball' && i.body.translation().y - i.size[1] / 2 > 0.2).map(i => [i.kind, i.type, +(i.body.translation().y - i.size[1] / 2).toFixed(2)]);
  const items = st.items.filter(i => i.size && i.kind !== 'ball'); const near = [];
  // anything resting on something that is not the floor (gap < 0.15 between a top face and a bottom face with footprint overlap)
  for (const a of items) for (const c of items) { if (a === c) continue; const pa = a.body.translation(), pc = c.body.translation(); const top = pa.y + a.size[1] / 2, bot = pc.y - c.size[1] / 2; if (bot > 0.2 && Math.abs(top - bot) < 0.15 && Math.abs(pa.x - pc.x) < (a.size[0] + c.size[0]) / 2 && Math.abs(pa.z - pc.z) < (a.size[2] + c.size[2]) / 2) near.push([a.type, c.type]); }
  const onTop = st.items.filter(i => i.kind === 'ball' && i.body.translation().y > 1.5).length;
  return { raised, pairs: near, supportGroups: (st.supports || []).length, ballsAboveFloor: onTop };
}, stg)));
await b.close(); s.close();
