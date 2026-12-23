import { Rng } from '../../core/rng';
import { paintRidge } from '../landscape';
import type { Camera } from './camera';
import type { ScenePalette } from './palette';
import { alpha, surface } from './sprites';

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

/** 捲雲：平塗的長條，邊緣勾一道墨線 */
function paintCloud(ctx: Context, palette: ScenePalette, x: number, y: number, width: number): void {
  const step = 13;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + width * 0.62, y);
  ctx.arc(x + width * 0.62, y - step / 2, step / 2, Math.PI / 2, -Math.PI / 2, true);
  ctx.lineTo(x + width * 0.5, y - step);
  ctx.arc(x + width * 0.5, y - step * 1.5, step / 2, Math.PI / 2, -Math.PI / 2, true);
  ctx.lineTo(x + width * 0.18, y - step * 2);
  ctx.arc(x + width * 0.18, y - step * 1.5, step / 2, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(x, y - step);
  ctx.arc(x, y - step / 2, step / 2, -Math.PI / 2, Math.PI / 2, true);
  ctx.closePath();
  ctx.fillStyle = palette.mist;
  ctx.fill();
  ctx.strokeStyle = palette.ridgeInk;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

/** 遠山依原長卷比例鋪滿石台以上的天空 */
function paintRidges(ctx: Context, palette: ScenePalette, indexes: number[]): void {
  for (const index of indexes) {
    ctx.save();
    ctx.translate(-83, -16);
    ctx.scale(0.779, 0.779);
    paintRidge(ctx, index, palette.ridges[index]!, palette.ridgeInk);
    ctx.restore();
  }
}

function paintSky(ctx: Context, palette: ScenePalette): void {
  const { sky, orb } = palette;
  const rng = new Rng(19);
  ctx.fillStyle = sky;
  ctx.fillRect(-MARGIN, -MARGIN, STAGE.width + MARGIN * 2, STAGE.height + MARGIN * 2);
  // 紙的纖維
  ctx.strokeStyle = alpha(palette.ridgeInk, 0.1);
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 420; i++) {
    const [x, y] = [rng.range(-MARGIN, STAGE.width + MARGIN), rng.range(-MARGIN, EDGE)];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + rng.range(-8, 8), y + rng.range(-5, 5), x + rng.range(-16, 16), y + rng.range(-8, 8));
    ctx.stroke();
  }
  ctx.fillStyle = orb.fill;
  ctx.beginPath();
  ctx.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
  ctx.fill();
}

/** 比武石台：平塗石色，石板縫向遠處收斂，中央刻著圓紋 */
function paintFloor(ctx: Context, palette: ScenePalette): void {
  const { stone, seam } = palette;
  const rng = new Rng(71);
  const left = -MARGIN;
  const width = STAGE.width + MARGIN * 2;
  const bottom = STAGE.height + MARGIN;
  const center = STAGE.width / 2;

  ctx.fillStyle = stone;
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
      ctx.fillStyle = alpha(seam, rng.chance(0.3) ? 0.08 : 0);
      ctx.fill();
      ctx.strokeStyle = alpha(seam, 0.4);
      ctx.lineWidth = 0.8 + row * 0.35;
      ctx.stroke();
      for (let grain = 0; grain < 2; grain++) {
        const x = along(slot + shift + rng.next(), top);
        const y = rng.range(top, base);
        ctx.strokeStyle = alpha(seam, 0.18);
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
  ctx.strokeStyle = alpha(seam, 0.4);
  for (const [radius, line] of [[190, 5], [176, 2], [96, 3]] as const) {
    ctx.lineWidth = line;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = seam;
  ctx.fillRect(left, EDGE - 1.5, width, 3);
}

/** 舞台的布景：紙、日月、遠山、捲雲、石台與飄動的落葉。靜止的部分先畫成圖層，每一格只需貼圖。 */
export class Scene {
  private readonly far: HTMLCanvasElement;
  private readonly near: HTMLCanvasElement;
  private readonly floor: HTMLCanvasElement;
  private readonly motes: Mote[];
  /** 三層疊好的成品，解析度與畫布相同 */
  private still: HTMLCanvasElement | undefined;

  constructor(readonly palette: ScenePalette, private readonly calm: boolean) {
    const rng = new Rng(palette.luminous ? 101 : 57);
    this.far = layer((ctx) => {
      paintSky(ctx, palette);
      paintRidges(ctx, palette, [0]);
      for (const [x, y, width] of [[250, 236, 190], [700, 214, 230]] as const) paintCloud(ctx, palette, x, y, width);
      paintRidges(ctx, palette, [1]);
    });
    this.near = layer((ctx) => {
      for (const [x, y, width] of [[-20, 300, 260], [470, 290, 210], [905, 304, 240]] as const) paintCloud(ctx, palette, x, y, width);
      paintRidges(ctx, palette, [2]);
    });
    this.floor = layer((ctx) => paintFloor(ctx, palette));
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
    for (const [image, depth] of [[this.far, 0.35], [this.near, 0.6], [this.floor, 1]] as const) {
      ctx.save();
      shift(depth);
      this.paste(ctx, image);
      ctx.restore();
    }
  }

  private drawMotes(ctx: Context, time: number): void {
    const { ambience } = this.palette;
    const wrap = (value: number, span: number) => ((value % span) + span) % span;
    ctx.save();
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
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, size * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
