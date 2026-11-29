# PROGRESS (update often)
## Done (as of 03:32 JST)
- Game in pitagora-shot/game (three.js+Rapier), 9 stages, 17 langs, ranking Workers deployed (prod pitagora-ranking, test pitagora-ranking-test), RULES.md, tests in tests/.
- Strip camera verified OK; i18n 'play' key added; version.js uses BUILD_TIME (JST); touch test OK (tests/touch.mjs); compare shots in shots/compare/*.png
## Next
1. rerun tests/mikire.mjs (-> mikire.log) and play.mjs (-> play.log) with nohup
2. add ?v= cache-bust to game/index.html tags; restamp BUILD_TIME at publish
3. git init, gh repo create pitagora-shot, enable Pages, verify live URLs
4. final report
- mikire 952/0 fails (03:37)
- pushed repo nikkukyuu-code/pitagora-shot (03:45); next: enable Pages, verify live, final report
- DONE 03:50: Pages live, live smoke OK (tests/live.mjs). Only final report remains.

## ROUND 2 (started 03:41 JST, deadline 13:00 JST): faithfulness push
Priorities: 1 verify hole mapping; 2 refine guessed stages 2/3/6/7/8 from thumbnails; 3 fix deviations (s4 bars, s1, s5 arch, s9 bars); 4 motion matching replay vs tracked video; 5 fix flaky s9 hole10 test; 6 keep tests green + republish; changelog w/ before/after images.
Backup of round-1 build: /workspace/pitagora/backup_v1 (made now)
- 04:30 KEY FINDINGS R2: mapping 1/4/5/9 CONFIRMED (menu cells are row-major 1 2 3/4 5 6/7 8 9; selected cell zooms from the menu; in f107 stage1, f2302 stage5, f3396 stage4, f4176 stage9).
  Menu cells are LIVE 3D boards: non-selected boards show only STATIC objects (bars/pads/holes/cubes/rails, big balls), dynamic balls spawn on selection.
  Tools built: /workspace/pitagora/{cam.py,fitcam.py,holes.py,track2.py,seed.py,rect2.py,stack.py,one.py,gridview.py}: hole-ICP camera tracking + ground-plane rectification of menu cells into canonical play px.
  Poses: tr_t4f/b.json (f4164-4194, camera over stage 9), tr_t2.json (f2302-2320, camera over stage 5). Menu grid pitch PX=26.05 PZ=41.25 world units, boards identical size.
  Use: python3 one.py FRAME CI CJ out.png  (cell (i,j) i,j in -1..1; stage k -> i=(k-1)%3-1, j=(k-1)//3-1)
  Stage 6 read: 4 holes, 3 white flat pads ~63x23px at y~389 x~362/447/530; 4 spinner-like planks at top y~288 x~340/412/486/558 (len~4.2u), 4 bars bottom row like stage 4.
- 05:05 Readings (canonical play px, ±10px; bars SPIN even in menu so angle is arbitrary):
  S2: spinner bars top (395,306)&(528,307) len~6.2; pads (371,393)(537,393)(371,540); maybe bar bottom-right (565,596).
  S3: pads ~(422,350)(490,346)(543,384) [after hole-affine fix]; low tan plank (442,497) 3.2x0.9; 2 black fuzzy cube-shadow blobs at (378,440),(490,458); bar bottom-right ~ (562,560).
  S6: 4 planks top (cream top, brown face, len 3.9) y~283 at x 346,408,482,552; 3 white pads 3.9x2.0 at y389 x 362/447/530; 4 bottom bars (len5.8) at x 316,411,510,600 y~641.
  S7 (left half only): giant white dimpled ball r~2.9 at canon (439,494); spinner bars: top-left (325,311), bottom (322,628),(415,643)+prob.(505,..),(590,..); pads (343,367)(432,368)(372,402); 2 thin vertical sticks (395,420),(447,415); dark small ball (382,383).
  S8: dark-green oval decal (full width, z from far edge to canon y~545), light-green+teal rect at near end (y 545..690), spinner cream bar (380,380) len~6.4, thin white rod (500,436) len 3.7 angle -33, cube '2' at (505,312), tan plank (525,365) ; hole1 visible at std position; other holes hidden/faint patches.
- 06:00 stages 2,3,6,7,8 rebuilt from rectified menu views (stages.js), new world.js features (plank/rod bars, ovals/rects decals, giant ball w/ dimple tex), env L for designed stages. NOTE game bar angle: +ang = '/' (rising right).
- 04:35 R2 increment A (uncommitted->committed locally, NOT pushed yet): tools tests/ov.mjs (game screenshot at rest, same camera as video: `node ov.mjs STAGE out.png`, blend with all/NNNNN.jpg via cv2.addWeighted), archdiff.py/archfit2.py (mask IoU), pegdet.py.
  * Stage 4 bars fixed (+23..27deg '/', len 3.9, rest at f3432); spinPhase 3.7 (bars start spinning ~1.25 s after play start, f3453). Stage 9 bars: rest angle ~87deg (vertical), lengths 6.0/9.5/7.2 (f4300), spinPhase 0.2. Stage 5 bars re-read at f2370 (rest = horizontal, grey bars 22-29deg), spinPhase 3.75.
  * Stage 5: pegs are short capsules LYING flat on the board (yaw per peg, measured f2420) instead of standing posts; arch polyline refit (IoU 0.61->0.75), lower walls (archH 1.2, archHalf 1.2, archDy 8); cubes smaller (1.4) & brighter; silver ball r 0.85 (measured 30px in chute).
  * Stage 1: ring stones now use measured per-stone [x,y,yaw,L,T] (17 stones), brick/gray-top textures, white ring runs through stones.
  * Number cubes: bold upright font (video).
  * Physics: seeded RNG (deterministic), floor = ONE trimesh collider w/ FIX_INTERNAL_EDGES (box seams caused ghost bumps at speed), rolling resistance 2.6 u/s^2 constant (video roll-out is linear, not exponential) + ld 0.05, launched ball gets rolling spin (no slip). Test hooks: __game.pause(b), __game.render().
  * Motion match stage 4 (blue ball shot f3478, tracked in blue_tr.json/vid4.json): mean err 1.2 world units over 3 s, <0.4 in first 0.4 s; tools tests/replay4b.mjs, sweep4.mjs, cmp4.py. Timer = 20 Hz => original physics tick 0.05 s.
  NEXT: sweep v0/angle/restitution (sweep4.mjs), rerun play.mjs + mikire.mjs, restamp BUILD_TIME, push, then stage 2/3/6/7/8 more refinement.
- 04:45 sweep4: baseline (v32,-9deg,roll,defaults) is the best of 10 (err 1.30); orest/ofric/angle changes worse -> keep physics params
- 05:05 play.mjs 97/97 green (hole test now disables stray bodies, deterministic). Committed. Running mikire.mjs (log tests/mikire.log)
- 04:55 PUSHED round 2 (f86c53d). mikire 952/0, play 97/97. compare images shots/r2/compare_stage{1,4,5,9}_video_before_after.png (also docs/round2/ in repo). Verifying live.

## Round 3 (from 04:55 JST)
- 05:05 Item 1 (stage 4 rack break): `rackrep.mjs` replay of the blue-ball shot vs tracked rack stats. Solver iterations, CCD, 20 Hz tick, substeps, restitution alone, packing radii did NOT reproduce the violent break.
  Finding: the launched (blue) ball must be heavier than the white rack balls. Blue density 1.1 -> 4.0 (mass x3.6) plus white restitution 0.9 in stage 4 (`ballRest`) -> score 0.74 -> 0.30 (unmoved@3492/3500/3520/3540 = 18/11/9/9 vs video 18/12/10/2; sx 55/57 vs 58/72). Blue path error 1.42 -> 1.54 units (unchanged within noise).
  `Stage.substeps` option added (default 1). Pending: play.mjs / mikire.mjs re-run, commit.
- 05:20 Item 3: stage-1 giant matrix ball (r 2.4, measured from pixel size) placed at video rest position outside the ring, arrives with a 0.23 s camera-side drop-in at t=2.0 s; meadow strips (outerGround). Number cubes: yaw 0 (measured, perspective only). RULES.md physics section P1-P14 added. play 97/97, mikire 952/0. Committed.
- 05:40 Spinner re-measurement (per-frame IoU fit, stages 4/5/9; barfit.py): omega 7.05 rad/s (was 6.3), on-phase 2.47 s, period 150 frames, bars SNAP back to rest pose at the end of the on-phase (reset model, teleport). on-starts: stage4 f3456 (spinPhase 3.40), stage5 f2408.5 (1.85), stage9 f4204.5 (4.45). Rack break re-check: score 0.37, blueErr 1.17. mikire 952/0. play: stage-2 hole test made spinner-independent (bars at rest).
- 05:54 PUSHED c885efd (play 97/97, mikire 952/0). Verifying live label.
- 05:58 LIVE verified: Version 2026-11-29 05:53:49, 0 prod/test worker requests. Docs images added.
- 06:15 R4 item1/2: strip camera (top 144px) was invisible (lawn plane occluded it) -> now fitted to the video by hole/corner homography (cam (-0.1,9.23,16), 11deg down, fov~50), IoU vs video 0.91 (stage 4). Title+language picker compacted into one row at the top-left of the strip. Default language = Japanese (browser language honoured if supported and not English). Stage-9 float cubes appear lower/larger in strip than video (unresolved). Running play+mikire.
- 06:45 R4 stage-1 ring: ROOT CAUSE of the "20-40 px off" stones = they are dynamic bodies and the boundary walls (|x|=8.95, z=-16.75) shoved the outer stones 1-3 units inward during the first second. Fix: boundary walls use collision groups that ignore the ring stones (stones keep the video positions), extra far-side meadow collider; stones refit with 19-body IoU fit (fitstones3.mjs, HT 3.2). Blend vs video f200 now within ~5-10 px.
- 06:50 R4 item 5 (thumbnails): ECC-stacking (stack2.py) mis-registers (columns shifted 45 px) -> discarded; the plain median stack (stk_i_j.png) aligns with the game to a few px (holes coincide). Applied: stage 3 float-cube shadow blobs (cubes -19 px), stage 7 giant ball +(10,14) px, pads, thicker stick props ('stick'), dark ball. Stages 2/6/8 already within the stack's accuracy (pads/bars/holes/decals coincide). BALL LAYOUTS of 2/3/6/7/8 cannot be measured: menu cells show only static objects, dynamic balls spawn on selection and those stages are never played in the video -> remain designed guesses (said so in report).
- 06:55 R4 item 3: measured hole dark area video vs game (stage 4 crops): game 7 % smaller, slightly lighter -> HOLE_SIZE 2.0 -> 2.07, pit bottom darker.
- 06:56 test fix: play.mjs hole-drop test also disables movers/animals before the drop (stage-2 hole-1 flake). play 97/97.
- 06:50 PUSHED a32f6e4 (play 97/97, mikire 952/0 on the tested tree). LIVE verified: label 2026-11-29 06:47:00 (Japanese default on an en-US headless browser), 0 prod/test worker requests. Images docs/round4/. Not done: item 6 rack spread (no param path), stage 2/3/6/7/8 ball layouts (not measurable).
- 07:15 R5 item 1 (object audit): the dark patterned matrix ball is NOT on the board at the start in the video (stage 4: absent at f3432, drops in from the camera at f3447 = 1.3 s after play start, rests, is dragged with the red cone arrow = it is the launched object; stage 9: drop-in f4240 = 1.73 s; stage 5: f2374 = 2.0 s; stage 1: pedestal ball existing drop-in). Game: player/matrixAt balls now armDrop() (hidden, physics off, same 0.23 s camera-side drop-in) at those times; other stages 1.5 s. Audit of start frames 1/4/5/9: stage 9 crate flattened (video: low flat tan slab); stage 1: giant slab was ~1.5x too small and wrong shape -> refit by mask IoU (fitslab*.mjs: 5.9x4.5x10 box, near the camera), stone.jpg cropped (had meadow-green pixels that showed as holes), missing white 'big' ball + white pad beside the cream wall added. Stage 4/5 start frames: no other missing/extra object found (stage 5 cubes appear as flat digits in the video vs small 3D cubes in the game: known gap; stage 5 strip shows a huge dinosaur near the strip camera (animal timing) not reproduced).
- 07:20 R5 item 2: picker (orange pill with globe) is left of the title in the strip on menu/play/result on 412x780 phone and 1280x720 PC (screenshots shots/r5_*). tests/qa_live.mjs: all 9 stages x phone(touch)/PC(mouse), real drag shot, result+ranking(test API), back to menu, ranking page, console errors, 0 prod requests. Local run 104 checks: only my selector bug failed (fixed).
- 07:30 PUSHED 385912f; LIVE QA 104/104 (phone touch + PC mouse, 9 stages, result/ranking test API, console errors 0, 0 prod requests), label 2026-11-29 07:18:11. play 97/97, mikire 952/0.

## Round 6 (from 07:25 JST)
- 07:40-08:20 Item 1: result panels moved below the HUD row (rlist/rbig/buttons/nameForm shifted by `--rs` = max(0, HUD bottom + 4px - 198u); HUD uses --v clamp so on small/landscape phones it is taller than the u-scaled design). Hole labels hidden while the result is shown. mikire.mjs got a strict result-screen overlap check (panel vs panel and panel vs HUD, 17 languages x all viewports); first run caught 320x568 / 667x375 / 844x390 / 915x412 (fixed by --rs).
- Item 2: stage 5 cubes are flat unlit tiles (`cubeFlat`), strip = scripted deco scene (corridor, grass, right wall, kinematic big triceratops, no text). Dino is approximate (shape/pose only roughly like the video).
- Item 3: stage 4 matrix ball now drops to the video position (452,404 centre px, lifted 0.5 u so it falls and lands physically). Measured: no overlap with blue balls (world z gap 3.3 u, the screen overlap is only perspective of the ball height), one 0.4 u bounce, settles; blue/dark balls unmoved (tests/s4drop.mjs).
- Item 4: stage 1 slab: per-face stone tile (horizontal courses on the big face, vertical stones on sides), bigger stones, yaw 9 deg, x 660.
- 08:30 fix: result list always includes the player's own row (list capped at 60; with a >60-row ranking the own row fell off, found by QA stage 9). Local QA 104/104, play 97/97, mikire 952/0. Republished.

## Round 7 (from 08:32 JST) — end-to-end fidelity audit
Audit findings (video vs game) and what was done:
- **+N popup:** the video has NO "+N" popup. Score feedback in the video = (a) the score box digits flash red -> grey -> teal -> white over ~0.5 s (f4930-4944, f672-690), (b) the hole's number box shows its digit in red, goes blank ~0.25 s, then returns (f672-682). Implemented both (`sflash`, `hlf` keyframes, `holeFlash`); popup removed.
- **HUD look:** score box = black with a silver bezel (video), bigger banner text (two lines), timer box digits larger, HUD shifted ~12 px left like the video (`--hs`, clamped so it never leaves the screen on narrow phones). Banner font limited so the two lines never clip (mikire clip check).
- **Menu:** grid enlarged to the video size (cell frames at x259/386/514, y195/353/511, pitch 158; CELL_Z 32.2, MENU_PX 4.9, MENU_SCALE_Z 0.72); how-to text made wider/smaller so it no longer touches the bottom row.
- **Result screen:** score/rank numbers same size (video), panels stay below the HUD on purpose (the user's no-overlap rule; the video list overlaps the HUD).
- **Animals (kinematic bodies following measured video tracks, keyframes [frame,px,py], t0 = play start frame):** stage 1 raccoon idles until f548 then wanders left, back right and runs up into the ring (tracked f548-f936); stage 9 raccoon (was an armadillo) idles then dashes between left/right lower board and up the left side (rough: tracker noisy); stage 5 two black dinosaurs stand until ~f2800, then the lower one runs up the middle, the upper one moves right (tracked f2800-f3250). Raccoon model got a ringed tail.
- **Stage 5 top strip (decorative, scripted):** timeline from the video: big triceratops stands f2330-2800, walks toward the strip camera and leaves left f2800-2874, two small ones wander at the far end f2878-3312, the big one is back f3320 (cycle 35.4 s). Smaller/thinner-tailed model, side pose.
- Tests: mikire 952/0, play 97/97 (after the HUD/menu changes; the check caught banner clipping at all sizes and an off-screen score box at 320x568 -> fixed).

## Round 8 (09:34 JST)
- Menu thumbnails clipped to the interior of their green box (material clipping planes per preview, `localClippingEnabled`); stage 1 stones / stage 5 arch no longer spill into neighbours.
- Hole label panels: larger (72 % of the cell height), dark translucent (rgba 6,28,12,.62), white border (thicker top/bottom), 20u text.
- Screenshots re-taken from the current build (label 09:35:31): menu, real mid-chain (stage 4, 0.3 s after the rack break), result. mikire 952/0, play 97/97.

## Round 9 (09:49 JST) — final polish
- **Item 1 (stage 9 raccoon):** new `smoothTrack(K, vmax)` in world.js: keyframes are retimed so no segment exceeds 0.6·vmax (world units/s) and sampled with a cubic Hermite spline (neighbour tangents, zero at stops/ends, capped at 0.7·vmax). Body stays kinematic (`setNextKinematic*`); facing turns smoothly toward the direction of motion; walk cycle only while moving. Doubtful tracker keys of stage 9 were pruned. Measured max speed (tests/spd_t.mjs): stage 1 raccoon 7.1, stage 5 dinos 3.7/4.0, stage 9 raccoon 5.3 u/s (the unsmoothed Hermite had 9-11).
- **Item 2 (stage 5 dinos):** both use the triceratops model (`trike`), initial heading `rot0` (lower: up-right, upper: left-up, as in the video start frames) and then orient along motion; per-animal `scale` (1.1 / 0.95). Shape is still a simplified model (video dinos are bulkier with frill and horns).
- **Item 3 (thumbnail clipping):** menu rendered at 390x664, 360x560, 412x915 and 900x720 (shots/r9_menu_*.png): all 9 previews stay inside their green boxes.
- **Item 4 (stage 4 rack break):** parameter sweep with tests/rackrep2.mjs (matrix ball disabled so the blue shot is not blocked; baseline blue-path error 1.32, spread score 0.406). Tried white friction 0.2/0.9, restitution 1.0 (spread better 0.27 but blue error 2.43 -> rejected), angular damping 0/2/5/10, linear damping 0, density, radius ±, solver iterations, 120 Hz. KEPT: white balls of stage 4 with linear+angular damping 0 (`ballDamp: {white:[0,0]}`): blue error 1.17 (better), score 0.331 (better). Remaining gap: the video break is still more violent than the engine can give with physical values.
- **Item 5:** RULES.md / PROGRESS.md updated (final state).

## Round 10 (14:00 JST) — dish, weight, launch power, free rolling
- **Dish (1a):** from the median background of the stage-4 video (r10_bg4.png / heat maps) every hole sits in a gentle dish: slope 0.176 (≈10°), constant out to 2.0 u from the hole edge, smooth fade to 0 at 3.7 u (radius ≈ 4.75 u from the hole centre), rim depth ≈ 0.5 u, shading baked into the vertex colours (within 1–2 grey levels of the video). Hole positions/labels are projected at rim height so the pit footprint matches the video's hole discs. Same on all stages (shared floor). Collision: floor trimesh stays flat with real pits; the slope is applied as the tangential gravity force on every dynamic body in the dish (a dish trimesh made fast balls lose ~40 % of their travel); bodies are drawn lowered by the dish depth. Slow-ball capture radius ≈ 4.1–4.4 u.
- **Launch power (1b):** launch speed = 120·(pull/10)^1.5 u/s (was linear, max 32). Video: ≈34 u/s (stage-4 blue ball), ≈100 and ≈115 u/s for long pulls. Arrow length 1.5 + 0.9·pull (video 7–11.5 u).
- **Weight:** gravity 40 → 60; densities ×3 (balls) and ×6 (boxes, stones, cubes), relative differences kept (blue 4.0, dark 2.6, silver 2.0 …).
- **Free rolling:** rolling resistance 2.6 → 0.35 u/s² (video 0.4–0.5), ball linear damping 0.05 → 0, angular damping 0.5–0.6 → 0, ball friction 0.5/0.45 → 0.05 (Min combine), floor friction 0.6 → 0.4; spin re-set to v/r each step (the engine clamps spin at ≈47 rad/s). 30 u/s ball now keeps 28.8 u/s after 14 u of roll (before: 22 u/s after 0.3 s).
- **Tests:** tests/lane_t.mjs, step_t.mjs, dish_t.mjs, roll2_t.mjs, adv_t.mjs; play.mjs stage-hole test sets floating cubes to 'hit' (the dish-corrected hole 3 of stage 8 is now within reach of the cube). Stage-4 rack replay: blue-path error 2.6 (was 1.2), spread score 0.35 (was 0.33): the break is similar, the blue path drifts a bit more. Known gap: fast balls still lose ≈15 % of their per-step travel crossing the hole patches (trimesh edge artefacts, as before).

- Local QA 104/104, mikire 952/0, play 97/97 on this build.
