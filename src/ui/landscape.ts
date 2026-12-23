import { Rng } from '../core/rng';

const WIDTH = 1600;
const HEIGHT = 520;

interface Ridge {
  base: number;
  height: number;
  peaks: number;
  seed: number;
}

const RIDGES: Ridge[] = [
  { base: 330, height: 215, peaks: 5, seed: 11 },
  { base: 390, height: 190, peaks: 6, seed: 29 },
  { base: 450, height: 150, peaks: 7, seed: 47 },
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

/** 戰鬥舞台的遠山：以 1600x520 的長卷作畫，一重山配一組由山頂到山腳的顏色 */
export function paintRidge(ctx: CanvasRenderingContext2D, index: number, colors: [string, string, string], ink: string): void {
  const ridge = RIDGES[index];
  if (!ridge) return;
  const points = ridgeLine(ridge);
  const line = toPath(points);
  const wash = ctx.createLinearGradient(0, ridge.base - ridge.height, 0, HEIGHT);
  colors.forEach((color, i) => wash.addColorStop([0, 0.42, 1][i]!, color));
  ctx.fillStyle = wash;
  ctx.fill(new Path2D(`${line}L${WIDTH + 20} ${HEIGHT}L-20 ${HEIGHT}Z`));
  ctx.strokeStyle = ink;
  ctx.globalAlpha = 0.16 + index * 0.05;
  ctx.lineWidth = 1;
  ctx.stroke(new Path2D(texture(points, ridge.seed, ridge.base)));
  ctx.globalAlpha = 0.3 + index * 0.2;
  ctx.lineWidth = 1.8;
  ctx.stroke(new Path2D(line));
  ctx.globalAlpha = 1;
}
