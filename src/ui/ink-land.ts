import type { Rng } from '../core/rng';
import { svg } from './dom';

/** 宗門景色共用的山水筆法。顏色都是 style.css 的 --t-*，各宗深淺各一套 */

export const WIDTH = 1600;
export const HEIGHT = 720;

export type Point = [number, number];
export const n = (value: number) => Number(value.toFixed(1));
export const tone = (name: string) => `var(--t-${name})`;
export const line = (points: Point[]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('');
export const shape = (points: Point[]) => `${line(points)}Z`;
export const fill = (d: string, color: string, opacity = 1) => svg('path', { d, fill: tone(color), opacity });
export const ink = (d: string, width: number, opacity = 1, color = 'line') =>
  svg('path', { d, fill: 'none', stroke: tone(color), 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity });

/** 由上而下淡去的顏料 */
export function wash(id: string, stops: [offset: number, color: string, opacity: number][]): SVGElement {
  return svg('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 },
    ...stops.map(([offset, color, opacity]) => svg('stop', { offset, style: `stop-color:${tone(color)};stop-opacity:${opacity}` })));
}

/** 一叢樹：深色打底，亮葉疊在受光的上方 */
export function grove(rng: Rng, points: Point[], size: number): SVGElement[] {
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
export function peak(rng: Rng, x: number, top: number, half: number, wear: string, strokes: number): SVGElement[] {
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
export function islet(rng: Rng, x: number, y: number, half: number, cover: Cover = grove): SVGElement[] {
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
    ...cover(rng, turf, half * 0.13),
    // 垂下的藤蔓
    ink([-0.7, -0.52, 0.45, 0.74].map((t) => `M${n(x + t * half)} ${n(y + 4)}q${n(rng.range(-5, 5))} ${n(half * 0.2)} ${n(rng.range(-3, 3))} ${n(half * rng.range(0.25, 0.5))}`).join(''), 2, 0.85, 'leaf-dark'),
  ];
}

/** 浮在空中的碎石 */
export function shards(rng: Rng, spots: [x: number, y: number, size: number][]): SVGElement[] {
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

export const mist = (id: string, x: number, y: number, rx: number, ry: number, drift = '') =>
  svg('ellipse', { cx: x, cy: y, rx, ry, fill: `url(#${id})`, ...(drift && { class: drift }) });

/** 遠處的飛鳥 */
export const birds = (x: number, y: number) => ink([[0, 0, 11], [30, -14, 9], [52, 6, 8], [84, -8, 7]]
  .map(([dx, dy, s]) => `M${x + dx! - s!} ${y + dy! - s! * 0.4}Q${x + dx! - s! * 0.4} ${y + dy! - s! * 0.5} ${x + dx!} ${y + dy!}Q${x + dx! + s! * 0.4} ${y + dy! - s! * 0.5} ${x + dx! + s!} ${y + dy! - s! * 0.4}`).join(''), 1.8, 0.6);

const haze = (id: string, color: string, opacity: number) => svg('radialGradient', { id },
  ...([[0, opacity], [0.55, opacity * 0.6], [1, 0]] as const).map(([offset, alpha]) => svg('stop', { offset, style: `stop-color:${tone(color)};stop-opacity:${alpha}` })));

/** 各宗共用的天色、山色與霧 */
export const paints = () => svg('defs', {},
  wash('peak-sky', [[0, 'sky-top', 1], [0.55, 'sky', 1], [1, 'sky-low', 1]]),
  wash('peak-far', [[0, 'far', 1], [0.45, 'far', 0.55], [0.8, 'far', 0]]),
  wash('peak-mid', [[0, 'mid', 1], [0.5, 'mid', 0.7], [0.9, 'mid', 0]]),
  wash('peak-close', [[0, 'close', 1], [0.55, 'close', 0.8], [1, 'close', 0.1]]),
  wash('peak-stone', [[0, 'rock', 1], [0.5, 'rock', 0.85], [1, 'rock', 0]]),
  wash('peak-stone-shade', [[0, 'rock-dark', 0.8], [0.5, 'rock-dark', 0.5], [1, 'rock-dark', 0]]),
  wash('peak-water', [[0, 'water', 0.55], [0.3, 'water', 0.95], [1, 'water', 1]]),
  wash('peak-floor', [[0, 'mist', 0], [1, 'mist', 0.9]]),
  haze('peak-dawn', 'dawn', 0.95), haze('peak-mist', 'mist', 0.9), haze('peak-aura', 'glow', 0.5));

/** 一塊實體：平塗底色，左面受光、右面背光，明暗都裁在輪廓裡，最後勾邊 */
export function solid(id: string, d: string, color: string, { light = '', shade = '', inner = [], width = 2.2 }: { light?: string; shade?: string; inner?: SVGElement[]; width?: number } = {}): SVGElement {
  return svg('g', {},
    svg('clipPath', { id }, svg('path', { d })),
    fill(d, color),
    svg('g', { 'clip-path': `url(#${id})` },
      ...(light ? [fill(light, 'lit', 0.32)] : []), ...(shade ? [fill(shade, 'line', 0.32)] : []), ...inner),
    ink(d, width, 0.8));
}

/** 尖峭的岩峰，用在荒寒之地 */
export function crag(rng: Rng, x: number, top: number, half: number, wear: string): SVGElement[] {
  const foot = HEIGHT + 20;
  const lean = rng.range(-0.2, 0.2) * half;
  const side = (sign: number): Point[] => Array.from({ length: 7 }, (_, i) => {
    const t = (i + 1) / 7;
    return [x + lean * (1 - t) + sign * half * (t ** 0.8 * 1.1 + (i % 2 ? 0.1 : -0.06) + rng.range(-0.05, 0.05)), top + (foot - top) * t ** 1.3];
  });
  const [left, right] = [side(-1), side(1)];
  const tip: Point = [x + lean, top];
  return [
    svg('path', { d: shape([...left].reverse().concat([tip], right)), fill: `url(#${wear})` }),
    svg('path', { d: shape([tip, ...right.slice(0, 4), [x + lean * 0.3, top + (foot - top) * 0.42]]), fill: tone('line'), opacity: 0.1 }),
    ink(`M${n(tip[0])} ${n(top + 6)}L${n(x + lean * 0.4 - half * 0.1)} ${n(top + half * 0.9)}L${n(x + half * 0.12)} ${n(top + half * 1.8)}`, 1.4, 0.25),
  ];
}

/** 平頂的石柱，建築立在上面，柱腳沒入霧裡 */
export function pillar(rng: Rng, x: number, y: number, half: number, cover: Cover): SVGElement[] {
  const foot = Math.min(HEIGHT + 10, y + 330);
  // 高處的石柱收得細，才不會擋住主景
  const waist = y < 260 ? 0.5 : 0.3;
  const side = (sign: number): Point[] => Array.from({ length: 7 }, (_, i) => {
    const t = i / 6;
    return [x + sign * half * (1 - waist * Math.sin(t * 2.4) + rng.range(-0.05, 0.05)), y + (foot - y) * t];
  });
  const [left, right] = [side(-1), side(1)];
  const seams = Array.from({ length: 7 }, () => {
    const at = rng.range(-0.6, 0.6) * half;
    return `M${n(x + at)} ${n(y + rng.range(8, 60))}l${n(rng.range(-6, 6))} ${n(rng.range(30, 80))}l${n(rng.range(-5, 5))} ${n(rng.range(20, 60))}`;
  }).join('');
  const top: Point[] = [[x - half, y], [x - half * 0.4, y - 8], [x + half * 0.5, y - 6], [x + half, y]];
  return [
    svg('path', { d: shape([...top, ...right, ...left.reverse()]), fill: 'url(#peak-stone)' }),
    svg('path', { d: shape([[x + half * 0.2, y], ...right, [x + half * 0.3, foot]]), fill: 'url(#peak-stone-shade)' }),
    ink(seams, 1.5, 0.3),
    ...cover(rng, Array.from({ length: 13 }, (_, i): Point => [x - half * 0.94 + (i / 12) * half * 1.88, y + 3]), half * 0.13),
  ];
}

/** 山頂與崖邊長的東西 */
export type Cover = (rng: Rng, points: Point[], size: number) => SVGElement[];

/** 針葉林：一層層的三角樹冠 */
export const pines: Cover = (rng, points, size) => {
  const trees = points.map(([x, y]) => ({ x: x + rng.range(-4, 4), y: y + 6, s: size * rng.range(0.8, 1.5) }));
  const tiers = (dx: number, wide: number) => trees.map(({ x, y, s }) => [0, 0.8, 1.6].map((k) =>
    `M${n(x - s * (0.95 - k * 0.32) * wide + dx * s)} ${n(y - k * s)}L${n(x)} ${n(y - (k + 1.35) * s)}L${n(x + (dx ? 0 : s * (0.95 - k * 0.32)))} ${n(y - k * s)}Z`).join('')).join('');
  return [fill(tiers(0, 1), 'leaf-dark'), fill(tiers(0.02, 0.9), 'leaf'), fill(tiers(0.05, 0.6), 'leaf-light', 0.6)];
};

/** 寸草不生：參差的尖石 */
export const thorns: Cover = (rng, points, size) => {
  const rocks = points.filter(() => rng.chance(0.62)).map(([x, y]) => {
    const big = rng.next() ** 2;
    return { x: x + rng.range(-6, 6), y: y + size * 0.8, w: size * (0.7 + big * 0.7), h: size * (0.8 + big * 2), lean: rng.range(-0.7, 0.7) * size };
  });
  return [
    fill(rocks.map(({ x, y, w, h, lean }) => shape([[x - w, y], [x + lean, y - h], [x + w, y]])).join(''), 'rock'),
    fill(rocks.map(({ x, y, w, h, lean }) => shape([[x + w * 0.1, y], [x + lean, y - h], [x + w, y]])).join(''), 'rock-dark'),
    fill(rocks.map(({ x, y, w, h, lean }) => shape([[x - w, y], [x + lean, y - h], [x - w * 0.5, y]])).join(''), 'rock-light', 0.7),
  ];
};

/** 托著主景的山頭 */
export function mount(rng: Rng, x: number, top: number, half: number, cover: Cover): SVGElement[] {
  const crest: Point[] = Array.from({ length: 21 }, (_, i) => {
    const t = (i - 10) / 10;
    return [x + t * half + rng.range(-7, 7), top + Math.abs(t) ** 1.7 * (HEIGHT + 20 - top) + (i % 2 ? -9 : 7) + rng.range(-7, 7)];
  });
  const cracks = Array.from({ length: 12 }, () => {
    const t = rng.range(-0.7, 0.7);
    return `M${n(x + t * half)} ${n(top + Math.abs(t) ** 1.7 * 190 + 26)}l${n(t * 16 + rng.range(-8, 8))} ${n(rng.range(24, 44))}l${n(rng.range(-14, 14))} ${n(rng.range(20, 50))}`;
  }).join('');
  return [
    solid('peak-mount', shape(crest), 'rock', {
      light: shape([[x - half, HEIGHT], [x - half * 0.36, top - 20], [x - half * 0.16, top + 40], [x - half * 0.3, top + 90], [x - half * 0.42, HEIGHT]]),
      shade: shape([[x + half * 0.12, top - 20], [x + half * 0.2, top + 60], [x + half * 0.08, top + 110], [x + half * 0.16, HEIGHT], [x + half, HEIGHT], [x + half, top - 20]]),
      inner: [ink(cracks, 1.8, 0.5)],
    }),
    ...cover(rng, crest.slice(1, -1).flatMap(([px, py], i): Point[] => Math.abs(px - x) < half * 0.22 ? [] : [[px, py + 8], [(px + crest[i + 2]![0]) / 2, (py + crest[i + 2]![1]) / 2 + 8]]), 15),
  ];
}

/** 兩側的近景山崖，框住畫面 */
export function cliffs(rng: Rng, cover: Cover): SVGElement[] {
  const left: Point[] = [[-20, 470], [40, 486], [96, 520], [150, 530], [214, 566], [290, 582], [352, 622], [420, 640], [470, 690], [500, 740], [-20, 740]];
  const right: Point[] = [[1620, 474], [1560, 500], [1508, 508], [1450, 556], [1384, 566], [1320, 606], [1250, 622], [1190, 664], [1130, 684], [1096, 740], [1620, 740]];
  const along = (edge: Point[], lift: number) => edge.slice(0, -2).flatMap(([x, y], i): Point[] => {
    const next = edge[i + 1]!;
    return Array.from({ length: 5 }, (_, k) => [x + ((next[0] - x) * k) / 5, y + ((next[1] - y) * k) / 5 + lift + rng.range(-7, 7)]);
  });
  const face = (edge: Point[]) => edge.slice(1, -2).map(([x, y]) => `M${n(x)} ${n(y + 34)}l${n(rng.range(-12, 12))} ${n(rng.range(40, 90))}l${n(rng.range(-14, 14))} ${n(rng.range(30, 70))}`).join('');
  return [left, right].flatMap((edge) => [
    ...cover(rng, along(edge, 4), 24),
    fill(shape(edge.map(([x, y], i) => i < edge.length - 2 ? [x, y + 6] : [x, y])), 'near'),
    ink(face(edge), 1.8, 0.4),
    ...cover(rng, along(edge, 26), 21),
  ]);
}

/** 橫過畫面的水面與波紋 */
export function water(rng: Rng, top: number): SVGElement[] {
  const waves = Array.from({ length: 46 }, () => {
    const y = top + 8 + rng.next() ** 1.4 * (HEIGHT - top - 10);
    const w = 16 + (y - top) * rng.range(0.25, 0.6);
    return `M${n(rng.range(0, WIDTH))} ${n(y)}q${n(w / 2)} ${n(-w * 0.12)} ${n(w)} 0t${n(w)} 0`;
  }).join('');
  return [
    svg('rect', { y: top, width: WIDTH, height: HEIGHT - top, fill: 'url(#peak-water)' }),
    svg('g', { class: 'peak-drift' }, ink(waves, 2, 0.6, 'water-light')),
  ];
}
