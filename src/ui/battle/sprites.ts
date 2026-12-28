import { Rng } from '../../core/rng';
import { h } from '../dom';

export function surface(width: number, height: number): CanvasRenderingContext2D {
  const ctx = h('canvas', { width: Math.ceil(width), height: Math.ceil(height) }).getContext('2d');
  if (!ctx) throw new Error('瀏覽器不支援 Canvas');
  return ctx;
}

export function alpha(hex: string, opacity: number): string {
  const value = parseInt(hex.slice(1), 16);
  return `rgb(${value >> 16} ${(value >> 8) & 255} ${value & 255} / ${opacity})`;
}

/** 半徑約為 1 的水墨飛沫，邊緣有幾道甩出的墨尾 */
export const BLOTS: Path2D[] = [3, 17, 42, 88].map((seed) => {
  const rng = new Rng(seed);
  const path = new Path2D();
  const count = 11;
  const radii = Array.from({ length: count }, () => (rng.chance(0.3) ? rng.range(1, 1.7) : rng.range(0.6, 0.85)));
  const at = (i: number, radius: number): [number, number] => {
    const angle = (i / count) * Math.PI * 2;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  };
  path.moveTo(...at(0, radii[0]!));
  for (let i = 0; i < count; i++) {
    path.quadraticCurveTo(...at(i + 0.5, 0.55), ...at(i + 1, radii[(i + 1) % count]!));
  }
  path.closePath();
  path.arc(1.5, 0.5, 0.18, 0, Math.PI * 2);
  return path;
});

const WASH_SIZE = 256;
const washes = new Map<string, HTMLCanvasElement>();
/** 一團暈開的淡墨，直徑約佔滿圖面。多層不規則的薄墨疊成，邊緣有水痕；每種顏色只畫一次，之後只需貼圖 */
export function washOf(color: string, variant: number): HTMLCanvasElement {
  const key = `${color}${variant}`;
  const ready = washes.get(key);
  if (ready) return ready;
  const rng = new Rng(311 + variant * 37);
  const ctx = surface(WASH_SIZE, WASH_SIZE);
  ctx.translate(WASH_SIZE / 2, WASH_SIZE / 2);
  ctx.fillStyle = alpha(color, 0.055);
  // 逐次在邊的中點外推，輪廓愈分愈碎
  const fray = (points: [number, number][], rough: number): [number, number][] => points.flatMap((p, i) => {
    const q = points[(i + 1) % points.length]!;
    const reach = Math.hypot(q[0] - p[0], q[1] - p[1]) * rough;
    return [p, [(p[0] + q[0]) / 2 + rng.range(-reach, reach), (p[1] + q[1]) / 2 + rng.range(-reach, reach)]];
  });
  const base = fray(fray(Array.from({ length: 9 }, (_, i): [number, number] => {
    const angle = (i / 9) * Math.PI * 2;
    const radius = WASH_SIZE * rng.range(0.24, 0.36);
    return [Math.cos(angle) * radius, Math.sin(angle) * radius * 0.8];
  }), 0.3), 0.3);
  for (let i = 0; i < 22; i++) {
    const shape = fray(fray(fray(base, 0.45), 0.35), 0.25);
    const scale = rng.range(0.72, 1.08);
    ctx.beginPath();
    for (const [x, y] of shape) ctx.lineTo(x * scale, y * scale);
    ctx.fill();
  }
  washes.set(key, ctx.canvas);
  return ctx.canvas;
}

/** 半徑約為 1 的碎石 */
export const ROCKS: Path2D[] = [5, 23, 61].map((seed) => {
  const rng = new Rng(seed);
  const path = new Path2D();
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const radius = rng.range(0.65, 1.1);
    path.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  path.closePath();
  return path;
});

/** 半徑 100 的八卦環：一圈細線，內側排列八卦；使用時壓扁成地上的透視 */
export const SIGIL: Path2D = (() => {
  const path = new Path2D();
  path.moveTo(100, 0);
  path.arc(0, 0, 100, 0, Math.PI * 2);
  // 乾兌離震坤艮坎巽，由外而內三爻
  [0b111, 0b110, 0b101, 0b100, 0b000, 0b001, 0b010, 0b011].forEach((lines, i) => {
    const angle = (i / 8) * Math.PI * 2;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    for (let row = 0; row < 3; row++) {
      const radius = 90 - row * 7;
      const segments = (lines >> row) & 1 ? [[-13, 13]] : [[-13, -3], [3, 13]];
      for (const [from, to] of segments as [number, number][]) {
        path.moveTo(cos * radius - sin * from, sin * radius + cos * from);
        path.lineTo(cos * radius - sin * to, sin * radius + cos * to);
      }
    }
  });
  return path;
})();
