import { byId, locations, map, type Location } from '../core/data';
import { Rng } from '../core/rng';
import { svg } from './dom';

export const WIDTH = 1600;
export const HEIGHT = 720;

interface Point { x: number; y: number }
type Relief = 'round' | 'grand' | 'karst' | 'jagged' | 'mesa' | 'dune';

export const place = ({ at: [x, y] }: Location): Point => ({ x: (x / 100) * WIDTH, y: (y / 100) * HEIGHT });
const placesIn = (region: string) => locations.filter((l) => l.region === region);

/** 左上角色資訊與右上日期、修為所在的範圍，不畫山，文字才看得清楚 */
const underHud = (x: number, y: number) => (x < 430 && y < 400) || (x > 1180 && y < 180) || (x > 1350 && y < 400);
/** 右下角題字與左下角書籤的範圍 */
const underTitle = (x: number, y: number) => (x > 1490 && y > 470) || (x < 210 && y > 470);

const n = (value: number) => Number(value.toFixed(1));

interface Scenery {
  seed: number;
  relief: Relief[];
  /** 山勢的高低倍率 */
  tall: number;
  river?: string;
  riverWidth?: number;
  sea?: string;
  /** 山脈不越過的海岸 */
  coast?: number;
  /** 留給水潭的空地：底邊中點與寬高 */
  reserved?: [number, number, number, number][];
  /** 各州的點綴物 */
  details: (rng: Rng, spots: Spots) => SVGElement[];
  /** 飄移的雲霧：中心、半寬與半高 */
  haze: [number, number, number, number][];
  /** 祥雲的位置與大小 */
  clouds?: [number, number, number][];
}

/** 南荒的沼澤：中心與半寬 */
const MARSHES = [[960, 392, 74], [300, 640, 92], [1390, 590, 84], [740, 478, 58]] as const;

const SCENERY: Record<string, Scenery> = {
  home: {
    seed: 83, relief: ['round'], tall: 0.9, riverWidth: 26,
    river: 'M740 -20C790 50 720 110 790 180C850 240 780 270 770 340C755 420 850 470 860 540C868 610 820 650 830 740',
    details: (rng, spots) => [
      svg('ellipse', { cx: 1120, cy: 150, rx: 620, ry: 380, fill: 'url(#home-glow)' }),
      svg('circle', { cx: 1090, cy: 118, r: 34, class: 'm-sun' }),
      ...spots.take(rng, 11, 70, 62).map(({ x, y }) => bamboo(rng, x, y)),
      birds(1010, 96),
    ],
    haze: [[1180, 190, 260, 26], [1330, 560, 240, 34], [330, 440, 200, 24]],
    clouds: [[1210, 170, 0.9]],
  },
  central: {
    seed: 29, relief: ['grand'], tall: 1.25, riverWidth: 46,
    river: 'M-20 330C140 300 250 320 390 430C460 500 400 540 640 545C760 548 800 690 960 700C1060 705 1080 710 1100 760',
    details: (rng, spots) => spots.take(rng, 9, 60, 46).map(({ x, y }) => pines(rng, x, y)),
    haze: [[1330, 470, 270, 34], [1300, 700, 300, 30], [560, 70, 240, 26], [420, 600, 260, 28]],
    clouds: [[1240, 540, 1.2], [470, 210, 1], [1010, 180, 0.8], [330, 640, 1.1], [1430, 440, 0.9]],
  },
  south: {
    seed: 61, relief: ['karst'], tall: 1.3, riverWidth: 22,
    reserved: MARSHES.map(([x, y, r]) => [x, y + r * 0.3, r * 2.2, r * 0.6]),
    river: 'M-20 470C160 500 260 560 400 540C520 520 580 400 700 420C860 440 900 420 1010 450C1200 490 1300 420 1620 480',
    details: (rng, spots) => [
      ...MARSHES.map(([x, y, r]) => pond(x, y, r)),
      ...spots.take(rng, 14, 54, 40).map(({ x, y }) => reeds(rng, x, y)),
    ],
    haze: [[540, 560, 330, 40], [900, 460, 360, 36], [1290, 610, 340, 44], [620, 220, 280, 34], [1130, 240, 260, 30]],
  },
  north: {
    seed: 47, relief: ['jagged'], tall: 1.15, riverWidth: 30,
    river: 'M1040 -20C1000 60 1050 120 1030 190C1010 290 1060 330 1040 380C1010 460 890 470 880 550C870 630 830 660 850 740',
    details: (rng, spots) => [
      iceCracks(),
      ...spots.take(rng, 12, 40, 34).map(({ x, y }) => snowflake(x, y, rng.range(6, 11))),
      drifts(rng),
    ],
    haze: [[1330, 470, 260, 28], [620, 540, 260, 26], [600, 90, 220, 24]],
  },
  west: {
    seed: 53, relief: ['dune', 'dune', 'mesa'], tall: 1, reserved: [[864, 360, 260, 90]],
    details: (rng, spots) => [
      sandWaves(rng),
      oasis(),
      ...spots.take(rng, 8, 44, 26).map(({ x, y }) => svg('path', { d: `M${x} ${y}v-15M${x} ${y - 5}h-6v-6M${x} ${y - 3}h6v-7`, class: 'm-plant' })),
      ...([[470, 200], [980, 220], [1290, 470], [330, 580]] as const).map(([x, y]) => heat(x, y)),
    ],
    haze: [[760, 520, 340, 24], [1220, 560, 300, 26], [560, 180, 260, 22]],
  },
  east: {
    seed: 37, relief: ['round', 'grand'], tall: 1.05, coast: 590,
    sea: 'M640 -20C600 40 668 74 640 122C622 160 668 178 628 214C590 252 648 286 634 330C622 372 660 392 640 440C618 486 566 482 584 534C600 574 632 590 606 632C588 664 612 700 594 740H1620V-20Z',
    details: (rng) => [
      ...([[1230, 96, 1], [1090, 72, 0.6], [1480, 470, 0.8], [830, 210, 0.6]] as const).map(([x, y, s]) => islet(rng, x, y, s)),
      ...placesIn('east').map(place).filter(({ x }) => x > 640).map(({ x, y }) => shoal(rng, x, y)),
      ...reefs(rng),
      svg('path', { d: 'M1090 560l26 0l-5 8h-16zM1102 560v-24l14 18z', class: 'm-boat' }),
    ],
    haze: [[1200, 220, 330, 30], [900, 260, 240, 24], [1230, 590, 330, 32], [800, 640, 240, 26]],
  },
};

/** 找得到空位的地方，已避開地點、道路、角色資訊與先前畫上的東西 */
class Spots {
  private readonly nodes: Point[];
  private readonly roads: Point[];
  private readonly coast: number;
  private readonly riverHalf: number;
  private readonly river: Point[];
  private readonly reserved: [number, number, number, number][];
  private readonly taken: { x: number; y: number; w: number; h: number }[] = [];

  constructor(region: string, { river, riverWidth = 26, coast = WIDTH, reserved = [] }: Scenery) {
    this.coast = coast;
    this.riverHalf = riverWidth / 2 + 6;
    this.river = river ? riverPoints(river) : [];
    this.reserved = reserved;
    this.nodes = placesIn(region).map(place);
    this.roads = roadsIn(region).flatMap(({ from, to, control }) => Array.from({ length: 11 }, (_, i) => curve(from, control, to, (i + 0.5) / 11)));
  }

  /** 以底邊中點與寬高圍出的範圍是否空著；山腳會淡去，可以稍微越界 */
  isFree(x: number, base: number, w: number, h: number): boolean {
    const [left, right, top] = [x - w / 2, x + w / 2, base - h];
    const inside = (p: Point, padX: number, above: number, below: number) =>
      p.x > left - padX && p.x < right + padX && p.y > top - below && p.y < base + above;
    if (left < 12 || right > WIDTH - 12 || base > HEIGHT - 14 || top < 14 || right > this.coast) return false;
    if ([left, x, right].some((px) => [top, base].some((py) => underHud(px, py) || underTitle(px, py)))) return false;
    // 山形兩側低，邊角讓一些；地點的名牌在圖示下方，所以下緣留得比較多
    if (this.nodes.some((p) => inside(p, 62 - w * 0.12, 52, 66 - h * 0.16))) return false;
    if (this.roads.some((p) => inside(p, -w * 0.16, -4, -h * 0.3))) return false;
    if (this.river.some((p) => inside(p, this.riverHalf - w * 0.1, this.riverHalf, this.riverHalf - h * 0.3))) return false;
    if (this.reserved.some(([rx, ry, rw, rh]) => Math.abs(rx - x) < (rw + w) * 0.46 && top < ry && base > ry - rh)) return false;
    return !this.taken.some((t) => Math.abs(t.x - x) < (t.w + w) * 0.36 && Math.abs(t.y - base) < Math.max(t.h, h) * 0.42);
  }

  take(rng: Rng, count: number, w: number, h: number, tries = count * 26): Point[] {
    const found: Point[] = [];
    for (let i = 0; i < tries && found.length < count; i++) {
      const [x, y] = [Math.round(rng.range(20, WIDTH - 20)), Math.round(rng.range(60, HEIGHT - 16))];
      if (!this.isFree(x, y, w, h)) continue;
      this.taken.push({ x, y, w, h });
      found.push({ x, y });
    }
    return found;
  }
}

/** 沿河道取點；河道只由一段段三次曲線組成 */
function riverPoints(d: string): Point[] {
  const [start, ...rest] = Array.from(d.matchAll(/(-?\d+) (-?\d+)/g), ([, x, y]) => ({ x: Number(x), y: Number(y) }));
  let from = start!;
  const points: Point[] = [];
  for (let i = 0; i + 2 < rest.length; i += 3) {
    const [a, b, to] = [rest[i]!, rest[i + 1]!, rest[i + 2]!];
    for (let t = 0; t < 1; t += 0.08) {
      const [p, q, r, s] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
      points.push({ x: p * from.x + q * a.x + r * b.x + s * to.x, y: p * from.y + q * a.y + r * b.y + s * to.y });
    }
    from = to;
  }
  return points;
}

/* ---- 道路 ---- */

const curve = (from: Point, control: Point, to: Point, t: number): Point => ({
  x: (1 - t) ** 2 * from.x + 2 * t * (1 - t) * control.x + t * t * to.x,
  y: (1 - t) ** 2 * from.y + 2 * t * (1 - t) * control.y + t * t * to.y,
});

export interface Road { ends: [string, string]; path: string; from: Point; to: Point; control: Point }

/** 兩端都在這一州的道路 */
export function roadsIn(region: string): Road[] {
  return map.roads.flatMap(([a, b]) => {
    const [start, end] = [byId(locations, a), byId(locations, b)];
    if (start.region !== region || end.region !== region) return [];
    const [from, to] = [place(start), place(end)];
    const bend = (to.x - from.x) * 0.08;
    const control = { x: (from.x + to.x) / 2 - bend * 0.4, y: (from.y + to.y) / 2 + bend };
    return [{ ends: [a, b], from, to, control, path: `M${n(from.x)} ${n(from.y)}Q${n(control.x)} ${n(control.y)} ${n(to.x)} ${n(to.y)}` }];
  });
}

/* ---- 山 ---- */

/** 各種山勢的側影：shape 是離峰頂多遠（以峰寬計）時的高度比例 */
const RELIEFS: Record<Relief, { shape: (d: number) => number; peaks: [number, number]; spread: number; rough: number }> = {
  round: { shape: (d) => Math.exp(-d * d), peaks: [2, 4], spread: 0.62, rough: 0.8 },
  grand: { shape: (d) => 0.72 * Math.exp(-(d ** 2) * 2.2) + 0.28 / (1 + (d * 1.5) ** 6), peaks: [3, 5], spread: 0.72, rough: 1.6 },
  karst: { shape: (d) => Math.exp(-((d * 1.25) ** 4)), peaks: [3, 5], spread: 0.56, rough: 1.4 },
  jagged: { shape: (d) => Math.max(0, 1 - d * 0.86), peaks: [3, 5], spread: 0.8, rough: 2.6 },
  mesa: { shape: (d) => 1 / (1 + (d * 1.15) ** 8), peaks: [2, 3], spread: 0.58, rough: 1.4 },
  dune: { shape: (d) => Math.exp(-d * d), peaks: [1, 1], spread: 0.5, rough: 0 },
};

const STEP = 5;

function ridgeLine(rng: Rng, relief: Relief, left: number, base: number, w: number, h: number): Point[] {
  const { shape, peaks: [few, many], spread, rough } = RELIEFS[relief];
  const count = w < 130 ? few : rng.int(few, many);
  const peaks = Array.from({ length: count }, (_, i) => {
    const at = (i + 0.5 + rng.range(-0.22, 0.22)) / count;
    return { at, width: (spread * rng.range(0.8, 1.15)) / count, height: h * (0.5 + 0.5 * Math.sin(Math.PI * at)) * rng.range(0.72, 1) };
  });
  return Array.from({ length: Math.round(w / STEP) + 1 }, (_, i) => {
    const t = (i * STEP) / w;
    const rise = Math.max(...peaks.map((p) => p.height * shape(Math.abs(t - p.at) / p.width)));
    const taper = Math.min(1, t * 7, (1 - t) * 7);
    return { x: n(left + i * STEP), y: n(base - Math.max(0, rise * taper - rng.range(0, rough) * Math.min(1, rise / 12))) };
  });
}

const toPath = (points: Point[]) => points.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join('');
const filled = (points: Point[], base: number) => `${toPath(points)}L${points.at(-1)!.x} ${base}L${points[0]!.x} ${base}Z`;

/** 皴法：從山脊順坡拖下的短筆觸 */
function strokes(rng: Rng, points: Point[], base: number, relief: Relief): string {
  let path = '';
  points.forEach((point, i) => {
    const [before, after] = [points[i - 2], points[i + 2]];
    const depth = base - point.y;
    if (!before || !after || depth < 14) return;
    const slope = Math.max(-1, Math.min(1, (after.y - before.y) / 14));
    for (let k = 0; k < depth / 30; k++) {
      if (rng.chance(relief === 'mesa' ? 0.72 : 0.28)) continue;
      const y = point.y + rng.range(3, depth * 0.62);
      const length = Math.min(rng.range(6, 17), (base - y) * 0.7);
      const lean = relief === 'karst' || relief === 'mesa' ? slope * 0.15 : slope * 0.65;
      path += `M${point.x} ${n(y)}q${n(lean * length * 0.3)} ${n(length * 0.55)} ${n(lean * length)} ${n(length)}`;
    }
  });
  return path;
}

/** 苔點：沿山脊點上的墨點 */
const moss = (rng: Rng, points: Point[], base: number) =>
  points.filter((p) => base - p.y > 16 && rng.chance(0.3)).map((p) => `M${p.x} ${n(p.y + rng.range(1, 9))}h.1`).join('');

/** 山頂的積雪：上緣是山脊，下緣參差 */
function snowCaps(rng: Rng, points: Point[], base: number): string {
  const top = base - Math.min(...points.map((p) => p.y));
  const line = top * 0.5;
  let path = '';
  let run: Point[] = [];
  const close = () => {
    if (run.length > 2) {
      const lower = run.map((p, i) => ({ x: p.x, y: n(p.y + (base - p.y - line) * (i % 2 ? rng.range(0.75, 1) : rng.range(0.25, 0.5))) }));
      path += `${toPath(run)}${lower.reverse().map((p) => `L${p.x} ${p.y}`).join('')}Z`;
    }
    run = [];
  };
  for (const p of points) {
    if (base - p.y > line) run.push(p);
    else close();
  }
  close();
  return path;
}

/** 丹霞的水平岩層 */
function strata(rng: Rng, points: Point[], base: number): string {
  const top = base - Math.min(...points.map((p) => p.y));
  return [0.2, 0.34, 0.5, 0.64, 0.8].map((level) => {
    let drawing = false;
    return points.map((p) => {
      const within = base - p.y > top * level + 3;
      const command = within ? `${drawing ? 'L' : 'M'}${p.x} ${n(base - top * level + rng.range(-0.8, 0.8))}` : '';
      drawing = within;
      return command;
    }).join('');
  }).join('');
}

/** 新月形沙丘：迎風面緩而亮，背風面陡而暗，沿坡有風紋 */
function dune(rng: Rng, region: string, x: number, base: number, w: number, h: number): SVGGElement {
  const [left, right] = [x - w / 2, x + w / 2];
  const top = { x: n(x + w * rng.range(0.04, 0.16)), y: n(base - h) };
  const foot = { x: n(x + w * 0.02), y: base };
  const crest = `C${n(top.x - w * 0.02)} ${n(base - h * 0.62)} ${n(top.x - w * 0.16)} ${n(base - h * 0.36)} ${foot.x} ${foot.y}`;
  const windward = `M${n(left)} ${base}C${n(left + w * 0.2)} ${n(base - h * 0.12)} ${n(top.x - w * 0.16)} ${n(top.y + 2)} ${top.x} ${top.y}`;
  const lee = `C${n(top.x + w * 0.1)} ${n(base - h * 0.66)} ${n(right - w * 0.16)} ${n(base - h * 0.1)} ${n(right)} ${base}`;
  const ripples = [0.3, 0.5, 0.7, 0.88].map((t) =>
    `M${n(left + w * 0.1 + w * 0.26 * t)} ${n(base - h * 0.26 * t)}Q${n(left + w * 0.34)} ${n(base - h * 0.42 * t)} ${n(top.x - w * 0.09 * (1.5 - t))} ${n(base - h * 0.86 * t)}`).join('');
  return svg('g', {},
    svg('path', { d: `${windward}${lee}Z`, fill: `url(#${region}-near)` }),
    svg('path', { d: `M${top.x} ${top.y}${lee}L${foot.x} ${foot.y}C${n(top.x - w * 0.16)} ${n(base - h * 0.36)} ${n(top.x - w * 0.02)} ${n(base - h * 0.62)} ${top.x} ${top.y}Z`, fill: `url(#${region}-shade)` }),
    svg('path', { d: ripples, class: 'm-cun' }),
    svg('path', { d: `${windward}${crest}`, class: 'm-ridge' }));
}

/** 一座山脈：遠山淡、近山實，山腰壓一層薄雲 */
function range(rng: Rng, region: string, relief: Relief, { x, y: base }: Point, w: number, h: number): SVGGElement {
  if (relief === 'dune') {
    return svg('g', {}, dune(rng, region, x + w * 0.16, base - h * 0.2, w * 0.72, h * 0.62), dune(rng, region, x - w * 0.08, base, w * 0.84, h * 0.72));
  }
  const layers: { kind: string; line: Point[]; base: number }[] = [
    { kind: 'far', line: ridgeLine(rng, relief, x - w * 0.36, base - h * 0.14, w * 0.78, h * 0.86), base: base - h * 0.14 },
    ...(w > 170 ? [{ kind: 'mid', line: ridgeLine(rng, relief, x - w * 0.24, base - h * 0.06, w * 0.74, h * 0.7), base: base - h * 0.06 }] : []),
    { kind: 'near', line: ridgeLine(rng, relief, x - w / 2, base, w * 0.8, h * 0.58), base },
  ];
  return svg('g', {}, ...layers.flatMap(({ kind, line, base: foot }, i) => [
    svg('path', { d: filled(line, foot), fill: `url(#${region}-${kind})` }),
    kind !== 'far' && svg('path', { d: strokes(rng, line, foot, relief), class: 'm-cun' }),
    relief === 'mesa' && svg('path', { d: strata(rng, line, foot), class: 'm-strata' }),
    relief === 'jagged' && svg('path', { d: snowCaps(rng, line, foot), class: `m-snow ${kind}` }),
    svg('path', { d: toPath(line), class: `m-ridge ${kind}` }),
    kind === 'near' && relief !== 'jagged' && relief !== 'mesa' && svg('path', { d: moss(rng, line, foot), class: 'm-moss' }),
    // 雲帶壓在前後兩層之間，讓近山浮出來
    i < layers.length - 1 && svg('ellipse', { cx: n(x + w * (i ? 0.1 : -0.04)), cy: n(foot - h * 0.06), rx: n(w * 0.46), ry: n(h * 0.17), fill: `url(#${region}-mist)` }),
  ].filter((node): node is SVGPathElement | SVGEllipseElement => Boolean(node))));
}

function hills(rng: Rng, region: string, spots: Spots): SVGElement[] {
  const { relief, tall } = SCENERY[region]!;
  const sizes: [number, number, number][] = [[330, 136, 4], [260, 112, 8], [180, 84, 12], [120, 56, 14], [80, 38, 12]];
  return sizes
    .flatMap(([w, h, count]) => spots.take(rng, count, w, h * tall, 260).map((spot) => ({ spot, w: w * rng.range(0.9, 1.05), h: h * tall * rng.range(0.85, 1.05) })))
    .sort((a, b) => a.spot.y - b.spot.y)
    .map(({ spot, w, h }) => range(rng, region, w > 100 ? rng.pick(relief) : relief[0]!, spot, w, h));
}

/* ---- 各州的點綴 ---- */

function bamboo(rng: Rng, x: number, y: number): SVGGElement {
  let stems = '';
  let leaves = '';
  for (let i = 0; i < 5; i++) {
    const foot = x - 22 + i * 11 + rng.range(-3, 3);
    const height = rng.range(30, 52);
    const lean = rng.range(-5, 7);
    stems += `M${n(foot)} ${y}q${n(lean * 0.2)} ${n(-height * 0.6)} ${n(lean)} ${n(-height)}`;
    for (let k = 0; k < 5; k++) {
      const up = height * (0.45 + k * 0.13);
      const side = k % 2 ? 1 : -1;
      const [lx, ly] = [foot + lean * (up / height) ** 2, y - up];
      leaves += `M${n(lx)} ${n(ly)}q${side * 6} -1 ${side * 11} 6q${-side * 7} 0 ${-side * 11} -6`;
    }
  }
  return svg('g', {}, svg('path', { d: stems, class: 'm-plant' }), svg('path', { d: leaves, class: 'm-leaf' }));
}

function pines(rng: Rng, x: number, y: number): SVGGElement {
  let trunks = '';
  let crowns = '';
  for (const dx of [-15, 2, 17]) {
    const height = rng.range(20, 32);
    trunks += `M${x + dx} ${y}q3 ${n(-height * 0.5)} 0 ${n(-height)}`;
    for (const [up, half] of [[1, 8], [0.72, 12], [0.46, 10]] as const) {
      crowns += `M${n(x + dx - half)} ${n(y - height * up + 3)}q${half} -9 ${half * 2} 0q${-half} 3 ${-half * 2} 0`;
    }
  }
  return svg('g', {}, svg('path', { d: trunks, class: 'm-plant' }), svg('path', { d: crowns, class: 'm-leaf' }));
}

function reeds(rng: Rng, x: number, y: number): SVGPathElement {
  const blades = Array.from({ length: 7 }, (_, i) => {
    const lean = (i - 3) * rng.range(2, 4.5);
    return `M${x + (i - 3) * 2} ${y}q${n(lean * 0.2)} ${n(rng.range(-14, -8))} ${n(lean)} ${n(rng.range(-26, -15))}`;
  });
  return svg('path', { d: blades.join(''), class: 'm-plant' });
}

const pond = (x: number, y: number, r: number) => svg('g', {},
  svg('ellipse', { cx: x, cy: y, rx: r, ry: r * 0.24, class: 'm-pond' }),
  svg('path', { d: `M${n(x - r * 0.6)} ${y}q${n(r * 0.2)} -5 ${n(r * 0.4)} 0t${n(r * 0.4)} 0M${n(x - r * 0.1)} ${n(y + r * 0.11)}q${n(r * 0.15)} -4 ${n(r * 0.3)} 0t${n(r * 0.3)} 0`, class: 'm-wave' }));

const birds = (x: number, y: number) =>
  svg('path', { d: `M${x} ${y}q5 -6 9 0q5 -6 9 0M${x + 26} ${y - 12}q4 -5 7 0q4 -5 7 0M${x + 38} ${y + 6}q4 -5 7 0q4 -5 7 0`, class: 'm-line' });

function snowflake(x: number, y: number, r: number): SVGPathElement {
  const arms = [0, 60, 120].map((deg) => {
    const [dx, dy] = [Math.cos((deg * Math.PI) / 180) * r, Math.sin((deg * Math.PI) / 180) * r];
    return `M${n(x - dx)} ${n(y - dy)}L${n(x + dx)} ${n(y + dy)}`;
  });
  return svg('path', { d: arms.join(''), class: 'm-line' });
}

/** 雪原上被風吹出的淺弧 */
function drifts(rng: Rng): SVGPathElement {
  const lines = Array.from({ length: 34 }, () => `M${Math.round(rng.range(20, 1520))} ${Math.round(rng.range(420, 700))}q${Math.round(rng.range(22, 50))} -9 ${Math.round(rng.range(60, 110))} 0`);
  return svg('path', { d: lines.join(''), class: 'm-wave' });
}

/** 凍河上的裂紋 */
const iceCracks = () => svg('path', {
  d: 'M1022 40l10 16l-8 12l14 14M1034 150l-12 14l10 14M1022 250l14 12l-4 18l12 8M1046 360l-14 14l4 14M960 452l14 -10l6 14M888 520l-10 16l12 10M868 600l10 12l-8 16', class: 'm-crack',
});

function sandWaves(rng: Rng): SVGPathElement {
  const lines = Array.from({ length: 15 }, (_, i) => {
    const y = 60 + i * 46;
    const [a, b] = [rng.range(14, 30), rng.range(14, 30)];
    return `M-20 ${y}C260 ${n(y - a)} 420 ${n(y + b)} 700 ${n(y - a * 0.3)}S1180 ${n(y - b)} 1620 ${n(y + a * 0.5)}`;
  });
  return svg('path', { d: lines.join(''), class: 'm-wave' });
}

/** 孤月形的綠洲，環在半月泉旁 */
function oasis(): SVGGElement {
  const { x, y } = place(byId(locations, 'halfMoon'));
  const moon = `M${x - 96} ${y - 14}C${x - 84} ${y + 62} ${x + 84} ${y + 62} ${x + 96} ${y - 14}C${x + 60} ${y + 30} ${x - 60} ${y + 30} ${x - 96} ${y - 14}Z`;
  return svg('g', {},
    svg('path', { d: moon, class: 'm-bank' }), svg('path', { d: moon, class: 'm-pool' }),
    svg('path', { d: [-104, -88, 90, 106].map((dx) => `M${x + dx} ${y - 14}q${dx < 0 ? -3 : 3} -12 0 -24m0 0q-9 -5 -14 3m14 -3q9 -5 14 3m-14 -3q-6 -8 -12 -6m12 6q6 -8 12 -6`).join(''), class: 'm-plant' }));
}

const heat = (x: number, y: number) =>
  svg('path', { d: [0, 14, 28].map((dx) => `M${x + dx} ${y}q-6 -8 0 -16t0 -16`).join(''), class: 'm-line' });

/** 海中的孤島遠影，水線處隱入霧裡 */
function islet(rng: Rng, x: number, y: number, scale: number): SVGGElement {
  const w = 130 * scale;
  const line = ridgeLine(rng, 'karst', x - w / 2, y, w, 52 * scale);
  return svg('g', { class: 'm-islet' },
    svg('path', { d: filled(line, y), fill: 'url(#east-far)' }), svg('path', { d: toPath(line), class: 'm-ridge far' }),
    svg('path', { d: `M${n(x - w * 0.62)} ${y + 5}h${n(w * 0.7)}M${n(x - w * 0.2)} ${y + 11}h${n(w * 0.7)}`, class: 'm-wave' }));
}

/** 海上地點腳下的沙洲與水線，邊緣參差 */
function shoal(rng: Rng, x: number, y: number): SVGGElement {
  const wobble = Array.from({ length: 12 }, () => rng.range(0.84, 1.12));
  const outline = (scale: number) => {
    const at = (i: number) => {
      const angle = (i * Math.PI) / 6;
      const r = 1 + (wobble[i % 12]! - 1) / scale;
      return { x: x + Math.cos(angle) * 92 * scale * r, y: y + 16 + Math.sin(angle) * 38 * scale * r };
    };
    const middle = (i: number) => `${n((at(i).x + at(i + 1).x) / 2)} ${n((at(i).y + at(i + 1).y) / 2)}`;
    return `M${middle(11)}${wobble.map((_, i) => `Q${n(at(i).x)} ${n(at(i).y)} ${middle(i)}`).join('')}Z`;
  };
  return svg('g', {},
    ...[1.32, 1.16].map((scale) => svg('path', { d: outline(scale), class: 'm-ripple' })),
    svg('path', { d: outline(1), class: 'm-shoal' }));
}

const reefs = (rng: Rng) => ([[676, 90], [690, 250], [684, 420], [634, 520], [664, 650], [660, 306]] as const).map(([x, y]) => {
  const rocks = [0, 14, 25].map((dx) => {
    const high = rng.range(7, 17);
    return `M${x + dx - 9} ${y}l5 ${n(-high)}l5 -2l7 ${n(high + 2)}Z`;
  });
  return svg('path', { d: rocks.join(''), class: 'm-reef' });
});

/* ---- 底圖 ---- */

/** 顏色寫在 CSS 變數，深淺兩套共用同一張圖 */
const stop = (offset: number, name: string, opacity = 1) =>
  svg('stop', { offset, style: `stop-color:var(--m-${name});stop-opacity:${opacity}` });
const fade = (id: string, ...stops: SVGStopElement[]) => svg('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, ...stops);
const mistFill = (id: string) => svg('radialGradient', { id }, stop(0, 'mist', 0.95), stop(0.45, 'mist', 0.6), stop(1, 'mist', 0));

function water(region: string, { river, riverWidth = 26, sea }: Scenery): SVGElement[] {
  // 由寬到窄疊出外岸線、淺灘、內岸線與水面，像古地圖的水線收邊
  const banks = (d: string, width: number, clip?: string) => svg('g', { 'clip-path': clip },
    ...([['m-bank', 13], ['m-shallow', 10], ['m-bank', 3], ['m-river', 0]] as const).map(([kind, extra]) => svg('path', { d, class: kind, 'stroke-width': width + extra })));
  return [
    ...(river ? [banks(river, riverWidth), svg('path', { d: river, class: 'm-flow' })] : []),
    ...(sea ? [
      svg('clipPath', { id: `${region}-shore` }, svg('path', { d: sea })),
      svg('path', { d: sea, fill: `url(#${region}-sea)` }),
      svg('path', { d: sea, fill: `url(#${region}-scales)`, class: 'm-scales' }),
      svg('g', { 'clip-path': `url(#${region}-shore)` },
        ...[50, 47.5, 24, 21.5].map((width, i) => svg('path', { d: sea, class: i % 2 ? 'm-shallow' : 'm-bank', 'stroke-width': width }))),
      svg('path', { d: tideCliff(), class: 'm-tide' }),
      svg('path', { d: sea, class: 'm-coast' }),
    ] : []),
  ];
}

/** 江崖海水：圖下緣層疊的立浪 */
function tideCliff(): string {
  let path = '';
  for (let row = 0; row < 3; row++) {
    for (let x = 650 + (row % 2) * 45; x < 1640; x += 90) {
      for (const r of [44, 34, 24, 14]) path += `M${x - r} ${700 + row * 16}a${r} ${n(r * 0.72)} 0 0 1 ${r * 2} 0`;
    }
  }
  return path;
}

/** 方格與羅盤方位細線 */
function survey(region: string): SVGGElement {
  const [cx, cy] = [WIDTH / 2, HEIGHT / 2];
  const rays = Array.from({ length: 24 }, (_, i) => {
    const angle = (i * Math.PI) / 12;
    const at = (r: number) => `${n(cx + Math.cos(angle) * r)} ${n(cy + Math.sin(angle) * r)}`;
    return `M${at(i % 6 ? 250 : 60)}L${at(i % 6 ? 300 : 340)}`;
  });
  return svg('g', { class: 'm-survey' },
    svg('rect', { width: WIDTH, height: HEIGHT, fill: `url(#${region}-grid)` }),
    ...[60, 250, 300, 308].map((r) => svg('circle', { cx, cy, r })),
    svg('path', { d: rays.join('') }));
}

/** 山川底圖，只在建立時畫一次 */
export function createTerrain(region: string): SVGSVGElement {
  const scenery = SCENERY[region]!;
  const rng = new Rng(scenery.seed);
  const spots = new Spots(region, scenery);
  const mountains = hills(rng, region, spots);
  return svg('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'none', class: 'map-art', 'aria-hidden': 'true' },
    svg('defs', {},
      fade(`${region}-far`, stop(0, 'far', 0.85), stop(0.55, 'far', 0.45), stop(1, 'far', 0)),
      fade(`${region}-mid`, stop(0, 'mid', 0.95), stop(0.6, 'foot', 0.75), stop(1, 'foot', 0)),
      fade(`${region}-near`, stop(0, 'near'), stop(0.55, 'foot', 0.95), stop(1, 'foot', 0)),
      fade(`${region}-shade`, stop(0, 'mid', 0.85), stop(1, 'mid', 0.05)),
      fade(`${region}-sea`, stop(0, 'shallow'), stop(0.5, 'water'), stop(1, 'deep')),
      mistFill(`${region}-mist`),
      svg('radialGradient', { id: `${region}-glow` }, stop(0, 'glow', 0.42), stop(1, 'glow', 0)),
      svg('pattern', { id: `${region}-grid`, width: 80, height: 80, patternUnits: 'userSpaceOnUse' }, svg('path', { d: 'M80 0H0V80' })),
      ...(scenery.sea ? [svg('pattern', { id: `${region}-scales`, width: 40, height: 20, patternUnits: 'userSpaceOnUse' },
        svg('path', { d: [18, 12, 6].map((r) => `M${20 - r} 20a${r} ${r} 0 0 1 ${r * 2} 0M${-r} 10a${r} ${r} 0 0 1 ${r * 2} 0M${40 - r} 10a${r} ${r} 0 0 1 ${r * 2} 0`).join('') }))] : [])),
    survey(region),
    ...water(region, scenery),
    ...scenery.details(rng, spots),
    ...mountains);
}

/** 祥雲：平底、上緣捲起 */
const cloud = ([x, y, scale]: [number, number, number]) => svg('path', {
  class: 'm-cloud', transform: `translate(${x} ${y}) scale(${scale})`,
  d: 'M-86 10H92C104 10 104 -4 92 -4C90 -16 72 -18 66 -8C62 -28 34 -30 28 -14C18 -34 -18 -32 -18 -10C-30 -20 -48 -14 -46 -2C-60 -10 -74 0 -66 10M28 -14C22 -6 32 2 38 -5M-18 -10C-20 0 -8 4 -4 -4M66 -8C62 -1 70 4 75 -2',
});

/** 飄移的雲霧另成一層，動畫只移動這一層，不必重畫底圖 */
export function createHaze(region: string): SVGSVGElement {
  const { haze, clouds = [] } = SCENERY[region]!;
  return svg('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'none', class: 'map-haze', 'aria-hidden': 'true' },
    svg('defs', {}, mistFill(`${region}-haze`)),
    ...haze.map(([cx, cy, rx, ry]) => svg('ellipse', { cx, cy, rx, ry, fill: `url(#${region}-haze)` })),
    ...clouds.map(cloud));
}
