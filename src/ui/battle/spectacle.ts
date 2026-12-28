import type { Point } from './camera';
import { bronzeTone, during, mold, paintPeak, partly, plus, polygon, pt, solidTone } from './forms';
import { between, clamp, mix, tube } from './ink';
import { TONES, type EffectStyle } from './palette';
import { STAGE } from './scene';
import { brokenSword, type Body, type Facing } from './schools';
import { BLOTS, surface } from './sprites';
import { easeOut, type Layer, type Vfx } from './vfx';

/**
 * 真傳絕招的大場面：天色、巨象與滿場的變化。一般技法用的器象在 forms.ts。
 * 何時出現寫在 ultimates.ts。
 */

const TAU = Math.PI * 2;
const GROUND = STAGE.ground;
const { width: WIDTH, height: HEIGHT } = STAGE;

/** 天色沉下來，只壓暗背景與遠山；人物與巨象仍清楚 */
export function dusk(fx: Vfx, color: string, strength: number, life: number): void {
  const deep = fx.palette.night ? strength * 0.7 : strength;
  fx.add(life, (ctx, _, age) => {
    ctx.globalAlpha = deep * Math.min(1, age / 360, (life - age) / 460);
    // 以相乘壓暗，遠山的青綠還在；直接蓋色會灰濛濛一片
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = color;
    ctx.fillRect(-120, -120, WIDTH + 240, HEIGHT + 240);
  }, 'ground');
}

/** 以 at 為中心放大 scale 倍的畫筆：同一種器象可以當成巨象來用；layer 可改放在別的一層 */
export function grand(fx: Vfx, at: Point, scale: number, layer?: Layer): Vfx {
  const big = Object.create(fx) as Vfx;
  big.add = (life, draw, own, delay) => fx.add(life, (ctx, t, age) => {
    ctx.translate(at.x, at.y);
    ctx.scale(scale, scale);
    ctx.translate(-at.x, -at.y);
    draw(ctx, t, age);
  }, layer ?? own, delay);
  return big;
}

/** 三次貝茲曲線上 s（0 到 1）處的點 */
const curve = ([a, b, c, d]: readonly [Point, Point, Point, Point], s: number): Point => {
  const [p, q, r] = [between(a, b, s), between(b, c, s), between(c, d, s)];
  return between(between(p, q, s), between(q, r, s), s);
};

// ---- 劍 ----

const BLADE = { width: 680, height: 200, hilt: 120 };
/** 一柄橫放的巨劍，劍尖朝右；劍格在 (hilt, 100)。殘劍的劍身斷去一截並爬滿血紋 */
function paintBlade(fx: Vfx, broken: boolean): HTMLCanvasElement {
  const { rng } = fx;
  const night = fx.palette.night;
  const { deep, main, light, core } = broken
    ? { deep: night ? '#a9aca2' : '#24272a', main: '#4d5353', light: '#7d8480', core: '#a63a2c' }
    : night ? { deep: '#d8bf83', main: '#4f4227', light: '#7d6a3e', core: '#b89f66' } : { deep: '#3a2f1c', main: '#a88d52', light: '#dcc68e', core: '#f4e8c4' };
  const image = surface(BLADE.width, BLADE.height);
  image.translate(BLADE.hilt, 100);
  image.lineJoin = 'round';
  const tip = broken ? [pt(372, -40), pt(398, -14), pt(378, -2), pt(420, 14), pt(388, 40)] : [pt(470, -34), pt(545, 0), pt(470, 34)];
  const body = polygon([pt(0, -44), ...tip, pt(0, 44)]);
  image.fillStyle = light;
  image.fill(body);
  image.save();
  image.clip(body);
  image.fillStyle = main;
  image.fillRect(0, 2, 560, 60);
  image.fillStyle = core;
  if (!broken) {
    image.fill(polygon([pt(0, -8), pt(460, -5), pt(545, 0), pt(460, 5), pt(0, 8)]));
    image.globalAlpha = 0.55;
    // 劍脊兩側的銘文
    for (let x = 36; x < 410; x += 42) for (const side of [-1, 1]) {
      image.fillStyle = deep;
      image.fill(tube([pt(x, side * 24 - 7), pt(x + 9, side * 24), pt(x + 2, side * 24 + 8)], [1.6, 1.4, 0.3]));
      image.fill(tube([pt(x + 14, side * 24 - 8), pt(x + 15, side * 24 + 8)], [1.7, 0.6]));
    }
  } else {
    for (let i = 0; i < 9; i++) {
      const start = pt(rng.range(10, 330), rng.chance(0.5) ? -44 : 44);
      const turn = -Math.sign(start.y);
      image.fill(tube([start, pt(start.x + rng.range(6, 26), start.y + turn * 24), pt(start.x + rng.range(-8, 22), start.y + turn * 44), pt(start.x + rng.range(20, 50), start.y + turn * 66)], [3.4, 2.6, 1.8, 0.2]));
    }
    // 刃口的崩缺
    image.globalCompositeOperation = 'destination-out';
    for (const [x, side] of [[70, -1], [158, 1], [226, -1], [300, 1]] as const) image.fill(polygon([pt(x - 13, side * 46), pt(x, side * 27), pt(x + 9, side * 34), pt(x + 18, side * 46)]));
    image.globalCompositeOperation = 'source-over';
  }
  image.restore();
  image.lineWidth = 4;
  image.strokeStyle = deep;
  image.stroke(body);
  const part = (path: Path2D, fill: string): void => mold(image, path, fill, deep, 3.4);
  part(new Path2D('M-88 -11H-16V11H-88Z'), broken ? '#5a2620' : '#5c4526');
  for (let x = -80; x < -20; x += 12) {
    image.lineWidth = 2.2;
    image.stroke(new Path2D(`M${x} -11L${x + 8} 11`));
  }
  part(new Path2D('M-16 -30C-24 -66 -2 -88 14 -80C4 -62 10 -46 20 -30V30C10 46 4 62 14 80C-2 88 -24 66 -16 30Z'), broken ? main : light);
  part(new Path2D('M-88 -17C-112 -17 -112 17 -88 17Z'), broken ? main : light);
  return image.canvas;
}

/** 天幕被劃開一道裂口，裡頭是深不見底的墨色，邊緣鑲著金線 */
export function rift(fx: Vfx, x: number, y: number, half: number, life: number): void {
  const { rng } = fx;
  const edge = fx.palette.night ? '#d8bf83' : '#c39b4b';
  const teeth = Array.from({ length: 17 }, (_, i) => {
    const s = (i / 16) * 2 - 1;
    const open = (1 - s * s) ** 0.8;
    return { s, up: open * rng.range(24, 44), down: open * rng.range(16, 34), sway: i % 2 ? 6 : -6 };
  });
  fx.add(life, (ctx, _, age) => {
    const wide = easeOut(during(age, 0, 200));
    const gape = easeOut(during(age, 130, 420)) * (1 - during(age, life - 320, life) ** 2);
    const line = (sign: 'up' | 'down'): Point[] => teeth.map((tooth) => pt(x + tooth.s * half * wide, y + tooth.sway + tooth.s * -26 + (sign === 'up' ? -tooth.up : tooth.down) * gape));
    const path = polygon([...line('up'), ...line('down').reverse()]);
    ctx.globalAlpha = Math.min(1, age / 60, (life - age) / 200);
    ctx.fillStyle = fx.palette.night ? '#07090b' : '#17161a';
    ctx.fill(path);
    ctx.lineJoin = 'miter';
    ctx.lineWidth = 8;
    ctx.strokeStyle = fx.palette.night ? '#3b3323' : '#3a2f1c';
    ctx.stroke(path);
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = edge;
    ctx.stroke(path);
  }, 'back');
}

/** 巨劍自裂口探出，懸停片刻再筆直斬落；drop 是落下的時刻 */
export function skySword(fx: Vfx, x: number, drop: number, fall: number, life: number): void {
  const image = paintBlade(fx, false);
  const shade = fx.palette.night ? '#c9ac6c' : '#7c6432';
  fx.add(life, (ctx, _, age) => {
    const peek = easeOut(during(age, 0, drop * 0.75));
    const go = during(age, drop, drop + fall) ** 2.4;
    const since = age - drop - fall;
    // 劍尖的高度：先探出裂口，再直沒入地
    const tip = mix(mix(20, 150, peek), GROUND + 60, go);
    const quiver = since > 0 ? Math.sin(since / 13) * 5 * Math.max(0, 1 - since / 300) : 0;
    ctx.globalAlpha = Math.min(1, (life - age) / 340);
    ctx.beginPath();
    const lip = mix(44, -200, Math.min(1, go * 4));
    ctx.rect(x - 220, lip, 440, GROUND + 8 - lip);
    ctx.clip();
    if (go > 0 && since < 160) {
      ctx.save();
      ctx.globalAlpha *= 0.5 * (1 - during(since, 0, 160));
      ctx.fillStyle = shade;
      for (const off of [-96, -72, 70, 98]) ctx.fill(tube([pt(x + off, -40), pt(x + off * 0.94, tip * 0.5), pt(x + off * 0.8, tip - 40)], [0.4, 5, 0.3]));
      ctx.restore();
    }
    ctx.translate(x + quiver, tip);
    ctx.rotate(Math.PI / 2);
    ctx.scale(1.25, 1.5);
    ctx.drawImage(image, -545 - BLADE.hilt, -100);
  }, 'back');
}

/** 滿地的斷劍破土而出，時候到了齊齊飛起，匯向一處 */
export function swordGrave(fx: Vfx, center: number, gather: number, to: Point): void {
  const { rng } = fx;
  const COUNT = 26;
  const FLY = 330;
  const { deep, main, light } = solidTone(fx, 'slash');
  const tone = { deep, main, light, core: TONES.blood.main };
  for (let i = 0; i < COUNT; i++) {
    const far = i % 3 === 0;
    const x = 24 + ((i + rng.range(0.1, 0.9)) / COUNT) * (WIDTH - 48);
    const [size, lean, delay] = [rng.range(1.2, 1.9) * (far ? 0.75 : 1), rng.range(-0.34, 0.34), (Math.abs(x - center) / WIDTH) * 420];
    const start = pt(x, GROUND + (far ? -4 : rng.range(8, 34)));
    const leave = gather + rng.range(0, 150);
    fx.add(leave + FLY - delay, (ctx, _, own) => {
      const age = own + delay;
      const up = easeOut(during(own, 0, 240));
      const go = during(age, leave, leave + FLY) ** 1.7;
      const shiver = age > leave - 260 && go === 0 ? Math.sin(age / 12 + i) * 1.6 : 0;
      const at = between(start, to, go);
      if (go === 0) {
        ctx.beginPath();
        ctx.rect(start.x - 90, start.y - 200, 180, 200);
        ctx.clip();
      }
      ctx.globalAlpha = Math.min(1, (1 - go) * 5) * (far ? 0.75 : 1);
      ctx.translate(at.x + shiver, at.y - (up * 30 - 26) * size - Math.sin(go * Math.PI) * 60);
      // 插在土裡時劍柄朝上
      ctx.rotate(Math.PI / 2 + lean * (1 - go) + go * Math.PI * 0.8);
      ctx.scale(size, size);
      brokenSword(ctx, tone, age);
    }, far ? 'back' : 'front', delay);
  }
}

interface Cleave { /** 成形後開始劈下 */ strike: number; swing: number; life: number }
/** 一柄遮天殘劍懸在施法者身後，以劍柄為軸整個劈下來 */
export function titanCleave(fx: Vfx, pivot: Point, facing: Facing, { strike, swing, life }: Cleave): void {
  const image = paintBlade(fx, true);
  const trail = fx.palette.night ? '#8d938c' : '#33373a';
  const SIZE = 1.22;
  const [RAISED, LANDED] = [-1.86, 0.2];
  fx.add(life, (ctx, _, age) => {
    const shown = easeOut(during(age, 0, strike * 0.7));
    const go = during(age, strike, strike + swing) ** 2.2;
    const since = age - strike - swing;
    const draw = during(age, strike - 170, strike) * (1 - go) * -0.16;
    const angle = mix(RAISED, LANDED, go) + draw + (since > 0 && since < 220 ? Math.sin(since / 12) * 0.012 * (1 - since / 220) : 0);
    ctx.translate(pivot.x, pivot.y);
    ctx.scale(facing * SIZE, SIZE);
    const fade = Math.min(1, (life - age) / 340);
    if (go > 0.05 && since < 300) {
      // 劍身掃過的一片乾筆殘影
      ctx.fillStyle = trail;
      ctx.globalAlpha = fade * 0.5 * (1 - during(since, 40, 300));
      const from = Math.max(RAISED, angle - 1.1);
      for (let i = 0; i < 7; i++) {
        const radius = 392 - i * 30;
        const sweep = Array.from({ length: 9 }, (_, k) => mix(from + i * 0.05, angle, k / 8));
        ctx.fill(tube(sweep.map((a) => pt(Math.cos(a) * radius, Math.sin(a) * radius)), sweep.map((_, k) => 0.3 + (k / 8) * (7 - i * 0.6))));
      }
    }
    ctx.globalAlpha = fade * shown * 0.96;
    ctx.rotate(angle);
    ctx.drawImage(image, -BLADE.hilt, -100 - (1 - shown) * 30);
  }, 'back');
}

/** 整幅畫沿一線被斬開，兩半錯位片刻才合攏。畫面本身就是被斬的東西 */
export function sever(fx: Vfx, from: Point, to: Point, hold: number, life: number): void {
  if (fx.calm) return;
  const ink = '#f0ead8';
  const far = plus(to, (to.x - from.x) * 0.6, (to.y - from.y) * 0.6);
  const near = plus(from, (from.x - to.x) * 0.6, (from.y - to.y) * 0.6);
  const length = Math.hypot(far.x - near.x, far.y - near.y);
  const along = pt((far.x - near.x) / length, (far.y - near.y) / length);
  const normal = pt(-along.y, along.x);
  let copy: CanvasRenderingContext2D | undefined;
  fx.add(life, (ctx, _, age) => {
    const slip = easeOut(during(age, 0, 150)) * (1 - during(age, hold, life) ** 2);
    if (slip <= 0.004) return;
    const { canvas } = ctx;
    copy ??= surface(canvas.width, canvas.height);
    copy.setTransform(1, 0, 0, 1, 0, 0);
    copy.clearRect(0, 0, canvas.width, canvas.height);
    copy.drawImage(canvas, 0, 0);
    const scale = ctx.getTransform().a;
    const REACH = 1600;
    for (const side of [-1, 1]) {
      const [dx, dy] = [(along.x * 44 + normal.x * 7) * side * slip, (along.y * 44 + normal.y * 7) * side * slip];
      ctx.save();
      ctx.clip(polygon([near, far, plus(far, normal.x * REACH * side, normal.y * REACH * side), plus(near, normal.x * REACH * side, normal.y * REACH * side)].map((p) => plus(p, dx, dy))));
      ctx.setTransform(1, 0, 0, 1, dx * scale, dy * scale);
      ctx.drawImage(copy.canvas, 0, 0);
      ctx.restore();
    }
    ctx.fillStyle = ink;
    ctx.fill(tube([near, between(near, far, 0.5), far], [0.6, 5.5 * slip, 0.6]));
  });
}

// ---- 山與冰 ----

/** 群峰自場地兩側次第拔起，把對手圍在當中 */
export function peaks(fx: Vfx, spots: readonly { x: number; size: number; delay: number }[], life: number): void {
  const image = paintPeak(fx);
  for (const { x, size, delay } of spots) {
    fx.add(life - delay, (ctx, _, age) => {
      const up = easeOut(during(age, 0, 340));
      const down = during(life - delay - age, 360, 0) ** 2;
      const base = GROUND + 2;
      ctx.beginPath();
      ctx.rect(x - 300, -200, 600, base + 200);
      ctx.clip();
      ctx.globalAlpha = Math.min(1, age / 120, (life - delay - age) / 240);
      ctx.translate(x + Math.sin(age / 14) * 2 * (1 - up), base + (1 - up + down) * 372 * size);
      ctx.scale(size, size);
      ctx.drawImage(image, -240, -392);
    }, 'back', delay);
  }
}

interface Fall { hang: number; fall: number; life: number }
/** 倒懸的山嶽遮住半片天，先投下影子，再壓下來。bottom 是山腳最後停住的高度 */
export function mountainFall(fx: Vfx, x: number, bottom: number, { hang, fall, life }: Fall): void {
  const image = paintPeak(fx);
  const SIZE = 1.5;
  fx.add(hang + fall, (ctx, t) => {
    ctx.globalAlpha = 0.5 * easeOut(t);
    ctx.fillStyle = '#17150f';
    ctx.translate(x, GROUND + 12);
    ctx.scale(1, 0.13);
    ctx.beginPath();
    ctx.arc(0, 0, mix(90, 290, t), 0, TAU);
    ctx.fill();
  }, 'ground');
  const { deep, main, light } = solidTone(fx, 'spike');
  const roots = Array.from({ length: 13 }, (_, i) => ({ x: (i / 12 - 0.5) * 392, tall: fx.rng.range(12, 40), lean: fx.rng.range(-8, 8) }));
  fx.add(life, (ctx, _, age) => {
    const come = easeOut(during(age, 0, hang * 0.9));
    const go = during(age, hang, hang + fall) ** 2.4;
    const foot = mix(mix(-40, 96, come), bottom, go);
    const since = age - hang - fall;
    ctx.globalAlpha = Math.min(1, (life - age) / 320);
    ctx.translate(x + (age > hang * 0.5 && go < 1 ? Math.sin(age / 15) * 1.6 : 0), foot + (since > 0 ? Math.sin(Math.min(1, since / 130) * Math.PI) * 7 : 0));
    // 山腳連根拔起的土石參差垂著
    for (const root of roots) mold(ctx, polygon([pt((root.x - 22) * SIZE, -4), pt((root.x + root.lean) * SIZE, root.tall), pt((root.x + 22) * SIZE, -4)]), root.lean > 0 ? main : light, deep, 2.4);
    ctx.scale(SIZE, SIZE);
    ctx.drawImage(image, -240, -392);
  });
}

/** 冰原：滿地結冰，冰峰由施法者往對手一路長高，最後齊聲碎裂。shatter 是碎裂的時刻 */
export function glacier(fx: Vfx, from: number, to: number, travel: number, shatter: number): void {
  const { rng } = fx;
  const { deep, main, light, core } = solidTone(fx, 'ice');
  const facing = Math.sign(to - from);
  const LIFE = shatter + 620;
  fx.add(LIFE, (ctx, _, age) => {
    const grown = easeOut(during(age, 0, travel));
    const [left, right] = [from - (from + 160) * grown, from + (WIDTH + 160 - from) * grown];
    ctx.globalAlpha = Math.min(1, (LIFE - age) / 520) * 0.72;
    const rim = Array.from({ length: 15 }, (_, i) => pt(mix(left, right, i / 14), GROUND - 7 + (i % 2 ? 5 : -3)));
    ctx.fillStyle = light;
    ctx.fill(polygon([...rim, pt(right - 190 * (1 - grown), HEIGHT + 60), pt(left + 190 * (1 - grown), HEIGHT + 60)]));
    fx.brush(ctx, rim, 4, deep);
    // 冰面下的裂紋
    for (let i = 0; i < 9; i++) {
      const x = mix(left, right, (i + 0.5) / 9);
      fx.brush(ctx, [pt(x - 46, GROUND + 26 + (i % 3) * 8), pt(x - 8, GROUND + 16 + (i % 2) * 14), pt(x + 40, GROUND + 34)], 2.2, i % 2 ? core : main);
    }
  }, 'ground');
  const spires = Array.from({ length: 17 }, (_, i) => {
    const s = i / 16;
    const near = Math.exp(-(((s - 0.78) / 0.2) ** 2));
    return {
      x: from + facing * mix(40, Math.abs(to - from) * 1.34, s) + rng.range(-14, 14), tall: mix(54, 330, near) * rng.range(0.78, 1.05), half: mix(15, 46, near) * rng.range(0.85, 1.1),
      lean: facing * rng.range(4, 40) * (s < 0.78 ? 1 : -0.6), delay: s * travel, front: i % 3 === 1 && near < 0.75,
    };
  });
  for (const { x, tall, half, lean, delay, front } of spires) {
    fx.add(shatter - delay, (ctx, _, age) => {
      const up = tall * easeOut(during(age, 0, 170));
      const at = (a: number, s: number): Point => pt(x + lean * s + a * half, GROUND + (front ? 18 : 4) - up * s);
      const face = polygon([at(-1, 0), at(-1.06, 0.58), at(-0.2, 1), at(0.86, 0.68), at(1, 0)]);
      ctx.globalAlpha = Math.min(1, age / 50) * (front ? 0.8 : 0.9);
      mold(ctx, face, light, deep, 3);
      ctx.fillStyle = main;
      ctx.fill(polygon([at(0.18, 0), at(0.1, 0.62), at(-0.2, 1), at(0.86, 0.68), at(1, 0)]));
      ctx.lineWidth = 1.6;
      ctx.stroke(polygon([at(0.18, 0), at(0.1, 0.62), at(-0.2, 1)]));
      fx.brush(ctx, [at(-0.74, 0.54), at(-0.7, 0.34), at(-0.74, 0.12)], 4.5, core);
    }, front ? 'front' : 'back', delay);
    // 碎裂：每座冰峰崩成幾片稜角
    for (let k = 0; k < (tall > 170 ? 5 : 2); k++) {
      const start = pt(x + lean * k * 0.2 + rng.range(-half, half), GROUND - tall * rng.range(0.15, 0.95));
      const [vx, vy, spin, size] = [rng.range(-0.3, 0.3), -rng.range(0.05, 0.34), rng.range(-0.012, 0.012), rng.range(9, 26)];
      fx.add(560, (ctx, t, age) => {
        ctx.globalAlpha = Math.min(1, (1 - t) * 2.2);
        ctx.translate(start.x + vx * age, start.y + vy * age + 0.0009 * age * age);
        ctx.rotate(spin * age);
        mold(ctx, polygon([pt(-size * 1.3, size * 0.1), pt(-size * 0.3, -size * 0.5), pt(size * 1.5, -size * 0.15), pt(size * 0.1, size * 0.45)]), k % 2 ? light : main, deep, 2);
      }, 'front', shatter);
    }
  }
}

// ---- 日月 ----

/** 金烏大日：自天際壓下，日中一隻三足烏。drop 之前懸著愈燒愈旺 */
export function fallenSun(fx: Vfx, from: Point, to: Point, radius: number, drop: number, fall: number): void {
  const { rng } = fx;
  const { deep, main, light } = solidTone(fx, 'fire');
  const face = fx.palette.night ? '#a8432c' : '#c1492f';
  const tongues = Array.from({ length: 26 }, (_, i) => ({ angle: (i / 26) * TAU, tall: rng.range(0.32, 0.66), bend: rng.range(0.12, 0.3), phase: rng.range(0, TAU) }));
  const crow = new Path2D('M0 -20C10 -26 20 -24 25 -16L36 -13L25 -9C23 2 16 10 8 14L30 40L6 24L2 44L-4 24L-22 38L-10 14C-22 8 -34 -8 -60 -10C-46 -18 -34 -20 -26 -18C-38 -30 -42 -40 -58 -52C-30 -50 -12 -38 0 -20Z');
  const life = drop + fall + 120;
  fx.add(life, (ctx, _, age) => {
    const come = easeOut(during(age, 0, drop * 0.6));
    const go = during(age, drop, drop + fall) ** 1.9;
    const at = between(plus(from, 0, (1 - come) * -170), to, go);
    ctx.globalAlpha = Math.min(1, age / 160, (life - age) / 110);
    if (go > 0) {
      ctx.save();
      ctx.globalAlpha *= 0.55;
      for (const off of [-0.7, -0.35, 0, 0.35, 0.7]) {
        const tail = between(at, from, 0.9);
        ctx.fillStyle = off ? main : light;
        ctx.fill(tube([plus(tail, off * radius * 0.5, 0), plus(between(at, tail, 0.4), off * radius, 0), plus(at, off * radius, 0)], [0.4, radius * 0.1, radius * 0.18]));
      }
      ctx.restore();
    }
    ctx.translate(at.x, at.y);
    const size = radius * (0.4 + come * 0.6) * (1 + go * 0.2);
    ctx.save();
    ctx.rotate(fx.calm ? 0 : age / 1500);
    for (const { angle, tall, bend, phase } of tongues) {
      const reach = size * (1 + tall * (0.75 + Math.sin(age / 70 + phase) * 0.25) * come);
      const on = (r: number, turn: number): Point => pt(Math.cos(angle + turn) * r, Math.sin(angle + turn) * r);
      mold(ctx, tube([on(size * 0.9, 0), on(mix(size, reach, 0.5), bend * 0.4), on(reach, bend)], [size * 0.15, size * 0.1, 0.3]), phase > 3 ? light : main, deep, 1.8);
    }
    ctx.restore();
    const disc = new Path2D();
    disc.arc(0, 0, size, 0, TAU);
    mold(ctx, disc, face, deep, 4);
    ctx.lineWidth = 2;
    ctx.strokeStyle = light;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.88, 0, TAU);
    ctx.stroke();
    ctx.scale(size / 82, size / 82);
    ctx.fillStyle = fx.palette.night ? '#1a1312' : '#2a1613';
    ctx.fill(crow);
  });
}

/** 布景中的日月所在；異月升到這裡正好把它蓋住 */
export const ORB: Point = { x: 565, y: 134 };

/** 升起的一輪月：血月、屍月都用它；雲影橫過月面 */
export function moon(fx: Vfx, at: Point, radius: number, style: EffectStyle, life: number): void {
  const { deep, main, light } = solidTone(fx, style);
  fx.add(life, (ctx, _, age) => {
    const up = easeOut(during(age, 0, 520));
    ctx.globalAlpha = Math.min(1, age / 260, (life - age) / 380) * 0.95;
    ctx.translate(at.x, at.y + (1 - up) * 150);
    const disc = new Path2D();
    disc.arc(0, 0, radius, 0, TAU);
    mold(ctx, disc, main, deep, 3);
    const shown = ctx.globalAlpha;
    ctx.save();
    ctx.clip(disc);
    ctx.globalAlpha = shown * 0.3;
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(-radius * 0.26, -radius * 0.24, radius * 0.92, 0, TAU);
    ctx.fill();
    // 月面的暗斑
    ctx.globalAlpha = shown * 0.26;
    ctx.fillStyle = deep;
    for (const [dx, dy, size, k] of [[-0.34, -0.3, 0.3, 0], [0.26, -0.08, 0.36, 1], [-0.12, 0.42, 0.26, 2], [0.44, 0.44, 0.18, 3]] as const) {
      ctx.save();
      ctx.translate(dx * radius, dy * radius);
      ctx.scale(size * radius, size * radius * 0.8);
      ctx.fill(BLOTS[k % BLOTS.length]!);
      ctx.restore();
    }
    ctx.restore();
    // 幾縷雲橫過月前，兩端伸出月外
    ctx.globalAlpha = shown * 0.8;
    ctx.fillStyle = fx.palette.night ? '#0e1213' : '#221e1d';
    for (const [dy, long, thick, pace] of [[0.3, 1.7, 0.07, 46], [0.52, 1.3, 0.05, -64], [-0.2, 1.15, 0.035, 80]] as const) {
      const slide = age / pace;
      ctx.fill(tube([-1, -0.45, 0.1, 0.6, 1].map((s, k) => pt(s * long * radius + slide, dy * radius + (k % 2 ? -4 : 4))), [0.3, thick * radius, thick * radius * 0.6, thick * radius * 0.9, 0.3]));
    }
  }, 'ground');
}

/** 九天倒懸的長河，自高處盤旋而下，灌在對手身上 */
export function cataract(fx: Vfx, from: Point, body: Body, style: EffectStyle, width: number, travel: number, life: number): void {
  const { rng } = fx;
  const { deep, main, light } = solidTone(fx, style);
  // 夜裡的 deep 是勾邊用的亮色，大片的暗流另用沉的一階
  const shadow = fx.palette.night ? '#2b0f0e' : deep;
  const COUNT = 20;
  const side = Math.sign(body.x - from.x) || 1;
  for (let i = 0; i < COUNT; i++) {
    const across = (i / (COUNT - 1)) * 2 - 1;
    const [thick, lag, phase] = [width * rng.range(0.13, 0.27), rng.range(0, 0.12), rng.range(-0.3, 0.3)];
    const color = i % 5 === 2 ? light : i % 3 === 0 ? shadow : main;
    fx.add(life, (ctx, t, age) => {
      const head = easeOut(clamp(age / travel - lag));
      const tail = during(age, life * (0.6 - lag), life) ** 1.4;
      if (head - tail < 0.04) return;
      const path = [from, plus(from, side * 330, 30), pt(body.x - side * 250, GROUND - 300), pt(body.x, GROUND + 14)] as const;
      const line = Array.from({ length: 14 }, (_, k) => {
        const s = mix(tail, head, k / 13);
        const [p, q] = [curve(path, s), curve(path, Math.min(1, s + 0.02))];
        const gap = Math.hypot(q.x - p.x, q.y - p.y) || 1;
        const off = across * width * 0.5 * (0.45 + Math.sin(s * Math.PI) * 0.55 + s * 0.4) + Math.sin(s * 9 + phase - age / 95) * width * 0.13;
        return pt(p.x - ((q.y - p.y) / gap) * off, p.y + ((q.x - p.x) / gap) * off);
      });
      ctx.globalAlpha = Math.min(1, (1 - t) * 4) * (color === light ? 0.8 : 0.92);
      ctx.fillStyle = color;
      ctx.fill(tube(line, line.map((_, k) => 0.3 + thick * (color === light ? 0.3 : 0.62) * Math.sin((k / 13) * Math.PI) ** 0.5)));
    }, i % 4 === 3 ? 'front' : 'back');
  }
}

// ---- 草木 ----

/** 春色由樹下往兩側漫開：滿地新草與野花 */
export function meadow(fx: Vfx, center: number, delay: number, life: number): void {
  const { rng } = fx;
  const { deep, main, light } = solidTone(fx, 'vine');
  const petal = solidTone(fx, 'charm');
  const tufts = Array.from({ length: 74 }, (_, i) => {
    const x = ((i + rng.range(0, 1)) / 74) * (WIDTH + 40) - 20;
    return { x, y: GROUND + rng.range(-2, 46), tall: rng.range(15, 40), lean: rng.range(-9, 9), wait: delay + Math.abs(x - center) * 0.95 + rng.range(0, 90), flower: rng.chance(0.42), hue: rng.chance(0.5) };
  }).sort((a, b) => a.y - b.y);
  fx.add(life, (ctx, _, age) => {
    const fade = Math.min(1, (life - age) / 420);
    for (const { x, y, tall, lean, wait, flower, hue } of tufts) {
      const up = easeOut(during(age, wait, wait + 260));
      if (up <= 0) continue;
      const wind = Math.sin(age / 210 + x / 60) * 4;
      ctx.globalAlpha = fade;
      for (const [k, color] of [[-1, deep], [1, main], [0, light]] as const) {
        ctx.fillStyle = color;
        ctx.fill(tube([pt(x + k * 3, y), pt(x + k * 7 + lean * 0.4, y - tall * up * 0.55), pt(x + k * 12 + lean + wind, y - tall * up * (k ? 0.8 : 1))], [2.4, 1.9, 0.2]));
      }
      if (!flower || up < 0.7) continue;
      const open = during(age, wait + 180, wait + 380);
      ctx.fillStyle = hue ? petal.main : petal.light;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(x + lean + wind + Math.cos((i / 5) * TAU) * 4.4 * open, y - tall * up - 2 + Math.sin((i / 5) * TAU) * 4 * open, 3.6 * open, 0, TAU);
        ctx.fill();
      }
    }
  }, 'ground');
}

// ---- 蠱 ----

interface Burrow { /** 鑽出並昂首 */ rise: number; /** 撲咬 */ bite: number; life: number }
/** 百丈蜈蚣自對手身後破土，凌空弓身，一口咬下 */
export function centipede(fx: Vfx, body: Body, facing: Facing, { rise, bite, life }: Burrow): void {
  const night = fx.palette.night;
  const { line, plate, belly, leg, jaw } = night
    ? { line: '#a9b07c', plate: '#2f3a26', belly: '#4a5633', leg: '#8a5a34', jaw: '#93452f' }
    : { line: '#1f2716', plate: '#3d4a2b', belly: '#66733f', leg: '#9a6236', jaw: '#8e3827' };
  const COUNT = 27;
  const root = pt(body.x + facing * 232, GROUND + 34);
  fx.add(life, (ctx, _, age) => {
    const grown = easeOut(during(age, 0, rise));
    const snap = during(age, rise + 90, rise + 90 + bite) ** 2;
    const away = during(age, life - 380, life);
    const coiled = pt(body.x + facing * 26, GROUND - 330 + Math.sin(age / 130) * 6);
    const head = between(coiled, plus(body.chest, facing * 10, -26), snap);
    const path = [root, plus(root, facing * 74, -300), pt(body.x + facing * 170, GROUND - 480 + snap * 40), head] as const;
    ctx.beginPath();
    ctx.rect(-200, -200, WIDTH + 400, GROUND + 214);
    ctx.clip();
    ctx.globalAlpha = 1 - away ** 2;
    const reach = grown * (1 - away * 0.5);
    for (let i = 0; i <= COUNT; i++) {
      const s = (i / COUNT) * reach;
      const [p, q] = [curve(path, s), curve(path, Math.min(1, s + 0.015))];
      const angle = Math.atan2(q.y - p.y, q.x - p.x || (s > 0.9 ? -facing : 0));
      const size = mix(0.7, 1.1, Math.min(1, s * 1.6));
      ctx.save();
      ctx.translate(p.x + Math.cos(angle + Math.PI / 2) * Math.sin(s * 14 - age / 90) * 4, p.y + Math.sin(angle + Math.PI / 2) * Math.sin(s * 14 - age / 90) * 4);
      ctx.rotate(angle);
      ctx.scale(size, size);
      if (i < COUNT) {
        // 步足成波，一節一對
        for (const side of [-1, 1]) {
          const step = Math.sin(age / 55 - i * 0.8) * 9;
          mold(ctx, tube([pt(0, side * 14), pt(8 + step * 0.4, side * 34), pt(-8 + step, side * 53)], [4, 3, 0.3]), leg, line, 1.8);
        }
        const shell = new Path2D('M-15 -20C-4 -25 10 -23 15 -17V17C10 23 -4 25 -15 20C-10 8 -10 -8 -15 -20Z');
        mold(ctx, shell, i % 2 ? plate : belly, line, 2.4);
        ctx.lineWidth = 1.6;
        ctx.stroke(new Path2D('M-6 -14C-2 -6 -2 6 -6 14'));
      } else {
        for (const side of [-1, 1]) {
          mold(ctx, tube([pt(20, side * 10), pt(58, side * 34), pt(104, side * 20 + Math.sin(age / 80) * 8)], [2.6, 2, 0.3]), leg, line, 1.6);
          // 兩顎開合：撲咬時合攏
          const gape = side * mix(24, 8, snap);
          mold(ctx, tube([pt(18, side * 15), pt(44, gape * 1.35), pt(62, gape * 0.35)], [8, 6.4, 0.4]), jaw, line, 2.4);
        }
        mold(ctx, new Path2D('M-22 -23C2 -33 30 -25 36 -11C39 -4 39 4 36 11C30 25 2 33 -22 23C-14 8 -14 -8 -22 -23Z'), jaw, line, 3);
        for (const side of [-1, 1]) {
          ctx.fillStyle = '#e6d08a';
          ctx.beginPath();
          ctx.arc(19, side * 13, 5, 0, TAU);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  });
}

// ---- 魂 ----

/** 幡後浮現的鬼王：額角如山，雙目空洞，張口吐出萬魂 */
export function ghostKing(fx: Vfx, at: Point, facing: Facing, life: number): void {
  const night = fx.palette.night;
  const { line, face, hollow } = night ? { line: '#8fb5ab', face: '#20302f', hollow: '#0a1011' } : { line: '#a9cdc2', face: '#2f4644', hollow: '#101a1b' };
  const image = surface(460, 420);
  image.translate(230, 210);
  image.lineJoin = 'round';
  const both = (draw: () => void): void => [-1, 1].forEach((sign) => {
    image.save();
    image.scale(sign, 1);
    draw();
    image.restore();
  });
  // 兩側飄散的亂髮
  both(() => {
    for (let i = 0; i < 8; i++) mold(image, tube([pt(66 + i * 4, -92 + i * 20), pt(126 + i * 6, -60 + i * 26), pt(118 + (i % 3) * 26, 10 + i * 22), pt(168 + (i % 2) * 26, 60 + i * 17)], [13, 11, 7, 0.4]), i % 2 ? hollow : face, line, 1.6);
    mold(image, new Path2D('M40 -112C66 -128 92 -150 96 -200C128 -160 118 -108 78 -78Z'), face, line, 2.4);
  });
  mold(image, new Path2D('M0 -138C62 -138 104 -100 104 -38C104 4 88 22 78 48C72 72 60 108 42 126C24 142 -24 142 -42 126C-60 108 -72 72 -78 48C-88 22 -104 4 -104 -38C-104 -100 -62 -138 0 -138Z'), face, line, 3);
  both(() => {
    mold(image, new Path2D('M16 -26C34 -54 74 -58 88 -38C84 -10 60 6 36 2C22 0 14 -10 16 -26Z'), hollow, line, 2.4);
    image.fillStyle = line;
    image.beginPath();
    image.arc(50, -24, 6.5, 0, TAU);
    image.fill();
    fx.brush(image, [pt(8, -52), pt(46, -78), pt(94, -66)], 7, line);
    fx.brush(image, [pt(84, 16), pt(66, 40), pt(62, 74)], 4, line);
    fx.brush(image, [pt(14, -100), pt(24, -84), pt(18, -66)], 3, line);
    mold(image, new Path2D('M4 14L15 32L4 35Z'), hollow, line, 1.6);
  });
  mold(image, new Path2D('M-46 58C-24 46 24 46 46 58C44 98 28 118 0 118C-28 118 -44 98 -46 58Z'), hollow, line, 2.6);
  image.fillStyle = line;
  for (const [x, tall] of [[-34, 24], [-16, 14], [16, 14], [34, 24]] as const) image.fill(polygon([pt(x - 7, 53), pt(x + 7, 53), pt(x, 53 + tall)]));
  image.globalCompositeOperation = 'destination-out';
  const veil = image.createLinearGradient(0, 96, 0, 205);
  veil.addColorStop(0, 'rgba(0,0,0,0)');
  veil.addColorStop(1, 'rgba(0,0,0,1)');
  image.fillStyle = veil;
  image.fillRect(-230, 96, 460, 114);
  fx.add(life, (ctx, _, age) => {
    const shown = easeOut(during(age, 0, 520));
    const grown = 0.72 + shown * 0.3 + (age / life) * 0.05;
    ctx.globalAlpha = Math.min(shown, (life - age) / 380) * 0.92;
    ctx.translate(at.x, at.y + (1 - shown) * 40 + Math.sin(age / 260) * 4);
    ctx.scale(grown * facing, grown);
    ctx.drawImage(image.canvas, -230, -210);
  }, 'back');
}

/** 一長列怨魂自幡中湧出，盤過整片天空 */
export function procession(fx: Vfx, from: Point, facing: Facing, count: number, delay: number, life: number): void {
  const { rng } = fx;
  const { deep, main, light } = solidTone(fx, 'soul');
  for (let i = 0; i < count; i++) {
    const [lane, size] = [rng.range(-54, 74), rng.range(0.7, 1.5)];
    const own = life * rng.range(0.85, 1.1);
    const path = [from, plus(from, facing * 90, -190 + lane), pt(from.x + facing * 520, 70 + lane), pt(from.x + facing * 960, 200 + lane * 2.2)] as const;
    fx.add(own, (ctx, t, age) => {
      const s = t * 0.96;
      const at = curve(path, s);
      const next = curve(path, s + 0.03);
      ctx.translate(at.x, at.y + Math.sin(age / 120 + i) * 7);
      ctx.rotate(Math.atan2(next.y - at.y, next.x - at.x));
      ctx.scale(size, size * facing);
      ctx.globalAlpha = Math.min(1, t * 8, (1 - t) * 5) * 0.86;
      const drift = Math.sin(age / 90 + i) * 8;
      mold(ctx, tube([pt(-92, drift), pt(-52, -drift), pt(-16, 0), pt(4, 0), pt(16, 1)], [0.2, 5, 12, 13, 7]), i % 3 ? main : light, deep, 1.6);
      ctx.fillStyle = fx.palette.night ? '#0a1011' : '#16211f';
      for (const y of [-5, 4]) {
        ctx.beginPath();
        ctx.arc(4, y, 2.4, 0, TAU);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.ellipse(14, 0, 3.6, 2.8 + Math.sin(age / 60 + i), 0, 0, TAU);
      ctx.fill();
    }, i % 3 === 0 ? 'front' : 'back', delay + i * 62);
  }
}

// ---- 神念 ----

/** 天上睜開的無數隻眼：正中一隻遮天巨目，周圍小目次第張開，全都盯著對手 */
export function heavenlyEyes(fx: Vfx, at: Point, size: number, target: Body, life: number): void {
  const { rng } = fx;
  const night = fx.palette.night;
  const { line, white, iris, pupil } = night ? { line: '#aab4d2', white: '#39415c', iris: '#6a78a6', pupil: '#0c0e16' } : { line: '#1c2132', white: '#c3c8cf', iris: '#4c5672', pupil: '#11141f' };
  const small = Array.from({ length: 16 }, (_, i) => {
    const angle = (i / 16) * TAU + rng.range(-0.1, 0.1);
    const ring = i % 2 ? 1.55 : 2.15;
    return { at: pt(at.x + Math.cos(angle) * size * ring * 1.15, at.y + Math.sin(angle) * size * ring * 0.52), size: rng.range(20, 34), delay: 240 + i * 34 };
  }).filter(({ at: { y } }) => y > 14 && y < GROUND - 150);
  for (const eye of [{ at, size, delay: 0 }, ...small]) {
    fx.add(life - eye.delay, (ctx, _, age) => {
      const own = life - eye.delay;
      const open = easeOut(during(age, 60, 340)) * (1 - during(age, own - 180, own));
      const [w, h] = [eye.size, eye.size * 0.5 * open];
      const lid = (sign: number): Point[] => Array.from({ length: 9 }, (_, k) => {
        const s = (k / 8) * 2 - 1;
        return pt(s * w, sign * (1 - Math.abs(s) ** 1.8) * h);
      });
      const shape = polygon([...lid(-1), ...lid(1).reverse()]);
      const aim = Math.atan2(target.chest.y - eye.at.y, target.x - eye.at.x);
      const gaze = pt(Math.cos(aim) * w * 0.18, Math.sin(aim) * h * 0.2);
      ctx.translate(eye.at.x, eye.at.y);
      ctx.globalAlpha = Math.min(1, age / 100, (own - age) / 100);
      ctx.fillStyle = white;
      ctx.fill(shape);
      ctx.save();
      ctx.clip(shape);
      for (const [r, color] of [[0.42, line], [0.39, iris], [0.2, pupil]] as const) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(gaze.x, gaze.y, w * r, 0, TAU);
        ctx.fill();
      }
      const rays = w > 50 ? 22 : 8;
      for (let i = 0; i < rays; i++) {
        const angle = (i / rays) * TAU + age / 2600;
        fx.brush(ctx, [0.22, 0.3, 0.38].map((r) => plus(gaze, Math.cos(angle) * w * r, Math.sin(angle) * w * r)), Math.max(1, w / 60), line);
      }
      ctx.restore();
      fx.brush(ctx, lid(-1), Math.max(4, w / 13), line);
      fx.brush(ctx, lid(1), Math.max(2, w / 26), line);
      if (w > 50) for (const k of [1.32, 1.6]) fx.brush(ctx, lid(-1).slice(1, 8).map(({ x, y }) => pt(x * 0.94, y * k - 5)), 3, line);
    }, 'back', eye.delay);
  }
}

// ---- 情 ----

/** 對手身後立起一座繁華城闕，轉眼自高樓開始一段段傾頹。fall 是傾塌的時刻 */
export function fallingCity(fx: Vfx, x: number, fall: number, life: number): void {
  const { rng } = fx;
  const night = fx.palette.night;
  const { line, wall, shade, roof, lamp } = night
    ? { line: '#a08890', wall: '#33303a', shade: '#24222b', roof: '#4a2f3a', lamp: '#b98a5c' }
    : { line: '#2b2126', wall: '#a89c97', shade: '#7d7173', roof: '#54333e', lamp: '#d9a860' };
  const [WIDE, TALL] = [640, 360];
  const image = surface(WIDE, TALL);
  image.translate(WIDE / 2, TALL);
  const block = (cx: number, base: number, half: number, tall: number): void => {
    mold(image, polygon([pt(cx - half, base), pt(cx - half, base - tall), pt(cx + half, base - tall), pt(cx + half, base)]), wall, line, 2.4);
    image.fillStyle = shade;
    image.fillRect(cx + half * 0.35, base - tall + 2, half * 0.62, tall - 2);
  };
  /** 飛簷：兩端翹起 */
  const eaves = (cx: number, y: number, half: number, tall: number): void => {
    const path = new Path2D(`M${cx - half - 14} ${y - 9}C${cx - half * 0.7} ${y + 1} ${cx - half * 0.5} ${y - tall * 0.6} ${cx - half * 0.34} ${y - tall}H${cx + half * 0.34}C${cx + half * 0.5} ${y - tall * 0.6} ${cx + half * 0.7} ${y + 1} ${cx + half + 14} ${y - 9}L${cx + half} ${y + 5}H${cx - half}Z`);
    mold(image, path, roof, line, 2.4);
  };
  const tower = (cx: number, base: number, half: number, floors: number, step: number): void => {
    for (let i = 0; i < floors; i++) {
      const w = half * (1 - i * 0.14);
      const y = base - i * step;
      block(cx, y, w * 0.74, step);
      image.fillStyle = lamp;
      for (const k of [-0.36, 0, 0.36]) image.fillRect(cx + k * w - 3, y - step * 0.62, 6, step * 0.34);
      eaves(cx, y - step, w, step * 0.42);
    }
    fx.brush(image, [pt(cx, base - floors * step - step * 0.3), pt(cx, base - floors * step - step * 1.05)], 5, line);
  };
  tower(-196, -40, 44, 4, 42);
  tower(214, -40, 40, 3, 46);
  tower(-92, -60, 38, 3, 36);
  tower(112, -60, 42, 5, 40);
  // 城牆：一道長牆，磚縫幾筆帶過
  mold(image, polygon([pt(-300, 0), pt(-296, -74), pt(296, -74), pt(300, 0)]), wall, line, 2.4);
  for (let i = 0; i < 26; i++) fx.brush(image, [pt(rng.range(-285, 250), rng.range(-62, -8)), pt(0, 0)].map((p, k, all) => (k ? plus(all[0]!, rng.range(14, 34), 0) : p)), 1.8, shade);
  for (let cx = -292; cx < 290; cx += 27) block(cx + 8, -72, 8, 13);
  tower(0, -78, 78, 2, 62);
  mold(image, new Path2D('M-30 0V-34C-30 -60 30 -60 30 -34V0Z'), shade, line, 3);
  // 城腳沒入霧裡
  const mist = image.createLinearGradient(0, -46, 0, 0);
  mist.addColorStop(0, 'rgba(0,0,0,0)');
  mist.addColorStop(1, 'rgba(0,0,0,0.9)');
  image.globalCompositeOperation = 'destination-out';
  image.fillStyle = mist;
  image.fillRect(-WIDE / 2, -46, WIDE, 46);
  const SLICES = 11;
  const slices = Array.from({ length: SLICES }, (_, i) => ({ turn: rng.range(-0.34, 0.34), wait: Math.abs(i - 6) * 46 + rng.range(0, 40), sink: rng.range(0.85, 1.2) }));
  const base = GROUND + 2;
  fx.add(life, (ctx, _, age) => {
    ctx.beginPath();
    ctx.rect(-100, -200, WIDTH + 200, base + 200);
    ctx.clip();
    ctx.globalAlpha = Math.min(1, (life - age) / 300) * 0.94;
    const up = easeOut(during(age, 0, 460));
    if (age < fall) {
      ctx.drawImage(image.canvas, x - WIDE / 2, base - TALL * up, WIDE, TALL);
      return;
    }
    const wide = WIDE / SLICES;
    const density = image.canvas.width / WIDE;
    slices.forEach(({ turn, wait, sink }, i) => {
      const go = during(age - fall, wait, wait + 720) ** 2;
      ctx.save();
      ctx.translate(x - WIDE / 2 + (i + 0.5) * wide, base + go * TALL * sink);
      ctx.rotate(turn * go * 1.6);
      ctx.drawImage(image.canvas, i * wide * density, 0, wide * density, image.canvas.height, -wide / 2, -TALL, wide + 0.6, TALL);
      ctx.restore();
    });
  }, 'back');
}

// ---- 無相 ----

/** 萬象歸無：五色氣流旋入一輪虛空，虛空先脹後縮，最後只剩一點 */
export function hollow(fx: Vfx, body: Body, radius: number, collapse: number, life: number): void {
  const styles: EffectStyle[] = ['slash', 'vine', 'water', 'fire', 'spike'];
  const { rng } = fx;
  const rim = fx.palette.night ? '#e4dcc8' : '#f3ecda';
  const streams = Array.from({ length: 25 }, (_, i) => ({ tone: solidTone(fx, styles[i % 5]!), angle: (i / 25) * TAU, long: rng.range(0.9, 1.7), far: rng.range(1.5, 2.5), thick: rng.range(6, 13), pale: i % 4 === 0, dark: i % 5 !== 0 && i % 2 === 0 }));
  fx.add(life, (ctx, _, age) => {
    const open = easeOut(during(age, 0, 320));
    const shut = during(age, collapse, life) ** 2.4;
    const size = radius * open * (1 - shut);
    ctx.translate(body.x, body.chest.y);
    ctx.globalAlpha = Math.min(1, age / 120);
    for (const { tone, angle, long, far, thick, pale, dark } of streams) {
      const line = Array.from({ length: 9 }, (_, k) => {
        const s = k / 8;
        const a = angle + age / 260 + s * long;
        const r = mix(far * (1.05 - shut * 0.6), 0.92, s ** 0.8) * Math.max(size, 4);
        return pt(Math.cos(a) * r, Math.sin(a) * r * 0.86);
      });
      ctx.fillStyle = dark ? '#1b1a1d' : pale ? tone.light : tone.main;
      ctx.fill(tube(line, line.map((_, k) => 0.3 + Math.sin((k / 8) * Math.PI) * thick * (size / radius))));
    }
    ctx.scale(1, 0.96);
    const disc = new Path2D();
    disc.arc(0, 0, Math.max(0.5, size), 0, TAU);
    mold(ctx, disc, '#0d0c0e', rim, 5 * (1 - shut * 0.6));
  }, 'back');
}

// ---- 金剛 ----

/** 明王的火輪在地上投下的一圈法印，隨身形一同綻開 */
export function mandala(fx: Vfx, x: number, radius: number, life: number): void {
  const { line, fill } = bronzeTone(fx);
  fx.add(life, (ctx, _, age) => {
    const open = easeOut(during(age, 0, 380));
    ctx.translate(x, GROUND + 10);
    ctx.scale(open, open * 0.22);
    ctx.rotate(fx.calm ? 0 : age / 2400);
    ctx.globalAlpha = Math.min(1, (life - age) / 380) * 0.9;
    for (const [r, width] of [[1, 6], [0.9, 2.5], [0.55, 4], [0.24, 3]] as const) {
      ctx.lineWidth = width;
      ctx.strokeStyle = line;
      ctx.beginPath();
      ctx.arc(0, 0, radius * r, 0, TAU);
      ctx.stroke();
    }
    for (let i = 0; i < 12; i++) {
      ctx.rotate(TAU / 12);
      const petal = new Path2D(`M${radius * 0.56} 0C${radius * 0.66} ${-radius * 0.14} ${radius * 0.8} ${-radius * 0.1} ${radius * 0.88} 0C${radius * 0.8} ${radius * 0.1} ${radius * 0.66} ${radius * 0.14} ${radius * 0.56} 0Z`);
      mold(ctx, petal, fill, line, 2.6);
    }
  }, 'ground');
}

/** 一圈貼地的勁風：碎石與塵土往外掃過整個場地 */
export function groundBlast(fx: Vfx, x: number, style: EffectStyle): void {
  const { deep, main } = solidTone(fx, style);
  for (const [delay, reach, color] of [[0, 640, deep], [70, 520, main]] as const) {
    fx.add(620, (ctx, t) => {
      const r = easeOut(t) * reach;
      ctx.translate(x, GROUND + 14);
      ctx.scale(1, 0.13);
      ctx.globalAlpha = (1 - t) * 0.8;
      ctx.lineWidth = 34 * (1 - t) + 3;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();
    }, 'ground', delay);
  }
  for (const side of [-1, 1]) {
    fx.spray('smoke', style, pt(x + side * 40, GROUND + 4), 3, { direction: side > 0 ? -0.2 : Math.PI + 0.2, spread: 0.4, speed: [0.2, 0.5], gravity: 0, size: [14, 24], life: [500, 800] });
  }
}

/** 裂痕自一點向四面竄開，中心留空 */
export function crackle(fx: Vfx, at: Point, reach: number, count: number, color: string): void {
  const { rng } = fx;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * TAU + rng.range(-0.22, 0.22);
    const long = reach * rng.range(0.7, 1.15);
    const line = [0.2, 0.42, 0.6, 0.8, 1].map((s, k) => plus(at, Math.cos(angle + (k % 2 ? 0.13 : -0.07)) * long * s, Math.sin(angle + (k % 2 ? 0.13 : -0.07)) * long * s));
    const across = pt(-Math.sin(angle), Math.cos(angle));
    fx.add(340, (ctx, t) => {
      ctx.globalAlpha = 1 - t * t;
      const drawn = partly(line, Math.min(1, t * 6));
      const half = (k: number): number => 4.2 * (1 - k / 4.4) * (1 - t * 0.5);
      ctx.fillStyle = color;
      ctx.fill(polygon([...drawn.map((p, k) => plus(p, across.x * half(k), across.y * half(k))), ...drawn.map((p, k) => plus(p, -across.x * half(k), -across.y * half(k))).reverse()]));
    });
  }
}
