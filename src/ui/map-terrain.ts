import { byId, locations, map, type Location } from '../core/data';
import { Rng } from '../core/rng';
import { svg } from './dom';
import {
  birds, cliffs, crag, fill, grove, HEIGHT, ink, islet, line, mist, n, paints, peak, pillar, pines, shape, thorns, tone, water, WIDTH, type Cover, type Point,
} from './ink-land';
import { REGION_MARKS } from './region-marks';

export { HEIGHT, WIDTH };

/** 六州大地圖的底圖。筆法與宗門景色共用 ink-land.ts，各州的主景在 region-marks.ts，顏色是 style.css 的 --t-* */

const place = ({ at: [x, y] }: Location): Point => [(x / 100) * WIDTH, (y / 100) * HEIGHT];
const placesIn = (region: string) => locations.filter((l) => l.region === region);

export interface Road { ends: [string, string]; path: string }

/** 兩端都在這一州的道路 */
export function roadsIn(region: string): Road[] {
  return map.roads.flatMap(([a, b]) => {
    const [start, end] = [byId(locations, a), byId(locations, b)];
    if (start.region !== region || end.region !== region) return [];
    const [[ax, ay], [bx, by]] = [place(start), place(end)];
    const bend = (bx - ax) * 0.08;
    return [{ ends: [a, b], path: `M${n(ax)} ${n(ay)}Q${n((ax + bx) / 2 - bend * 0.4)} ${n((ay + by) / 2 + bend)} ${n(bx)} ${n(by)}` }];
  });
}

/** 地點腳下的立足處 */
type Footing = 'islet' | 'pillar' | 'hill' | 'dune' | 'reef' | 'none';

interface Region {
  seed: number;
  far: typeof peak | typeof crag;
  cover: Cover;
  /** 高處的地點立在浮岩還是石柱上 */
  high: Footing;
  /** 低處的地點坐落在什麼上面 */
  low: Footing;
  /** 個別地點另有安排 */
  footing?: Record<string, Footing>;
  /** 低於這個高度就算低處 */
  ground: number;
  /** 晨曦或落日的光暈所在 */
  dawn: Point;
  /** 遠峰與中景山峰：峰頂的位置與半寬 */
  ridges: { far: [number, number, number][]; mid: [number, number, number][] };
  water?: number;
  birds?: Point[];
  /** 兩側近景山崖 */
  framed: boolean;
}

const REGIONS: Record<string, Region> = {
  home: {
    seed: 83, far: peak, cover: grove, high: 'islet', low: 'hill', ground: 400, dawn: [900, 220], framed: true, birds: [[770, 150], [1080, 92]],
    ridges: { far: [[110, 330, 120], [300, 280, 96], [470, 330, 90], [1130, 300, 92], [1330, 240, 116], [1520, 290, 120]], mid: [[30, 430, 120], [380, 420, 110], [540, 470, 76], [1130, 430, 90], [1420, 380, 120]] },
  },
  central: {
    seed: 29, far: peak, cover: grove, high: 'islet', low: 'hill', ground: 400, dawn: [830, 210], framed: true, birds: [[420, 210], [1150, 150]], footing: { zhenyue: 'none' },
    ridges: { far: [[90, 280, 110], [260, 330, 90], [430, 230, 88], [1060, 260, 80], [1260, 210, 104], [1420, 300, 100], [1540, 230, 110]], mid: [[20, 390, 120], [350, 380, 100], [520, 430, 76], [1040, 400, 80], [1330, 360, 120], [1580, 370, 110]] },
  },
  south: {
    seed: 61, far: peak, cover: grove, high: 'pillar', low: 'hill', ground: 420, dawn: [860, 260], framed: true, water: 566,
    ridges: { far: [[60, 300, 80], [190, 360, 70], [330, 270, 74], [470, 210, 62], [860, 300, 60], [1080, 240, 66], [1260, 290, 80], [1420, 220, 78], [1560, 310, 90]], mid: [[10, 420, 100], [260, 400, 80], [420, 430, 66], [1330, 400, 90], [1540, 420, 100]] },
  },
  north: {
    seed: 47, far: crag, cover: pines, high: 'pillar', low: 'hill', ground: 400, dawn: [900, 180], framed: true,
    // 主峰上的兩處直接落在山體上
    footing: { jiuxiao: 'none', frozenAbyss: 'none' },
    ridges: { far: [[80, 270, 130], [260, 330, 110], [430, 240, 110], [1260, 230, 130], [1420, 300, 110], [1560, 220, 130]], mid: [[10, 390, 130], [330, 400, 110], [1330, 380, 130], [1590, 370, 130]] },
  },
  west: {
    seed: 53, far: crag, cover: thorns, high: 'pillar', low: 'dune', ground: 300, dawn: [1010, 190], framed: false, footing: { caves: 'pillar', halfMoon: 'none' },
    ridges: { far: [], mid: [] },
  },
  east: {
    seed: 37, far: peak, cover: grove, high: 'islet', low: 'reef', ground: 300, dawn: [1080, 170], framed: false, water: 262, birds: [[820, 96], [1240, 200]],
    footing: { harbor: 'none', plain: 'hill' },
    ridges: { far: [[60, 210, 110], [250, 150, 100], [430, 190, 84], [1330, 176, 50], [1500, 150, 70]], mid: [[-10, 330, 130], [210, 300, 110], [360, 330, 80]] },
  },
  outerVoid: {
    seed: 71, far: crag, cover: thorns, high: 'islet', low: 'hill', ground: 380, dawn: [860, 250], framed: true, footing: { invertedPalace: 'none', fallenTerrace: 'pillar' },
    ridges: { far: [[70, 380, 90], [240, 340, 80], [400, 400, 70], [1130, 390, 70], [1330, 350, 90], [1530, 380, 90]], mid: [[20, 470, 110], [300, 490, 90], [1290, 470, 90], [1570, 460, 110]] },
  },
};

/** 平緩的山丘，頂上長樹，往下沒入霧裡 */
function hill(rng: Rng, x: number, y: number, half: number, cover: Cover): SVGElement[] {
  const crest: Point[] = Array.from({ length: 17 }, (_, i) => {
    const t = (i - 8) / 8;
    return [x + t * half + rng.range(-4, 4), y + Math.abs(t) ** 1.9 * half * 0.72 + rng.range(-3, 3)];
  });
  const base = Math.min(HEIGHT + 20, y + 230);
  const folds = Array.from({ length: 7 }, () => {
    const t = rng.range(-0.7, 0.7);
    return `M${n(x + t * half)} ${n(y + Math.abs(t) ** 1.9 * half * 0.72 + 26)}q${n(t * 10)} ${n(rng.range(16, 30))} ${n(t * 34)} ${n(rng.range(36, 70))}`;
  }).join('');
  return [
    svg('path', { d: shape([...crest, [x + half, base], [x - half, base]]), fill: 'url(#hill)' }),
    ink(folds, 1.5, 0.28),
    ...cover(rng, crest.flatMap(([px, py], i): Point[] => {
      const next = crest[i + 1];
      return next ? [[px, py + 5], [(px + next[0]) / 2, (py + next[1]) / 2 + 5]] : [[px, py + 5]];
    }), 15),
  ];
}

/** 沙丘：迎風面緩而亮，背風面陡而暗，帶風紋 */
function dune(rng: Rng, x: number, y: number, half: number, rise = 0.9): SVGElement[] {
  const base = Math.min(HEIGHT + 20, y + half * rise);
  const [left, right] = [n(x - half * 1.5), n(x + half * 1.3)];
  const windward = `M${left} ${base}C${n(x - half * 0.8)} ${n(base - 6)} ${n(x - half * 0.46)} ${n(y + 4)} ${x} ${y}`;
  const crest = `C${n(x - half * 0.02)} ${n(y + (base - y) * 0.34)} ${n(x - half * 0.3)} ${n(y + (base - y) * 0.6)} ${n(x + half * 0.08)} ${base}`;
  const ripples = [0.28, 0.46, 0.64, 0.82].map((t) =>
    `M${n(x - half * 1.2 * t - rng.range(0, 20))} ${n(y + (base - y) * (0.2 + t * 0.7))}Q${n(x - half * 0.6 * t)} ${n(y + (base - y) * (t * 0.62))} ${n(x - half * 0.1)} ${n(y + (base - y) * (0.1 + t * 0.6))}`).join('');
  return [
    svg('path', { d: `${windward}C${n(x + half * 0.4)} ${n(y + 8)} ${n(x + half * 0.7)} ${n(base - 8)} ${right} ${base}Z`, fill: 'url(#hill)' }),
    svg('path', { d: `M${x} ${y}${crest}H${right}C${n(x + half * 0.7)} ${n(base - 8)} ${n(x + half * 0.4)} ${n(y + 8)} ${x} ${y}Z`, fill: 'url(#dune-shade)' }),
    ink(ripples, 1.4, 0.24), ink(`${windward}${crest}`, 1.8, 0.4),
  ];
}

/** 露出海面的礁島，腳下圍著浪花 */
function reef(rng: Rng, x: number, y: number, cover: Cover): SVGElement[] {
  const half = 88;
  const top: Point[] = Array.from({ length: 9 }, (_, i) => [x + ((i - 4) / 4) * half, y + (i === 0 || i === 8 ? 12 : rng.range(-5, 4))]);
  const foot: Point[] = Array.from({ length: 7 }, (_, i) => [x + half * 0.96 - (i / 6) * half * 1.92, y + 44 + rng.range(-6, 8) + Math.sin((i / 6) * Math.PI) * 14]);
  const foam = [0, 13].map((d) => `M${n(x - half * (1.08 + d * 0.012))} ${y + 40 + d}Q${n(x - half * 0.5)} ${y + 70 + d} ${x} ${y + 64 + d}T${n(x + half * (1.08 + d * 0.012))} ${y + 40 + d}`).join('');
  return [
    fill(shape([...top, ...foot]), 'rock'),
    fill(shape([[x + 14, y], ...top.slice(5), ...foot.slice(0, 3), [x + 26, y + 40]]), 'rock-dark', 0.75),
    ink(shape([...top, ...foot]), 1.6, 0.5),
    ink(foam, 3, 0.85, 'water-light'),
    ...cover(rng, top.flatMap(([px, py]): Point[] => [[px * 0.97 + x * 0.03, py + 3], [px * 0.9 + x * 0.1 + 6, py + 3]]), 13),
  ];
}

const FOOTINGS: Record<Footing, (rng: Rng, x: number, y: number, cover: Cover) => SVGElement[]> = {
  islet: (rng, x, y, cover) => islet(rng, x, y, 84, cover),
  pillar: (rng, x, y, cover) => pillar(rng, x, y, 64, cover),
  hill: (rng, x, y, cover) => hill(rng, x, y, 150, cover),
  dune: (rng, x, y) => dune(rng, x, y, 150),
  reef: (rng, x, y, cover) => reef(rng, x, y, cover),
  none: () => [],
};

/** 由遠而近曲折流來的河，兩岸收出細線 */
function river(points: [x: number, y: number, half: number][]): SVGElement[] {
  const bank = (sign: number) => points.map(([x, y, half]): Point => [x + sign * half, y]);
  const curve = (edge: Point[], start: string) => edge.slice(1).reduce((d, [x, y], i) => {
    const [px, py] = edge[i]!;
    return `${d}C${n(px)} ${n((py + y) / 2)} ${n(x)} ${n((py + y) / 2)} ${n(x)} ${n(y)}`;
  }, `${start}${n(edge[0]![0])} ${n(edge[0]![1])}`);
  const [left, right] = [bank(-1), bank(1)];
  const inner = (share: number) => curve(points.map(([x, y, half]): Point => [x + half * share, y]), 'M');
  return [
    fill(`${curve(left, 'M')}${curve([...right].reverse(), 'L')}Z`, 'water'),
    ink(`${curve(left, 'M')}${curve(right, 'M')}`, 2, 0.45),
    svg('path', { d: `${inner(-0.55)}${inner(0.1)}${inner(0.6)}`, fill: 'none', stroke: tone('water-light'), 'stroke-width': 2.2, 'stroke-dasharray': '54 38 16 60', 'stroke-linecap': 'round', opacity: 0.8 }),
  ];
}

/** 層層沙丘鋪到天邊 */
const desert = (rng: Rng): SVGElement[] => [
  ...([[200, 330, 330], [1240, 320, 340], [700, 350, 330], [1530, 372, 280], [400, 404, 320], [1010, 412, 330]] as const).flatMap(([x, y, half]) => dune(rng, x, y, half, 0.46)),
  mist('peak-mist', 800, 430, 900, 70),
  ...([[130, 490, 320], [1440, 500, 320], [780, 500, 340], [330, 580, 300], [1540, 600, 280]] as const).flatMap(([x, y, half]) => dune(rng, x, y, half, 0.56)),
];

/** 半月泉旁的月牙綠洲 */
function oasis(): SVGElement[] {
  const [x, y] = place(byId(locations, 'halfMoon'));
  const moon = `M${x - 118} ${y + 6}C${x - 96} ${y + 92} ${x + 96} ${y + 92} ${x + 118} ${y + 6}C${x + 70} ${y + 50} ${x - 70} ${y + 50} ${x - 118} ${y + 6}Z`;
  const palm = (px: number, py: number, s: number) => [
    ink(`M${px} ${py}q${-5 * s} ${-24 * s} ${3 * s} ${-46 * s}`, 5 * s, 1, 'bark'),
    fill([[-34, 4], [-26, -16], [26, -18], [35, 2], [14, 14], [-14, 14]].map(([dx, dy]) => {
      const [tx, ty] = [px + 3 * s, py - 46 * s];
      return `M${n(tx)} ${n(ty)}Q${n(tx + dx! * 0.5 * s)} ${n(ty + (dy! - 16) * s)} ${n(tx + dx! * s)} ${n(ty + dy! * s)}Q${n(tx + dx! * 0.45 * s)} ${n(ty + (dy! - 4) * s)} ${n(tx)} ${n(ty)}Z`;
    }).join(''), 'palm'),
  ];
  return [fill(moon, 'water'), ink(moon, 2, 0.45), ink(`M${x - 84} ${y + 44}q30 22 62 26M${x + 30} ${y + 70}q34 -6 54 -26`, 2, 0.8, 'water-light'), ...palm(x - 124, y + 14, 1.1), ...palm(x - 100, y + 28, 0.8), ...palm(x + 126, y + 14, 1.2)];
}

/** 東海的陸岸：左側山崖伸入海中 */
function shore(rng: Rng, cover: Cover): SVGElement[] {
  const coast: Point[] = [[-20, 372], [90, 384], [190, 410], [300, 430], [420, 470], [540, 486], [622, 500], [640, 530], [590, 560], [612, 600], [650, 640], [628, 690], [660, 740], [-20, 740]];
  const edge = coast.slice(0, 7);
  return [
    fill(shape(coast), 'near'),
    fill(shape(coast.map(([x, y]) => [Math.max(-20, x - 34), y + 10])), 'mid'),
    ...hill(rng, 160, 520, 170, cover),
    ink(line(coast.slice(6, -1)), 2.4, 0.6),
    ink(line(coast.slice(6, -1).map(([x, y]) => [x + 16, y + 3])), 3.4, 0.85, 'water-light'), ink(line(coast.slice(6, -1).map(([x, y]) => [x + 34, y + 6])), 2, 0.5, 'water-light'),
    ...cover(rng, edge.flatMap(([x, y], i): Point[] => {
      const next = edge[i + 1];
      return next ? Array.from({ length: 6 }, (_, k) => [x + ((next[0] - x) * k) / 6, y + ((next[1] - y) * k) / 6 + rng.range(-6, 6)]) : [];
    }), 20),
    ...cover(rng, Array.from({ length: 30 }, (): Point => [rng.range(20, 330), rng.range(480, 700)]), 17),
  ];
}

/** 夾在主景前後、各州獨有的地勢 */
const TERRAIN: Record<string, (rng: Rng) => SVGElement[]> = {
  home: () => river([[900, 372, 8], [860, 420, 18], [930, 476, 30], [850, 540, 48], [900, 610, 74], [860, 740, 120]]),
  central: () => river([[880, 500, 12], [900, 540, 24], [800, 590, 42], [716, 650, 62], [730, 740, 110]]),
  south: () => [], north: () => river([[1000, 470, 14], [1060, 530, 30], [930, 600, 52], [860, 660, 76], [880, 740, 110]]),
  west: oasis, east: () => [], outerVoid: () => [],
};

/** 底圖與宗門、洞府的景色同在一頁，漸層與裁切的 id 加上州名才不會互相頂替 */
function scoped(art: SVGSVGElement, region: string): SVGSVGElement {
  for (const node of art.querySelectorAll('[id], [fill^="url("], [clip-path], [mask]')) {
    if (node.id) node.id = `${region}-${node.id}`;
    for (const name of ['fill', 'clip-path', 'mask']) {
      const value = node.getAttribute(name);
      if (value?.startsWith('url(#')) node.setAttribute(name, value.replace('#', `#${region}-`));
    }
  }
  return art;
}

const washes = () => svg('defs', {},
  svg('linearGradient', { id: 'sink-fade', x1: 0, y1: 0, x2: 0, y2: 1 }, svg('stop', { offset: 0.6, 'stop-color': '#fff' }), svg('stop', { offset: 0.8, 'stop-color': '#000' })),
  svg('mask', { id: 'sink', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: WIDTH, height: HEIGHT }, svg('rect', { width: WIDTH, height: HEIGHT, fill: 'url(#sink-fade)' })),
  ...([['hill', [['close', 0, 1], ['close', 0.45, 0.92], ['mid', 1, 0]]], ['dune-shade', [['near', 0, 0.62], ['near', 1, 0.04]]]] as [string, [string, number, number][]][])
  .map(([id, stops]) => svg('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, ...stops.map(([color, offset, opacity]) => svg('stop', { offset, style: `stop-color:${tone(color)};stop-opacity:${opacity}` })))));

/** 山川底圖，只在建立時畫一次 */
export function createTerrain(region: string): SVGSVGElement {
  const { seed, far, cover, high, low, footing = {}, ground, dawn, ridges, water: tide, birds: flocks = [], framed } = REGIONS[region]!;
  const rng = new Rng(seed);
  const range = (spots: [number, number, number][], wear: string, strokes: number) => spots.flatMap(([x, y, half]) => far(rng, x, y, half, wear, strokes));
  // 由遠而近疊上去，近處的山丘才會蓋住遠處的
  const footings = placesIn(region)
    .map((location) => ({ location, at: place(location) }))
    .sort((a, b) => a.at[1] - b.at[1])
    .map(({ location, at: [x, y] }) => ({ y, art: FOOTINGS[footing[location.id] ?? (y < ground ? high : low)](rng, x, y + 34, cover) }));
  const standing = (from: number, to: number) => footings.filter(({ y }) => y >= from && y < to).flatMap(({ art }) => art);
  return scoped(svg('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'none', class: `map-art land ${region}`, 'aria-hidden': 'true' },
    paints(), washes(),
    svg('rect', { width: WIDTH, height: HEIGHT, fill: 'url(#peak-sky)' }),
    mist('peak-dawn', dawn[0], dawn[1], 640, 380),
    ...REGION_MARKS[region]!.sky(rng),
    ...range(ridges.far, 'peak-far', 7),
    ...flocks.map(([x, y]) => birds(x, y)),
    mist('peak-mist', 420, 430, 600, 80), mist('peak-mist', 1240, 410, 600, 80),
    ...(region === 'east' ? [] : range(ridges.mid, 'peak-mid', 12)),
    ...(region === 'west' ? desert(rng) : []),
    ...(tide ? water(rng, tide) : []),
    ...(region === 'east' ? [...range(ridges.mid, 'peak-mid', 12), ...shore(rng, cover)] : []),
    ...REGION_MARKS[region]!.mark(rng),
    ...(region === 'east' ? [] : [mist('peak-mist', 300, 560, 640, 80), mist('peak-mist', 1300, 540, 640, 80)]),
    ...standing(0, ground),
    ...standing(ground, 560),
    ...TERRAIN[region]!(rng),
    ...(framed ? cliffs(rng, cover) : []),
    ...standing(560, HEIGHT),
    ...REGION_MARKS[region]!.front(rng),
    svg('rect', { y: HEIGHT - 90, width: WIDTH, height: 90, fill: 'url(#peak-floor)', opacity: 0.8 })), region);
}

/** 飄移的雲霧另成一層，動畫只移動這一層，不必重畫底圖 */
export function createHaze(region: string): SVGSVGElement {
  const banks = [[260, 520, 420, 44], [760, 690, 520, 40], [1320, 500, 420, 46], [980, 330, 360, 30], [470, 250, 300, 26]] as const;
  return scoped(svg('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'none', class: `map-haze land ${region}`, 'aria-hidden': 'true' },
    svg('defs', {}, svg('radialGradient', { id: 'haze' }, ...[[0, 0.75], [0.55, 0.42], [1, 0]].map(([offset, alpha]) => svg('stop', { offset: offset!, style: `stop-color:${tone('mist')};stop-opacity:${alpha}` })))),
    ...banks.map(([x, y, rx, ry]) => mist('haze', x, y, rx, ry))), region);
}
