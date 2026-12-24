import { Rng } from '../core/rng';
import { svg } from './dom';
import { birds, cliffs, crag, fill, grove, HEIGHT, islet, mist, mount, paints, peak, pillar, pines, shards, thorns, water, WIDTH, type Cover } from './ink-land';
import { LANDMARKS } from './landmarks';
import { swordPeak } from './sword-peak';

interface Land {
  /** 主景的位置；top 是山頭高度，0 表示沒有山頭（立在水面） */
  x: number;
  top: number;
  /** 遠處石峰的樣子 */
  far: typeof peak | typeof crag;
  cover: Cover;
  /** 半空中的建築立在浮岩還是石柱上 */
  perch: 'islet' | 'pillar';
  /** 水面的高度 */
  water?: number;
  /** 飄在空中的東西 */
  drift: 'shards' | 'petals' | 'snow' | 'embers' | 'none';
  birds?: boolean;
}

/** 各宗的地勢。主景在 landmarks.ts，顏色在 style.css */
const LANDS: Record<string, Land> = {
  gengjin: { x: 800, top: 566, far: crag, cover: grove, perch: 'pillar', drift: 'shards', birds: true },
  changqing: { x: 800, top: 574, far: peak, cover: grove, perch: 'pillar', drift: 'none', birds: true },
  canglan: { x: 800, top: 0, far: peak, cover: grove, perch: 'pillar', water: 610, drift: 'none', birds: true },
  lieyang: { x: 800, top: 0, far: crag, cover: thorns, perch: 'pillar', drift: 'embers' },
  zhenyue: { x: 780, top: 580, far: peak, cover: pines, perch: 'pillar', drift: 'none', birds: true },
  wuxiang: { x: 800, top: 590, far: crag, cover: thorns, perch: 'islet', drift: 'none' },
  jiuxiao: { x: 780, top: 570, far: crag, cover: pines, perch: 'islet', drift: 'none' },
  lingshuang: { x: 800, top: 570, far: crag, cover: pines, perch: 'islet', drift: 'snow' },
  jingang: { x: 800, top: 590, far: peak, cover: grove, perch: 'pillar', drift: 'none', birds: true },
  danding: { x: 790, top: 580, far: peak, cover: grove, perch: 'pillar', drift: 'none', birds: true },
  taiqing: { x: 800, top: 580, far: peak, cover: pines, perch: 'islet', drift: 'none', birds: true },
  qiangu: { x: 800, top: 590, far: peak, cover: grove, perch: 'pillar', water: 640, drift: 'none' },
  canjian: { x: 790, top: 570, far: crag, cover: thorns, perch: 'pillar', drift: 'shards' },
  wanhun: { x: 800, top: 580, far: crag, cover: thorns, perch: 'islet', drift: 'none' },
  xuesha: { x: 800, top: 0, far: crag, cover: thorns, perch: 'pillar', water: 610, drift: 'none' },
  hehuan: { x: 800, top: 584, far: peak, cover: grove, perch: 'islet', water: 650, drift: 'petals', birds: true },
  shiyin: { x: 772, top: 596, far: crag, cover: thorns, perch: 'pillar', drift: 'none' },
};

/** 空中零星的飄落物 */
export function drifting(rng: Rng, kind: Land['drift'], x: number): SVGElement[] {
  if (kind === 'none') return [];
  if (kind === 'shards') {
    return shards(rng, Array.from({ length: 16 }, (_, i): [number, number, number] => [x + (i % 2 ? 1 : -1) * rng.range(150, 250), 150 + i * 21, rng.range(6, 20)]));
  }
  const spots = Array.from({ length: 70 }, () => ({ px: rng.range(0, WIDTH).toFixed(0), py: rng.range(20, HEIGHT - 60).toFixed(0), s: rng.range(1.6, 4) }));
  if (kind === 'snow') return [svg('g', { class: 'peak-drift' }, ...spots.map(({ px, py, s }) => svg('circle', { cx: px, cy: py, r: s.toFixed(1), fill: 'var(--t-lit)', opacity: 0.7 })))];
  const d = spots.map(({ px, py, s }) => `M${px} ${py}q${(s * 1.6).toFixed(1)} ${(-s * 1.6).toFixed(1)} ${(s * 3).toFixed(1)} 0q${(-s * 1.2).toFixed(1)} ${(s * 1.4).toFixed(1)} ${(-s * 3).toFixed(1)} 0Z`).join('');
  return [svg('g', { class: 'peak-drift' }, fill(d, kind === 'petals' ? 'leaf-light' : 'glow', 0.8))];
}

/** 宗門內部的景色；aloft 是半空中的建築，底下要有立足之處 */
export function sectScenery(sect: string, aloft: { x: number; y: number }[]): SVGElement[] {
  if (sect === 'taibai') return swordPeak(aloft);
  const land = LANDS[sect]!;
  const { x, top, far, cover, perch } = land;
  const rng = new Rng([...sect].reduce((sum, c) => sum * 31 + c.charCodeAt(0), 7));
  const range = (spots: readonly (readonly [number, number, number])[], wear: string, strokes: number) => spots.flatMap(([px, py, half]) =>
    far(rng, px + rng.range(-36, 36), py + rng.range(-34, 34), half * rng.range(0.85, 1.15), wear, strokes));
  return [
    paints(),
    svg('rect', { width: WIDTH, height: HEIGHT, fill: 'url(#peak-sky)' }),
    mist('peak-dawn', x + 120, 250, 620, 380),
    ...range([[90, 250, 110], [250, 330, 90], [455, 215, 88], [585, 300, 74], [1035, 285, 80], [1165, 200, 104], [1330, 290, 100], [1510, 215, 120]], 'peak-far', 7),
    ...(land.birds ? [birds(560, 172), birds(1090, 118)] : []),
    mist('peak-mist', 420, 470, 560, 90), mist('peak-mist', 1240, 440, 560, 84),
    ...range([[10, 330, 120], [345, 380, 108], [505, 425, 76], [1100, 390, 92], [1262, 350, 124], [1590, 340, 130]], 'peak-mid', 12),
    mist('peak-mist', 300, 580, 620, 96, 'peak-drift'), mist('peak-mist', 1330, 560, 620, 96, 'peak-drift late'),
    ...range([[x - 196, 540, 96], [x + 212, 530, 104]], 'peak-close', 12),
    mist('peak-aura', x + 20, 230, 340, 240),
    ...(land.water ? water(rng, land.water) : []),
    svg('g', { transform: `translate(${x} ${top || 560})` }, ...LANDMARKS[sect]!(rng)),
    ...(top ? mount(rng, x, top, 330, cover) : []),
    ...drifting(rng, land.drift, x),
    mist('peak-mist', x - 160, 704, 460, 56, 'peak-drift late'), mist('peak-mist', x + 200, 708, 420, 52, 'peak-drift'),
    ...aloft.filter(() => perch === 'pillar').flatMap((spot) => pillar(rng, spot.x, spot.y + 34, 84, cover)),
    ...cliffs(rng, cover),
    ...aloft.filter(() => perch === 'islet').flatMap((spot) => islet(rng, spot.x, spot.y + 34, 92, cover)),
    svg('rect', { y: HEIGHT - 110, width: WIDTH, height: 110, fill: 'url(#peak-floor)' }),
  ];
}
