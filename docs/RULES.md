# ピタゴラショット — rule set derived from the video (30 fps, 7216 frames) and how the game implements it

Frame numbers are 1-based frame indexes of the 30 fps video (t = frame/30 s).

| # | Rule | Evidence (video) | Implementation |
|---|------|------------------|----------------|
| 1 | Menu = 3×3 boxes "第N ホール + best score". Top row: [last score] [banner "トータルハイスコア N"] [button]. | f60 (total 3940 = 175+192+530+0+0+309+1332+0+1402) | `main.js` menu, total = Σ best |
| 2 | Each hole has a clear score and a timer length: 1 → 280/750, 4 → 300/900, 5 → 1200/1800, 9 → 1300/1800 (clear "[スコアN以上]" / timer ticks) | HUD banners in f230, f3470, f2420, f4250 | `stages.js` `clear`, `time` |
| 3 | You get exactly ONE shot per round. Press an object, pull it back, release: it flies in the direction opposite to the pull. A dark-red arrow shows the launch direction while pulling. Speed = 120·(pull/10)^1.5 u/s (max 120; video shots measured 34 / ≈100 / ≈115 u/s with arrows of 7–11.5 u). Any dynamic object (balls, cubes, stones) can be the pulled object. | f272 arrow, f284 timer already 744; f2420 / f4290 arrows | `main.js` pointer handlers, `MAX_PULL`/`MAX_LAUNCH` |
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

## Physics items (measured / fitted values, Round 3)

Engine: Rapier 3D, fixed step 1/60 s (the original ticked at 20 Hz, i.e. 0.05 s: frames repeat in groups of 1-2 at 30 fps; a 20 Hz step with the same parameters made the blue-ball path error worse, 1.4 → 2.7 units, so 60 Hz is kept). `Stage.substeps` (default 1) allows sub-stepping; solver iterations 4/default/30, CCD on/off, and sub-steps 1/3 did not change the rack break noticeably.

| # | Quantity | Value | Evidence | Where |
|---|----------|-------|----------|-------|
| P1 | World scale | floor 17.9 × 33.5 units, 1 unit ≈ 17–25 px depending on depth; camera F=1300, pitch 40.68°, height 53.88, z 54.92 | hole-ICP pose tracking, ground-plane rectification | `cam`, `stages.js` px→world `W()` |
| P2 | Gravity | 40 u/s² (Round 11: back from the Round-10 value 60; objects are light) | fall of balls from cubes/launch arcs | `GRAVITY` |
| P3 | Launch | one shot, speed 120·(pull/10)^1.5 (max 120 u/s; Round 10, was linear max 32), a launched ball starts **rolling** (spin = v/r) | blue-ball shot f3478 (stage 4): v≈32 u/s at −9° | `MAX_LAUNCH`, `release()` |
| P4 | Rolling resistance | constant deceleration 0.35 u/s² (Round 10; was 2.6), ball linear/angular damping 0 (was 0.05 / 0.5–0.6), ball friction 0.05 with Min combine rule, spin re-set each step to the rolling condition | roll-out of the blue ball / white balls (linear speed decay) | `ROLL_RES`, `ld` |
| P5 | Ball radii (units) | white/blue/dark 0.5, table 0.72, silver 0.85, big 1.0, giant 2.9 (the black sphere is a non-physical pointer marker of radius 2.37, see P14) | pixel size at known depth | `BALL_TYPES` |
| P6 | Masses | Round 11: densities back to the Round-9 values (the Round-10 ×3 / ×6 increase is reverted, objects are light); relative: white 1.0, **blue 4.0 (density)**, dark 2.6, silver 2.0 | the stage-4 rack break only reproduces (unmoved 18/11/9/9 balls at f3492/3500/3520/3540 vs video 18/12/10/2) when the shot ball is ≈4× denser than the rack balls | `BALL_TYPES.blue.dens` |
| P7 | Restitution | white 0.55, blue 0.60, dark 0.40, big 0.5; **rack balls of stage 4: 0.9** (`ballRest`) | rack-break spread (sx 55–57 px vs 58–72 in the video) | `BALL_TYPES`, `def.ballRest` |
| P8 | Friction | 0.5 balls, 0.6 floor | roll-out + spin transfer | `BALL_TYPES` |
| P9 | Floor | one triangle-mesh collider incl. real pit walls (6 units deep), `FIX_INTERNAL_EDGES`; stage 1 has solid meadow strips beside the board (`outerGround`) | ghost bumps at box seams (vy spike +10 at 30 u/s) disappeared | `buildFloor` |
| P10 | Pits | 4 kinds 1/3/10/15, 2.0 × 2.0 units; balls with r ≤ ~0.9 can fall in | video | `HOLE_SIZE` |
| P11 | Spinners | kinematic, ω ≈ 6.3 rad/s, 2.5 s on / 2.5 s off, rest pose repeats every cycle (2.507 turns per on-phase), per-stage phase | per-frame angle tracking (stages 4/5/9) | `SPIN_*`, `def.spinPhase` |
| P12 | Number cubes | axis-aligned (yaw 0) in stages 5 and 9; static; text bold upright | f2420 (stage 5), f4200–4600 (stage 9): the apparent slant is perspective only | `addCube` |
| P13 | (removed in Round 11) | The black patterned sphere that used to be a physical 'matrix ball' is only the pointer marker (P14). | | |
| P14 | Pegs (stage 5) | 36 short capsules lying flat on the board, R = 0.25, measured yaw | f2420 | `S5_PEGS` |

## Final-state addendum (Rounds 6-9)
| Topic | Rule / implementation |
|---|---|
| Score feedback | No "+N" popup (not in the video). Score box digits flash red->grey->teal->white (`sflash`), the hole's number box flashes red/blank (`holeFlash`). |
| Animals | Kinematic bodies following measured video tracks (`[frame, px, py]`, t = (frame - t0)/30). Tracks go through `smoothTrack` (retime to <= 0.6·vmax, cubic Hermite, tangents <= 0.7·vmax, zero at stops). Heading turns toward the motion direction (`rot0` = start heading), walk cycle only while moving. Decorative (non-physics) animation only in the stage 5 top strip (scripted triceratops timeline, cycle (3376-2314)/30 s). |
| Black sphere | Not an object. Non-physical pointer marker (`Stage.marker`): pops in at its rest spot at the video time, follows the pointer during a pull, vanishes on release. |
| Stage 4 rack | White balls: restitution 0.9, linear/angular damping 0 (`ballRest`, `ballDamp`); blue ball density 4.0. |
| Stage 1 | Stone slab (660,603) yaw 9 deg, per-face stone texture; raccoon idles until f548. |
| Menu | Real 3D previews, each clipped to its green box by material clipping planes (`localClippingEnabled`); label panels dark translucent with white border, 20u text. |
| HUD | Silver-bezel score box, two-line banner (font limited so nothing clips), HUD shifted left by `--hs` only if room exists; result panels shifted below HUD by `--rs`. |
| Layout checks | tests/mikire.mjs (952 checks: overlap/clipping, 17 languages, many viewports), tests/play.mjs (97), tests/qa_live.mjs (104, live). |
| Ranking safety | Tests only use `?rankapi=test` / `off`; never touch production ranking DBs. |
| P10 | Hole dish (Round 10) | gentle dish around each hole: slope 0.176 (≈10°) constant for 2.0 u beyond the hole edge, fading to 0 at 3.7 u (dish radius ≈ 4.75 u from the hole centre), rim depth ≈ 0.5 u; baked shading within 1–2 grey levels of the video | video median background (r10_bg4*.png), slow-ball capture radius ≈ 4.1–4.4 u | `DISH`, `dishDepth`, `buildFloor` |
| P11 | Dish physics | visible mesh = real dish (0.25 lattice); collider floor stays flat (a dense/dish trimesh made fast balls stutter) and the slope acts as the tangential gravity force g·∇h on everything resting in the dish; bodies are drawn lowered by the dish depth | step tests: no speed loss, ball capture as in the video | `world.js` dish force |
| P14 | Pointer marker (Round 11) | black patterned sphere, radius 2.37 u (82 px diameter at px y 412), centre on the floor-resting height, depth-tested; pop-in from the camera side 213 → 82 px in 0.2 s (stage 4 f3448–3454); rest spot stage 1 (637,358) t 2.0 s, stage 4 (459.5,412) t 1.3 s, stage 5 (712,667) t 2.0 s, stage 9 (442,402) t 1.73 s, designed stages (452,330) t 1.5 s; follows the pointer on the plane at its centre height (stage 4 pull f3466–3477: 150 px = 9.9 u); dark-red cone (r 0.55, narrow tip at the dragged object, wide end at the sphere) only during the pull; sphere + cone vanish at release; the dragged object does not move during the pull; no collider, not an item, not pickable, not counted | frames f3440–3482 (stage 4), f205–285 (1), f2368–2445 (5), f4236–4300 (9) | `Stage.buildMarker`, `main.js` pointer handlers |
| P15 | Pull direction | launch is opposite to the pull (stage 4 video: sphere up, ball flies down onto the rack); stage 5 (pinball lane) launches towards the marker (`launchToward`, video f2398–2440: cone up, ball flies up) | | `release()` |
| P16 | Launchable objects (Round 12) | every object (pillars, planks, pads, crates, stones, cubes, pegs, bars, arch walls, balls) is a latent/dynamic pickable; floor, pits, outer walls, marker, animals are not | user 17:51; video shows only ball pulls | `Stage.wake/relatch` |
| P17 | Start at rest (Round 12) | dynamic bodies sleep at their designed pose until hit; only mechanisms (bars, animals, marker) move before the shot | user 17:52 | `holdAll()` |
| P18 | Supports fall when hit (Round 13) | a pillar that carries a raised platform (stage 1 table leg + top) is freed together with the platform when a moving body is about to strike it; rigid bolt until the pillar tips 12 deg, friction 0.1; stage 5 has no such structure (lane walls are fixed) | user 23:06 | `findSupports/checkSupports` |
| P19 | Sleepers wake with their support (Round 13c) | bodies put to sleep at rest (holdAll) must be woken when the object they rest on is freed (hit or shot), else they hang in the air | user 00:51 | `wakeResting` |
