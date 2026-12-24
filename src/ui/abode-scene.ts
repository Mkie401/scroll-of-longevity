import { Rng } from '../core/rng';
import type { AbodeFacilityId } from '../core/types';
import { svg } from './dom';
import { birds, cliffs, fill, grove, HEIGHT, ink, mist, n, paints, peak, shape, solid, tone, WIDTH, type Point } from './ink-land';
import { drifting } from './sect-scenery';

/** 棲霞洞府的景色：天然石門裡懸著落日，門前石台上是三處設施。筆法與各宗相同，顏色是 style.css 的 .land.abode-land */

const glow = (...children: SVGElement[]) => svg('g', { class: 'peak-rune' }, ...children);
const at = (transform: string, ...children: SVGElement[]) => svg('g', { transform }, ...children);
const cluster = (rng: Rng, count: number, cx: number, cy: number, rx: number, ry: number): Point[] => Array.from({ length: count }, (): Point => {
  const angle = rng.range(0, Math.PI * 2);
  const reach = Math.sqrt(rng.next());
  return [cx + Math.cos(angle) * reach * rx, cy + Math.sin(angle) * reach * ry];
}).sort((a, b) => a[1] - b[1]);

/** 石門與兩側的山體 */
function stoneGate(rng: Rng): SVGElement[] {
  const gate = 'M430 640L418 470L446 300L500 180L584 104L700 58L812 40L930 62L1040 118L1122 206L1168 330L1186 480L1176 640H1016L1030 470C1030 312 936 196 806 194C676 196 578 314 582 470L598 640Z';
  const boulder = 'M1096 660L1112 486L1150 372L1212 316L1290 306L1356 356L1404 452L1436 560L1452 660Z';
  return [
    solid('gate', gate, 'rock', {
      light: 'M400 660V280L500 160L700 40L770 60L620 150L520 280L500 460L520 660ZM1016 660L1030 470L1006 360L1060 420L1070 660Z',
      shade: 'M900 40L1010 130L1090 250L1120 440L1110 660H1200V40ZM598 660L582 470L610 350L556 440L560 660ZM806 194C900 196 980 260 1012 350L1040 300C1000 210 900 150 800 152C700 154 640 200 600 280L590 350C640 250 710 196 806 194Z',
      inner: [ink('M470 330L494 400L476 500L496 590M540 200L560 260L540 320M680 90L700 130L676 160M860 70L850 120L880 150M1010 130L1030 200L1070 240M1110 290L1096 380L1130 460L1116 570M1056 430L1070 520L1054 600M450 420L470 440M1150 400L1136 420', 2.2, 0.5)],
    }),
    // 門楣垂下的石筍與藤
    fill('M690 224L704 262L722 210ZM760 200L770 250L786 196ZM868 204L880 240L894 214ZM934 246L942 276L954 262Z', 'rock-dark'),
    ink('M640 262q-12 60 4 110M664 238q10 50 -4 84M968 288q14 60 -2 116M990 322q-8 40 6 80M730 206q-8 30 2 58', 3, 0.85, 'leaf-dark'),
    solid('boulder', boulder, 'rock', {
      light: 'M1090 670V480L1212 300L1270 300L1190 400L1160 520L1160 670Z', shade: 'M1300 300L1350 420L1366 560L1360 670H1460V300Z',
      inner: [ink('M1150 430L1140 520L1156 600M1364 400L1380 480L1372 580M1240 330L1250 360M1300 330L1320 370', 2.2, 0.45)],
    }),
    ...grove(rng, [[470, 246], [500, 196], [536, 156], [572, 128], [612, 104], [656, 88], [700, 72], [748, 62], [790, 54]], 36),
    ...grove(rng, [[966, 84], [1010, 110], [1052, 140], [1090, 176], [1118, 214]], 28),
    ...grove(rng, [[438, 372], [430, 408], [1176, 366], [1212, 326], [1250, 316], [1300, 318], [1342, 348], [1376, 398]], 20),
  ];
}

/** 石台旁的老楓 */
function oldMaple(rng: Rng): SVGElement[] {
  return [
    ...grove(rng, cluster(rng, 10, 150, 356, 104, 40), 36),
    solid('maple', 'M96 640C128 600 128 560 120 510C112 470 92 440 66 412L82 402C108 424 126 446 134 470C142 436 144 404 138 372H156C164 410 162 440 160 466C176 442 200 424 230 410L240 424C204 446 178 480 172 520C168 566 176 606 208 640Z', 'wood', { light: 'M80 650L124 520L120 440L140 460L140 560L120 650Z', shade: 'M162 400V640H240V400Z' }),
    ...grove(rng, cluster(rng, 7, 58, 398, 56, 24), 30), ...grove(rng, cluster(rng, 8, 236, 394, 58, 26), 30), ...grove(rng, cluster(rng, 7, 150, 326, 76, 22), 30),
  ];
}

/** 門前的石台，鋪著舊石板 */
function terrace(rng: Rng): SVGElement[] {
  const seams = [588, 612, 644, 684].map((y) => `M${n(120 - (y - 588))} ${y + 14}Q800 ${y - 22} ${n(1480 + (y - 588))} ${y + 14}`).join('');
  const joints = Array.from({ length: 15 }, (_, i) => {
    const x = 170 + i * 90;
    const lean = (x - 800) * 0.16;
    return `M${n(x)} ${584 - (i % 2) * 2}l${n(lean * 0.4)} 24M${n(x + 44 + lean * 0.5)} 606l${n(lean * 0.5)} 30M${n(x + lean)} 640l${n(lean * 0.6)} 38`;
  }).join('');
  return [
    solid('terrace', 'M64 640L110 604C340 560 620 550 800 550S1260 560 1490 604L1536 640L1620 740H-20Z', 'stone', {
      light: 'M560 540H1050L1120 640L960 740H640L480 640Z', inner: [ink(seams, 1.8, 0.35), ink(joints, 1.5, 0.28)],
    }),
    ...grove(rng, [[84, 632], [118, 612], [1470, 610], [1510, 634]], 18),
  ];
}

/** 沒修建的設施只有粉筆畫的輪廓 */
const outline = (d: string) => [svg('path', { d, fill: 'none', stroke: tone('plan'), 'stroke-width': 3.4, 'stroke-linecap': 'round', 'stroke-dasharray': '9 9' })];

/** 翹角的屋簷 */
const eave = (id: string, x: number, y: number, w: number, height: number) => at(`translate(${x} ${y})`, solid(id,
  `M${-w} -8Q${n(-w * 0.62)} -2 ${n(-w * 0.4)} ${-height}H${n(w * 0.4)}Q${n(w * 0.62)} -2 ${w} -8L${n(w * 0.9)} 9Q0 2 ${n(-w * 0.9)} 9Z`, 'roof', {
    light: `M${-w} 10V${-height}H${n(-w * 0.2)}L${n(-w * 0.4)} 10Z`, shade: `M${n(w * 0.2)} ${-height}L${n(w * 0.34)} 10H${w}V${-height}Z`,
    inner: [ink(Array.from({ length: 11 }, (_, i) => `M${n((i - 5) * w * 0.075)} ${-height}L${n((i - 5) * w * 0.17)} 9`).join(''), 1.2, 0.4)],
  }));

function furnace(level: number): SVGElement[] {
  const [x, y] = [376, 612];
  if (level === 0) return outline(`M${x - 62} ${y - 86}H${x + 62}C${x + 86} ${y - 20} ${x + 50} ${y} ${x} ${y}S${x - 86} ${y - 20} ${x - 62} ${y - 86}ZM${x - 44} ${y - 8}l-14 34M${x + 44} ${y - 8}l14 34`);
  return [
    // 三級起搭起丹亭，五級再加一重簷
    ...(level >= 3 ? [
      ...[-118, 112].map((dx) => solid(`post${dx}`, `M${x + dx} ${y + 20}V${y - 210}H${x + dx + 12}V${y + 20}Z`, 'wood', { shade: `M${x + dx + 6} ${y + 20}V${y - 210}H${x + dx + 12}V${y + 20}Z` })),
    ] : []),
    at(`translate(${x} ${y + 26}) scale(${0.85 + level * 0.07})`,
      fill('M-84 2C-50 -14 50 -14 84 2C50 16 -50 16 -84 2Z', 'line', 0.35),
      ...(level >= 2 ? [svg('g', { opacity: 0.7 }, fill('M-16 -166C-40 -190 0 -206 -14 -236C-22 -256 2 -268 14 -262C0 -244 22 -230 12 -208C4 -190 20 -182 12 -166Z', 'smoke'))] : []),
      svg('g', { class: 'abode-fire' },
        fill('M-34 0C-40 -20 -22 -26 -24 -46C-6 -36 -10 -22 0 -18C4 -34 14 -34 16 -52C34 -34 38 -16 30 0Z', 'flame'),
        fill('M-14 0C-18 -12 -6 -16 -6 -28C6 -20 14 -12 10 0Z', 'ember')),
      ...[-1, 1].map((side) => solid(`foot${side}`, shape(([[40, -52], [64, -62], [62, -20], [74, 4], [52, 4], [48, -20]] as Point[]).map(([px, py]) => [px * side, py])), 'bronze', side > 0 ? { shade: 'M56 -70V10H80V-70Z' } : { light: 'M-80 -70V10H-60V-70Z' })),
      solid('pot', 'M-66 -112C-92 -52 -52 -26 0 -26S92 -52 66 -112Z', 'bronze', { light: 'M-94 -112H-40C-56 -70 -40 -40 -14 -26H-94Z', shade: 'M30 -112C44 -70 30 -40 10 -26H94V-112Z', inner: [ink('M-80 -88H80M-80 -56H80', 2, 0.5), ink('M-44 -66q11 -14 22 0t22 0t22 0t22 0', 3, 1, 'inlay')] }),
      ink('M-72 -106C-98 -104 -96 -76 -74 -80M72 -106C98 -104 96 -76 74 -80', 6, 0.9), ink('M-72 -106C-98 -104 -96 -76 -74 -80M72 -106C98 -104 96 -76 74 -80', 2.6, 1, 'bronze'),
      solid('lid', 'M-48 -124C-42 -154 42 -154 48 -124ZM-9 -148L-12 -160L0 -172L12 -160L9 -148Z', 'bronze', { light: 'M-50 -120V-160H-16L-26 -120Z', shade: 'M16 -170L26 -120H50V-170Z' }),
      solid('rim', 'M-76 -112H76L70 -126H-70Z', 'bronze', { shade: 'M24 -126V-112H78V-126Z' })),
    // 簷在爐煙之前，煙才像從簷後升起
    ...(level >= 3 ? [
      eave('shed', x, y - 206, 172, 46),
      ...(level >= 5 ? [solid('shed-wall', `M${x - 56} ${y - 252}V${y - 272}H${x + 56}V${y - 252}Z`, 'wood'), eave('shed-top', x, y - 270, 104, 40)] : []),
    ] : []),
    // 等級愈高，架上的丹瓶愈多
    at('translate(-18 0)',
      solid('shelf', 'M184 574H304V584H184Z', 'wood', { shade: 'M184 580H304V584H184Z' }), ink('M196 584V640M292 584V640', 7, 0.9), ink('M196 584V640M292 584V640', 3.4, 1, 'wood'),
      ...Array.from({ length: level }, (_, i) => solid(`jar${i}`, `M${193 + i * 21} 574v-18q0 -7 5 -9v-9h8v9q5 2 5 9v18Z`, i % 2 ? 'jar-blue' : 'lit', { width: 1.6, shade: `M${204 + i * 21} 574V530H${214 + i * 21}V574Z` }))),
  ];
}

function array(level: number): SVGElement[] {
  const [x, y] = [806, 612];
  const oval = (r: number, width: number, color: string) => svg('ellipse', { cx: x, cy: y, rx: r, ry: n(r * 0.27), fill: 'none', stroke: tone(color), 'stroke-width': width });
  if (level === 0) return [150, 96].flatMap((r) => outline(`M${x - r} ${y}A${r} ${r * 0.27} 0 1 1 ${x - r} ${y + 0.1}`));
  const nodes = level + 3;
  const point = (i: number, r: number): Point => {
    const angle = (i / nodes) * Math.PI * 2 - Math.PI / 2;
    return [x + Math.cos(angle) * r, y + Math.sin(angle) * r * 0.27];
  };
  const step = nodes % 2 ? 2 : 1;
  const crystals = Array.from({ length: nodes }, (_, i) => ({ at: point(i, 172), size: 0.8 + level * 0.12 })).sort((a, b) => a.at[1] - b.at[1]);
  return [
    solid('dais', `M${x - 204} ${y}A204 55 0 0 1 ${x + 204} ${y}V${y + 16}A204 55 0 0 1 ${x - 204} ${y + 16}Z`, 'rock-dark'),
    svg('ellipse', { cx: x, cy: y, rx: 204, ry: 55, fill: tone('stone') }), oval(204, 2.2, 'line'),
    // 地脈的靈氣往上湧，一級比一級高
    svg('ellipse', { cx: x, cy: y - 30 - level * 18, rx: 120 + level * 14, ry: 60 + level * 26, fill: 'url(#peak-aura)' }),
    glow(...Array.from({ length: Math.min(3, Math.ceil(level / 2)) }, (_, i) => oval(172 - i * 40, 3.6, 'rune')),
      ink(Array.from({ length: nodes }, (_, i) => `M${point(i, 172).map(n).join(' ')}L${point(i + step, 172).map(n).join(' ')}M${point(i, 172).map(n).join(' ')}L${x} ${y}`).join(''), 1.8, 0.9, 'rune')),
    svg('ellipse', { cx: x, cy: y - 3, rx: 44, ry: 13, fill: tone('inlay') }), oval(44, 1.8, 'line'), oval(26, 1.4, 'line'),
    ...crystals.map(({ at: [px, py], size }, i) => at(`translate(${n(px)} ${n(py - 10)}) scale(${n(size)})`,
      solid(`gem${i}`, 'M0 -62L13 -40L9 0H-9L-13 -40Z', 'rune', { width: 1.8, light: 'M-16 4V-64H0L-5 -38L-4 4Z', shade: 'M4 -64L5 -38L4 4H16V-64Z' }))),
    // 四級起有碎石離地而起
    ...(level >= 4 ? [glow(...([[-150, -150, 9], [146, -168, 11], [-96, -214, 7], [104, -232, 6], ...(level >= 5 ? [[-34, -262, 8], [40, -196, 5], [-176, -90, 6], [182, -100, 7]] : [])] as [number, number, number][])
      .map(([dx, dy, s]) => fill(`M${x + dx} ${y + dy - s * 1.7}L${x + dx + s} ${y + dy}L${x + dx} ${y + dy + s * 1.7}L${x + dx - s} ${y + dy}Z`, 'glow')))] : []),
  ];
}

function chamber(level: number): SVGElement[] {
  const door = 'M1190 622V486C1190 438 1218 416 1262 416S1334 438 1334 486V622Z';
  if (level === 0) return outline(door);
  const lamps: Point[] = [[1140, 622], [1384, 622], [1140, 530], [1384, 530], [1262, 362]];
  return [
    solid('frame', 'M1168 626V480C1168 420 1206 392 1262 392S1356 420 1356 480V626Z', 'stone', { light: 'M1160 630V390H1230L1190 440L1190 630Z', shade: 'M1334 400V630H1360V400Z' }),
    solid('door', door, 'wood', { light: 'M1186 630V410H1216L1210 630Z', shade: 'M1262 410H1284V630H1262ZM1318 410H1340V630H1318Z', inner: [ink('M1262 410V630M1200 490H1250M1200 556H1250M1274 490H1324M1274 556H1324', 2, 0.6)] }),
    svg('circle', { cx: 1251, cy: 526, r: 6, fill: tone('inlay') }), svg('circle', { cx: 1273, cy: 526, r: 6, fill: tone('inlay') }), ink('M1251 532v10M1273 532v10', 2.4, 1, 'inlay'),
    solid('step', 'M1152 626H1372L1392 648H1132Z', 'stone', { shade: 'M1280 620H1400V650H1290Z', inner: [ink('M1142 637H1382', 1.6, 0.5)] }),
    ...(level >= 3 ? [eave('porch', 1262, 408, 128, 38)] : []),
    // 每升一級，門邊多點一盞燈
    ...lamps.slice(0, level).flatMap(([x, y], i) => [
      svg('ellipse', { cx: x, cy: y - 14, rx: 44, ry: 38, fill: 'url(#abode-lamp)' }),
      solid(`lamp${i}`, `M${x - 14} ${y}H${x + 14}L${x + 8} ${y + 11}H${x - 8}Z`, 'bronze', { width: 1.6 }),
      glow(fill(`M${x} ${y - 1}C${x - 12} ${y - 9} ${x - 3} ${y - 17} ${x} ${y - 32}C${x + 9} ${y - 20} ${x + 12} ${y - 8} ${x} ${y - 1}Z`, 'flame'), fill(`M${x} ${y - 1}C${x - 5} ${y - 6} ${x - 1} ${y - 12} ${x} ${y - 18}C${x + 5} ${y - 10} ${x + 5} ${y - 5} ${x} ${y - 1}Z`, 'ember')),
    ]),
  ];
}

export const FACILITY_DRAWINGS: Record<AbodeFacilityId, (level: number) => SVGElement[]> = { furnace, array, chamber };

/** 洞府的山景，不隨等級改變 */
export function abodeScenery(): SVGElement[] {
  const rng = new Rng(907);
  const range = (spots: readonly (readonly [number, number, number])[], wear: string, strokes: number) => spots.flatMap(([x, y, half]) => peak(rng, x, y, half, wear, strokes));
  return [
    paints(),
    svg('defs', {}, svg('radialGradient', { id: 'abode-lamp' }, svg('stop', { offset: 0, style: `stop-color:${tone('ember')};stop-opacity:0.6` }), svg('stop', { offset: 1, style: `stop-color:${tone('ember')};stop-opacity:0` }))),
    svg('rect', { width: WIDTH, height: HEIGHT, fill: 'url(#peak-sky)' }),
    mist('peak-dawn', 806, 380, 700, 400),
    svg('circle', { cx: 806, cy: 366, r: 116, fill: tone('sun') }),
    // 晚霞
    fill('M560 330C660 318 700 336 800 326S980 316 1060 330C980 340 900 334 810 342S640 344 560 330ZM600 392C690 382 760 398 850 390S1000 384 1040 394C960 404 880 398 800 406S660 404 600 392Z', 'mist', 0.7),
    ...range([[60, 300, 110], [250, 250, 100], [400, 320, 80], [690, 424, 60], [930, 410, 66], [1240, 230, 100], [1400, 300, 96], [1540, 240, 116]], 'peak-far', 7),
    birds(700, 268), birds(330, 214),
    mist('peak-mist', 380, 480, 560, 90), mist('peak-mist', 1240, 460, 560, 84),
    ...range([[330, 410, 96], [760, 486, 66], [880, 500, 60], [1500, 390, 120], [20, 400, 110]], 'peak-mid', 11),
    mist('peak-mist', 800, 560, 460, 80, 'peak-drift'),
    ...stoneGate(rng),
    mist('peak-mist', 320, 580, 460, 60, 'peak-drift late'),
    ...oldMaple(rng),
    ...terrace(rng),
    ...drifting(rng, 'petals', 806),
  ];
}

/** 最前方的山崖與霧，蓋在設施之後 */
export const abodeForeground = (): SVGElement[] => [
  at('translate(0 96)', ...cliffs(new Rng(311), grove)),
  svg('rect', { y: HEIGHT - 70, width: WIDTH, height: 70, fill: 'url(#peak-floor)' }),
];
