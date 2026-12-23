import type { Point } from './camera';
import { TONES, type EffectStyle } from './palette';
import { STAGE } from './scene';
import { brushSprite } from './sprites';
import { easeOut } from './vfx';

type Context = CanvasRenderingContext2D;
export const FONT = '"LXGW WenKai TC", "DFKai-SB", BiauKai, KaiTi, serif';
const INK = '#1f1b16';
const PAPER = '#fbf6e8';
const RED = '#c8261a';

/** 會動的文字；progress 為 0 到 1，age 為毫秒 */
export type Lettering = (ctx: Context, progress: number, age: number) => void;

/** 由左而右（或反向）刷開的一筆 */
function brush(ctx: Context, width: number, height: number, color: string, shown: number, reverse = false): void {
  ctx.save();
  ctx.beginPath();
  if (reverse) ctx.rect(width / 2 - width * shown, -height, width * shown, height * 2);
  else ctx.rect(-width / 2, -height, width * shown, height * 2);
  ctx.clip();
  if (reverse) ctx.scale(-1, 1);
  ctx.drawImage(brushSprite(width, height, color, 9), -width / 2, -height / 2, width, height);
  ctx.restore();
}

function outlined(ctx: Context, value: string, fill: string, outline: string, width: number): void {
  ctx.lineJoin = 'round';
  ctx.lineWidth = width;
  ctx.strokeStyle = outline;
  ctx.strokeText(value, 0, 0);
  ctx.fillStyle = fill;
  ctx.fillText(value, 0, 0);
}

/** 出招者身旁的招式名：筆刷掃過，字隨後滑入 */
export function callout(value: string, style: EffectStyle, home: number, left: boolean): Lettering {
  const { deep } = TONES[style];
  let width = 0;
  return (ctx, t, age) => {
    ctx.font = `36px ${FONT}`;
    // 寬度取整十，相近的字數共用同一張筆刷貼圖
    width ||= Math.ceil((ctx.measureText(value).width + 96) / 10) * 10;
    const side = left ? -1 : 1;
    const x = Math.min(STAGE.width - width / 2 - 6, Math.max(width / 2 + 6, home + side * 150));
    const open = easeOut(Math.min(1, age / 190));
    ctx.globalAlpha = Math.min(1, age / 70, (1 - t) * 5);
    ctx.translate(x, 312);
    brush(ctx, width, 54, deep, open, !left);
    ctx.translate(side * (1 - easeOut(Math.min(1, Math.max(0, age - 40) / 240))) * 70, 13);
    ctx.textAlign = 'center';
    ctx.fillStyle = PAPER;
    ctx.fillText(value, 0, 0);
  };
}

export type NumberKind = 'hit' | 'critical' | 'blocked';

/** 傷害數字：平常白字、暴擊紅字，彈出後沿拋物線落下 */
export function damageNumber(value: string, kind: NumberKind, from: Point, side: 1 | -1, drift: number): Lettering {
  const critical = kind === 'critical';
  const size = critical ? 52 : kind === 'blocked' ? 34 : 42;
  return (ctx, t, age) => {
    const pop = age < 150 ? 1 + (1 - age / 150) * (critical ? 0.8 : 0.5) : 1 + Math.max(0, Math.sin((age - 150) / 45)) * Math.exp(-(age - 150) / 70) * 0.16;
    ctx.globalAlpha = t < 0.68 ? 1 : 1 - (t - 0.68) / 0.32;
    ctx.translate(from.x + side * age * drift, from.y - age * 0.2 + age * age * 0.00021);
    ctx.scale(pop, pop);
    ctx.font = `bold ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    outlined(ctx, value, critical ? RED : PAPER, critical ? PAPER : INK, critical ? 7 : 6);
  };
}

export type BannerKind = 'spar' | 'deadly' | 'won' | 'lost';

const BANNERS: Record<BannerKind, { ink: string; size: number; width: number; height: number }> = {
  spar: { ink: INK, size: 72, width: 400, height: 116 },
  deadly: { ink: '#7c1c14', size: 72, width: 400, height: 116 },
  won: { ink: '#7c1c14', size: 88, width: 300, height: 128 },
  lost: { ink: INK, size: 88, width: 300, height: 128 },
};

/** 舞台中央的橫幅：一筆墨帶刷開，大字落定 */
export function banner(value: string, kind: BannerKind, life: number, calm: boolean): Lettering {
  const { ink, size, width, height } = BANNERS[kind];
  return (ctx, _t, age) => {
    ctx.globalAlpha = Math.min(1, age / 80, (life - age) / 200);
    ctx.translate(STAGE.width / 2, 246);
    const base = ctx.globalAlpha;
    brush(ctx, width, height, ink, calm ? 1 : easeOut(Math.min(1, age / 280)));
    const settle = calm ? 1 : easeOut(Math.min(1, age / 220));
    ctx.save();
    ctx.scale(1.7 - settle * 0.7, 1.7 - settle * 0.7);
    ctx.globalAlpha = base * settle;
    ctx.font = `${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.translate(0, size * 0.36);
    ctx.fillStyle = PAPER;
    ctx.fillText([...value].join('\u2009'), 0, 0);
    ctx.restore();
  };
}
