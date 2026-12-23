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

function cached<A extends (string | number)[]>(make: (...key: A) => HTMLCanvasElement): (...key: A) => HTMLCanvasElement {
  const store = new Map<string, HTMLCanvasElement>();
  return (...key) => {
    const id = key.join('|');
    const sprite = store.get(id) ?? make(...key);
    store.set(id, sprite);
    return sprite;
  };
}

/** 柔和的光暈。漸層只在第一次用到某個顏色時計算，之後都是貼圖，粒子再多也不拖慢畫面。 */
export const glowSprite = cached((color: string) => {
  const ctx = surface(128, 128);
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [stop, opacity] of [[0, 1], [0.18, 0.78], [0.42, 0.32], [0.7, 0.09], [1, 0]] as const) {
    gradient.addColorStop(stop, alpha(color, opacity));
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  return ctx.canvas;
});

/** 毛筆橫掃的一筆：中段飽滿，兩端散開成飛白 */
export const brushSprite = cached((width: number, height: number, color: string, seed: number) => {
  const ctx = surface(width * 2, height * 2);
  const rng = new Rng(seed);
  ctx.scale(2, 2);
  const body = ctx.createLinearGradient(0, 0, width, 0);
  for (const [stop, opacity] of [[0, 0], [0.14, 0.72], [0.72, 0.72], [1, 0]] as const) body.addColorStop(stop, alpha(color, opacity));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(width / 2, height / 2, width / 2, height * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineCap = 'round';
  const bristles = Math.round(height * 0.7);
  for (let i = 0; i < bristles; i++) {
    const across = (i + 0.5) / bristles;
    const edge = Math.abs(across - 0.5) * 2;
    const y = height * (0.1 + across * 0.8);
    const from = width * (0.03 + edge * edge * 0.1 + rng.range(0, 0.07));
    const to = width * (0.97 - edge * edge * 0.18 - rng.range(0, 0.2));
    const fade = ctx.createLinearGradient(from, 0, to, 0);
    const opacity = rng.range(0.35, 0.95);
    fade.addColorStop(0, alpha(color, opacity * 0.5));
    fade.addColorStop(0.12, alpha(color, opacity));
    fade.addColorStop(rng.range(0.55, 0.85), alpha(color, opacity * 0.85));
    fade.addColorStop(1, alpha(color, 0));
    ctx.strokeStyle = fade;
    ctx.lineWidth = rng.range(0.8, 2.6);
    ctx.beginPath();
    ctx.moveTo(from, y);
    ctx.quadraticCurveTo(width / 2, y + rng.range(-3, 1), to, y + rng.range(-2, 2));
    ctx.stroke();
  }
  return ctx.canvas;
});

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

/** 半徑 100 的八卦陣，使用時壓扁成地上的透視 */
export const SIGIL: Path2D = (() => {
  const path = new Path2D();
  for (const radius of [100, 94, 66, 26]) {
    path.moveTo(radius, 0);
    path.arc(0, 0, radius, 0, Math.PI * 2);
  }
  // 乾兌離震坤艮坎巽，由外而內三爻
  [0b111, 0b110, 0b101, 0b100, 0b000, 0b001, 0b010, 0b011].forEach((lines, i) => {
    const angle = (i / 8) * Math.PI * 2;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    for (let row = 0; row < 3; row++) {
      const radius = 88 - row * 7;
      const segments = (lines >> row) & 1 ? [[-15, 15]] : [[-15, -3], [3, 15]];
      for (const [from, to] of segments as [number, number][]) {
        path.moveTo(cos * radius - sin * from, sin * radius + cos * from);
        path.lineTo(cos * radius - sin * to, sin * radius + cos * to);
      }
    }
    path.moveTo(cos * 66, sin * 66);
    const next = ((i + 3) / 8) * Math.PI * 2;
    path.lineTo(Math.cos(next) * 66, Math.sin(next) * 66);
  });
  // 中央太極
  path.moveTo(0, -26);
  path.arc(0, -13, 13, -Math.PI / 2, Math.PI / 2);
  path.arc(0, 13, 13, -Math.PI / 2, Math.PI / 2, true);
  return path;
})();
