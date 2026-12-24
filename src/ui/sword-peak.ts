import { Rng } from '../core/rng';
import { svg } from './dom';

/** 太白劍宮的景色：雲霧群山之間，一把上古巨劍插在主峰上。顏色都是 style.css 的 --t-*，深淺各一套 */

const WIDTH = 1600;
const HEIGHT = 720;
/** 巨劍沒入山石的位置與傾斜的角度 */
const SWORD = { x: 806, y: 556, tilt: 7 };

type Point = [number, number];
const n = (value: number) => Number(value.toFixed(1));
const tone = (name: string) => `var(--t-${name})`;
const line = (points: Point[]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('');
const shape = (points: Point[]) => `${line(points)}Z`;
const fill = (d: string, color: string, opacity = 1) => svg('path', { d, fill: tone(color), opacity });
const ink = (d: string, width: number, opacity = 1, color = 'line') =>
  svg('path', { d, fill: 'none', stroke: tone(color), 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity });

/** 由上而下淡去的顏料 */
function wash(id: string, stops: [offset: number, color: string, opacity: number][]): SVGElement {
  return svg('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 },
    ...stops.map(([offset, color, opacity]) => svg('stop', { offset, style: `stop-color:${tone(color)};stop-opacity:${opacity}` })));
}

/** 一叢樹：深色打底，亮葉疊在受光的上方 */
function grove(rng: Rng, points: Point[], size: number): SVGElement[] {
  const layer = (color: string, lift: number, scale: number, share: number) => {
    let d = '';
    for (const [x, y] of points) {
      if (!rng.chance(share)) continue;
      const r = size * scale * rng.range(0.7, 1.25);
      const [cx, cy] = [x + rng.range(-0.5, 0.5) * size, y - lift * size + rng.range(-0.3, 0.3) * size];
      // 邊緣參差的葉團
      const lobes = Array.from({ length: 9 }, (_, i): Point => {
        const angle = (i / 9) * Math.PI * 2;
        const reach = r * (i % 2 ? 0.78 : 1.08) * rng.range(0.88, 1.12);
        return [cx + Math.cos(angle) * reach, cy + Math.sin(angle) * reach * 0.8];
      });
      d += lobes.map(([px, py], i) => {
        const [qx, qy] = lobes[(i + 1) % 9]!;
        return `${i ? '' : `M${n(px)} ${n(py)}`}Q${n((px + qx) / 2 + (px - cx) * 0.35)} ${n((py + qy) / 2 + (py - cy) * 0.35)} ${n(qx)} ${n(qy)}`;
      }).join('') + 'Z';
    }
    return fill(d, color);
  };
  return [layer('leaf-dark', 0, 1, 1), layer('leaf', 0.34, 0.72, 0.85), layer('leaf-light', 0.66, 0.4, 0.6)];
}

/** 拔地而起的石峰，山腳沒入霧裡 */
function peak(rng: Rng, x: number, top: number, half: number, wear: string, strokes: number): SVGElement[] {
  const foot = HEIGHT + 20;
  const side = (sign: number): Point[] => {
    const points: Point[] = [];
    for (let i = 0; i <= 9; i++) {
      const t = i / 9;
      points.push([x + sign * half * (0.34 + 0.66 * t ** 0.55 + rng.range(-0.05, 0.05)), top + (foot - top) * t ** 1.35 + (i ? rng.range(-6, 6) : half * 0.12)]);
    }
    return points;
  };
  const [left, right] = [side(-1), side(1)];
  const outline = `${line([...left].reverse())}Q${n(x - half * 0.1)} ${n(top - half * 0.3)} ${n(right[0]![0])} ${n(right[0]![1])}${right.slice(1).map(([px, py]) => `L${n(px)} ${n(py)}`).join('')}Z`;
  const creases = Array.from({ length: strokes }, () => {
    const at = rng.range(-0.75, 0.85);
    const from = top + half * rng.range(0.25, 1.6);
    const length = half * rng.range(0.5, 1.5);
    const px = x + at * half * 0.8;
    return `M${n(px)} ${n(from)}q${n(at * 6 + rng.range(-5, 5))} ${n(length * 0.5)} ${n(at * 14)} ${n(length)}`;
  }).join('');
  return [
    svg('path', { d: outline, fill: `url(#${wear})` }),
    ink(creases, 1.4, 0.2),
  ];
}

/** 懸在半空的山岩：頂上平坦長草，底下收成尖 */
function islet(rng: Rng, x: number, y: number, half: number): SVGElement[] {
  const depth = half * rng.range(0.9, 1.15);
  const under: Point[] = Array.from({ length: 9 }, (_, i) => {
    const t = (i + 1) / 10;
    return [x + half - t * half * 2, y + depth * Math.sin(t * Math.PI) ** 1.25 * rng.range(0.9, 1.06)];
  });
  const rim: Point[] = [[x - half, y], [x - half * 0.5, y - 9], [x + half * 0.4, y - 7], [x + half, y]];
  const core = under[4]!;
  const turf = Array.from({ length: 13 }, (_, i): Point => [x - half * 0.94 + (i / 12) * half * 1.88, y + 3]);
  return [
    fill(shape([...rim, ...under]), 'rock'),
    // 右側背光，左緣受光
    fill(shape([[x + half * 0.12, y], [x + half, y], ...under.slice(0, 4), core]), 'rock-dark', 0.75),
    fill(shape([[x - half, y], [x - half * 0.45, y + 4], [x - half * 0.38, y + depth * 0.55], under[7]!, under[8]!]), 'rock-light', 0.6),
    ink(`M${n(x - half * 0.3)} ${n(y + 8)}l${n(half * 0.1)} ${n(depth * 0.4)}l${n(-half * 0.06)} ${n(depth * 0.25)}M${n(x + half * 0.3)} ${n(y + 6)}l${n(-half * 0.05)} ${n(depth * 0.5)}M${n(x + half * 0.62)} ${n(y + 5)}l${n(-half * 0.1)} ${n(depth * 0.3)}`, 1.4, 0.45),
    ink(shape([...rim, ...under]), 1.5, 0.5),
    ...grove(rng, turf, half * 0.13),
    // 垂下的藤蔓
    ink([-0.7, -0.52, 0.45, 0.74].map((t) => `M${n(x + t * half)} ${n(y + 4)}q${n(rng.range(-5, 5))} ${n(half * 0.2)} ${n(rng.range(-3, 3))} ${n(half * rng.range(0.25, 0.5))}`).join(''), 2, 0.85, 'leaf-dark'),
  ];
}

/** 浮在空中的碎石，愈靠近巨劍愈大 */
function shards(rng: Rng, spots: [x: number, y: number, size: number][]): SVGElement[] {
  return spots.flatMap(([x, y, size]) => {
    const turn = rng.range(-0.5, 0.5);
    const count = 7;
    const points = Array.from({ length: count }, (_, i): Point => {
      const angle = (i / count) * Math.PI * 2 + turn;
      const reach = size * rng.range(0.65, 1.1);
      return [x + Math.cos(angle) * reach * 1.35, y + Math.sin(angle) * reach * 0.62];
    });
    return [
      fill(shape(points), 'rock'),
      fill(shape([[x, y], ...points.slice(0, 4)]), 'rock-dark', 0.8),
      fill(shape([[x - size * 0.1, y - size * 0.1], ...points.slice(4)]), 'rock-light', 0.55),
      ink(shape(points), 1.1, 0.5),
    ];
  });
}

/** 劍身上的銘文：仿篆的筆畫，由上而下 */
const RUNES = [
  'M-7 0H7M0 0V16M-7 8H7M-7 16H7', 'M-7 0V14H7V0M0 -2V14M-4 6H4', 'M-7 0H7M0 0V16M-7 6V11M7 6V11M-7 16H7', 'M-6 0V15M6 0V15M-6 5H6M-6 10H6M0 0V5',
  'M0 -2L-7 6H7ZM0 6V16M-6 11H6', 'M-7 0H7V7H-7V15H7', 'M-7 2Q0 -4 7 2M-7 8Q0 2 7 8M0 5V16', 'M-7 0V7H7V0M0 7V16M-6 16H6',
];

/** 巨劍，原點在沒入山石之處，劍柄朝上 */
function greatSword(rng: Rng): SVGElement {
  const chips = Array.from({ length: 10 }, (_, i) => {
    const y = -330 + i * 34 + rng.range(-9, 9);
    const sign = i % 2 ? 1 : -1;
    return shape([[sign * (54 - y / 90 + 0.5), y - 7], [sign * (47 - rng.range(0, 6)), y], [sign * (54 - y / 90 + 0.5), y + 9]]);
  }).join('');
  const wear = Array.from({ length: 30 }, () => `M${n(rng.range(-46, 46))} ${n(rng.range(-345, -30))}l${n(rng.range(-6, 6))} ${n(rng.range(10, 34))}`).join('');
  return svg('g', { transform: `translate(${SWORD.x} ${SWORD.y}) rotate(${SWORD.tilt}) scale(0.96)` },
    // 劍身：左面受光、右面背光，中央一道血槽
    fill('M-58 -372L-52 40H0V-372Z', 'blade-light'),
    fill('M58 -372L52 40H0V-372Z', 'blade'),
    fill('M58 -372L52 40H36L42 -372Z', 'blade-dark'),
    fill('M-58 -372L-52 40H-40L-45 -372Z', 'blade-edge'),
    fill('M-13 -362H13L11 40H-11Z', 'blade-dark'),
    fill(chips, 'mist-far', 0.9),
    ink(wear, 1.3, 0.22),
    ink('M-58 -372L-52 40M58 -372L52 40', 2.2, 0.8),
    ink('M-13 -362L-11 40M13 -362L11 40', 1.3, 0.6),
    ink('M-30 -250L-22 -214L-34 -190L-26 -160M34 -150L24 -124L32 -96L22 -70', 1.8, 0.55),
    ...RUNES.map((d, i) => svg('g', { transform: `translate(0 ${-340 + i * 39})`, class: 'peak-rune' }, ink(d, 2.3, 1, 'jade'))),
    // 護手：兩層飛簷，簷角上翹
    fill('M-70 -366L-60 -398H60L70 -366Q0 -350 -70 -366Z', 'bronze-dark'),
    fill('M-128 -412Q-104 -398 -66 -402L-44 -436H44L66 -402Q104 -398 128 -412L116 -384Q60 -368 0 -370Q-60 -368 -116 -384Z', 'bronze'),
    fill('M0 -436H44L66 -402Q104 -398 128 -412L116 -384Q60 -368 0 -370Z', 'bronze-dark', 0.6),
    ink('M-128 -412Q-104 -398 -66 -402L-44 -436H44L66 -402Q104 -398 128 -412L116 -384Q60 -368 0 -370Q-60 -368 -116 -384Z', 2.2, 0.85),
    ink('M-100 -391Q-50 -384 0 -386Q50 -384 100 -391M-64 -402Q0 -392 64 -402M-28 -432L-38 -403M28 -432L38 -403', 1.5, 0.6),
    svg('g', { class: 'peak-rune' }, fill('M0 -424L13 -410L0 -394L-13 -410Z', 'jade')),
    ink('M0 -424L13 -410L0 -394L-13 -410Z', 1.6, 0.8),
    // 劍柄與纏繩
    fill('M-15 -436L-13 -512H13L15 -436Z', 'grip'),
    fill('M3 -436V-512H13L15 -436Z', 'line', 0.3),
    ink(Array.from({ length: 6 }, (_, i) => `M-14 ${-442 - i * 12}L14 ${-450 - i * 12}M-14 ${-450 - i * 12}L14 ${-442 - i * 12}`).join(''), 1.5, 0.55),
    // 劍首：蓮座托著一顆石珠
    fill('M-26 -508L-19 -522H19L26 -508Q0 -500 -26 -508Z', 'bronze'),
    fill('M0 -558C16 -550 20 -534 14 -522H-14C-20 -534 -16 -550 0 -558Z', 'bronze'),
    fill('M0 -558C16 -550 20 -534 14 -522H2Z', 'bronze-dark', 0.7),
    ink('M-26 -508L-19 -522H19L26 -508Q0 -500 -26 -508ZM0 -558C16 -550 20 -534 14 -522H-14C-20 -534 -16 -550 0 -558ZM0 -556V-524', 1.8, 0.8),
    // 斷了半截的鐵鍊
    svg('path', { d: 'M-112 -386Q-116 -330 -100 -286M-100 -286L-104 -262', fill: 'none', stroke: tone('line'), 'stroke-width': 5, 'stroke-dasharray': '9 4', opacity: 0.75 }),
    svg('path', { d: 'M110 -386Q104 -350 116 -318', fill: 'none', stroke: tone('line'), 'stroke-width': 5, 'stroke-dasharray': '9 4', opacity: 0.75 }));
}

/** 纏在劍柄上的舊帛，順著山風飄向左方 */
const streamer = (): SVGElement[] => [
  fill('M858 86C800 70 770 108 716 92C672 80 650 104 610 96C640 112 664 104 700 114C756 130 790 96 852 112Z', 'ribbon'),
  fill('M856 104C820 104 800 140 756 138C728 136 712 152 690 150C716 166 740 156 764 154C808 150 826 122 852 122Z', 'ribbon', 0.75),
  ink('M850 100C800 86 770 120 712 104M848 114C820 118 802 146 756 147', 1.2, 0.35),
];

/** 主峰：巨劍從裂隙裡插進去 */
function summit(rng: Rng): SVGElement[] {
  const crest: Point[] = [
    [470, 740], [505, 690], [548, 668], [572, 622], [622, 604], [650, 566], [694, 558], [718, 532], [752, 540], [780, 566],
    [838, 570], [862, 536], [896, 530], [924, 556], [968, 566], [996, 606], [1046, 624], [1072, 668], [1118, 690], [1150, 740],
  ];
  const cracks = 'M780 566L770 596L784 624L762 660L770 700M838 570L852 604L840 634L866 668L858 712M770 596L740 616L732 650M852 604L884 622L890 654M718 532L712 580L690 612L696 656M896 530L910 580L940 612L936 660M650 566L640 612L606 648M968 566L976 616L1010 650';
  const tufts: Point[] = [];
  for (const [i, [x, y]] of crest.entries()) {
    if (y > 700 || (x > 740 && x < 880)) continue;
    const [nx, ny] = crest[i + 1]!;
    for (let t = 0; t < 1; t += 0.34) if (rng.chance(0.8)) tufts.push([x + (nx - x) * t, y + (ny - y) * t + 8]);
  }
  return [
    fill(shape(crest), 'rock'),
    fill('M838 570L862 536L896 530L924 556L968 566L996 606L1046 624L1072 668L1118 690L1150 740H866L858 700L872 660L846 624Z', 'rock-dark', 0.8),
    fill('M718 532L752 540L742 590L714 640L700 700L650 690L664 620L694 558Z', 'rock-light', 0.55),
    fill('M622 604L650 566L640 622L604 680L560 700L572 640Z', 'rock-light', 0.4),
    svg('g', { class: 'peak-rune' }, ink('M776 568L790 580L806 574L822 584L842 572', 5, 0.75, 'jade')),
    ink(cracks, 1.8, 0.55),
    ink(line(crest), 2, 0.6),
    ...grove(rng, tufts, 15),
    // 劍身兩側掀起的岩塊，把劍夾在中間
    fill('M736 566L748 522L768 536L782 580L768 604Z', 'rock-light', 0.95),
    fill('M768 536L782 580L768 604L762 566Z', 'rock-dark'),
    fill('M846 590L842 556L866 520L884 544L878 590Z', 'rock'),
    fill('M866 520L884 544L878 590L862 566Z', 'rock-dark'),
    ink('M736 566L748 522L768 536L782 580L768 604ZM846 590L842 556L866 520L884 544L878 590Z', 1.8, 0.65),
  ];
}

/** 兩側的近景山崖，框住畫面 */
function cliffs(rng: Rng): SVGElement[] {
  const left: Point[] = [[-20, 470], [40, 486], [96, 520], [150, 530], [214, 566], [290, 582], [352, 622], [420, 640], [470, 690], [500, 740], [-20, 740]];
  const right: Point[] = [[1620, 474], [1560, 500], [1508, 508], [1450, 556], [1384, 566], [1320, 606], [1250, 622], [1190, 664], [1130, 684], [1096, 740], [1620, 740]];
  const trees = (edge: Point[], lift: number) => edge.slice(0, -2).flatMap(([x, y], i): Point[] => {
    const next = edge[i + 1]!;
    return Array.from({ length: 5 }, (_, k) => [x + ((next[0] - x) * k) / 5, y + ((next[1] - y) * k) / 5 + lift + rng.range(-7, 7)]);
  });
  const face = (edge: Point[]) => edge.slice(1, -2).map(([x, y]) => `M${n(x)} ${n(y + 34)}l${n(rng.range(-12, 12))} ${n(rng.range(40, 90))}l${n(rng.range(-14, 14))} ${n(rng.range(30, 70))}`).join('');
  return [left, right].flatMap((edge) => [
    fill(shape(edge), 'near'),
    ink(face(edge), 1.8, 0.4),
    ...grove(rng, trees(edge, 26), 21),
    ...grove(rng, trees(edge, 4), 24),
  ]);
}

const mist = (id: string, x: number, y: number, rx: number, ry: number, drift = '') =>
  svg('ellipse', { cx: x, cy: y, rx, ry, fill: `url(#${id})`, ...(drift && { class: drift }) });

/** 遠處的飛鳥 */
const birds = (x: number, y: number) => ink([[0, 0, 11], [30, -14, 9], [52, 6, 8], [84, -8, 7]]
  .map(([dx, dy, s]) => `M${x + dx! - s!} ${y + dy! - s! * 0.4}Q${x + dx! - s! * 0.4} ${y + dy! - s! * 0.5} ${x + dx!} ${y + dy!}Q${x + dx! + s! * 0.4} ${y + dy! - s! * 0.5} ${x + dx! + s!} ${y + dy! - s! * 0.4}`).join(''), 1.8, 0.6);

/** at 為各處建築的位置，半空中的底下墊一塊浮岩 */
export function swordPeak(aloft: { x: number; y: number }[]): SVGElement[] {
  const rng = new Rng(517);
  const haze = (id: string, color: string, opacity: number) => svg('radialGradient', { id },
    ...([[0, opacity], [0.55, opacity * 0.6], [1, 0]] as const).map(([offset, alpha]) => svg('stop', { offset, style: `stop-color:${tone(color)};stop-opacity:${alpha}` })));
  return [
    svg('defs', {},
      wash('peak-sky', [[0, 'sky-top', 1], [0.55, 'sky', 1], [1, 'sky-low', 1]]),
      wash('peak-far', [[0, 'far', 1], [0.45, 'far', 0.55], [0.8, 'far', 0]]),
      wash('peak-mid', [[0, 'mid', 1], [0.5, 'mid', 0.7], [0.9, 'mid', 0]]),
      wash('peak-close', [[0, 'close', 1], [0.55, 'close', 0.8], [1, 'close', 0.1]]),
      wash('peak-floor', [[0, 'mist', 0], [1, 'mist', 0.9]]),
      haze('peak-dawn', 'dawn', 0.95), haze('peak-mist', 'mist', 0.9), haze('peak-aura', 'jade', 0.5)),
    svg('rect', { width: WIDTH, height: HEIGHT, fill: 'url(#peak-sky)' }),
    mist('peak-dawn', 1000, 250, 620, 380),
    // 遠、中兩層石峰，中間隔著霧
    ...([[90, 250, 110], [250, 330, 90], [455, 215, 88], [585, 300, 74], [1035, 285, 80], [1165, 200, 104], [1330, 290, 100], [1510, 215, 120]] as const)
      .flatMap(([x, top, half]) => peak(rng, x, top, half, 'peak-far', 7)),
    birds(560, 172), birds(1090, 118),
    mist('peak-mist', 420, 470, 560, 90), mist('peak-mist', 1240, 440, 560, 84),
    ...([[10, 330, 120], [345, 380, 108], [505, 425, 76], [1100, 390, 92], [1262, 350, 124], [1590, 340, 130]] as const)
      .flatMap(([x, top, half]) => [...peak(rng, x, top, half, 'peak-mid', 12)]),
    mist('peak-mist', 300, 580, 620, 96, 'peak-drift'), mist('peak-mist', 1330, 560, 620, 96, 'peak-drift late'),
    ...([[610, 530, 96], [1015, 520, 104]] as const).flatMap(([x, top, half]) => peak(rng, x, top, half, 'peak-close', 12)),
    mist('peak-aura', 850, 170, 330, 210),
    greatSword(rng),
    ...streamer(),
    ...summit(rng),
    ...shards(rng, [[676, 250, 9], [700, 290, 17], [668, 330, 7], [716, 372, 24], [690, 420, 10], [664, 452, 17], [722, 470, 8], [640, 400, 6],
      [938, 236, 8], [956, 290, 20], [990, 326, 8], [930, 356, 13], [972, 400, 26], [936, 440, 9], [1004, 456, 13], [1030, 380, 6], [912, 480, 11]]),
    mist('peak-mist', 640, 700, 460, 60, 'peak-drift late'), mist('peak-mist', 1010, 706, 420, 56, 'peak-drift'),
    ...cliffs(rng),
    ...aloft.flatMap(({ x, y }) => islet(rng, x, y + 34, 92)),
    svg('rect', { y: HEIGHT - 110, width: WIDTH, height: 110, fill: 'url(#peak-floor)' }),
  ];
}
