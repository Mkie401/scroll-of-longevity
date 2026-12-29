import type { Point } from './camera';
import { between, clamp, mix, tube } from './ink';
import { TONES, type EffectStyle, type Tone } from './palette';
import { STAGE } from './scene';
import type { Body, Facing } from './schools';
import { surface, washOf } from './sprites';
import { easeOut, type Layer, type Vfx } from './vfx';

/**
 * 各宗技法的大件圖像：鐘、浪、山、冰、鼎、幡之類。一律是幾筆勾線加一層薄彩，畫完就散。
 * 何時出現、由誰施放寫在 repertoire.ts。
 */

type Context = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const GROUND = STAGE.ground;
export const pt = (x: number, y: number): Point => ({ x, y });
export const plus = (p: Point, x: number, y: number): Point => ({ x: p.x + x, y: p.y + y });
/** 淡入、停留、淡出；兩段都以總時間的比例計 */
const linger = (t: number, enter: number, leave: number): number => clamp(Math.min(t / enter, (1 - t) / leave));
/** 由 from 到 to 之間的進度，範圍外夾住 */
export const during = (t: number, from: number, to: number): number => clamp((t - from) / (to - from));

export function polygon(points: Point[]): Path2D {
  const path = new Path2D();
  points.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
  path.closePath();
  return path;
}

/** 沿折線或曲線的取樣點只畫到 grown（0 到 1），像是一筆寫出來 */
export function partly(points: Point[], grown: number): Point[] {
  const reach = clamp(grown, 0.02) * (points.length - 1);
  const whole = Math.min(points.length - 2, Math.floor(reach));
  return [...points.slice(0, whole + 1), between(points[whole]!, points[whole + 1]!, Math.max(0.02, reach - whole))];
}

/** 大塊的填色在夜裡用沉的一階，只有輪廓映著月色；沿用一般的夜色會亮成一片 */
export const solidTone = (fx: Vfx, style: EffectStyle): Tone => {
  const { deep, main, light, core } = TONES[style];
  return fx.palette.night ? { deep: light, main: deep, light: main, core: light } : { deep, main, light, core };
};

// ---- 劍與刀 ----

interface Stroke { width: number; life?: number; /** 殘劍的筆畫中間斷開 */ broken?: boolean; layer?: Layer }

/** 一筆橫過半個舞台的大刀光：濃墨為骨，單側乾筆飛白，中央一線留白 */
export function greatStroke(fx: Vfx, from: Point, to: Point, bend: number, style: EffectStyle, { width, life = 420, broken = false, layer = 'front' }: Stroke): void {
  const { rng } = fx;
  const { deep, light, core } = fx.tone(style);
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const normal = pt((to.y - from.y) / length, (from.x - to.x) / length);
  /** s 為沿筆畫的位置，off 為離中線的距離 */
  const at = (s: number, off = 0): Point => {
    const lift = Math.sin(s * Math.PI) * bend + off;
    return plus(between(from, to, s), normal.x * lift, normal.y * lift);
  };
  const span = (a: number, b: number, off = 0): Point[] => [0, 0.25, 0.5, 0.75, 1].map((s) => at(mix(a, b, s), off));
  const bristles = Array.from({ length: 11 }, (_, i) => ({
    off: width * (0.55 + i * 0.09), start: 0.05 + i * 0.022 + rng.range(0, 0.12), end: 0.98 - i * 0.03 - rng.range(0, 0.16), thick: rng.range(0.7, 2.1), opacity: rng.range(0.35, 0.75) * (1 - i * 0.05),
  }));
  const pieces: [number, number][] = broken ? [[0, 0.3], [0.32, 0.6], [0.63, 1]] : [[0, 1]];
  fx.add(life, (ctx, t) => {
    const head = easeOut(Math.min(1, t * 4.5));
    const tail = during(t, 0.45, 1) ** 1.4;
    const fade = Math.min(1, (1 - t) * 2.4);
    pieces.forEach(([a, b], i) => {
      const [start, end] = [Math.max(a, tail), Math.min(b, head)];
      if (end - start < 0.03) return;
      // 斷開的幾截略微錯位，斷口斜而銳利
      const slip = broken ? (i - 1) * width * 0.42 : 0;
      ctx.globalAlpha = fade;
      ctx.fillStyle = deep;
      if (broken) {
        const edge = (sign: number) => [0, 0.25, 0.5, 0.75, 1].map((part) => {
          const s = mix(start, end, part);
          return at(clamp(s + sign * 0.022), slip + sign * width * 0.5 * Math.sin(clamp(s, 0.02, 0.985) * Math.PI) ** 0.55);
        });
        ctx.fill(polygon([...edge(-1), ...edge(1).reverse()]));
      } else ctx.fill(tube(span(start, end), [0.12, 0.38, 0.5, 0.36, 0.03].map((part) => part * width)));
      ctx.fillStyle = light;
      ctx.fill(tube(span(start, end, slip - width * 0.12), [0.02, 0.09, 0.13, 0.08, 0.01].map((part) => part * width)));
      ctx.fillStyle = core;
      ctx.fill(tube(span(start, end, slip - width * 0.14), [0.01, 0.03, 0.05, 0.03, 0.01].map((part) => part * width)));
      ctx.strokeStyle = deep;
      ctx.lineCap = 'round';
      for (const { off, start: s, end: e, thick, opacity } of bristles) {
        const [p, q] = [Math.max(start, s), Math.min(end, e)];
        if (q - p < 0.03) continue;
        ctx.globalAlpha = fade * opacity;
        ctx.lineWidth = thick;
        ctx.beginPath();
        for (const { x, y } of span(p, q, off + slip)) ctx.lineTo(x, y);
        ctx.stroke();
      }
    });
  }, layer, -40);
}

/** 一線劍痕：極細、極長，掠過後才慢慢裂開 */
export function hairline(fx: Vfx, from: Point, to: Point, delay: number, life: number): void {
  const { deep, core } = fx.tone('slash');
  fx.add(life, (ctx, t, age) => {
    const open = easeOut(during(age, delay, delay + 90));
    const line = [from, between(from, to, 0.5), to];
    ctx.globalAlpha = Math.min(1, (1 - t) * 2.2);
    const drawn = partly(line, Math.min(1, age / 70));
    ctx.fillStyle = deep;
    ctx.fill(tube(drawn, drawn.map((_, i) => (i === 1 ? 0.9 + open * 5.5 * (1 - t) : 0.3))));
    if (open <= 0) return;
    ctx.fillStyle = core;
    ctx.fill(tube(line, [0.1, open * 2.6 * (1 - t), 0.1]));
  });
}

// ---- 金、土、體 ----

/** 金鐘虛影罩住全身：只有輪廓、鐘帶與鐘乳 */
export function bell(fx: Vfx, { x }: Body, life: number): void {
  const { deep, main } = fx.tone('slash');
  const top = GROUND - 232;
  const height = 238;
  /** 鐘身各高度的半寬 */
  const half = (s: number): number => 46 + s * 24 + Math.max(0, s - 0.82) ** 2 * 420;
  const side = (sign: number, from = 0, to = 1): Point[] => [0, 0.25, 0.5, 0.75, 1].map((s) => pt(x + sign * half(mix(from, to, s)), top + height * mix(from, to, s)));
  const band = (s: number): Point[] => [-1, -0.6, 0, 0.6, 1].map((a) => pt(x + a * half(s), top + height * s + Math.sqrt(1 - a * a) * 9));
  fx.add(life, (ctx, t, age) => {
    const shown = easeOut(Math.min(1, age / 300));
    // 鐘鳴：成形後輪廓微微一顫
    const hum = Math.sin(age / 16) * 1.6 * Math.max(0, 1 - Math.abs(age - 380) / 160);
    ctx.translate(hum, -26 * (1 - shown));
    const fade = Math.min(shown, (1 - t) * 3);
    ctx.globalAlpha = fade * 0.2;
    ctx.fillStyle = fx.swordTone.core;
    ctx.fill(polygon([...side(-1), ...side(1).reverse()]));
    ctx.globalAlpha = fade * 0.9;
    fx.brush(ctx, [pt(x, top - 2), ...side(-1)], 5, deep);
    fx.brush(ctx, [pt(x, top - 2), ...side(1)], 3.4, deep);
    fx.brush(ctx, [pt(x - 9, top - 2), pt(x - 8, top - 16), pt(x + 8, top - 16), pt(x + 9, top - 2)], 4, deep);
    for (const [s, width] of [[0.16, 1.8], [0.21, 1.2], [0.56, 1.8], [0.61, 1.2], [0.985, 4]] as const) fx.brush(ctx, band(s), width, s > 0.9 ? deep : main);
    ctx.fillStyle = main;
    for (const row of [0.31, 0.43]) {
      for (const a of [-0.72, -0.4, 0.4, 0.72]) {
        ctx.beginPath();
        ctx.arc(x + a * half(row), top + height * row + Math.sqrt(1 - a * a) * 8, 2.6, 0, TAU);
        ctx.fill();
      }
    }
    for (const a of [-0.55, 0, 0.55]) fx.brush(ctx, [pt(x + a * half(0.62), top + height * 0.66), pt(x + a * half(0.8), top + height * 0.92)], 1.4, main);
  });
}

/** 一座小山自天而降，壓在對手頭頂；fall 是落下的時間 */
export function mountain(fx: Vfx, x: number, bottom: number, fall: number, life: number): void {
  const { rng } = fx;
  const { deep, main, light } = solidTone(fx, 'spike');
  const outline = [pt(-118, 4), pt(-96, -26), pt(-78, -34), pt(-58, -78), pt(-40, -88), pt(-22, -146), pt(-4, -168), pt(12, -142), pt(24, -128), pt(40, -84), pt(62, -70), pt(82, -30), pt(112, 2), pt(60, 16), pt(6, 10), pt(-54, 18)];
  const cracks = Array.from({ length: 12 }, () => {
    const s = rng.range(0.12, 0.86);
    const px = rng.range(-88, 88) * (1 - s);
    return [pt(px, -160 * s), pt(px + rng.range(2, 9), -160 * s + 16), pt(px + rng.range(4, 18), -160 * s + rng.range(26, 40))];
  });
  fx.add(life, (ctx, _, age) => {
    const drop = Math.min(1, age / fall) ** 2.2;
    ctx.translate(x, mix(-60, bottom, drop));
    ctx.globalAlpha = Math.min(1, age / 120, (life - age) / 320);
    const path = polygon(outline);
    ctx.fillStyle = light;
    ctx.fill(path);
    ctx.save();
    ctx.clip(path);
    ctx.fillStyle = main;
    const base = ctx.globalAlpha;
    ctx.globalAlpha = base * 0.55;
    ctx.fill(polygon([pt(-4, -168), pt(4, -110), pt(-10, -60), pt(16, 20), pt(140, 20), pt(140, -90)]));
    ctx.fill(polygon([pt(-58, -78), pt(-44, -40), pt(-52, 20), pt(-20, 20), pt(-26, -50)]));
    ctx.globalAlpha = base * 0.75;
    for (const line of cracks) fx.brush(ctx, line, 2.4, deep);
    ctx.restore();
    // 左右兩面各一筆，山腳留著枯筆
    fx.brush(ctx, outline.slice(0, 7).reverse(), 4, deep);
    fx.brush(ctx, outline.slice(6, 13), 5, deep);
    fx.brush(ctx, outline.slice(12), 2, deep);
  });
}

/** 金剛寺的器象一律古銅色：墨線勾勒，暗面疊一層赭 */
export const bronzeTone = (fx: Vfx): { line: string; fill: string; shade: string; shine: string } => (fx.palette.night
  ? { line: '#d9bd84', fill: '#6f512c', shade: '#4b361d', shine: '#a98147' }
  : { line: '#3a2714', fill: '#c0934f', shade: '#8a602c', shine: '#ecd199' });

/** 一節節疊起來的手指或手掌：先勾邊、填色，再在下緣壓一道暗面 */
export function mold(ctx: Context, path: Path2D, fill: string, line: string, width = 3): void {
  ctx.lineJoin = 'round';
  ctx.lineWidth = width;
  ctx.strokeStyle = line;
  ctx.fillStyle = fill;
  ctx.fill(path);
  ctx.stroke(path);
}

const PEAK = 372;
/** 一座以斧劈皴畫成的孤峰；山腳中點在畫布的 (240, PEAK + 20) */
export function paintPeak(fx: Vfx): HTMLCanvasElement {
  const { rng } = fx;
  // 夜裡整座山沉入暗處，只有輪廓與皴筆映著月色
  const { deep, main, light } = fx.palette.night ? { deep: '#9c8a68', main: '#292620', light: '#3b362c' } : TONES.spike;
  const image = surface(480, PEAK + 40);
  const left = [pt(-206, 0), pt(-176, -62), pt(-150, -84), pt(-128, -158), pt(-98, -180), pt(-78, -262), pt(-52, -286), pt(-30, -352), pt(-6, -PEAK)];
  const right = [pt(-6, -PEAK), pt(14, -340), pt(32, -296), pt(62, -262), pt(76, -196), pt(112, -160), pt(126, -96), pt(168, -58), pt(204, 0)];
  image.translate(240, PEAK + 20);
  image.fillStyle = light;
  image.fill(polygon([...left, ...right]));
  image.save();
  image.clip(polygon([...left, ...right]));
  image.fillStyle = main;
  image.globalAlpha = 0.6;
  image.fill(polygon([pt(-6, -PEAK), pt(8, -286), pt(-12, -226), pt(22, -150), pt(2, -84), pt(34, 0), pt(220, 0), pt(220, -PEAK)]));
  image.fill(polygon([pt(-78, -262), pt(-60, -190), pt(-82, -120), pt(-64, 0), pt(-116, 0), pt(-122, -96), pt(-98, -180)]));
  image.globalAlpha = 0.7;
  // 斧劈皴：順著山勢側鋒掃下
  for (let i = 0; i < 96; i++) {
    const h = rng.range(0.06, 0.95);
    const px = rng.range(-190, 190) * (1 - h);
    const long = rng.range(18, 46);
    image.fillStyle = deep;
    image.fill(tube([pt(px, -PEAK * h), pt(px + Math.sign(px) * long * 0.2, -PEAK * h + long * 0.5), pt(px + Math.sign(px) * long * 0.34, -PEAK * h + long)], [0.4, rng.range(0.8, 2.6), 0.2]));
  }
  image.restore();
  fx.brush(image, left, 4.5, deep);
  fx.brush(image, right, 6, deep);
  return image.canvas;
}

/** 一座孤峰自對手身後拔起，受拳勁貫穿後從中裂開，兩半各自滑落。strike 是拳到的時刻 */
export function sunder(fx: Vfx, x: number, facing: Facing, strike: number): void {
  const { rng } = fx;
  const TALL = PEAK;
  const FALL = 760;
  const image = paintPeak(fx);
  // 裂口自拳到之處往上竄到峰頂；兩半沿同一條鋸齒線分開
  const seam = [pt(26, 20), pt(-14, -46), pt(20, -104), pt(-20, -168), pt(16, -226), pt(-16, -290), pt(4, -340), pt(-6, -TALL - 16)];
  const halves = ([-1, 1] as const).map((sign) => ({ sign, clip: polygon([...seam, pt(sign * 240, -TALL - 16), pt(sign * 240, 20)]) }));
  const base = GROUND + 2;
  fx.add(strike + FALL, (ctx, _, age) => {
    const since = age - strike;
    const risen = easeOut(during(age, 0, strike * 0.7));
    const slide = during(since, 130, FALL) ** 1.8;
    ctx.beginPath();
    ctx.rect(x - 480, base - 460, 960, 460);
    ctx.clip();
    ctx.globalAlpha = Math.min(1, age / 160, (FALL - since) / 260) * 0.94;
    const jolt = since > 0 && since < 130 ? Math.sin(since / 9) * 3 : 0;
    for (const { sign, clip } of halves) {
      ctx.save();
      ctx.translate(x + sign * slide * 74 + jolt, base + (1 - risen) * TALL + slide * 210);
      ctx.rotate(sign * slide * 0.3);
      if (since > 0) ctx.clip(clip);
      ctx.drawImage(image, -240, -TALL - 20);
      ctx.restore();
    }
    if (since > 0 && since < 420) {
      ctx.translate(x + jolt, base);
      ctx.globalAlpha *= 1 - during(since, 160, 420);
      const drawn = partly(seam.slice(1, -1), since / 110);
      const gape = drawn.map((p, i) => ({ p, half: 11 * (1 - i / (seam.length - 2)) }));
      ctx.fillStyle = fx.palette.night ? '#12100d' : '#2c241b';
      ctx.fill(polygon([...gape.map(({ p, half }) => plus(p, -half, 0)), ...gape.map(({ p, half }) => plus(p, half, 0)).reverse()]));
    }
  }, 'back');
  for (let i = 0; i < 9; i++) {
    const h = rng.range(90, 330);
    const spot = pt(x + rng.range(-46, 46), base - h);
    fx.emit('rock', 'spike', spot, { vx: facing * rng.range(-0.04, 0.2), vy: -rng.range(0.02, 0.2), gravity: 0.0011, age: -(strike + 60 + h * 0.5), life: 760, size: rng.range(5, 12) });
  }
}

/** 降魔杵自天而降釘入地面；tall 是露出地面的高度 */
export function vajra(fx: Vfx, x: number, tall: number, delay: number, fall: number, life: number): void {
  const { line, fill, shade, shine } = bronzeTone(fx);
  const image = surface(120, 320);
  image.translate(60, 0);
  /** 左右對稱的輪廓：每項是半寬與高度 */
  const turned = (profile: [number, number][]): Path2D => polygon([...profile.map(([w, y]) => pt(-w, y)), ...profile.map(([w, y]) => pt(w, y)).reverse()]);
  const part = (path: Path2D, color = fill): void => {
    mold(image, path, color, line, 2.6);
    image.save();
    image.clip(path);
    image.globalAlpha = 0.75;
    image.fillStyle = shade;
    image.fillRect(6, 0, 60, 320);
    image.fillStyle = shine;
    image.fillRect(-9, 0, 3.4, 320);
    image.restore();
  };
  // 三稜杵尖
  part(turned([[24, 196], [27, 214], [15, 268], [1, 318]]));
  image.strokeStyle = line;
  image.lineWidth = 2;
  image.stroke(new Path2D('M0 200V306M-13 204L-4 290M13 204L4 290'));
  // 握柄：蓮座、束腰與圓珠
  part(turned([[18, 178], [32, 186], [30, 198], [20, 204]]));
  part(turned([[11, 132], [10, 156], [16, 180]]));
  part(turned([[14, 118], [20, 126], [20, 134], [14, 142]]));
  part(turned([[16, 84], [10, 100], [11, 120]]));
  part(turned([[20, 70], [32, 78], [30, 88], [18, 94]]));
  // 上端五股金剛：外側兩股向內收攏
  for (const sign of [-1, 1]) part(tube([pt(sign * 14, 74), pt(sign * 34, 48), pt(sign * 28, 22), pt(sign * 5, 6)], [6, 7, 5.5, 1.5]));
  part(turned([[2, 0], [8, 22], [6, 50], [10, 74]]));
  const sunk = 320 - tall;
  fx.add(life - delay, (ctx, _, age) => {
    const drop = Math.min(1, age / fall) ** 2;
    const since = age - fall;
    const quiver = since > 0 && since < 260 ? Math.sin(since / 11) * 0.022 * (1 - since / 260) : 0;
    ctx.translate(x, GROUND + 14);
    ctx.beginPath();
    ctx.rect(-90, -500, 180, 500);
    ctx.clip();
    ctx.globalAlpha = Math.min(1, (life - delay - age) / 300);
    if (since < 90) {
      ctx.fillStyle = shade;
      const trail = ctx.globalAlpha;
      ctx.globalAlpha = trail * 0.35 * Math.min(1, 1 - since / 90);
      for (const off of [-22, -4, 18]) ctx.fill(tube([pt(off, mix(-760, -tall, drop)), pt(off, mix(-560, -tall + 60, drop))], [0.2, 4]));
      ctx.globalAlpha = trail;
    }
    ctx.rotate(quiver);
    ctx.drawImage(image.canvas, -60, mix(-700, -320 + sunk, drop));
  }, 'front', delay);
}

/** 忿怒明王：正面、三目六臂的半身法相，自施法者身後現出 */
export function wrath(fx: Vfx, x: number, life: number): void {
  // 濃墨為底、泥金勾線，如紺紙金泥的佛畫
  const { line, fill, shade, shine } = { line: '#d3ac62', fill: '#3d3026', shade: '#281f18', shine: '#6d5232' };
  const fire = { main: '#7c3125', light: '#9c5a2c' };
  const eyes = '#ecdcb0';
  const [WIDE, TALL] = [520, 500];
  const image = surface(WIDE, TALL);
  image.lineCap = 'round';
  image.translate(WIDE / 2, TALL);
  const cast = (path: Path2D, color: string, edge: string, width: number): void => mold(image, path, color, edge, width * 0.62);
  /** 同一筆左右各畫一次 */
  const both = (draw: (sign: number) => void): void => {
    for (const sign of [-1, 1]) {
      image.save();
      image.scale(sign, 1);
      draw(sign);
      image.restore();
    }
  };
  const flesh = (path: Path2D, dark?: Path2D, width = 3): void => {
    cast( path, fill, line, width);
    if (!dark) return;
    image.save();
    image.clip(path);
    image.globalAlpha = 0.6;
    image.fillStyle = shade;
    image.fill(dark);
    image.restore();
  };
  const ink = (d: string, width: number, color = line): void => {
    image.strokeStyle = color;
    image.lineWidth = width * 0.62;
    image.stroke(new Path2D(d));
  };
  /** 一條手臂：肩、上臂、肘、前臂、腕，再接上握緊的拳 */
  const arm = (shoulder: Point, elbow: Point, wrist: Point, held?: () => void): void => {
    const upper = tube([shoulder, between(shoulder, elbow, 0.45), elbow], [25, 27, 16]);
    const fore = tube([elbow, between(elbow, wrist, 0.35), wrist], [17, 21, 11.5]);
    const under = (a: Point, b: Point): Path2D => tube([plus(a, 6, 13), plus(between(a, b, 0.5), 5, 15), plus(b, 4, 9)], [9, 12, 7]);
    flesh(upper, under(shoulder, elbow));
    flesh(fore, under(elbow, wrist));
    const angle = Math.atan2(wrist.y - elbow.y, wrist.x - elbow.x);
    for (const [at, half] of [[0.86, 15], [0.42, 25]] as const) {
      const from = at > 0.5 ? elbow : shoulder;
      const to = at > 0.5 ? wrist : elbow;
      const spot = between(from, to, at);
      const turn = Math.atan2(to.y - from.y, to.x - from.x);
      image.save();
      image.translate(spot.x, spot.y);
      image.rotate(turn);
      const cuff = new Path2D();
      cuff.roundRect(-5, -half, 10, half * 2, 4);
      cast( cuff, shine, line, 2.2);
      image.restore();
    }
    image.save();
    image.translate(wrist.x, wrist.y);
    image.rotate(angle);
    image.save();
    image.rotate(-angle);
    held?.();
    image.restore();
    flesh(new Path2D('M-4 -14C4 -21 22 -22 30 -15C36 -8 36 10 30 16C22 22 4 20 -4 13Z'), new Path2D('M0 6H40V24H0Z'), 2.8);
    for (const y of [-8, 1, 9]) ink(`M17 ${y}H33`, 2);
    ink('M8 -15C15 -9 16 2 11 10', 2.2);
    image.restore();
  };
  const prong = (): void => {
    for (const end of [-1, 1]) {
      const claws = new Path2D();
      claws.addPath(tube([pt(2, end * 14), pt(-15, end * 34), pt(-3, end * 58)], [4, 5, 1]));
      claws.addPath(tube([pt(2, end * 14), pt(19, end * 34), pt(7, end * 58)], [4, 5, 1]));
      claws.addPath(tube([pt(2, end * 12), pt(2, end * 40), pt(2, end * 66)], [5, 5, 1]));
      cast( claws, shine, line, 2.2);
    }
  };
  const blade = (): void => {
    cast( polygon([pt(-7, -10), pt(-10, -92), pt(2, -122), pt(14, -92), pt(11, -10)]), shine, line, 2.4);
    ink('M2 -14V-108', 1.8);
    cast( polygon([pt(-20, -20), pt(24, -20), pt(17, -10), pt(-13, -10)]), fill, line, 2.2);
  };

  // 飄帶自肩後繞過頭頂，兩端垂在臂外
  both(() => {
    const scarf = tube([pt(70, -236), pt(150, -268), pt(176, -196), pt(150, -130), pt(186, -70), pt(170, -14)], [5, 9, 11, 9, 11, 1]);
    cast( scarf, fire.main, line, 2.2);
  });
  both((sign) => arm(pt(62, -238), pt(128, -286), pt(150, -352), sign > 0 ? blade : prong));
  both(() => arm(pt(68, -218), pt(146, -218), pt(204, -262)));
  // 身軀：寬肩、胸肌與束腰
  both(() => {
    flesh(new Path2D('M-1 -262C30 -262 66 -256 88 -234C96 -204 82 -164 66 -130C58 -100 60 -60 66 0H-1Z'), new Path2D('M58 -250C74 -200 48 -170 42 -130C36 -90 44 -50 46 0H120V-250Z'));
    ink('M4 -192C28 -178 60 -182 72 -206', 3);
    ink('M10 -160C24 -152 36 -152 46 -158M10 -134C22 -127 32 -127 42 -132M9 -108C20 -102 30 -102 38 -106', 2);
  });
  image.fillStyle = fill;
  image.fillRect(-2.5, -258, 5, 258);
  ink('M0 -232V-90', 2.2);
  both(() => arm(pt(74, -222), pt(106, -146), pt(42, -116)));
  // 瓔珞
  ink('M-58 -250C-40 -204 40 -204 58 -250', 7);
  ink('M-58 -250C-40 -204 40 -204 58 -250', 3.4, shine);
  for (const [px, py] of [[-34, -224], [0, -212], [34, -224]] as const) {
    const bead = new Path2D();
    bead.arc(px, py, px ? 5.5 : 8.5, 0, TAU);
    cast( bead, px ? line : fire.main, line, 2);
  }
  // 頭：焰髮、五官
  for (const [px, lean, tall] of [[-34, -26, 34], [34, 26, 34], [-20, -15, 50], [20, 15, 50], [0, 0, 64]] as const) {
    cast( tube([pt(px, -334), pt(px + lean * 0.8, -346 - tall * 0.4), pt(px + lean * 0.6, -346 - tall)], [13, 10, 0.5]), Math.abs(px) === 20 ? fire.light : fire.main, line, 2.4);
  }
  both(() => flesh(new Path2D('M36 -306C48 -314 52 -296 47 -280C45 -262 38 -258 35 -270Z'), undefined, 2.6));
  flesh(new Path2D('M-40 -322C-38 -344 38 -344 40 -322C43 -298 40 -274 28 -258C18 -246 -18 -246 -28 -258C-40 -274 -43 -298 -40 -322Z'), new Path2D('M20 -345C34 -310 22 -280 8 -246H60V-345Z'));
  const crown = new Path2D('M-43 -324C-20 -334 20 -334 43 -324L41 -336C32 -350 26 -346 22 -356C14 -348 8 -352 0 -366C-8 -352 -14 -348 -22 -356C-26 -346 -32 -350 -41 -336Z');
  cast( crown, shine, line, 2.6);
  both(() => {
    // 倒豎的濃眉壓著怒目
    image.fillStyle = line;
    image.fill(new Path2D('M4 -299C14 -306 26 -315 37 -316C36 -307 24 -300 6 -293Z'));
    cast( new Path2D('M8 -290C16 -298 27 -299 33 -294C28 -286 15 -284 8 -290Z'), eyes, line, 2);
    image.fillStyle = shade;
    image.beginPath();
    image.arc(20, -291.5, 3.4, 0, TAU);
    image.fill();
    ink('M8 -274C14 -272 24 -270 30 -262', 2.2);
  });
  ink('M-4 -294L-9 -276C-6 -271 6 -271 9 -276L4 -294', 2.4);
  cast( new Path2D('M0 -320C5 -313 5 -307 0 -301C-5 -307 -5 -313 0 -320Z'), fire.main, line, 1.8);
  // 下抿的嘴與兩枚獠牙
  cast( new Path2D('M-19 -255C-13 -266 13 -266 19 -255C11 -260 -11 -260 -19 -255Z'), eyes, line, 2.4);
  both(() => cast(new Path2D('M9 -260L13 -271L16 -257Z'), eyes, line, 1.4));
  ink('M-7 -251C-3 -249 3 -249 7 -251', 2.4);
  // 腰以下漸漸隱去，不與身前的人相疊
  const veil = image.createLinearGradient(0, -150, 0, -40);
  veil.addColorStop(0, 'rgba(0,0,0,0)');
  veil.addColorStop(1, 'rgba(0,0,0,1)');
  image.globalCompositeOperation = 'destination-out';
  image.fillStyle = veil;
  image.fillRect(-WIDE / 2, -150, WIDE, 150);

  fx.add(life, (ctx, _, age) => {
    const shown = easeOut(Math.min(1, age / 260));
    const grown = mix(0.7, 0.86, shown);
    ctx.translate(x, GROUND);
    ctx.scale(grown, grown);
    ctx.globalAlpha = Math.min(shown, (life - age) / 320) * 0.95;
    ctx.drawImage(image.canvas, -WIDE / 2, -TALL + (1 - shown) * 40);
  }, 'back');
}

/** 金剛身後的火輪：一圈細環，外緣一枚枚火焰紋 */
export function halo(fx: Vfx, at: Point, radius: number, life: number): void {
  const { line, fill, shine } = bronzeTone(fx);
  const fire = solidTone(fx, 'fire');
  const COUNT = 18;
  fx.add(life, (ctx, _, age) => {
    ctx.translate(at.x, at.y);
    ctx.rotate(fx.calm ? 0 : age / 5200);
    ctx.globalAlpha = Math.min(1, (life - age) / 320) * 0.85;
    for (let i = 0; i < COUNT; i++) {
      const open = easeOut(during(age, i * 14, i * 14 + 220));
      if (open <= 0) continue;
      ctx.save();
      ctx.rotate((i / COUNT) * TAU);
      const tall = (i % 2 ? 34 : 50) * open + Math.sin(age / 80 + i) * 3;
      const tongue = tube([pt(-4, -radius), pt(5, -radius - tall * 0.45), pt(-3, -radius - tall)], [9, 6.5, 0.2]);
      mold(ctx, tongue, i % 2 ? fire.light : fire.main, line, 1.8);
      ctx.restore();
    }
    const drawn = easeOut(Math.min(1, age / 300)) * TAU;
    for (const [r, width, color] of [[radius, 7, line], [radius, 3.6, fill], [radius - 12, 1.8, shine]] as const) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, drawn);
      ctx.stroke();
    }
  }, 'back');
}

/** 拳勁破空：數道彎月狀的氣浪往前推開 */
export function shockwave(fx: Vfx, at: Point, facing: Facing, reach: number): void {
  const { deep, main } = fx.tone('spike');
  for (const i of [0, 1, 2]) {
    fx.add(360, (ctx, t) => {
      const go = easeOut(t);
      ctx.translate(at.x + facing * go * reach * (0.55 + i * 0.3), at.y);
      ctx.scale(facing, 1);
      ctx.globalAlpha = (1 - t) * (0.95 - i * 0.2);
      const tall = (54 + i * 20) * (0.5 + go * 0.75);
      const bow = [-1, -0.55, 0, 0.55, 1].map((s) => pt(-(s * s) * tall * 0.62, s * tall));
      ctx.fillStyle = i % 2 ? main : deep;
      ctx.fill(tube(bow, [0.2, 6, 10 - i * 2, 6, 0.2].map((w) => w * (1 - t * 0.6))));
    }, 'front', i * 45);
  }
}

/** 地面沿一線崩裂，石板次第掀起 */
export function rupture(fx: Vfx, from: number, to: number, travel: number): void {
  const { rng } = fx;
  const { deep, main, light } = solidTone(fx, 'spike');
  const count = Math.max(4, Math.round(Math.abs(to - from) / 34));
  const line = Array.from({ length: count + 1 }, (_, i) => pt(mix(from, to, i / count), GROUND + 8 + (i % 2 ? 7 : -5) + rng.range(-3, 3)));
  fx.add(travel + 1100, (ctx, _, age) => {
    ctx.globalAlpha = Math.min(1, (travel + 1100 - age) / 500) * 0.85;
    const drawn = partly(line, Math.min(1, age / travel));
    ctx.fillStyle = deep;
    ctx.fill(tube(drawn, drawn.map((_, i) => 4.4 * (1 - (i / (count + 1)) * 0.8))));
  }, 'ground');
  for (let i = 1; i <= count; i++) {
    const spot = line[i]!;
    const [tall, half, lean] = [rng.range(28, 58) * (1 - (i / count) * 0.45), rng.range(11, 18), Math.sign(to - from) * rng.range(8, 24)];
    const life = 560;
    fx.add(life, (ctx, t, age) => {
      // 掀起、頓一下再落回
      const up = easeOut(Math.min(1, age / 110)) * (1 - during(t, 0.5, 1) ** 2);
      const at = (a: number, s: number): Point => pt(spot.x + a * half + lean * s * up, spot.y - tall * s * up);
      const slab = [at(-1, 0), at(-0.8, 0.8), at(-0.1, 1), at(0.85, 0.66), at(1, 0)];
      ctx.globalAlpha = Math.min(1, (1 - t) * 4);
      mold(ctx, polygon(slab), light, deep, 2);
      ctx.fillStyle = main;
      ctx.fill(polygon([at(0.1, 0), at(-0.1, 1), at(0.85, 0.66), at(1, 0)]));
    }, i % 2 ? 'front' : 'back', (i / count) * travel);
    if (i % 2) fx.emit('rock', 'spike', spot, { vx: rng.range(-0.08, 0.08), vy: -rng.range(0.2, 0.38), gravity: 0.0013, age: -(i / count) * travel, life: 560, size: rng.range(2.5, 5) });
  }
}

// ---- 水與冰 ----

/** 一道浪貼地推進：浪頭捲起，浪身三筆水紋 */
export function wave(fx: Vfx, from: number, to: number, height: number, travel: number, style: EffectStyle, layer: Layer = 'front', delay = 0): void {
  const { deep, main, light } = solidTone(fx, style);
  const facing = Math.sign(to - from);
  const life = travel + 260;
  const crest = [pt(-190, 4), pt(-120, -0.22), pt(-62, -0.6), pt(-18, -0.94), pt(20, -1), pt(46, -0.82), pt(46, -0.6), pt(30, -0.52)];
  fx.add(life, (ctx, _, age) => {
    const go = Math.min(1, age / travel);
    // 起於無，中途最高，過了對手便塌下
    const tall = height * easeOut(Math.min(1, go * 2.2)) * (1 - during(age, travel, life) * 0.75);
    const roll = Math.sin(age / 70) * 3;
    const place = ({ x, y }: Point, down = 0): Point => pt(x + (y < -0.5 ? roll : 0), y > 0 ? 6 : y * tall * (1 - down) + down * 6);
    ctx.translate(mix(from, to, go) - facing * 20, GROUND + 6);
    ctx.scale(facing, 1);
    const fade = Math.min(1, age / 90, (life - age) / 240);
    const top = crest.map((p) => place(p));
    const belly = [pt(16, -tall * 0.34), pt(24, -tall * 0.1), pt(66, 3), pt(34, 12), pt(2, 5), pt(-40, 12), pt(-84, 4), pt(-130, 9), pt(-186, 5)];
    ctx.globalAlpha = fade * 0.62;
    ctx.fillStyle = main;
    const water = new Path2D();
    [...top, ...belly].forEach((p, i, all) => {
      const next = all[i + 1];
      if (i === 0) water.moveTo(p.x, p.y);
      else if (next) water.quadraticCurveTo(p.x, p.y, (p.x + next.x) / 2, (p.y + next.y) / 2);
      else water.lineTo(p.x, p.y);
    });
    ctx.fill(water);
    ctx.globalAlpha = fade * 0.75;
    fx.brush(ctx, crest.slice(0, 5).map((p) => place(p, 0.22)), 5, light);
    fx.brush(ctx, crest.slice(0, 5).map((p) => plus(place(p, 0.46), 6, 0)), 3, light);
    ctx.globalAlpha = fade * 0.9;
    fx.brush(ctx, top, 4.4, deep);
    fx.brush(ctx, crest.slice(1, 5).map((p) => plus(place(p, 0.34), 2, 0)), 1.8, deep);
    fx.brush(ctx, crest.slice(1, 5).map((p) => plus(place(p, 0.62), 10, 0)), 1.5, deep);
    // 浪尖碎開的幾點白沫
    ctx.fillStyle = light;
    for (let i = 0; i < 5; i++) {
      const spot = top[4 + (i % 3)]!;
      ctx.beginPath();
      ctx.arc(spot.x + 8 + i * 5, spot.y - 7 + ((i * 7 + age / 26) % 22), 2.6 - i * 0.3, 0, TAU);
      ctx.fill();
    }
  }, layer, delay);
}

/** 水漫全場：前後兩層水面，浪紋各自起伏 */
export function sea(fx: Vfx, depth: number, life: number, style: EffectStyle = 'water'): void {
  const { deep, main, light } = solidTone(fx, style);
  for (const [layer, height, base, phase] of [['back', depth, GROUND + 2, 0], ['front', depth * 0.62, GROUND + 30, 2.4]] as const) {
    fx.add(life, (ctx, _, age) => {
      const level = height * easeOut(Math.min(1, age / 620)) * (1 - during(age, life - 460, life) ** 2);
      const top = Array.from({ length: 24 }, (_, i) => {
        const x = -30 + i * 50;
        return pt(x, base - level + (Math.sin(x / 74 + age / 170 + phase) * 8 + Math.sin(x / 31 - age / 120) * 3) * Math.min(1, level / 24));
      });
      ctx.globalAlpha = layer === 'back' ? 0.72 : 0.6;
      ctx.fillStyle = main;
      ctx.fill(polygon([...top, pt(STAGE.width + 60, STAGE.height + 60), pt(-60, STAGE.height + 60)]));
      ctx.globalAlpha = Math.min(1, level / 20) * 0.85;
      fx.brush(ctx, top, 3.6, deep);
      for (const [down, width, color] of [[9, 2.6, light], [20, 1.5, deep]] as const) {
        for (let i = 1; i + 4 < top.length; i += 6) fx.brush(ctx, top.slice(i, i + 5).map((p) => plus(p, down * 1.4, down)), width, color);
      }
    }, layer);
  }
}

/** 遮天巨浪：先立起，再橫掃，浪頭如爪，最後整面拍下 */
export function greatWave(fx: Vfx, from: number, to: number, height: number, rise: number, sweep: number, crash: number): void {
  const { rng } = fx;
  const { deep, main, light } = solidTone(fx, 'water');
  const foam = fx.palette.night ? '#c3d6d6' : '#f1f3ea';
  const facing = Math.sign(to - from);
  const life = rise + sweep + crash;
  // 以浪高為單位：外緣由浪尾到浪尖，內緣由浪尖回到浪腳
  const outer = [pt(-1.5, 0.04), pt(-1.12, -0.16), pt(-0.78, -0.44), pt(-0.46, -0.78), pt(-0.12, -0.99), pt(0.2, -1), pt(0.45, -0.85), pt(0.56, -0.62)];
  const inner = [pt(0.42, -0.68), pt(0.24, -0.74), pt(0.08, -0.62), pt(0, -0.42), pt(0.04, -0.2), pt(0.24, 0.04)];
  const claws = Array.from({ length: 17 }, (_, i) => ({ s: 0.42 + (i / 16) * 0.58, reach: rng.range(0.075, 0.15), bend: rng.range(0.4, 0.9), phase: rng.range(0, TAU) }));
  const spray = Array.from({ length: 22 }, () => ({ x: rng.range(-0.3, 0.7), y: rng.range(-1.12, -0.7), size: rng.range(1.6, 4.6), phase: rng.range(0, TAU) }));
  const on = (line: Point[], s: number): Point => {
    const at = clamp(s, 0, 0.9999) * (line.length - 1);
    return between(line[Math.floor(at)]!, line[Math.floor(at) + 1]!, at % 1);
  };
  fx.add(life, (ctx, _, age) => {
    const up = easeOut(Math.min(1, age / rise));
    const go = during(age, rise * 0.55, rise + sweep) ** 1.7;
    const fall = during(age, rise + sweep, life) ** 1.8;
    ctx.translate(mix(from, to, go), GROUND + 34);
    ctx.scale(facing, 1);
    const tall = height * (0.12 + up * 0.88);
    // 拍下時浪頂往前栽，浪身跟著塌
    const place = ({ x, y }: Point): Point => {
      const high = Math.max(0, -y);
      const swell = Math.sin(age / 150 + x * 3) * 4 * high;
      return pt(x * height * 0.86 + high * high * height * (go * 0.12 + fall * 0.62) + swell, y * tall * (1 - fall * 0.78 * high));
    };
    const [edge, belly] = [outer.map(place), inner.map(place)];
    ctx.globalAlpha = Math.min(1, age / 160, (life - age) / 130) * 0.93;
    const body = new Path2D();
    const all = [...edge, ...belly];
    body.moveTo(all[0]!.x, all[0]!.y);
    all.slice(1).forEach((p, i) => {
      const next = all[i + 2];
      if (next) body.quadraticCurveTo(p.x, p.y, (p.x + next.x) / 2, (p.y + next.y) / 2);
      else body.lineTo(p.x, p.y);
    });
    body.closePath();
    ctx.fillStyle = main;
    ctx.fill(body);
    // 浪腹的水紋順著卷勢，一道深一道淺
    ctx.save();
    ctx.clip(body);
    for (let i = 0; i < 7; i++) {
      const mixin = 0.12 + i * 0.125;
      const stripe = [0, 0.22, 0.44, 0.66, 0.84, 1].map((s) => place(between(on(outer, s), on([...inner].reverse(), s), mixin)));
      fx.brush(ctx, stripe, i % 2 ? 11 : 6, i % 2 ? light : deep, i % 2 ? 0.62 : 0.85);
    }
    ctx.restore();
    fx.brush(ctx, edge, 7, deep);
    fx.brush(ctx, belly, 4.5, deep);
    // 浪頭的爪狀白沫
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = deep;
    ctx.fillStyle = foam;
    for (const { s, reach, bend, phase } of claws) {
      const root = place(on(outer, s));
      const length = reach * height * (0.4 + up * 0.6) * (0.92 + Math.sin(age / 90 + phase) * 0.08);
      const angle = mix(-0.7, 1.75, during(s, 0.42, 1));
      const hook = tube([plus(root, -Math.cos(angle) * 9, -Math.sin(angle) * 9), plus(root, Math.cos(angle) * length * 0.55, Math.sin(angle) * length * 0.55), plus(root, Math.cos(angle + bend) * length, Math.sin(angle + bend) * length)], [length * 0.3, length * 0.2, 0.4]);
      ctx.stroke(hook);
      ctx.fill(hook);
    }
    for (const { x, y, size, phase } of spray) {
      const p = place(pt(x + 0.08 + Math.sin(age / 260 + phase) * 0.03, y + Math.cos(age / 200 + phase) * 0.03));
      ctx.beginPath();
      ctx.arc(p.x, p.y - 8, size * up, 0, TAU);
      ctx.fill();
    }
  });
}

/** 巨浪拍落後，海水繞著對手旋成一道水龍捲：上寬下窄，前後兩面分開畫，人被捲在當中 */
export function whirl(fx: Vfx, body: Body, height: number, life: number, style: 'water' | 'fire' = 'water'): void {
  const { rng } = fx;
  const { deep, main, light } = solidTone(fx, style);
  const foam = style === 'fire' ? (fx.palette.night ? '#d79a58' : '#f3dfb4') : fx.palette.night ? '#a9c6c8' : '#eef4ef';
  const COUNT = 48;
  const bands = Array.from({ length: COUNT }, (_, i) => ({
    s: (i + rng.range(0, 0.7)) / COUNT, start: rng.range(0, TAU), long: rng.range(1.8, 3.2), thick: rng.range(9, 20), speed: rng.range(0.85, 1.25), color: [main, light, main, deep, foam][i % 5]!,
  }));
  const radius = (s: number): number => 48 + s ** 1.4 * 104;
  for (const front of [false, true]) {
    fx.add(life, (ctx, t, age) => {
      const up = easeOut(during(t, 0, 0.24)) * height;
      const loose = during(t, 0.76, 1);
      ctx.globalAlpha = Math.min(1, age / 100, (1 - loose) * 1.4) * (front ? 0.9 : 0.8);
      for (const { s, start, long, thick, speed, color } of bands) {
        const turn = start + (age / 1000) * 11 * speed * (1.3 - s * 0.5);
        const reach = radius(s) * (1 + loose * 0.5);
        const cx = body.x + Math.sin(age / 210 + s * 2.6) * 13 * s;
        const cy = GROUND + 4 - up * s + loose * s * 40;
        // 一圈水紋分成前後兩半：sin 大於零的在人身前
        let run: Point[] = [];
        const flush = (): void => {
          if (run.length > 2) {
            const weight = thick * (0.55 + s * 0.6);
            ctx.fillStyle = color;
            ctx.fill(tube(run, run.map((_, i) => 0.4 + Math.sin((i / (run.length - 1)) * Math.PI) * weight * 0.5)));
          }
          run = [];
        };
        for (let i = 0; i <= 12; i++) {
          const angle = turn + (i / 12) * long;
          if (Math.sin(angle) > 0 === front) run.push(pt(cx + Math.cos(angle) * reach, cy + Math.sin(angle) * reach * 0.24 - (i / 12) * 9));
          else flush();
        }
        flush();
      }
    }, front ? 'front' : 'back');
  }
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? 1 : -1;
    fx.emit(style === 'fire' ? 'flame' : 'drop', style, pt(body.x + side * 80, GROUND - rng.range(0.3, 0.95) * height), { vx: side * rng.range(0.1, 0.26), vy: -rng.range(0.05, 0.2), gravity: 0.0009, age: -life * (0.2 + i * 0.045), life: 460, size: rng.range(2.2, 4.4) });
  }
}

/** 一枚冰稜：直立的多面晶體 */
function crystal(ctx: Context, fx: Vfx, base: Point, height: number, half: number, lean: number, fade: number): void {
  const { deep, main, light, core } = solidTone(fx, 'ice');
  const at = (a: number, s: number): Point => pt(base.x + lean * s + a * half, base.y - height * s);
  const face = [at(-1, 0), at(-1.05, 0.62), at(-0.25, 1), at(0.9, 0.7), at(1, 0)];
  ctx.globalAlpha = fade * 0.58;
  ctx.fillStyle = light;
  ctx.fill(polygon(face));
  ctx.fillStyle = main;
  ctx.globalAlpha = fade * 0.4;
  ctx.fill(polygon([at(0.2, 0), at(0.15, 0.66), at(-0.25, 1), at(0.9, 0.7), at(1, 0)]));
  ctx.globalAlpha = fade * 0.9;
  fx.brush(ctx, [face[2]!, face[1]!, face[0]!], 2.6, deep);
  fx.brush(ctx, [face[2]!, face[3]!, face[4]!], 2, deep);
  fx.brush(ctx, [face[2]!, at(0.15, 0.66), at(0.2, 0)], 1.2, deep);
  fx.brush(ctx, [at(-0.72, 0.56), at(-0.7, 0.4), at(-0.72, 0.18)], 2, core);
}

/** 冰封：數枚冰稜由腳下合攏，把人凍在其中 */
export function iceTomb(fx: Vfx, { x, chest }: Body, life: number): void {
  const height = GROUND - chest.y + 92;
  const parts: [dx: number, tall: number, half: number, lean: number, delay: number, layer: Layer][] = [
    [-8, 1, 34, 6, 0, 'back'], [-40, 0.66, 20, -12, 70, 'front'], [34, 0.78, 24, 10, 110, 'front'], [-4, 0.92, 32, -4, 170, 'front'], [58, 0.4, 14, 16, 220, 'front'], [-62, 0.34, 12, -14, 240, 'front'],
  ];
  for (const [dx, tall, half, lean, delay, layer] of parts) {
    fx.add(life - delay, (ctx, _, age) => crystal(ctx, fx, pt(x + dx, GROUND + 8), height * tall * easeOut(Math.min(1, age / 170)), half, lean, Math.min(1, (life - delay - age) / 180)), layer, delay);
  }
}

/** 霜痕由施法者腳下一路延伸，冰稜隨之次第拔起 */
export function frostRoad(fx: Vfx, from: number, to: number, travel: number): void {
  const { rng } = fx;
  const count = 11;
  for (let i = 0; i < count; i++) {
    const s = i / (count - 1);
    const life = 760 + s * 160;
    const base = pt(mix(from, to, s) + rng.range(-8, 8), GROUND + (i % 2 ? 12 : 2));
    const [height, lean, half] = [mix(26, 74, s) * rng.range(0.8, 1.15), Math.sign(to - from) * rng.range(6, 18), rng.range(7, 11) + s * 4];
    fx.add(life, (ctx, _, age) => crystal(ctx, fx, base, height * easeOut(Math.min(1, age / 130)), half, lean, Math.min(1, (life - age) / 260)), i % 2 ? 'front' : 'back', s * travel);
  }
  const { main } = fx.tone('ice');
  fx.add(travel + 700, (ctx, t, age) => {
    ctx.globalAlpha = Math.min(1, (1 - t) * 2) * 0.55;
    const end = mix(from, to, Math.min(1, age / travel));
    for (const [dy, width] of [[4, 5], [11, 3]] as const) fx.brush(ctx, [pt(from, GROUND + dy), pt((from + end) / 2, GROUND + dy + 3), pt(end + 0.1, GROUND + dy)], width, main);
  }, 'ground');
}

// ---- 火與丹 ----

/** 一叢火舌自地而起：外層硃砂，內層藤黃，頂端隨風偏 */
export function flames(fx: Vfx, x: number, width: number, height: number, life: number, count = 7): void {
  const { rng } = fx;
  const { deep, main, light } = solidTone(fx, 'fire');
  for (let i = 0; i < count; i++) {
    const across = (i + 0.5) / count - 0.5;
    const [tall, half, phase, delay] = [height * (1 - Math.abs(across) * 0.9) * (i % 2 ? 0.62 : 1) * rng.range(0.8, 1.15), rng.range(5.5, 9) * (width / 150 + 0.35), rng.range(0, TAU), Math.abs(across) * 160];
    const base = pt(x + across * width, GROUND + (i % 2 ? 10 : 2));
    fx.add(life - delay, (ctx, t, age) => {
      const up = tall * easeOut(Math.min(1, t * 4)) * (1 - during(t, 0.6, 1) * 0.5) * (0.92 + Math.sin(age / 60 + phase) * 0.08);
      const sway = (s: number) => Math.sin(age / 105 + phase + s * 3.4) * 17 * s;
      const tongue = (part: number, thick: number) => tube([0, 0.3, 0.62, 1].map((s) => pt(base.x + sway(s) - across * 26 * s, base.y - up * part * s)), [0.3, 1, 0.5, 0.02].map((w) => w * thick));
      ctx.globalAlpha = Math.min(1, (1 - t) * 2.4) * 0.86;
      const outer = tongue(1, half);
      ctx.fillStyle = main;
      ctx.fill(outer);
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = deep;
      ctx.stroke(outer);
      ctx.fillStyle = light;
      ctx.fill(tongue(0.6, half * 0.5));
    }, i % 2 ? 'front' : 'back', delay);
  }
}

/** 三足丹鼎懸在身前，鼎下一簇火；opened 之後鼎蓋掀起 */
export function cauldron(fx: Vfx, at: Point, life: number, opened: number): void {
  const { deep, main, light } = solidTone(fx, 'slash');
  const fire = solidTone(fx, 'fire');
  fx.add(life, (ctx, _, age) => {
    const shown = easeOut(Math.min(1, age / 220));
    const lid = easeOut(during(age, opened, opened + 140));
    // 開爐前鼎身隱隱震動
    const rattle = Math.sin(age / 14) * 1.3 * during(age, opened - 220, opened) * (1 - lid);
    ctx.translate(at.x + rattle, at.y);
    ctx.scale(0.85 + shown * 0.35, 0.85 + shown * 0.35);
    ctx.globalAlpha = Math.min(shown, (life - age) / 240);
    const line = (points: Point[], width: number) => fx.brush(ctx, points, width, deep);
    for (const leg of [-1, 1]) {
      ctx.fillStyle = main;
      const foot = tube([pt(leg * 22, 14), pt(leg * 28, 32), pt(leg * 25, 50)], [5, 3.6, 3]);
      ctx.fill(foot);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = deep;
      ctx.stroke(foot);
    }
    const belly = new Path2D('M-34 -14C-42 6 -28 26 0 26C28 26 42 6 34 -14Z');
    ctx.fillStyle = main;
    ctx.fill(belly);
    ctx.lineWidth = 2;
    ctx.strokeStyle = deep;
    ctx.stroke(belly);
    ctx.fillStyle = light;
    ctx.fill(new Path2D('M-31 -9C-36 6 -26 18 -12 22C-22 14 -27 4 -26 -9Z'));
    line([pt(-37, -1), pt(0, 5), pt(37, -1)], 1.6);
    for (const a of [-24, -12, 0, 12, 24]) line([pt(a - 3, -9), pt(a + 3, -9), pt(a + 3, -4), pt(a - 1, -4)], 1.3);
    for (const ear of [-1, 1]) line([pt(ear * 30, -14), pt(ear * 40, -22), pt(ear * 38, -34), pt(ear * 28, -30), pt(ear * 28, -16)], 3);
    // 鼎下的火舔著鼎腹
    for (const i of [-1, 1, 0]) {
      const lick = Math.sin(age / 70 + i * 2) * 4;
      ctx.fillStyle = i ? fire.main : fire.light;
      ctx.fill(tube([pt(i * 9, 51), pt(i * 13 - lick * 0.3, 40), pt(i * 10 + lick * 0.5, 28), pt(i * 14 + lick, i ? 13 : 19)], [2.4, 5.6, 2.8, 0.2]));
    }
    const rim = tube([pt(-37, -15), pt(0, -13), pt(37, -15)], [3, 3.4, 3]);
    ctx.fillStyle = main;
    ctx.fill(rim);
    ctx.lineWidth = 1.4;
    ctx.stroke(rim);
    ctx.save();
    ctx.translate(-lid * 26, -17 - lid * 22);
    ctx.rotate(-lid * 0.5);
    const cover = new Path2D('M-29 0C-24 -13 24 -13 29 0Z');
    ctx.fillStyle = light;
    ctx.fill(cover);
    ctx.stroke(cover);
    ctx.beginPath();
    ctx.arc(0, -14, 4, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });
}

/** 幾枚火或氣的光點繞著身體收攏上升，最後沒入體內 */
export function infuse(fx: Vfx, { x, chest }: Body, style: EffectStyle, count: number, life: number): void {
  const { deep, main, light } = fx.tone(style);
  for (let i = 0; i < count; i++) {
    const phase = (i / count) * TAU;
    for (const layer of ['front', 'back'] as const) {
      fx.add(life, (ctx, t) => {
        const spot = (s: number): Point => {
          const angle = phase + s * TAU * 1.35;
          return pt(x + Math.cos(angle) * 66 * (1 - s * 0.72), mix(GROUND - 8, chest.y, s) + Math.sin(angle) * 12);
        };
        // 轉到身後時畫在人物後面
        if (Math.sin(phase + t * TAU * 1.35) > 0 !== (layer === 'front')) return;
        ctx.globalAlpha = linger(t, 0.12, 0.14);
        const trail = [0.13, 0.08, 0.04, 0].map((back) => spot(Math.max(0, t - back)));
        ctx.fillStyle = i % 2 ? main : deep;
        ctx.fill(tube(trail, [0.2, 1.8, 3.2, 4.2]));
        ctx.fillStyle = light;
        ctx.beginPath();
        ctx.arc(trail[3]!.x, trail[3]!.y, 2.2, 0, TAU);
        ctx.fill();
      }, layer);
    }
  }
}

// ---- 木 ----

/** 身後一株枯木伸枝，隨後抽芽開花 */
export function tree(fx: Vfx, { x, facing }: Body, life: number, blossom: number, lush = 3): void {
  const { rng } = fx;
  const { main, light } = fx.tone('vine');
  const { deep } = fx.tone('spark');
  const petal = fx.tone('charm');
  const root = pt(x - facing * 74, GROUND + 4);
  const at = (dx: number, dy: number): Point => pt(root.x + facing * dx, root.y - dy);
  const boughs: { points: Point[]; width: number; delay: number }[] = [
    { points: [at(-8, 0), at(0, 34), at(-14, 62), at(-2, 104), at(-12, 130), at(10, 168), at(8, 192), at(34, 228)], width: 17, delay: 0 },
    { points: [at(-3, 100), at(-30, 122), at(-34, 150), at(-56, 172), at(-54, 194), at(-78, 214)], width: 9, delay: 150 },
    { points: [at(0, 152), at(26, 160), at(42, 182), at(74, 180), at(90, 200), at(118, 214)], width: 8, delay: 210 },
    { points: [at(56, 181), at(86, 170), at(122, 176)], width: 4, delay: 290 },
    { points: [at(18, 206), at(12, 242), at(-10, 262)], width: 5, delay: 270 },
    { points: [at(-42, 182), at(-26, 214), at(-32, 240)], width: 4, delay: 270 },
  ];
  const buds = boughs.slice(1).flatMap(({ points }) => points.slice(1).flatMap((p) => Array.from({ length: lush }, () => ({
    at: plus(p, rng.range(-5, 5) * lush, rng.range(-4.4, 3) * lush), size: rng.range(3.4, 6), turn: rng.range(0, TAU), delay: blossom + rng.range(0, 260), leaf: rng.chance(0.55),
  }))));
  fx.add(life, (ctx, _, age) => {
    const fade = Math.min(1, (life - age) / 320);
    ctx.globalAlpha = fade * 0.92;
    for (const { points, width, delay } of boughs) {
      const grown = easeOut(during(age, delay, delay + 360));
      if (grown <= 0) continue;
      // 由根到梢愈來愈細
      const drawn = partly(points, grown);
      ctx.fillStyle = deep;
      ctx.fill(tube(drawn, drawn.map((_, i) => Math.max(0.4, (width / 2) * (1 - (i / points.length) * 0.95)))));
    }
    for (const { at: p, size, turn, delay, leaf } of buds) {
      const open = easeOut(during(age, delay, delay + 200));
      if (open <= 0) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(turn);
      ctx.scale(open, open);
      if (leaf) {
        ctx.fillStyle = turn > 3 ? main : light;
        ctx.fill(tube([pt(-size * 1.6, 0), pt(0, -1), pt(size * 1.6, 0)], [0.2, size * 0.55, 0.2]));
      } else {
        ctx.fillStyle = turn > 3 ? petal.light : petal.main;
        for (let i = 0; i < 5; i++) {
          ctx.rotate(TAU / 5);
          ctx.beginPath();
          ctx.ellipse(size * 0.62, 0, size * 0.55, size * 0.4, 0, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }, 'back');
}

// ---- 雷 ----

/** 對手頭頂聚起的墨雲：幾團薄墨加幾筆捲雲 */
export function stormCloud(fx: Vfx, x: number, y: number, life: number): void {
  const { rng } = fx;
  // 夜裡只比天色淺一些，免得像一團亮光
  const washes = [0, 1, 2].map((i) => washOf(fx.palette.night ? '#4b5358' : '#3d4046', i));
  const { deep } = fx.tone('spark');
  const puffs = Array.from({ length: 9 }, (_, i) => ({ dx: (i - 4) * 38 + rng.range(-10, 10), dy: (i % 2 ? 16 : -14) + rng.range(-8, 8), size: rng.range(78, 128) * (1 - Math.abs(i - 4) * 0.09), delay: Math.abs(i - 4) * 45, image: washes[i % 3]! }));
  const curls = [[-128, 14, 26], [-52, 30, 38], [38, 24, 44], [122, 10, 28]] as const;
  fx.add(life, (ctx, _, age) => {
    const fade = Math.min(1, (life - age) / 320);
    for (const { dx, dy, size, delay, image } of puffs) {
      const shown = easeOut(during(age, delay, delay + 300));
      ctx.globalAlpha = shown * fade * 0.62;
      const reach = size * (0.7 + shown * 0.3);
      ctx.drawImage(image, x + dx * shown - reach, y + dy - reach * 0.7, reach * 2, reach * 1.4);
    }
    ctx.globalAlpha = fade * 0.75;
    for (const [dx, dy, size] of curls) {
      const grown = during(age, 120, 420);
      if (grown <= 0) continue;
      const curl = Array.from({ length: 8 }, (_, k) => {
        const angle = Math.PI * 0.95 + (k / 7) * TAU * 0.86;
        const radius = size * (1 - (k / 7) * 0.62);
        return pt(x + dx + Math.cos(angle) * radius, y + dy + Math.sin(angle) * radius * 0.62);
      });
      fx.brush(ctx, partly(curl, grown), 3, deep);
    }
  }, 'back');
}

// ---- 毒 ----

/** 蠱蟲成群飛出，各自曲折前進，撲到對手身上再盤旋片刻 */
export function swarm(fx: Vfx, from: Point, to: Point, count: number, travel: number, life: number): void {
  const { rng } = fx;
  const { deep, main, light } = solidTone(fx, 'poison');
  for (let i = 0; i < count; i++) {
    const [phase, reach, wide, delay, size] = [rng.range(0, TAU), rng.range(14, 46), rng.range(18, 44), rng.range(0, travel * 0.45), rng.range(0.85, 1.35)];
    const start = plus(from, rng.range(-10, 10), rng.range(-10, 10));
    const spot = (age: number): Point => {
      const go = clamp(age / travel);
      const [orbit, spin] = [easeOut(clamp((go - 0.55) / 0.45)), phase + age / 130];
      const line = between(start, to, go * go * (3 - 2 * go));
      return plus(line, Math.cos(spin) * wide * orbit, Math.sin(age / 90 + phase) * reach * Math.sin(go * Math.PI) + Math.sin(spin * 1.3) * 42 * orbit);
    };
    fx.add(life - delay, (ctx, t, age) => {
      const [p, q] = [spot(age), spot(age - 24)];
      ctx.globalAlpha = Math.min(1, age / 100, (1 - t) * 5);
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.y - q.y, p.x - q.x));
      ctx.scale(size, size);
      const flap = 0.5 + Math.abs(Math.sin(age / 22 + phase)) * 0.5;
      ctx.fillStyle = light;
      for (const side of [-1, 1]) ctx.fill(tube([pt(0, 0), pt(-4, side * 5 * flap), pt(-9, side * 7 * flap)], [0.4, 2.2, 0.8]));
      ctx.fillStyle = deep;
      ctx.fill(tube([pt(-7, 0), pt(-1, 0), pt(5, 0)], [0.6, 2.4, 1.2]));
      ctx.fillStyle = main;
      ctx.fillRect(-3, -0.7, 4, 1.4);
    }, i % 3 ? 'front' : 'back', delay);
  }
}

/** 體內之毒由皮下鼓起，凝成幾枚毒泡，時候到了一齊迸開 */
export function blisters(fx: Vfx, { chest }: Body, life: number): void {
  const { rng } = fx;
  const { deep, main, light } = fx.tone('poison');
  const spots = Array.from({ length: 8 }, () => ({ at: plus(chest, rng.range(-34, 34), rng.range(-46, 84)), size: rng.range(7, 15), delay: rng.range(0, life * 0.45) }));
  fx.add(life, (ctx, _, age) => {
    ctx.lineWidth = 1.4;
    for (const { at, size, delay } of spots) {
      const grown = easeOut(during(age, delay, life));
      if (grown <= 0) continue;
      const radius = size * grown + Math.sin(age / 38 + size) * 0.9;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.arc(at.x, at.y, Math.max(0, radius), 0, TAU);
      ctx.fillStyle = main;
      ctx.fill();
      ctx.strokeStyle = deep;
      ctx.stroke();
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.arc(at.x - radius * 0.3, at.y - radius * 0.35, Math.max(0, radius * 0.24), 0, TAU);
      ctx.fill();
    }
  });
}

// ---- 神識與魂 ----

/** 半空睜開的一隻眼，瞳中一點墨 */
export function eye(fx: Vfx, at: Point, size: number, life: number): void {
  const { deep, main, light } = fx.tone('mind');
  fx.add(life, (ctx, _, age) => {
    // 睜開，臨去前闔上
    const open = easeOut(during(age, 80, 320)) * (1 - during(age, life - 160, life));
    ctx.translate(at.x, at.y);
    ctx.globalAlpha = Math.min(1, age / 120, (life - age) / 120);
    const lid = (sign: number): Point[] => [-1, -0.5, 0, 0.5, 1].map((s) => pt(s * size, sign * (1 - s * s) * size * 0.46 * open));
    const shape = polygon([...lid(-1), ...lid(1).reverse()]);
    ctx.save();
    ctx.globalAlpha *= 0.55;
    ctx.fillStyle = light;
    ctx.fill(shape);
    ctx.clip(shape);
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.36, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = fx.palette.night ? TONES.mind.deep : deep;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.17, 0, TAU);
    ctx.fill();
    // 虹膜上幾筆放射的細墨
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * TAU + 0.2;
      fx.brush(ctx, [0.2, 0.28, 0.37].map((r) => pt(Math.cos(angle) * size * r, Math.sin(angle) * size * r)), 1.5, deep);
    }
    ctx.restore();
    fx.brush(ctx, lid(-1), 5, deep);
    fx.brush(ctx, lid(1), 2.6, deep);
    fx.brush(ctx, lid(-1).map(({ x, y }) => pt(x * 0.82, y * 1.35 - 5)), 1.6, deep);
  });
}

/** 圓環由外向內收緊，箍在一點上 */
export function closeIn(fx: Vfx, at: Point, style: EffectStyle, radius: number, count: number, gap = 90): void {
  const { deep, main } = fx.tone(style);
  for (let i = 0; i < count; i++) {
    fx.add(340, (ctx, t) => {
      ctx.globalAlpha = linger(t, 0.3, 0.15) * 0.8;
      ctx.lineWidth = 1.2 + t * 1.6;
      ctx.strokeStyle = i % 2 ? main : deep;
      ctx.beginPath();
      ctx.arc(at.x, at.y, radius * (1 - easeOut(t) * 0.84), 0, TAU);
      ctx.stroke();
    }, 'front', i * gap);
  }
}

/** 一線神識：無形之物，只看得見空氣被刺穿的漣漪 */
export function psychicNeedle(fx: Vfx, from: Point, to: Point, duration: number, width = 5): void {
  const { deep, main, core } = fx.tone('mind');
  fx.add(duration + 200, (ctx, _, age) => {
    const [head, tail] = [easeOut(Math.min(1, age / duration)), during(age, duration * 0.5, duration + 180)];
    if (head - tail < 0.02) return;
    const [a, b] = [between(from, to, tail), between(from, to, head)];
    const line = [a, between(a, b, 0.6), b];
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = deep;
    ctx.fill(tube(line, [0.2, width / 2, 0.3]));
    ctx.fillStyle = core;
    ctx.fill(tube(line, [0.1, width / 5, 0.1]));
    // 沿途兩三圈側立的漣漪
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = main;
    for (const s of [0.28, 0.52, 0.76]) {
      const since = head > s ? age - duration * s * 0.6 : 0;
      if (since <= 0 || since > 240) continue;
      const spot = between(from, to, s);
      ctx.globalAlpha = (1 - since / 240) * 0.7;
      ctx.beginPath();
      ctx.ellipse(spot.x, spot.y, 4 + since / 40, 8 + since / 9, Math.atan2(to.y - from.y, to.x - from.x), 0, TAU);
      ctx.stroke();
    }
  });
}

/** 魂鎖：兩條鐵鍊自地下竄出，交叉纏身後收緊 */
export function chains(fx: Vfx, { x, chest }: Body, life: number): void {
  const { deep, main, light } = fx.tone('soul');
  const strands = ([[-1, 0], [1, 90]] as const).map(([side, delay]) => ({
    delay, points: [pt(x + side * 92, GROUND + 14), pt(x + side * 56, mix(chest.y, GROUND, 0.56)), pt(x, mix(chest.y, GROUND, 0.3)), pt(x - side * 40, chest.y + 6), pt(x - side * 74, chest.y - 40), pt(x - side * 104, chest.y - 104)],
  }));
  fx.add(life, (ctx, _, age) => {
    const pull = Math.sin(age / 24) * 2.2 * during(age, 330, 380) * (1 - during(age, 380, 640));
    ctx.globalAlpha = Math.min(1, (life - age) / 220);
    ctx.strokeStyle = deep;
    for (const { points, delay } of strands) {
      const grown = easeOut(during(age, delay, delay + 280));
      if (grown <= 0) continue;
      const line = partly(points, grown);
      // 沿線等距排出鍊環，一正一側
      let [index, left] = [0, 0];
      for (let i = 0; i < line.length - 1; i++) {
        const [a, b] = [line[i]!, line[i + 1]!];
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        for (let d = left; d < length; d += 15) {
          const p = between(a, b, d / length);
          ctx.save();
          ctx.translate(p.x + pull, p.y);
          ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
          ctx.beginPath();
          ctx.ellipse(0, 0, 11, index % 2 ? 2 : 6, 0, 0, TAU);
          ctx.lineWidth = 3.4;
          ctx.strokeStyle = deep;
          ctx.stroke();
          ctx.lineWidth = 1.3;
          ctx.strokeStyle = index % 2 ? main : light;
          ctx.stroke();
          ctx.restore();
          index += 1;
          left = d + 15 - length;
        }
      }
    }
  });
}

/** 萬魂幡：一桿長幡立在身後，幡面無風自動 */
export function soulFlag(fx: Vfx, { x, facing }: Body, life: number): void {
  const { deep, main, light } = fx.tone('soul');
  const cloth = fx.palette.night ? '#1c2b2b' : '#33413f';
  const pole = x - facing * 66;
  const top = GROUND - 282;
  fx.add(life, (ctx, _, age) => {
    const rise = easeOut(Math.min(1, age / 260));
    const fade = Math.min(1, age / 120, (life - age) / 260);
    ctx.translate(pole, (1 - rise) * 60);
    ctx.scale(facing, 1);
    ctx.globalAlpha = fade;
    fx.brush(ctx, [pt(0, GROUND + 8), pt(1, (GROUND + top) / 2), pt(0, top - 18)], 6, deep);
    fx.brush(ctx, [pt(-32, top + 8), pt(0, top), pt(32, top + 6)], 4.4, deep);
    const unfurl = easeOut(during(age, 140, 460));
    if (unfurl <= 0) return;
    const drift = (s: number) => Math.sin(age / 150 - s * 3.2) * 11 * s - 14 * s;
    const edge = (sign: number): Point[] => [0, 0.25, 0.5, 0.75, 1].map((s) => pt(sign * (24 - s * 4) + drift(s), top + 8 + s * 176 * unfurl + (sign > 0 ? 0 : 6 * s)));
    const flag = polygon([...edge(-1), pt(drift(1), top + 8 + 206 * unfurl), ...edge(1).reverse()]);
    ctx.fillStyle = cloth;
    ctx.fill(flag);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = deep;
    ctx.stroke(flag);
    // 幡面一枚符文，下懸數張飄帶
    const mid = (s: number, off: number): Point => pt(off + drift(s), top + 8 + s * 176 * unfurl);
    fx.brush(ctx, [mid(0.14, -10), mid(0.18, 0), mid(0.14, 11)], 3, light);
    fx.brush(ctx, [mid(0.1, 0), mid(0.42, 1), mid(0.72, 0)], 3.4, light);
    for (const [s, w] of [[0.3, 12], [0.44, 9], [0.58, 13]] as const) fx.brush(ctx, [mid(s, -w), mid(s + 0.03, 0), mid(s, w)], 2.4, main);
    for (const sign of [-1, 1]) fx.brush(ctx, [pt(sign * 31, top + 9), pt(sign * 31 + drift(0.4), top + 50), pt(sign * 30 + drift(0.8), top + 96)], 3, main);
  }, 'back');
}

// ---- 血與情 ----

/** 幾滴血或魂絲由一處流向另一處：獻血、奪魂、回吸都用它 */
export function siphon(fx: Vfx, from: Point, to: Point, style: EffectStyle, count: number, duration: number): void {
  const { rng } = fx;
  const { deep, main } = fx.tone(style);
  for (let i = 0; i < count; i++) {
    const [bend, delay, size] = [rng.range(-46, 46), (i / count) * duration * 0.5, rng.range(1.8, 3.6)];
    const start = plus(from, rng.range(-16, 16), rng.range(-22, 22));
    const at = (t: number): Point => plus(between(start, to, t * t), 0, Math.sin(t * Math.PI) * bend);
    fx.add(duration * 0.55, (ctx, t) => {
      ctx.globalAlpha = linger(t, 0.15, 0.1);
      ctx.fillStyle = i % 2 ? main : deep;
      ctx.fill(tube([0.16, 0.08, 0].map((back) => at(Math.max(0, t - back))), [0.2, size * 0.6, size]));
    }, 'front', delay);
  }
}

/** 一道長河橫掃而過，由施法者身側湧向對手身後：十來股粗細不一的水流各自起伏，聚在一起才成河 */
export function river(fx: Vfx, from: Point, to: Point, style: EffectStyle, width: number, travel: number, life: number, strands = 9): void {
  const { rng } = fx;
  const { deep, main, light } = fx.tone(style);
  const turn = rng.range(0, TAU);
  const flows = Array.from({ length: strands }, (_, i) => {
    const across = strands > 1 ? (i / (strands - 1)) * 2 - 1 : 0;
    return {
      off: across * width * 0.5, phase: across * 0.5 + rng.range(-0.18, 0.18), thick: width * rng.range(0.16, 0.34) * (1.15 - Math.abs(across) * 0.5),
      color: i % 4 === 1 ? light : i % 3 === 0 ? deep : main, lag: rng.range(0, 0.14), layer: i % 3 === 2 ? 'back' as const : 'front' as const,
    };
  });
  for (const { off, phase, thick, color, lag, layer } of flows) {
    fx.add(life, (ctx, t, age) => {
      const [head, tail] = [easeOut(clamp(age / travel - lag)), during(age, life * (0.5 - lag), life * 0.96) ** 1.3];
      if (head - tail < 0.05) return;
      const line = Array.from({ length: 9 }, (_, i) => {
        const s = mix(tail, head, i / 8);
        return plus(between(from, to, s), 0, Math.sin(s * 6.8 + turn + phase - age / 130) * width * 0.42 + off * (0.35 + Math.sin(s * Math.PI) * 0.8));
      });
      ctx.globalAlpha = Math.min(1, (1 - t) * 3) * (color === light ? 0.7 : 0.86);
      ctx.fillStyle = color;
      ctx.fill(tube(line, line.map((_, i) => Math.max(0.15, (color === light ? 0.22 : 0.5) * thick * Math.sin((i / 8) * Math.PI) ** 0.8))));
    }, layer);
  }
}

/** 紅線或絲縷繞身數匝，愈纏愈緊 */
export function bindThreads(fx: Vfx, { x, chest }: Body, style: EffectStyle, life: number): void {
  const { deep, main } = fx.tone(style);
  const turns = 3.5;
  // 異獸的胸口低，線也纏得低一些，不會落到地面以下
  const low = Math.min(chest.y + 96, GROUND - 16);
  const at = (s: number, wide: number): Point => pt(x + Math.cos(s * turns * TAU) * wide * (1 - s * 0.25), mix(low, chest.y - 54, s) + Math.sin(s * turns * TAU) * 9);
  for (const layer of ['front', 'back'] as const) {
    fx.add(life, (ctx, t, age) => {
      const grown = easeOut(Math.min(1, age / 380));
      const wide = 58 - during(age, 380, 480) * 20;
      ctx.globalAlpha = Math.min(1, (1 - t) * 3.5) * 0.9;
      // 半圈半圈地畫，前半圈在身前、後半圈在身後
      for (let k = 0; k < turns * 2; k++) {
        if ((k % 2 === 0) !== (layer === 'front')) continue;
        const [a, b] = [k / (turns * 2), Math.min(grown, (k + 1) / (turns * 2))];
        if (b - a < 0.01) continue;
        fx.brush(ctx, [0, 0.33, 0.66, 1].map((s) => at(mix(a, b, s), wide)), 3.6, k % 3 ? deep : main);
      }
    }, layer);
  }
}

/** 身後徐徐綻開的一朵牡丹，只勾花瓣、薄薄敷粉 */
export function peony(fx: Vfx, at: Point, size: number, life: number): void {
  const { rng } = fx;
  const { deep, main, light, core } = fx.tone('charm');
  const rings = [[8, 1, light], [7, 0.72, main], [5, 0.46, light], [3, 0.25, main]] as const;
  const petals = rings.flatMap(([count, reach, fill], ring) => Array.from({ length: count }, (_, i) => ({
    angle: (i / count) * TAU + ring * 0.4 + rng.range(-0.08, 0.08), reach: reach * rng.range(0.92, 1.06), fill, delay: (3 - ring) * 90,
  })));
  fx.add(life, (ctx, _, age) => {
    ctx.translate(at.x, at.y);
    ctx.scale(size, size * 0.86);
    ctx.lineWidth = 1.3 / size;
    ctx.strokeStyle = deep;
    const fade = Math.min(1, (life - age) / 320);
    for (const { angle, reach, fill, delay } of petals) {
      const open = easeOut(during(age, delay, delay + 420));
      if (open <= 0) continue;
      ctx.save();
      ctx.rotate(angle);
      const r = reach * open;
      const petal = new Path2D(`M0 0C${r * 0.35} ${-r * 0.42} ${r * 0.86} ${-r * 0.4} ${r * 0.96} ${-r * 0.12}L${r * 0.9} 0L${r * 0.97} ${r * 0.13}C${r * 0.84} ${r * 0.42} ${r * 0.35} ${r * 0.4} 0 0Z`);
      ctx.globalAlpha = fade * 0.27;
      ctx.fillStyle = fill;
      ctx.fill(petal);
      ctx.globalAlpha = fade * 0.62;
      ctx.stroke(petal);
      ctx.restore();
    }
    ctx.globalAlpha = fade * 0.9;
    ctx.fillStyle = core;
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.arc(Math.cos(i * 2.4) * 0.07, Math.sin(i * 2.4) * 0.07, 0.022, 0, TAU);
      ctx.fill();
    }
  }, 'back');
}

// ---- 屍 ----

/** 破土而出的一隻枯手，抓撓片刻後沒入土中 */
export function graveHand(fx: Vfx, x: number, y: number, facing: Facing, life: number, delay: number): void {
  const { rng } = fx;
  const { deep, main, light } = solidTone(fx, 'corpse');
  const [lean, size] = [rng.range(-8, 14), rng.range(0.9, 1.2)];
  fx.add(life, (ctx, t, age) => {
    const up = easeOut(Math.min(1, age / 260)) * (1 - during(t, 0.78, 1));
    const claw = Math.sin(age / 80) * 3;
    ctx.translate(x, y);
    // 手腕周圍翻起的土
    ctx.globalAlpha = Math.min(1, up * 2, (1 - t) * 5);
    fx.brush(ctx, [pt(-19, 3), pt(-8, -4), pt(6, -5), pt(20, 3)], 7, deep);
    ctx.beginPath();
    ctx.rect(-60, -122, 120, 120);
    ctx.clip();
    ctx.translate(0, 74 * (1 - up));
    ctx.scale(facing * size, size);
    ctx.globalAlpha = Math.min(1, (1 - t) * 5);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = deep;
    const limb = (points: Point[], widths: number[], fill: string) => {
      const path = tube(points, widths);
      ctx.fillStyle = fill;
      ctx.stroke(path);
      ctx.fill(path);
    };
    limb([pt(-4, 8), pt(-2, -22), pt(lean, -46)], [6, 4.6, 4], main);
    for (const [dx, dy, bend] of [[-11, -17, -4], [-4, -24, 0], [4, -23, 4], [11, -16, 7]] as const) {
      limb([pt(lean + dx * 0.4, -47), pt(lean + dx, -48 + dy * 0.6), pt(lean + dx + bend + claw, -48 + dy)], [2.6, 2, 0.8], light);
    }
    limb([pt(lean - 5, -44), pt(lean - 13, -48), pt(lean - 16, -55)], [2.4, 1.9, 0.8], light);
    limb([pt(lean - 5, -46), pt(lean + 6, -48)], [4.6, 4.6], light);
  }, 'front', delay);
}

// ---- 無相 ----

/** 五行之氣各據一方，繞身而轉，時候到了收向 focus */
export function fiveOrbs(fx: Vfx, center: Point, focus: Point, radius: number, life: number, gatherAt: number): void {
  const styles: EffectStyle[] = ['slash', 'vine', 'water', 'fire', 'spike'];
  styles.forEach((style, i) => {
    const { deep, main, light } = fx.tone(style);
    const spot = (age: number): Point => {
      const angle = (i / 5) * TAU + age / 420;
      const pull = easeOut(during(age, gatherAt, life));
      return between(pt(center.x + Math.cos(angle) * radius, center.y + Math.sin(angle) * radius * 0.42), focus, pull);
    };
    for (const layer of ['front', 'back'] as const) {
      fx.add(life, (ctx, _, age) => {
        const ahead = Math.sin((i / 5) * TAU + age / 420) > 0;
        if (ahead !== (layer === 'front')) return;
        ctx.globalAlpha = Math.min(1, age / 220);
        const trail = [150, 100, 50, 0].map((back) => spot(Math.max(0, age - back)));
        ctx.fillStyle = deep;
        ctx.fill(tube(trail, [0.2, 1.6, 3, 4]));
        const orb = new Path2D();
        orb.arc(trail[3]!.x, trail[3]!.y, 9 * easeOut(Math.min(1, age / 260)), 0, TAU);
        ctx.fillStyle = main;
        ctx.fill(orb);
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = deep;
        ctx.stroke(orb);
        ctx.fillStyle = light;
        ctx.beginPath();
        ctx.arc(trail[3]!.x - 2.4, trail[3]!.y - 2.8, 2.6, 0, TAU);
        ctx.fill();
      }, layer);
    }
  });
}

/** 書法圓相：一筆寫成的圓，首尾不相接 */
export function enso(fx: Vfx, at: Point, radius: number, life: number, layer: Layer = 'back'): void {
  const { rng } = fx;
  const { deep } = fx.tone('spark');
  const hairs = Array.from({ length: 6 }, (_, i) => ({ off: 5 + i * 1.7, start: rng.range(0.25, 0.5), end: rng.range(0.86, 0.97) }));
  const round = (s: number, off = 0): Point => {
    const angle = -Math.PI * 0.62 + s * TAU * 0.95;
    return pt(at.x + Math.cos(angle) * (radius + off + s * 4), at.y + Math.sin(angle) * (radius + off));
  };
  fx.add(life, (ctx, _, age) => {
    const drawn = easeOut(Math.min(1, age / 460));
    ctx.globalAlpha = Math.min(1, (life - age) / 280) * 0.72;
    const points = Array.from({ length: 13 }, (_, i) => round((i / 12) * drawn));
    ctx.fillStyle = deep;
    ctx.fill(tube(points, points.map((_, i) => 6.4 * (1 - ((i / 12) * drawn) * 0.72) * (i ? 1 : 0.6))));
    ctx.strokeStyle = deep;
    ctx.lineWidth = 1;
    for (const { off, start, end } of hairs) {
      if (drawn <= start) continue;
      ctx.beginPath();
      for (let i = 0; i <= 12; i++) {
        const p = round(mix(start, Math.min(end, drawn), i / 12), -off);
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
  }, layer);
}
