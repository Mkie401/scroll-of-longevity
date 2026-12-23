import { Rng } from '../../core/rng';
import { paintRidge } from '../landscape';
import type { Camera } from './camera';
import type { ScenePalette } from './palette';
import { alpha, glowSprite, surface } from './sprites';

export const STAGE = { width: 1080, height: 466, ground: 410 };
/** 石台後緣的高度 */
const EDGE = 372;
/** 各圖層四周多畫的範圍，鏡頭晃動時不會露出邊界 */
const MARGIN = 60;
const SCALE = 2;

type Context = CanvasRenderingContext2D;
interface Mote { x: number; y: number; size: number; drift: number; sway: number; color: string }

function layer(paint: (ctx: Context) => void): HTMLCanvasElement {
  const ctx = surface((STAGE.width + MARGIN * 2) * SCALE, (STAGE.height + MARGIN * 2) * SCALE);
  ctx.scale(SCALE, SCALE);
  ctx.translate(MARGIN, MARGIN);
  paint(ctx);
  return ctx.canvas;
}

function vertical(ctx: Context, top: number, bottom: number, stops: [number, string][]): CanvasGradient {
  const gradient = ctx.createLinearGradient(0, top, 0, bottom);
  for (const [stop, color] of stops) gradient.addColorStop(stop, color);
  return gradient;
}

/** 遠山依原長卷比例鋪滿石台以上的天空 */
function paintRidges(ctx: Context, palette: ScenePalette, indexes: number[]): void {
  for (const index of indexes) {
    ctx.save();
    ctx.translate(-83, -16);
    ctx.scale(0.779, 0.779);
    paintRidge(ctx, index, palette.ridges[index]!, palette.ridgeInk);
    ctx.restore();
    // 山腳的霧，把前後兩重山隔開
    const foot = 250 + index * 48;
    ctx.fillStyle = vertical(ctx, foot, foot + 100, [[0, alpha(palette.mist, 0)], [0.75, alpha(palette.mist, 0.5)], [1, alpha(palette.mist, 0.3)]]);
    ctx.fillRect(-MARGIN, foot, STAGE.width + MARGIN * 2, 100);
  }
}

function paintSky(ctx: Context, palette: ScenePalette): void {
  const { sky, orb } = palette;
  const rng = new Rng(19);
  ctx.fillStyle = vertical(ctx, -MARGIN, EDGE, sky);
  ctx.fillRect(-MARGIN, -MARGIN, STAGE.width + MARGIN * 2, STAGE.height + MARGIN * 2);
  if (palette.stars) {
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = alpha('#dff1ff', rng.range(0.15, 0.8));
      const size = rng.range(0.5, 1.5);
      ctx.fillRect(rng.range(-MARGIN, STAGE.width + MARGIN), rng.range(-MARGIN, 230), size, size);
    }
  }
  const halo = glowSprite(orb.halo);
  for (const [spread, opacity] of [[4.6, 0.55], [2.1, 0.6]] as const) {
    ctx.globalAlpha = opacity;
    ctx.drawImage(halo, orb.x - orb.radius * spread, orb.y - orb.radius * spread, orb.radius * spread * 2, orb.radius * spread * 2);
  }
  ctx.globalAlpha = 1;
  const face = ctx.createRadialGradient(orb.x - orb.radius * 0.3, orb.y - orb.radius * 0.3, orb.radius * 0.1, orb.x, orb.y, orb.radius);
  face.addColorStop(0, orb.fill);
  face.addColorStop(1, orb.shade);
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
  ctx.fill();
  // 橫過日月的薄雲
  for (let i = 0; i < 13; i++) {
    const width = rng.range(180, 460);
    const height = rng.range(12, 34);
    ctx.globalAlpha = rng.range(0.1, 0.32);
    ctx.drawImage(glowSprite(palette.mist), rng.range(-120, STAGE.width - 60), rng.range(60, 270), width, height);
  }
  ctx.globalAlpha = 1;
}

/** 比武石台：石板縫向遠處收斂，中央刻著八卦圓紋，後緣立著矮石柱 */
function paintFloor(ctx: Context, palette: ScenePalette): void {
  const { stone, seam, glint, luminous } = palette;
  const rng = new Rng(71);
  const left = -MARGIN;
  const width = STAGE.width + MARGIN * 2;
  const bottom = STAGE.height + MARGIN;
  const center = STAGE.width / 2;

  for (let x = center - 72 * 8 + 36; x < STAGE.width + MARGIN; x += 144) {
    ctx.fillStyle = vertical(ctx, EDGE - 36, EDGE, [[0, stone[0]], [1, stone[2]]]);
    ctx.fillRect(x - 6, EDGE - 30, 12, 32);
    ctx.fillRect(x - 9, EDGE - 35, 18, 6);
    ctx.fillStyle = alpha(seam, 0.5);
    ctx.fillRect(x + 2, EDGE - 29, 4, 30);
    ctx.strokeStyle = alpha(seam, 0.55);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 6, EDGE - 23);
    ctx.quadraticCurveTo(x + 72, EDGE - 5, x + 138, EDGE - 23);
    ctx.stroke();
    if (luminous) {
      ctx.globalAlpha = 0.5;
      ctx.drawImage(glowSprite(glint), x - 26, EDGE - 64, 52, 52);
      ctx.globalAlpha = 1;
    }
  }

  ctx.fillStyle = vertical(ctx, EDGE, STAGE.height, [[0, stone[0]], [0.4, stone[1]], [1, stone[2]]]);
  ctx.fillRect(left, EDGE, width, bottom - EDGE);

  const rows = [EDGE, EDGE + 10, EDGE + 25, EDGE + 47, EDGE + 80, bottom];
  const along = (slot: number, y: number) => center + slot * (62 + (y - EDGE) * 0.52);
  for (let row = 0; row < rows.length - 1; row++) {
    const [top, base] = [rows[row]!, rows[row + 1]!];
    const shift = row % 2 ? 0.5 : 0;
    for (let slot = -12; slot <= 12; slot++) {
      // 每塊石板深淺略有不同，再點上石紋
      const corners = [[along(slot + shift, top), top], [along(slot + 1 + shift, top), top], [along(slot + 1 + shift, base), base], [along(slot + shift, base), base]] as const;
      ctx.beginPath();
      corners.forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.closePath();
      ctx.fillStyle = rng.chance(0.5) ? alpha(seam, rng.range(0, 0.13)) : alpha(glint, rng.range(0, luminous ? 0.05 : 0.14));
      ctx.fill();
      ctx.strokeStyle = alpha(seam, 0.4);
      ctx.lineWidth = 0.8 + row * 0.35;
      ctx.stroke();
      for (let grain = 0; grain < 3; grain++) {
        const x = along(slot + shift + rng.next(), top);
        const y = rng.range(top, base);
        ctx.strokeStyle = alpha(rng.chance(0.6) ? seam : glint, rng.range(0.06, 0.2));
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + rng.range(4, 16), y + rng.range(-3, 3), x + rng.range(18, 40), y + rng.range(-2, 2));
        ctx.stroke();
      }
    }
  }

  ctx.save();
  ctx.translate(center, STAGE.ground + 6);
  ctx.scale(1, 0.16);
  ctx.strokeStyle = alpha(luminous ? glint : seam, luminous ? 0.2 : 0.28);
  for (const [radius, line] of [[190, 5], [176, 2], [96, 3]] as const) {
    ctx.lineWidth = line;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // 後緣受光的一線，與台面上的天光
  ctx.fillStyle = alpha(seam, 0.75);
  ctx.fillRect(left, EDGE - 1.5, width, 3);
  ctx.fillStyle = alpha(glint, luminous ? 0.35 : 0.6);
  ctx.fillRect(left, EDGE + 1.5, width, 1.2);
  ctx.globalAlpha = luminous ? 0.22 : 0.4;
  ctx.drawImage(glowSprite(glint), center - 420, EDGE - 40, 840, 120);
  ctx.globalAlpha = 1;
}

function paintVignette(ctx: Context, palette: ScenePalette): void {
  const { width, height } = STAGE;
  const strength = palette.luminous ? 0.8 : 0.42;
  const edge = ctx.createRadialGradient(width / 2, height * 0.56, height * 0.55, width / 2, height * 0.56, width * 0.62);
  edge.addColorStop(0, alpha(palette.vignette, 0));
  edge.addColorStop(1, alpha(palette.vignette, strength));
  ctx.fillStyle = edge;
  ctx.fillRect(-MARGIN, -MARGIN, width + MARGIN * 2, height + MARGIN * 2);
}

/** 舞台的布景：天、遠山、霧、石台與飄動的微塵。靜止的部分先畫成圖層，每一格只需貼圖。 */
export class Scene {
  private readonly far: HTMLCanvasElement;
  private readonly near: HTMLCanvasElement;
  private readonly floor: HTMLCanvasElement;
  private readonly frame: HTMLCanvasElement;
  private readonly motes: Mote[];
  /** 四層疊好的成品，解析度與畫布相同 */
  private still: HTMLCanvasElement | undefined;

  constructor(readonly palette: ScenePalette, private readonly calm: boolean) {
    const rng = new Rng(palette.luminous ? 101 : 57);
    this.far = layer((ctx) => {
      paintSky(ctx, palette);
      paintRidges(ctx, palette, [0, 1]);
    });
    this.near = layer((ctx) => paintRidges(ctx, palette, [2]));
    this.floor = layer((ctx) => paintFloor(ctx, palette));
    this.frame = layer((ctx) => paintVignette(ctx, palette));
    this.motes = Array.from({ length: palette.ambience === 'leaves' ? 16 : 34 }, () => ({
      x: rng.range(0, STAGE.width), y: rng.range(0, STAGE.height), size: rng.range(1.2, 3.4),
      drift: rng.range(0.6, 1.4), sway: rng.range(0, Math.PI * 2), color: rng.pick(palette.ambient),
    }));
  }

  private paste(ctx: Context, image: HTMLCanvasElement): void {
    ctx.drawImage(image, -MARGIN, -MARGIN, STAGE.width + MARGIN * 2, STAGE.height + MARGIN * 2);
  }

  /** 鏡頭不動時整片布景只貼一張圖；拉近或晃動時才分層，遠近移動得不一樣 */
  render(ctx: Context, camera: Camera, time: number, scale: number): void {
    if (camera.resting) {
      ctx.drawImage(this.stillAt(scale), 0, 0, STAGE.width, STAGE.height);
    } else {
      this.paintLayers(ctx, (depth) => camera.apply(ctx, depth));
    }
    ctx.save();
    camera.apply(ctx);
    this.drawMist(ctx, time);
    if (!this.calm) this.drawMotes(ctx, time);
    ctx.restore();
  }

  private stillAt(scale: number): HTMLCanvasElement {
    if (this.still?.width !== STAGE.width * scale) {
      const ctx = surface(STAGE.width * scale, STAGE.height * scale);
      ctx.scale(scale, scale);
      this.paintLayers(ctx, () => {});
      this.still = ctx.canvas;
    }
    return this.still;
  }

  private paintLayers(ctx: Context, shift: (depth: number) => void): void {
    for (const [image, depth] of [[this.far, 0.35], [this.near, 0.6], [this.floor, 1], [this.frame, 0]] as const) {
      ctx.save();
      shift(depth);
      this.paste(ctx, image);
      ctx.restore();
    }
  }

  /** 漫過石台後緣的流霧 */
  private drawMist(ctx: Context, time: number): void {
    const sprite = glowSprite(this.palette.mist);
    const span = STAGE.width + 700;
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 3; i++) {
      const drift = this.calm ? 0 : time * 0.014;
      const x = ((i * 600 + drift * (1 + i * 0.12)) % span) - 600;
      ctx.drawImage(sprite, x, 312 + (i % 2) * 14, 620, 84);
    }
    ctx.globalAlpha = 1;
  }

  private drawMotes(ctx: Context, time: number): void {
    const { ambience, luminous } = this.palette;
    const wrap = (value: number, span: number) => ((value % span) + span) % span;
    ctx.save();
    if (luminous || ambience === 'embers') ctx.globalCompositeOperation = 'lighter';
    for (const { x, y, size, drift, sway, color } of this.motes) {
      const beat = Math.sin(time / 900 + sway);
      if (ambience === 'leaves') {
        const px = wrap(x + time * 0.022 * drift, STAGE.width + 40) - 20;
        const py = wrap(y + time * 0.014 * drift, STAGE.height + 20) - 10;
        ctx.save();
        ctx.translate(px, py + beat * 12);
        ctx.rotate(beat * 1.1 + sway);
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(-size * 2.4, 0);
        ctx.quadraticCurveTo(0, -size * 1.4, size * 2.4, 0);
        ctx.quadraticCurveTo(0, size * 1.4, -size * 2.4, 0);
        ctx.fill();
        ctx.restore();
        continue;
      }
      const rise = ambience === 'embers' ? 0.045 : 0.012;
      const px = wrap(x + beat * 22 + time * 0.006 * drift, STAGE.width);
      const py = wrap(y - time * rise * drift, STAGE.height);
      const radius = size * (ambience === 'embers' ? 3 : 4);
      ctx.globalAlpha = 0.4 + 0.35 * Math.sin(time / 400 + sway * 3);
      ctx.drawImage(glowSprite(color), px - radius, py - radius, radius * 2, radius * 2);
    }
    ctx.restore();
  }
}
