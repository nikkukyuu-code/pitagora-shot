// Stage layouts. Coordinates are in video-frame pixels (900x720 design frame) and are converted
// to world units with the camera model (px2w) so that the in-game camera matches the video.
// Ball kinds / bar / cube definitions are interpreted by world.js.
const HOLES = [[377, 341, 1], [527, 341, 3], [369, 454, 10], [535, 454, 15]];

const S4_RACK = [
  [452.5, 478], [439.5, 494], [466.6, 494], [425.1, 509], [452.6, 509], [482.3, 509],
  [411.6, 525.5], [439.3, 525.5], [469.4, 525.5], [497, 525.5],
  [397.4, 543.7], [425.5, 543.7], [456.1, 543.7], [484.2, 543.7], [513.2, 543.7],
  [383.3, 562.4], [411.5, 562.4], [442.6, 562.4], [471.1, 562.4], [500.7, 562.4], [530.4, 562.4],
  [367, 582.1], [395.9, 582.1], [427.4, 582.1], [456.2, 582.1], [486.1, 582.1], [516.4, 582.1], [548.1, 582.1]];

// 5-line pinball pegs (stage 5), measured from the first frame
const S5_PEGS = [[356,254,57,1.25],[420,256,80,1.25],[477,257,-81,1.25],[295,290,36,1.25],[347,292,54,1.25],[445,291,88,1.25],[477,348,-81,1.25],[539,355,-61,1.25],[427,358,82,1.25],[390,365,69,1.25],[291,369,34,1.25],[312,415,40,1.25],[428,436,81,1.25],[314,450,47,1.25],[495,452,-64,1.25],[271,457,44,1.25],[388,460,67,1.25],[590,459,-43,1.25],[422,475,80,1.25],[353,483,64,1.25],[467,486,-85,1.25],[541,488,-60,1.25],[315,492,59,1.25],[401,501,77,1.25],[285,512,54,1.25],[449,522,-89,1.25],[500,528,-77,1.25],[536,528,-70,1.25],[353,529,68,1.25],[305,541,62,1.25],[413,540,82,1.25],[462,561,-88,1.25],[564,561,-66,1.25],[320,574,69,1.25],[507,671,-83,1.5],[364,675,79,1.5]]; // [px,py,yaw,len] lying capsules measured from f2420

export const STAGES = {
  1: { // ruins with a raised table (video: first hole, clear 280 / 750 ticks)
    clear: 280, time: 750, holes: HOLES, floor: 'olive',
    ruins: true,
    stones: [[514,245,80,3.88,0.72],[465,246.5,96.1,3.62,0.75],[404,247.5,100.1,3.92,0.9],[355,261.5,-57.8,3.02,0.49],[329,293.5,-33,3.1,0.9],[319.5,346,4,2.46,0.9],[320.8,396.2,4,1.75,0.9],[314.6,437.9,4.9,2.41,0.9],[314.7,467.4,0,2.49,0.75],[347.9,512,52.8,2.08,0.46],[385.5,551,89,3.1,0.79],[566.5,241.5,67,3.14,0.77],[595,259.5,40,3.24,0.9],[604.5,299.6,16,3.2,0.9],[611,342.6,-4.3,3.22,0.9],[621,390.1,8.2,3.22,0.74],[632.9,443.2,13.4,3.41,0.73]],
    midStone: [434.5, 462, 18.2, 3, 0.75], diagStone: [437, 496.8, 57.3, 3.18, 0.85], stoneH: 3.2,
    table: { top: [[395,256],[528,256],[531,355],[392,355]], H: 4.5 },
    tableBalls: [[431,276],[462,276],[492,276],[431,299],[462,299,'dark'],[493,299],[430,326],[463,326],[494,326]],
    balls: [[436,368],[512,389],[551,391],[422,392],[473,413],[430,416],[453,434],[470,443],[468,491],[501,506],[434,509],[478,509],[456,514],[490,523],[474,532],[452,534],[493,390,'dark'],[449,496,'dark'], [653,483,'big']],
    pads: [[626,474]],
    pedestal: [598, 500], pedestalBall: [637, 357], dropIn: { t: 2.0, dur: 0.23, near: 0.55, r: 2.4 }, outerGround: true,
    slab: [660, 603], slabSize: [6.16, 4.45, 10], slabYaw: 9, slabRep: [1.6, 2.4], slabTex: 0, creamWall: [1.2, 3.0, 4.5, 35],
    animals: [{ kind: 'cat', px: [498, 626], path: [[0, 0]], speed: 1.1, t0: 212, // raccoon (video f212-f1000): idles until f548, then wanders left, back right and runs up into the ring
      track: [[212,498,626],[548,498,626],[566,483,630],[600,485,622],[628,426,607],[644,413,609],[668,404,606],[692,408,617],[716,413,617],[732,433,601],[748,475,584],[772,490,572],[812,502,571],[844,512,591],[868,484,438],[876,451,379],[896,418,289],[916,412,323],[936,433,234],[980,395,250],[1040,433,234],[1100,395,250],[1160,433,234]] }],
    shotHint: [652, 484]
  },
  4: { // 28-ball rack with four spinning paddles (video: clear 300 / 900 ticks)
    clear: 300, time: 900, holes: HOLES, floor: 'olive', ballRest: { white: 0.9 }, ballDamp: { white: [0, 0] },
    balls: [...S4_RACK.map(p => [p[0], p[1]]), [422,383,'blue'], [455,383,'blue'], [491,383,'dark']],
    bars: [[308,636,3.9,23],[412,638,3.9,27],[492,640,3.9,27],[590,634,3.9,23]], spinPhase: 3.40,
    barStyle: 'cream',
    player: [452, 404, 'matrix'], playerDrop: 1.3, playerLift: 0.5
  },
  5: { // pinball board with wooden arch (video: clear 1200 / 1800 ticks)
    clear: 1200, time: 1800, holes: HOLES, floor: 'dark', pinball: true,
    arch: [[640.5,683.0],[624.5,600.0],[626.0,489.0],[644.0,368.0],[627.5,312.0],[599.0,262.0],[561.0,229.5],[506.0,193.5],[400.0,204.0],[357.0,240.0],[315.0,275.0],[301.0,301.0],[295.0,359.0],[292.5,384.0]], archHalf: 1.2, archH: 1.2, archDy: 8,
    pegs: S5_PEGS,
    cubeSize: 2.0, cubeFlat: 1.0, stripDeco: true,
    cubes: [[390,266,2],[467,386,3],[545,392,4],[346,397,5],[517,578,10],[368,580,7]],
    bars: [[423,327,3.55,0,'wood'],[354,306,4.6,26,'grey'],[501,305,3.7,0,'wood'],[561,307,4.2,29,'grey'],[506,497,2.2,0,'wood'],[271,570,2.4,0,'dark'],[386,540,2.4,0,'dark'],[306,641,4.0,22,'grey'],[391,641,4.4,22,'grey'],[484,643,4.6,24,'grey'],[568,644,4.0,24,'grey']], spinPhase: 1.85,
    player: [635, 662, 'silver'], matrixAt: [600, 326], playerDrop: 2.0,
    animals: [{ kind: 'trike', px: [433, 511], path: [[0, 0]], speed: 1.0, t0: 2314, rot0: -0.8, vmax: 5, scale: 1.1, // video f2340-f3250: both dinosaurs stand still until ~f2800, then the lower one runs up the middle
                track: [[2314,433,511],[2800,433,511],[2880,436,420],[2940,466,323],[3000,463,320],[3060,438,313],[3120,442,325],[3180,451,356],[3250,446,372]] },
              { kind: 'trike', px: [455, 313], path: [[0, 0]], speed: 1.4, t0: 2314, rot0: 1.25, vmax: 5, scale: 0.95, track: [[2314,455,313],[3000,455,313],[3030,500,330],[3060,553,374],[3120,558,380],[3180,490,380],[3250,470,370]] }],
    counter: [449, 607]
  },
  9: { // floating number cubes, big white balls, three spinning paddles (clear 1300 / 1800)
    clear: 1300, time: 1800, holes: HOLES, floor: 'olive', extendNear: 2,
    cubes: [[312,262,10],[392,277,7],[539,256,10],[440,215,7],[590,325,7],[457,422,10],[317,489,10],[586,468,7]],
    cubeStyle: 'float', player: [456, 300, 'matrix'], playerDrop: 1.73,
    balls: [[414,366,'big'],[478,366,'big'],[404,425,'big'],[486,428,'big'],[443,381,'dark']],
    pads: [[445,320],[401,389],[523,393],[345,395],[555,425],[558,564],[350,593],[453,538],[569,427]],
    crate: [483, 495],
    bars: [[296,646,6.0,87,'cream'],[444,618,9.5,86.5,'cream'],[572,634,7.2,85,'cream']], spinPhase: 4.45,
    animals: [{ kind: 'cat', px: [408, 497], path: [[0, 0]], speed: 1.2, t0: 4188, vmax: 6, // raccoon (video f4260-f5100): idles, then dashes between the left and right lower board and up the left side
      track: [[4188,408,497],[4310,408,497],[4325,386,485],[4345,385,523],[4380,379,546],[4430,555,584],[4500,580,590],[4545,372,552],[4585,370,356],[4630,373,324],[4720,471,314],[4800,459,302],[4960,423,298]] },
              { kind: 'armadillo', px: [430, 120], path: [[-3, -15], [3, -15]], speed: 1.0 }]
  }
};

// ---- stages that are only seen as menu thumbnails in the video: reconstructed in the same spirit ----
const rackRows = (cx, y0, rows, pitch = 29, dy = 17) => { const o = []; for (let r = 0; r < rows; r++) for (let k = 0; k <= r; k++) o.push([cx + (k - r / 2) * pitch, y0 + r * dy]); return o; };
const scatter = (pts, kind) => pts.map(p => kind ? [p[0], p[1], kind] : [p[0], p[1]]);
STAGES[2] = { player: [452, 330, 'matrix'], playerDrop: 1.5, clear: 200, time: 900, holes: HOLES, floor: 'olive', env: 'L', designed: true,
  // static layout read from the menu view: two spinning bars on top, white pads, one bar bottom right
  pads: [[371, 393], [537, 393], [371, 540]],
  bars: [[394, 306, 6.2, 17], [528, 307, 6.4, 20], [565, 596, 5.0, 10]],
  balls: [...scatter([[420,470],[455,470],[490,470],[438,490],[472,490],[420,510],[455,510],[490,510],[360,600],[540,640],[330,560],[580,500]]), [452, 420, 'dark']] };
STAGES[3] = { player: [452, 330, 'matrix'], playerDrop: 1.5, clear: 500, time: 1200, holes: HOLES, floor: 'olive', env: 'L', designed: true, cubeStyle: 'float',
  // two floating cubes (only their dark shadows are visible in the menu), white pads, a low tan plank
  cubes: [[348, 376, 10], [463, 394, 5]],
  pads: [[422, 350], [490, 346], [543, 384]],
  blocks: [[442, 497, 3.2, 0.9, 0.35, 0, 'beige']],
  bars: [[562, 560, 4.4, 25]],
  balls: [...scatter([[430,395],[470,395],[450,420],[410,520],[490,520],[400,600],[500,610],[450,590],[360,500],[545,520]]), [452, 370, 'dark']] };
STAGES[6] = { player: [452, 330, 'matrix'], playerDrop: 1.5, clear: 300, time: 1200, holes: HOLES, floor: 'olive', env: 'L', designed: true,
  // measured from the menu view: four spinning planks on top, three flat white pads, four long bars at the bottom
  bars: [[346, 283, 4.2, 13, 'plank'], [408, 284, 4.4, 16, 'plank'], [482, 283, 4.6, 16, 'plank'], [552, 283, 4.6, 16, 'plank'],
         [316, 641, 5.9, 55], [412, 642, 5.9, 55], [510, 639, 5.9, 54], [600, 640, 5.9, 54]],
  blocks: [[362, 389, 3.9, 2.0, 0.24, 0, 'white'], [447, 389, 3.9, 2.0, 0.24, 0, 'white'], [530, 389, 3.9, 2.0, 0.24, 0, 'white']],
  balls: [...scatter(rackRows(452, 478, 6)), [452, 400, 'dark'], [422, 400, 'blue']] };
STAGES[7] = { player: [452, 330, 'matrix'], playerDrop: 1.5, clear: 1000, time: 1800, holes: HOLES, floor: 'olive', env: 'L', designed: true,
  // giant dimpled white ball (r~2.9), long bars at the top and bottom, small pads and two thin sticks
  pads: [[348, 364], [439, 368], [391, 396]],
  bars: [[325, 310, 4.2, 21], [575, 310, 4.2, -21], [328, 628, 4.3, 22], [412, 642, 4.3, 21], [505, 640, 4.3, 3], [590, 630, 4.3, -20],
         [428, 420, 3.0, 90, 'stick'], [467, 415, 3.0, 90, 'stick']],
  balls: [[449, 472, 'giant'], [400, 376, 'dark'], ...scatter([[500,470],[520,500],[470,560],[400,560]]) ] };
STAGES[8] = { player: [452, 330, 'matrix'], playerDrop: 1.5, clear: 500, time: 1500, holes: HOLES, floor: 'olive', env: 'L', designed: true,
  // dark-green oval mat covering the upper part of the floor, light-green / teal pads at the near end, a long spinning bar and a thin rod
  ovals: [[0, -4.5, 8.9, 12.3, 0x2d6a14]],
  rects: [[-8.95, 7.9, -6.0, 16.75, 0x2e5b47], [-6.0, 7.9, 8.95, 16.75, 0x6f9a58]],
  bars: [[380, 380, 6.6, 20], [500, 436, 3.9, -44, 'rod']],
  cubes: [[505, 312, 2]],
  blocks: [[525, 365, 3.0, 0.9, 0.3, 0, 'beige']],
  balls: [...scatter([[420,440],[455,440],[490,440],[430,470],[470,470],[440,500],[480,500],[400,480],[510,480],[455,520]]), [452, 400, 'dark']] };
