import { type Point } from './camera';
import { TONES, type EffectStyle } from './palette';
import { STAGE } from './scene';
import { alpha, brushSprite, glowSprite } from './sprites';
import { easeOut } from './vfx';

type Context = CanvasRenderingContext2D;
export const FONT = '"LXGW WenKai TC", "DFKai-SB", BiauKai, KaiTi, serif';
const GOLD = '#d8b25a';
const PAPER = '#fbf1d8';
const SEAL = '#b02a1c';

/** 會動的文字；progress 為 0 到 1，age 為毫秒 */
export type Lettering = (ctx: Context, progress: number, age: number) => void;

/** 硃砂方印，字由上而下、由右而左 */
function stamp(ctx: Context, at: Point, size: number, text: string): void {
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(-0.06);
  ctx.fillStyle = SEAL;
  ctx.beginPath();
  ctx.roundRect(-size / 2, -size / 2, size, size * (text.length > 1 ? 1.72 : 1), size * 0.12);
  ctx.fill();
  ctx.lineWidth = size * 0.05;
  ctx.strokeStyle = PAPER;
  ctx.beginPath();
  ctx.roundRect(-size * 0.41, -size * 0.41, size * 0.82, size * (text.length > 1 ? 1.54 : 0.82), size * 0.08);
  ctx.stroke();
  ctx.fillStyle = PAPER;
  ctx.font = `bold ${size * 0.66}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  [...text].forEach((letter, i) => ctx.fillText(letter, 0, size * 0.01 + i * size * 0.72));
  ctx.restore();
}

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

function outlined(ctx: Context, value: string, fill: string | CanvasGradient, outline: string, width: number): void {
  ctx.lineJoin = 'round';
  ctx.lineWidth = width;
  ctx.strokeStyle = outline;
  ctx.strokeText(value, 0, 0);
  ctx.fillStyle = fill;
  ctx.fillText(value, 0, 0);
}

/** 出招者身旁的招式名：筆刷掃過，字隨後滑入 */
export function callout(value: string, style: EffectStyle, home: number, left: boolean): Lettering {
  const { deep, main, light } = TONES[style];
  let width = 0;
  return (ctx, t, age) => {
    ctx.font = `36px ${FONT}`;
    // 寬度取整十，相近的字數共用同一張筆刷貼圖
    width ||= Math.ceil((ctx.measureText(value).width + 96) / 10) * 10;
    const side = left ? -1 : 1;
    const x = Math.min(STAGE.width - width / 2 - 6, Math.max(width / 2 + 6, home + side * 150));
    const open = easeOut(Math.min(1, age / 190));
    ctx.globalAlpha = Math.min(1, age / 70, (1 - t) * 5);
    ctx.translate(x, 236);
    ctx.globalAlpha *= 0.75;
    ctx.drawImage(glowSprite(main), -width * 0.62, -56, width * 1.24, 112);
    ctx.globalAlpha /= 0.75;
    brush(ctx, width, 58, deep, open, !left);
    for (const y of [-25, 25]) {
      const line = ctx.createLinearGradient(-width / 2, 0, width / 2, 0);
      line.addColorStop(0, alpha(GOLD, 0));
      line.addColorStop(0.5, GOLD);
      line.addColorStop(1, alpha(GOLD, 0));
      ctx.fillStyle = line;
      ctx.fillRect((-width / 2) * open, y - 0.8, width * open, 1.6);
    }
    ctx.translate(side * (1 - easeOut(Math.min(1, Math.max(0, age - 40) / 240))) * 70, 13);
    ctx.textAlign = 'center';
    outlined(ctx, value, PAPER, alpha(light, 0.4), 5);
  };
}

export type NumberKind = 'hit' | 'critical' | 'blocked';

/** 傷害數字：彈出後沿拋物線落下 */
export function damageNumber(value: string, kind: NumberKind, from: Point, side: 1 | -1, drift: number): Lettering {
  const critical = kind === 'critical';
  const size = critical ? 64 : kind === 'blocked' ? 36 : 44;
  return (ctx, t, age) => {
    const pop = age < 150 ? 1 + (1 - age / 150) * (critical ? 1.1 : 0.6) : 1 + Math.max(0, Math.sin((age - 150) / 45)) * Math.exp(-(age - 150) / 70) * 0.16;
    ctx.globalAlpha = t < 0.68 ? 1 : 1 - (t - 0.68) / 0.32;
    ctx.translate(from.x + side * age * drift, from.y - age * 0.2 + age * age * 0.00021);
    ctx.scale(pop, pop);
    ctx.font = `bold ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    if (critical) {
      ctx.save();
      ctx.translate(0, -20);
      ctx.globalAlpha *= 0.85;
      ctx.drawImage(glowSprite('#f0782a'), -110, -70, 220, 140);
      ctx.rotate(age / 900);
      ctx.fillStyle = alpha('#ffd98a', 0.7);
      for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(0, -7);
        ctx.lineTo(i % 2 ? 58 : 84, 0);
        ctx.lineTo(0, 7);
        ctx.fill();
      }
      ctx.restore();
    }
    const fill = ctx.createLinearGradient(0, -size * 0.8, 0, size * 0.1);
    for (const [stop, color] of critical
      ? [[0, '#fff6cf'], [0.5, '#ffcf4a'], [1, '#f0782a']] as const
      : [[0, '#fffaf0'], [1, kind === 'blocked' ? '#cfd8d6' : '#f3d9a8']] as const) fill.addColorStop(stop, color);
    outlined(ctx, value, fill, kind === 'blocked' ? '#3d3524' : '#6e160c', critical ? 11 : 8);
    if (critical) stamp(ctx, { x: side * (ctx.measureText(value).width / 2 + 28), y: -46 }, 38, '暴擊');
  };
}

export type BannerKind = 'spar' | 'deadly' | 'won' | 'lost';

const BANNERS: Record<BannerKind, { ink: string; fill: string; glow: string; size: number; width: number; height: number; seal: string }> = {
  spar: { ink: '#1f1b16', fill: PAPER, glow: '#d8b25a', size: 92, width: 480, height: 150, seal: '長生' },
  deadly: { ink: '#240709', fill: '#ff8a6a', glow: '#e02a1a', size: 96, width: 500, height: 160, seal: '生死' },
  won: { ink: '#8e2115', fill: '#ffe7a6', glow: '#ffc04d', size: 132, width: 400, height: 180, seal: '長生' },
  lost: { ink: '#1f1b16', fill: '#d8d2c2', glow: '#6a7a80', size: 132, width: 400, height: 180, seal: '長生' },
};
export const bannerSparks: Record<BannerKind, EffectStyle> = { spar: 'slash', deadly: 'blood', won: 'slash', lost: 'corpse' };

/** 舞台中央的橫幅：墨帶刷開、大字落定，最後蓋上方印 */
export function banner(value: string, kind: BannerKind, life: number, calm: boolean): Lettering {
  const { ink, fill, glow, size, width, height, seal } = BANNERS[kind];
  return (ctx, _t, age) => {
    ctx.globalAlpha = Math.min(1, age / 80, (life - age) / 200);
    ctx.translate(STAGE.width / 2, 246);
    const base = ctx.globalAlpha;
    ctx.globalAlpha = base * 0.6;
    ctx.drawImage(glowSprite(glow), -width * 0.55, -height * 0.8, width * 1.1, height * 1.6);
    ctx.globalAlpha = base;
    brush(ctx, width, height, ink, calm ? 1 : easeOut(Math.min(1, age / 280)));
    const settle = calm ? 1 : easeOut(Math.min(1, age / 220));
    ctx.save();
    ctx.scale(1.7 - settle * 0.7, 1.7 - settle * 0.7);
    ctx.globalAlpha = base * settle;
    ctx.font = `${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.translate(0, size * 0.36);
    outlined(ctx, [...value].join('\u2009'), fill, alpha(glow, 0.35), 12);
    ctx.restore();
    const pressed = calm ? 1 : Math.min(1, Math.max(0, age - 300) / 110);
    if (pressed > 0) {
      ctx.globalAlpha = base * pressed;
      const scale = 1.8 - pressed * 0.8;
      ctx.translate(width * 0.32, height * 0.1);
      ctx.scale(scale, scale);
      stamp(ctx, { x: 0, y: 0 }, 38, seal);
    }
  };
}
