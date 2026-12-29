import type { Point } from './camera';
import { alpha } from './sprites';

type Context = CanvasRenderingContext2D;

export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const between = (a: Point, b: Point, t: number): Point => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });
export const shift = (p: Point, x: number, y: number): Point => ({ x: p.x + x, y: p.y + y });
export const clamp = (value: number, low = 0, high = 1): number => Math.min(high, Math.max(low, value));

/** 每段曲線的取樣數 */
const STEPS = 7;

/** 沿著平滑中線、兩側寬度漸變的長條；widths 是各點的半寬。肢體、髮絲與墨線都由它構成。 */
export function tube(points: Point[], widths: number[]): Path2D {
  const spine: { x: number; y: number; half: number }[] = [];
  const last = points.length - 1;
  for (let i = 0; i < last; i++) {
    const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)]!, points[i]!, points[i + 1]!, points[Math.min(last, i + 2)]!];
    const curve = (a: number, b: number, c: number, d: number, t: number) =>
      0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
    for (let k = 0; k < STEPS; k++) {
      const t = k / STEPS;
      spine.push({ x: curve(p0.x, p1.x, p2.x, p3.x, t), y: curve(p0.y, p1.y, p2.y, p3.y, t), half: mix(widths[i]!, widths[i + 1]!, t * t * (3 - 2 * t)) });
    }
  }
  spine.push({ ...points[last]!, half: widths[last]! });

  const near: Point[] = [];
  const far: Point[] = [];
  spine.forEach((p, i) => {
    const [before, after] = [spine[Math.max(0, i - 1)]!, spine[Math.min(spine.length - 1, i + 1)]!];
    const length = Math.hypot(after.x - before.x, after.y - before.y) || 1;
    const [dx, dy] = [(after.x - before.x) / length, (after.y - before.y) / length];
    // 兩端收圓
    if (i === 0) near.push({ x: p.x - dx * p.half * 0.8, y: p.y - dy * p.half * 0.8 });
    near.push({ x: p.x - dy * p.half, y: p.y + dx * p.half });
    far.push({ x: p.x + dy * p.half, y: p.y - dx * p.half });
    if (i === spine.length - 1) near.push({ x: p.x + dx * p.half * 0.8, y: p.y + dy * p.half * 0.8 });
  });
  const path = new Path2D();
  // 以各邊中點為端點的二次曲線，輪廓不露出折角
  const outline = [...near, ...far.reverse()];
  outline.forEach((p, i) => {
    const next = outline[(i + 1) % outline.length]!;
    const middle = between(p, next, 0.5);
    if (i === 0) {
      const start = between(outline.at(-1)!, p, 0.5);
      path.moveTo(start.x, start.y);
    }
    path.quadraticCurveTo(p.x, p.y, middle.x, middle.y);
  });
  path.closePath();
  return path;
}

export function join(paths: Path2D[]): Path2D {
  const whole = new Path2D();
  paths.forEach((path) => whole.addPath(path));
  return whole;
}

/** 工筆白描的筆：細墨線勾勒，內部以淡彩與墨暈分層。線寬以畫面像素計，不隨人物大小改變。 */
export class Ink {
  constructor(readonly ctx: Context, readonly line: string, readonly wet: string, private readonly scale: number) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  /** 數個部位合成一個剪影：先勾邊再填色，相接處不留接縫 */
  shape(parts: Path2D | Path2D[], fill: string, width = 1.6): Path2D {
    const { ctx } = this;
    const whole = parts instanceof Path2D ? parts : join(parts);
    ctx.strokeStyle = this.line;
    ctx.lineWidth = (width * 2) / this.scale;
    ctx.stroke(whole);
    ctx.fillStyle = fill;
    ctx.fill(whole);
    return whole;
  }

  /** 兩端收鋒、中段略粗的一筆 */
  stroke(points: Point[], width = 1, opacity = 1, color = this.line): void {
    const { ctx } = this;
    const last = points.length - 1;
    const half = width / this.scale / 2;
    const base = ctx.globalAlpha;
    ctx.globalAlpha = base * opacity;
    ctx.fillStyle = color;
    ctx.fill(tube(points, points.map((_, i) => half * (i === 0 ? 0.7 : i === last ? 0.15 : 1.2))));
    ctx.globalAlpha = base;
  }

  /** 沿著現成的路徑描一道等寬細線 */
  trace(path: Path2D, width: number, opacity: number, color = this.line): void {
    const { ctx } = this;
    const base = ctx.globalAlpha;
    ctx.globalAlpha = base * opacity;
    ctx.strokeStyle = color;
    ctx.lineWidth = width / this.scale;
    ctx.stroke(path);
    ctx.globalAlpha = base;
  }

  /** 墨暈：只染在 path 之內，由 from 的濃到 to 的淡 */
  wash(path: Path2D, from: Point, to: Point, strength: number, color = this.wet): void {
    const { ctx } = this;
    const tone = ctx.createLinearGradient(from.x, from.y, to.x, to.y);
    tone.addColorStop(0, alpha(color, strength));
    tone.addColorStop(1, alpha(color, 0));
    ctx.fillStyle = tone;
    ctx.fill(path);
  }

  /** 沿著一段輪廓往外撇的短毫 */
  fur(from: Point, to: Point, bulge: number, count: number, lean: Point, width = 1.1): void {
    const normal = { x: to.y - from.y, y: from.x - to.x };
    const length = Math.hypot(normal.x, normal.y) || 1;
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const lift = Math.sin(t * Math.PI) * bulge;
      const root = shift(between(from, to, t), (normal.x / length) * lift, (normal.y / length) * lift);
      // 長短參差，但每一格都相同
      const reach = 0.7 + Math.abs(Math.sin(i * 12.9)) * 0.6;
      this.stroke([root, shift(root, lean.x * reach * 0.5, lean.y * reach * 0.35), shift(root, lean.x * reach, lean.y * reach)], width, 0.75);
    }
  }
}
