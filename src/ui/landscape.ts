import { Rng } from '../core/rng';
import { svg } from './dom';

const WIDTH = 1600;
const HEIGHT = 520;

interface Ridge {
  base: number;
  height: number;
  peaks: number;
  seed: number;
  tone: number;
}

const RIDGES: Ridge[] = [
  { base: 330, height: 215, peaks: 5, seed: 11, tone: 0 },
  { base: 390, height: 190, peaks: 6, seed: 29, tone: 1 },
  { base: 450, height: 150, peaks: 7, seed: 47, tone: 2 },
];

interface Point { x: number; y: number }

/** 以數座高斯形山峰疊出稜線，再加上細碎起伏 */
function ridgeLine({ base, height, peaks, seed }: Ridge): Point[] {
  const rng = new Rng(seed);
  const hills = Array.from({ length: peaks }, (_, i) => ({
    center: ((i + rng.range(0.15, 0.85)) / peaks) * WIDTH,
    width: rng.range(55, 125),
    height: height * rng.range(0.4, 1),
  }));
  const points: Point[] = [];
  for (let x = -20; x <= WIDTH + 20; x += 10) {
    const rise = Math.max(...hills.map((p) => p.height * Math.exp(-(((x - p.center) / p.width) ** 2))));
    points.push({ x, y: base - rise - rng.range(0, 5 + rise * 0.05) });
  }
  return points;
}

const toPath = (points: Point[]) =>
  points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(0)} ${p.y.toFixed(1)}`).join('');

/** 皴法：沿著山坡往下拖的短筆觸 */
function texture(points: Point[], seed: number, base: number): string {
  const rng = new Rng(seed * 13);
  let path = '';
  points.forEach((point, i) => {
    const next = points[i + 1];
    if (!next) return;
    const lean = next.y > point.y ? 1 : -1;
    const depth = base - point.y;
    for (let k = 0; k < depth / 32; k++) {
      const y = point.y + rng.range(4, depth * 0.75);
      const length = rng.range(8, 24);
      path += `M${point.x} ${y.toFixed(0)}q${(lean * length * 0.25).toFixed(1)} ${(length * 0.6).toFixed(1)} ${(lean * length * 0.6).toFixed(1)} ${length.toFixed(1)}`;
    }
  });
  return path;
}

function mountains(): SVGGElement {
  const group = svg('g');
  for (const ridge of RIDGES) {
    const points = ridgeLine(ridge);
    const line = toPath(points);
    group.append(
      svg('path', {
        d: `${line}L${WIDTH + 20} ${HEIGHT}L-20 ${HEIGHT}Z`,
        fill: `url(#pigment${ridge.tone})`,
      }),
      svg('path', { d: texture(points, ridge.seed, ridge.base), class: 'ls-texture' }),
      svg('path', { d: line, class: 'ls-ridge' }),
    );
  }
  return group;
}

export function gradient(id: string, stops: [number, string][]): SVGLinearGradientElement {
  return svg(
    'linearGradient',
    { id, x1: 0, y1: 0, x2: 0, y2: 1 },
    ...stops.map(([offset, color]) => svg('stop', { offset, 'stop-color': color })),
  );
}

const pigments = () => [
  gradient('pigment0', [[0, '#4f7f93'], [0.45, '#8fae9f'], [1, '#d8c79c']]),
  gradient('pigment1', [[0, '#2c6486'], [0.4, '#4c8a72'], [1, '#c9b683']]),
  gradient('pigment2', [[0, '#1f5474'], [0.35, '#38775b'], [1, '#a9955c']]),
];

/** 戰鬥舞台的遠景：已設色的山水與落日 */
export function createBackdrop(): SVGSVGElement {
  return svg(
    'svg',
    { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'xMidYMax slice', class: 'backdrop', 'aria-hidden': 'true' },
    svg('defs', {}, ...pigments()),
    svg('circle', { cx: 800, cy: 150, r: 62, class: 'ls-sun' }),
    mountains(),
  );
}
