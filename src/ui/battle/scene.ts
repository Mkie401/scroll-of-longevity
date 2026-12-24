import { Rng } from '../../core/rng';
import { paintRidge } from '../landscape';
import type { Camera } from './camera';
import type { ScenePalette } from './palette';
import { tube } from './ink';
import { alpha, surface } from './sprites';

export const STAGE = { width: 1080, height: 466, ground: 410 };
/** 地平線的高度 */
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

/** 淡墨遠霧：幾團扁長的霧氣，中央濃、四周散盡 */
function paintMist(ctx: Context, { mist }: ScenePalette, x: number, y: number, width: number, height: number, strength: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width, height);
  const tone = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  tone.addColorStop(0, alpha(mist, strength));
  tone.addColorStop(0.55, alpha(mist, strength * 0.6));
  tone.addColorStop(1, alpha(mist, 0));
  ctx.fillStyle = tone;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

/** 遠山依原長卷比例鋪滿石台以上的天空 */
function paintRidges(ctx: Context, palette: ScenePalette, index: number): void {
  ctx.save();
  ctx.translate(-83, -10);
  ctx.scale(0.779, 0.779);
  paintRidge(ctx, index, palette.ridges[index]!, palette.ridgeInk);
  ctx.restore();
}

function paintSky(ctx: Context, palette: ScenePalette): void {
  const { sky, orb } = palette;
  const rng = new Rng(19);
  ctx.fillStyle = sky;
  ctx.fillRect(-MARGIN, -MARGIN, STAGE.width + MARGIN * 2, STAGE.height + MARGIN * 2);
  // 絹紙的纖維
  ctx.strokeStyle = alpha(palette.ridgeInk, 0.07);
  ctx.lineWidth = 0.7;
  for (let i = 0; i < 360; i++) {
    const [x, y] = [rng.range(-MARGIN, STAGE.width + MARGIN), rng.range(-MARGIN, EDGE)];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + rng.range(-8, 8), y + rng.range(-5, 5), x + rng.range(-16, 16), y + rng.range(-8, 8));
    ctx.stroke();
  }
  ctx.fillStyle = alpha(orb.fill, 0.85);
  ctx.beginPath();
  ctx.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
  ctx.fill();
}

/** 素石地面：一筆墨線勾出地平，再疏疏落下幾道石紋與草痕 */
function paintFloor(ctx: Context, palette: ScenePalette): void {
  const { stone, seam } = palette;
  const rng = new Rng(71);
  const left = -MARGIN;
  const width = STAGE.width + MARGIN * 2;
  const bottom = STAGE.height + MARGIN;
  ctx.fillStyle = stone;
  ctx.fillRect(left, EDGE, width, bottom - EDGE);

  const stroke = (x: number, y: number, length: number, thick: number, opacity: number, bow = 0) => {
    ctx.fillStyle = alpha(seam, opacity);
    ctx.fill(tube([{ x, y }, { x: x + length * 0.4, y: y + bow }, { x: x + length, y: y + bow * 0.4 }], [thick * 0.3, thick, 0.1]));
  };
  // 地平線斷續相接，像一筆拖過去的渴墨
  for (let x = left; x < left + width; x += rng.range(150, 230)) stroke(x, EDGE + rng.range(-0.6, 0.6), rng.range(170, 280), 1, 0.6, rng.range(-0.8, 0.8));
  for (let i = 0; i < 34; i++) {
    const depth = rng.next();
    stroke(rng.range(left, STAGE.width), EDGE + 6 + depth ** 1.3 * (bottom - EDGE - 10), rng.range(30, 90) * (0.6 + depth), 0.5 + depth * 0.5, 0.12 + depth * 0.08, rng.range(-2, 2));
  }
  for (const x of [38, 172, 536, 884, 1030]) {
    for (let i = 0; i < 6; i++) {
      const root = { x: x + rng.range(-10, 10), y: EDGE + rng.range(0, 3) };
      const lean = rng.range(-9, 9);
      ctx.fillStyle = alpha(seam, 0.45);
      ctx.fill(tube([root, { x: root.x + lean * 0.3, y: root.y - 6 }, { x: root.x + lean, y: root.y - rng.range(9, 16) }], [0.8, 0.7, 0.1]));
    }
  }
}

/** 舞台的布景：絹紙、日月、青綠遠山、薄霧、素石地面與飄落的葉。靜止的部分先畫成圖層，每一格只需貼圖。 */
export class Scene {
  private readonly far: HTMLCanvasElement;
  private readonly near: HTMLCanvasElement;
  private readonly floor: HTMLCanvasElement;
  private readonly motes: Mote[];
  /** 三層疊好的成品，解析度與畫布相同 */
  private still: HTMLCanvasElement | undefined;

  constructor(readonly palette: ScenePalette, private readonly calm: boolean) {
    const rng = new Rng(57);
    this.far = layer((ctx) => {
      paintSky(ctx, palette);
      paintRidges(ctx, palette, 0);
      paintMist(ctx, palette, 300, 262, 330, 34, 0.8);
      paintMist(ctx, palette, 860, 250, 300, 30, 0.75);
      paintRidges(ctx, palette, 1);
    });
    this.near = layer((ctx) => {
      paintMist(ctx, palette, 560, 316, 380, 34, 0.85);
      paintRidges(ctx, palette, 2);
      paintMist(ctx, palette, 150, 356, 360, 30, 0.95);
      paintMist(ctx, palette, 800, 360, 460, 28, 0.95);
    });
    this.floor = layer((ctx) => paintFloor(ctx, palette));
    this.motes = Array.from({ length: palette.ambience === 'leaves' ? 7 : 16 }, () => ({
      x: rng.range(0, STAGE.width), y: rng.range(0, STAGE.height), size: rng.range(1.2, 2.8),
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
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(-size * 2.4, 0);
        ctx.quadraticCurveTo(0, -size * 1.4, size * 2.4, 0);
        ctx.quadraticCurveTo(0, size * 1.4, -size * 2.4, 0);
        ctx.fill();
        ctx.restore();
        continue;
      }
      // 墨灰緩緩飄落
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(wrap(x + beat * 16 + time * 0.01 * drift, STAGE.width), wrap(y + time * 0.012 * drift, STAGE.height), size * 0.8, size * 0.45, beat + sway, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
