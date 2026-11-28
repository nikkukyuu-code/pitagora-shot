# ピタゴラショット — rule set derived from the video (30 fps, 7216 frames) and how the game implements it

Frame numbers are 1-based frame indexes of the 30 fps video (t = frame/30 s).

| # | Rule | Evidence (video) | Implementation |
|---|------|------------------|----------------|
| 1 | Menu = 3×3 boxes "第N ホール + best score". Top row: [last score] [banner "トータルハイスコア N"] [button]. | f60 (total 3940 = 175+192+530+0+0+309+1332+0+1402) | `main.js` menu, total = Σ best |
| 2 | Each hole has a clear score and a timer length: 1 → 280/750, 4 → 300/900, 5 → 1200/1800, 9 → 1300/1800 (clear "[スコアN以上]" / timer ticks) | HUD banners in f230, f3470, f2420, f4250 | `stages.js` `clear`, `time` |
| 3 | You get exactly ONE shot per round. Press an object, pull it back, release: it flies in the direction opposite to the pull. A dark-red arrow shows the launch direction while pulling. Speed ∝ pull distance (max ≈ 30 d/s measured). Any dynamic object (balls, cubes, stones) can be the pulled object. | f272 arrow, f284 timer already 744; f2420 / f4290 arrows | `main.js` pointer handlers, `MAX_PULL`/`MAX_LAUNCH` |
| 4 | The timer is frozen at its start value until the shot and then counts down 20 ticks/s (measured 20.05/s). | stage1: 750 constant until f276 then 8 ticks / 12 frames; stage 5 starts f2438, stage 4 f3478, stage 9 f4298 | `Stage.ticks` starts at release |
| 5 | A ball that falls into a hole adds that hole's value. 4 hole kinds: 1 (top-left), 3 (top-right), 10 (bottom-left), 15 (bottom-right), shown by boxes over the holes. | stage 9 score steps +15 (815→830, 832→847, 863→878, 881→896), +1 (830→831, 831→832), +3 (878→881), +16 = 15+1 (847→863) | `checkHoles`, DOM labels |
| 6 | Number cubes (2,3,4,5,7,10): the first ball that touches a cube turns the number red and releases that many balls. | stage 5 ball counter 0 → 13 = 10 + 3 (f2680…), red numbers in stage 9 | `checkCubes`, `spawnQueue` |
| 7 | Stage 5 shows a counter box = number of balls currently on the board (0 at start, 13, 17, 15, 12, 6, 11…). | f2330–f3240 crops | `ballCount()` |
| 8 | The round ends when the timer reaches 0 (no early end observed: balls still moving at 0). | stage 9 timer 0 at f6996, balls still flying at f6990, result slides down after | `Stage.finish` |
| 9 | Result: ranking list "最近のランキング" slides in from the top (dense ranks, ties share the rank: 24, 24, 25), your row in red, big red score and "N位", button リトライ. | f7040–7216 (883 → 12位) | `roundOver`, `fillResult` |
| 10 | リセット restarts the same hole (timer back to start value, score 0) without a result. | stage 1: f340→f350 (706 → 750), f1424 | `resetStage` |
| 11 | ホーム leaves the round without a result; menu shows the last score (and leftover timer). Best scores are NOT updated by an abandoned round. | f2161→f2230 (30 / 297, hole 1 stays 175); f3350 (113 / 1214, hole 5 stays 0); f4100 (230 / 559, hole 4 stays 0) | `goMenu` |
| 12 | Best per hole = max over finished rounds; total high score = Σ best. | f60, f2230 (3940 unchanged) | `store.best` (localStorage) |
| 13 | Clear = score ≥ clear value (883 < 1300 shows no clear message in the video). A success message is not visible in the video → inferred "クリア！" display. | f7100 | `rclear` |
| 14 | Spinning paddles (stages 4, 5, 9): kinematic bars, ≈1 rev/s, 2.5 s on / 2.5 s off. | per-frame angle tracking | `world.js` movers |
