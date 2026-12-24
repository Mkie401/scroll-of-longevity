import type { Point } from './camera';
import { tube } from './ink';
import type { ScenePalette } from './palette';
import { STAGE } from './scene';
import { BLOTS, alpha } from './sprites';
import { easeOut } from './vfx';

type Context = CanvasRenderingContext2D;
export const FONT = '"LXGW WenKai TC", "DFKai-SB", BiauKai, KaiTi, serif';
const INK = '#26231f';
const PAPER = '#fbf6e8';
const CINNABAR = '#b5301f';

/** 會動的文字；progress 為 0 到 1，age 為毫秒 */
export type Lettering = (ctx: Context, progress: number, age: number) => void;

/** 字後暈開的一團淡墨，夜裡換成更深的底 */
function halo(ctx: Context, { night, mist }: ScenePalette, width: number, height: number, strength: number): void {
  ctx.save();
  ctx.scale(width, height);
  const color = night ? '#0f1416' : mist;
  const tone = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  tone.addColorStop(0, alpha(color, strength));
  tone.addColorStop(0.6, alpha(color, strength * 0.75));
  tone.addColorStop(1, alpha(color, 0));
  ctx.fillStyle = tone;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

const ink = ({ night }: ScenePalette): string => (night ? '#dfe3dc' : INK);

/** 出招者身後的直書招式名，末尾一點硃砂 */
export function callout(value: string, x: number, palette: ScenePalette): Lettering {
  const size = 25;
  const letters = [...value];
  const height = letters.length * (size + 3);
  const top = Math.max(118, 212 - height / 2);
  return (ctx, t, age) => {
    ctx.globalAlpha = Math.min(1, age / 140, (1 - t) * 4);
    ctx.translate(Math.min(STAGE.width - 30, Math.max(30, x)), top - easeOut(t) * 5);
    ctx.save();
    ctx.translate(0, height / 2);
    halo(ctx, palette, 38, height * 0.72, 0.85);
    ctx.restore();
    ctx.font = `${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ink(palette);
    letters.forEach((letter, i) => ctx.fillText(letter, 0, (i + 0.5) * (size + 3)));
    ctx.fillStyle = CINNABAR;
    ctx.fillRect(-4, height + 5, 8, 8);
  };
}

export type NumberKind = 'hit' | 'critical' | 'blocked';

/** 傷害數字：平常白字，暴擊改用硃砂並濺上幾點墨 */
export function damageNumber(value: string, kind: NumberKind, from: Point, side: 1 | -1, drift: number): Lettering {
  const critical = kind === 'critical';
  const size = critical ? 34 : kind === 'blocked' ? 24 : 29;
  return (ctx, t, age) => {
    const pop = 1 + Math.max(0, 1 - age / 130) * 0.2;
    ctx.globalAlpha = t < 0.65 ? 1 : (1 - t) / 0.35;
    ctx.translate(from.x + side * age * drift, from.y - easeOut(t) * 34);
    ctx.scale(pop, pop);
    ctx.font = `${size}px ${FONT}`;
    ctx.textAlign = 'center';
    if (critical) {
      const half = ctx.measureText(value).width / 2;
      ctx.fillStyle = CINNABAR;
      for (const [x, y, r, i] of [[-half - 9, -4, 3.4, 0], [half + 8, -22, 2.6, 1], [half + 13, -8, 1.7, 2]] as const) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(r, r);
        ctx.fill(BLOTS[i]!);
        ctx.restore();
      }
    }
    ctx.lineJoin = 'round';
    ctx.lineWidth = critical ? 3 : 3.4;
    ctx.strokeStyle = critical ? PAPER : INK;
    ctx.strokeText(value, 0, 0);
    ctx.fillStyle = critical ? CINNABAR : PAPER;
    ctx.fillText(value, 0, 0);
  };
}

export type BannerKind = 'spar' | 'deadly' | 'won' | 'lost';

/** 開場與勝負：淡墨暈開的字，下方一筆收尾 */
export function banner(value: string, kind: BannerKind, life: number, calm: boolean, palette: ScenePalette): Lettering {
  const size = kind === 'won' || kind === 'lost' ? 64 : 50;
  const red = kind === 'deadly' || kind === 'won';
  const text = [...value].join('\u2002');
  return (ctx, _t, age) => {
    ctx.globalAlpha = Math.min(1, age / 220, (life - age) / 240);
    ctx.translate(STAGE.width / 2, 264);
    ctx.font = `${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const half = ctx.measureText(text).width / 2;
    halo(ctx, palette, half + 110, size * 1.25, 0.95);
    ctx.fillStyle = red ? (palette.night ? '#d0705c' : CINNABAR) : ink(palette);
    ctx.fillText(text, 0, 0);
    const go = calm ? 1 : easeOut(Math.min(1, age / 420));
    const reach = (half + 34) * go;
    ctx.fillStyle = ink(palette);
    ctx.globalAlpha *= 0.65;
    ctx.fill(tube([{ x: -half - 34, y: size * 0.72 }, { x: -half - 34 + reach, y: size * 0.7 }, { x: -half - 34 + reach * 2, y: size * 0.74 }], [0.6, 1.5, 0.1]));
  };
}
