import type { Point } from './camera';
import { between, tube } from './ink';
import { TONES, type EffectStyle, type Tone } from './palette';
import { STAGE } from './scene';
import { FLAT, easeOut, type Layer, type ParticleKind, type Vfx } from './vfx';

type Context = CanvasRenderingContext2D;
export type Facing = 1 | -1;
/** 人物的腳下與身體中心 */
export interface Body { x: number; chest: Point; facing: Facing }

const TAU = Math.PI * 2;
const feet = ({ x }: Body): Point => ({ x, y: STAGE.ground + 4 });

/** 每隔一段時間放行一次，拖尾粒子的疏密不隨影格率改變 */
function every(interval: number): (age: number) => boolean {
  let next = 0;
  return (age) => {
    if (age < next) return false;
    next = age + interval;
    return true;
  };
}

// ---- 飛行物：一律細長，尾端只拖一筆淡墨 ----

type Path = (t: number) => Point;
/** 在飛行物自身的座標裡繪製，x 為前進方向 */
export type Head = (ctx: Context, tone: Tone, age: number) => void;

/** 各屬性飛行時偏離直線的方式 */
function route(style: EffectStyle, from: Point, to: Point, turn: number): Path {
  const bend = (offset: (t: number) => number): Path => (t) => {
    const at = between(from, to, t);
    return { x: at.x, y: at.y + offset(t) };
  };
  switch (style) {
    case 'fire': return bend((t) => -Math.sin(t * Math.PI) * 18);
    case 'poison': return bend((t) => -Math.sin(t * Math.PI) * 46);
    case 'water': return bend((t) => Math.sin(t * TAU + turn) * 16 * (1 - t));
    case 'soul': return bend((t) => Math.sin(t * Math.PI * 3 + turn * 3) * 22 * (1 - t));
    case 'charm': return bend((t) => Math.sin(t * TAU + turn * 3) * 18 * (1 - t));
    default: return bend(() => 0);
  }
}

function solid(ctx: Context, path: Path2D, fill: string, line: string, width = 1.2): void {
  ctx.fillStyle = fill;
  ctx.fill(path);
  ctx.lineJoin = 'round';
  ctx.lineWidth = width;
  ctx.strokeStyle = line;
  ctx.stroke(path);
}

const pt = (x: number, y: number): Point => ({ x, y });

/** 符紙一張，硃砂或墨畫著符膽 */
const talisman = (paper: string, mark: string): Head => (ctx, { deep }, age) => {
  ctx.rotate(Math.sin(age / 90) * 0.08);
  solid(ctx, new Path2D('M-15 -6L15 -6L15 6L-15 6Z'), paper, deep, 1);
  ctx.strokeStyle = mark;
  ctx.lineWidth = 1.3;
  ctx.stroke(new Path2D('M10 -3L10 3M7 0L-3 0M4 -3Q0 -5 0 0T-4 3M-7 -3L-7 3L-11 0Z'));
};

/** 一柄飛劍，劍尖朝 x 正向；柄後拖一縷淡墨劍氣 */
export const flyingSword: Head = (ctx, { deep, main, light, core }, age) => {
  const sway = Math.sin(age / 260) * 3;
  const faded = ctx.globalAlpha;
  ctx.globalAlpha = faded * 0.4;
  ctx.fillStyle = main;
  ctx.fill(tube([pt(-84, sway), pt(-62, -sway * 0.5), pt(-42, 0)], [0.2, 1.4, 2.4]));
  ctx.globalAlpha = faded;
  solid(ctx, new Path2D('M52 0L40 -3.4L-22 -4.2L-22 4.2L40 3.4Z'), main, deep, 1.2);
  ctx.fillStyle = light;
  ctx.fill(new Path2D('M46 0L38 -1.1L-20 -1.2L-20 0Z'));
  // 兩刃各描一線金
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = core;
  ctx.stroke(new Path2D('M-20 -3.6L39 -2.9L50 0L39 2.9L-20 3.6'));
  solid(ctx, new Path2D('M-41 -2L-25 -2L-25 2L-41 2Z'), main, deep, 0.9);
  solid(ctx, new Path2D('M-26 -8.5L-22 -8.5L-22 8.5L-26 8.5Z'), core, deep, 0.7);
  solid(ctx, new Path2D('M-45 -3L-41 -3L-41 3L-45 3Z'), core, deep, 0.7);
};

/** 殘劍：劍身自中段斷去，斷口參差 */
export const brokenSword: Head = (ctx, { deep, main, light, core }) => {
  solid(ctx, new Path2D('M18 -3.8L10 -1.6L16 0.4L7 4.2L-22 4.2L-22 -4.2Z'), main, deep, 1.2);
  ctx.fillStyle = light;
  ctx.fill(new Path2D('M13 -2.6L-20 -1.6L-20 0L11 -0.8Z'));
  solid(ctx, new Path2D('M-41 -2L-25 -2L-25 2L-41 2Z'), main, deep, 0.9);
  solid(ctx, new Path2D('M-26 -8.5L-22 -8.5L-22 8.5L-26 8.5Z'), core, deep, 0.7);
  // 斷口前方散著兩片碎鐵
  solid(ctx, new Path2D('M26 -3L34 -1L27 2Z'), main, deep, 0.8);
  solid(ctx, new Path2D('M38 1L43 2.4L39 4Z'), main, deep, 0.8);
};

/** 一彎劍氣，弧背朝前，後緣拖著乾筆 */
export const swordArc: Head = (ctx, { deep, main, light }) => {
  const bow = (radius: number, reach: number, shift: number) => [-1, -0.5, 0, 0.5, 1].map((s) => pt(Math.cos(s * reach) * radius - radius + shift, Math.sin(s * reach) * radius));
  solid(ctx, tube(bow(52, 1.12, 14), [0.2, 4.6, 7, 4.6, 0.2]), light, deep, 1.4);
  ctx.fillStyle = main;
  ctx.fill(tube(bow(52, 0.9, 9), [0.1, 1.5, 2.4, 1.5, 0.1]));
  ctx.globalAlpha *= 0.6;
  ctx.fillStyle = deep;
  for (const [reach, shift, width] of [[0.92, 2, 1.3], [0.7, -6, 1], [0.46, -14, 0.8]] as const) ctx.fill(tube(bow(50, reach, shift), [0.1, width, width, width, 0.1]));
};

/** 怨魂之首：額圓、頦尖，張口而來，身後拖著長煙 */
export const wraithHead: Head = (ctx, { deep, main, light }, age) => {
  const drift = Math.sin(age / 70) * 6;
  ctx.globalAlpha *= 0.9;
  solid(ctx, tube([pt(-62, drift), pt(-38, -drift), pt(-14, 0), pt(4, 0), pt(15, 1)], [0.2, 4, 10, 12, 7]), light, deep, 1.3);
  ctx.fillStyle = main;
  ctx.fill(tube([pt(-46, -drift * 0.6), pt(-24, 3), pt(-8, 6)], [0.2, 2.6, 0.6]));
  ctx.fillStyle = deep;
  for (const y of [-5, 4]) ctx.fill(tube([pt(1, y), pt(6, y * 0.86)], [2.2, 1.5]));
  ctx.beginPath();
  ctx.ellipse(14, 0, 3.4, 2.6 + Math.sin(age / 50) * 0.8, 0, 0, TAU);
  ctx.fill();
};

const HEADS: Partial<Record<EffectStyle, Head>> = {
  slash: flyingSword,
  // 凝練丹火
  fire: (ctx, { deep, main, light, core }, age) => {
    const lick = Math.sin(age / 45) * 2;
    solid(ctx, tube([pt(-26, lick), pt(-8, -lick * 0.6), pt(6, 0), pt(13, 0)], [0.3, 5, 6.4, 3]), main, deep, 1);
    ctx.fillStyle = light;
    ctx.fill(tube([pt(-12, lick * 0.5), pt(3, 0), pt(10, 0)], [0.3, 3.8, 2]));
    ctx.fillStyle = core;
    ctx.fill(tube([pt(0, 0), pt(8, 0)], [0.6, 1.8]));
  },
  ice: (ctx, { deep, main, light }) => {
    solid(ctx, new Path2D('M30 0L4 -4L-20 -1.4L-24 0L-18 2L6 4.4Z'), light, deep, 1);
    ctx.fillStyle = main;
    ctx.fill(new Path2D('M30 0L-24 0L-18 2L6 4.4Z'));
  },
  water: (ctx, { deep, main, light }, age) => {
    // 一支水箭：箭首銳利，箭尾如水流般輕擺
    const curl = Math.sin(age / 60) * 2;
    solid(ctx, tube([pt(-46, -curl), pt(-24, curl), pt(0, 0), pt(12, 0), pt(28, 0)], [0.3, 2.4, 3.4, 4, 0.2]), main, deep, 1);
    ctx.fillStyle = light;
    ctx.fill(tube([pt(-30, curl * 0.3), pt(-8, -0.6), pt(20, -0.6)], [0.2, 1.1, 0.5]));
  },
  // 三枚毒針
  poison: (ctx, { deep, main }) => {
    for (const [x, y] of [[0, 0], [-13, -7], [-16, 7]] as const) solid(ctx, tube([pt(x - 14, y), pt(x, y), pt(x + 15, y)], [0.5, 1.8, 0.2]), main, deep, 0.8);
  },
  mind: talisman('#efe6cd', '#3b4468'),
  corpse: talisman('#c9bf94', '#8a2f24'),
  soul: (ctx, { deep, light, main }, age) => {
    const drift = Math.sin(age / 70) * 5;
    ctx.globalAlpha *= 0.85;
    solid(ctx, tube([pt(-46, drift), pt(-24, -drift), pt(-4, 0), pt(9, 0)], [0.2, 3, 7, 5]), light, main, 1);
    ctx.fillStyle = deep;
    for (const y of [-2, 2.6]) ctx.fill(new Path2D(`M3 ${y}h4v1.2h-4z`));
  },
  blood: (ctx, { deep, main, light }) => {
    const arc = [-1.1, -0.55, 0, 0.55, 1.1].map((a) => pt(Math.cos(a) * 30 - 22, Math.sin(a) * 30));
    solid(ctx, tube(arc, [0.2, 2.8, 4.2, 2.8, 0.2]), main, deep, 0.9);
    ctx.fillStyle = light;
    ctx.fill(tube(arc.map(({ x, y }) => pt(x + 1.8, y)), [0.1, 0.7, 1, 0.7, 0.1]));
  },
  charm: (ctx, { deep, main, light }, age) => {
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(-i * 13, Math.sin(age / 70 + i * 1.3) * 5);
      ctx.rotate(age / 160 + i);
      solid(ctx, tube([pt(-6, 0), pt(1, 0), pt(6, 0)], [0.3, 3 - i * 0.4, 1]), i % 2 ? light : main, deep, 0.7);
      ctx.restore();
    }
  },
};

/** 水墨氣勁：一道凝實的筆鋒 */
export const qi: Head = (ctx, { deep, main, light }, age) => {
  const sway = Math.sin(age / 60) * 2;
  solid(ctx, tube([pt(-34, sway), pt(-12, -sway), pt(6, 0), pt(18, 0)], [0.2, 4, 4.6, 0.6]), main, deep, 1);
  ctx.fillStyle = light;
  ctx.fill(tube([pt(-14, -sway), pt(2, 0), pt(13, 0)], [0.2, 1.4, 0.3]));
};

const TRAIL: Partial<Record<EffectStyle, ParticleKind>> = {
  fire: 'dot', ice: 'flake', water: 'drop', poison: 'smoke', soul: 'dot', blood: 'blot', charm: 'petal', corpse: 'smoke',
};

/** 飛行物的樣子：size 是大小的倍率，head 省略時用該屬性自己的造型 */
export interface Shape { size?: number; head?: Head }
export interface Flight extends Shape {
  layer?: Layer;
  /** 已在原處成形，出手時不再淡入 */
  formed?: boolean;
  /** 偏離直線的弧度，正值往上拱；省略時依屬性而定 */
  arch?: number;
}

const missile = (fx: Vfx, style: EffectStyle, head: Head | undefined): { tone: Tone; head: Head } => ({
  tone: style === 'slash' && head !== swordArc && head !== qi ? fx.swordTone : fx.tone(style), head: head ?? HEADS[style] ?? qi,
});

/** 放出一枚飛行物；抵達時間由呼叫者掌握 */
export function launch(fx: Vfx, from: Point, to: Point, style: EffectStyle, duration: number, { layer = 'front', formed = false, size = 1, head: custom, arch }: Flight = {}): void {
  const path: Path = arch === undefined ? route(style, from, to, fx.rng.range(-1, 1)) : (t) => {
    const at = between(from, to, t);
    return { x: at.x, y: at.y - Math.sin(t * Math.PI) * arch };
  };
  const { tone, head } = missile(fx, style, custom);
  const [kind, ready] = [TRAIL[style], every(46)];
  fx.add(duration, (ctx, t) => {
    // 一筆淡墨拖尾，由遠而近漸濃
    const tail = [0.3, 0.2, 0.1, 0.02].map((back) => path(Math.max(0, t - back)));
    ctx.fillStyle = tone.deep;
    ctx.globalAlpha = 0.26;
    ctx.fill(tube(tail, [0.2, 1.6, 3, 3.4]));
    const [at, before] = [path(t), path(Math.max(0, t - 0.03))];
    if (kind && ready(t * duration)) fx.emit(kind, style, at, { vx: fx.rng.range(-0.02, 0.02), vy: fx.rng.range(-0.04, 0.03), life: 300, size: kind === 'smoke' ? 6 : fx.rng.range(1.5, 3) });
    ctx.globalAlpha = formed ? 1 : Math.min(1, t * 8);
    ctx.translate(at.x, at.y);
    ctx.rotate(t < 0.03 ? Math.atan2(to.y - from.y, to.x - from.x) : Math.atan2(at.y - before.y, at.x - before.x));
    ctx.scale(size, size);
    head(ctx, tone, t * duration);
  }, layer);
}

/** 法術在半空凝聚成形：兩三縷墨氣繞著收攏，再顯出形體，對準目標懸著，直到 life 結束 */
export function conjure(fx: Vfx, at: Point, aim: Point, style: EffectStyle, forming: number, life: number, { size = 1, head: custom }: Shape = {}, wisps = 3): void {
  const { tone, head } = missile(fx, style, custom);
  gather(fx, () => at, style, forming, wisps, 0.62);
  const angle = Math.atan2(aim.y - at.y, aim.x - at.x);
  fx.add(life, (ctx, _, age) => {
    const shown = easeOut(Math.max(0, Math.min(1, (age / forming - 0.35) / 0.65)));
    if (shown <= 0) return;
    ctx.globalAlpha = shown;
    ctx.translate(at.x, at.y);
    ctx.rotate(angle);
    ctx.scale(size * (0.35 + shown * 0.65), size * shown);
    head(ctx, tone, age);
  });
}

// ---- 斬擊 ----

/** 一筆弧形刀光：濃墨為骨，外緣乾筆飛白，內藏一線月白鋒芒 */
export function slash(fx: Vfx, at: Point, facing: Facing, index: number): void {
  const { rng } = fx;
  const { deep, light, core } = fx.tone('slash');
  const tilt = [-0.35, 0.5, 0.05, -0.75, 0.8][index % 5]!;
  const flip = index % 2 ? -1 : 1;
  const RADIUS = 98;
  const angleAt = (s: number) => -1.25 + s * 2.4;
  // 筆毛：愈靠外緣起筆愈晚、收筆愈早，墨也愈乾
  const bristles = Array.from({ length: 13 }, (_, i) => {
    const dry = i / 12;
    return {
      radius: RADIUS + 2 + dry * 15 + rng.range(-0.8, 0.8), width: rng.range(0.6, 2) * (1.15 - dry * 0.5),
      start: dry * 0.34 + rng.range(0, 0.12), end: 1 - dry * 0.24 - rng.range(0, 0.14), opacity: rng.range(0.4, 0.8) * (1 - dry * 0.45),
    };
  });
  const spine = (radius: number, from: number, to: number): Point[] =>
    [0, 0.25, 0.5, 0.75, 1].map((s) => {
      const angle = angleAt(from + (to - from) * s);
      return pt(Math.cos(angle) * radius - 58, Math.sin(angle) * radius);
    });
  // 起筆即見大半，頓幀時停在完整的一筆上
  fx.add(290, (ctx, t) => {
    const head = easeOut(Math.min(1, t * 3.4));
    const tail = Math.max(0, t - 0.36) ** 1.3 * 1.7;
    if (tail >= head - 0.04) return;
    const fade = Math.min(1, (1 - t) * 2.2);
    ctx.translate(at.x, at.y);
    ctx.scale(facing, flip);
    ctx.rotate(tilt);
    ctx.globalAlpha = fade;
    ctx.fillStyle = deep;
    ctx.fill(tube(spine(RADIUS, tail, head), [0.2, 3.6, 6.4, 4.4, 0.3]));
    ctx.strokeStyle = deep;
    ctx.lineCap = 'round';
    for (const { radius, width, start, end, opacity } of bristles) {
      const [a, b] = [Math.max(tail * 1.15, start), Math.min(head, end)];
      if (b - a < 0.04) continue;
      ctx.globalAlpha = fade * opacity;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(-58, 0, radius + t * 5, angleAt(a), angleAt(b));
      ctx.stroke();
    }
    ctx.globalAlpha = fade;
    ctx.fillStyle = light;
    ctx.fill(tube(spine(95, tail, head), [0.1, 1.4, 2.2, 1.6, 0.1]));
    ctx.fillStyle = core;
    ctx.fill(tube(spine(94.4, tail, head), [0.1, 0.5, 0.9, 0.7, 0.1]));
  }, 'front', -60);
}

/** 爪痕：三道略彎的枯筆，由上而下掠過 */
export function rake(fx: Vfx, at: Point, facing: Facing): void {
  const { deep, main } = fx.tone('spark');
  fx.add(270, (ctx, t) => {
    ctx.translate(at.x, at.y);
    ctx.scale(facing, 1);
    ctx.rotate(0.42);
    ctx.globalAlpha = Math.min(1, (1 - t) * 2);
    [-1, 0, 1].forEach((i) => {
      const go = easeOut(Math.max(0, Math.min(1, t * 4.5 - (i + 1) * 0.12)));
      const reach = 70 - Math.abs(i) * 14;
      const points = [-1, -0.4, 0.2, 1].map((s) => pt(i * 14 + 7 * (1 - s * s), -reach / 2 + (reach * (Math.min(s, go * 2 - 1) + 1)) / 2));
      fx.brush(ctx, points, 5.4 * (1 - t * 0.5), i ? deep : main);
    });
  }, 'front', -50);
}

/** 蓄力：幾縷墨氣由四周旋繞著收向掌中，愈近愈細；focus 隨人物移動 */
export function gather(fx: Vfx, focus: () => Point, style: EffectStyle, duration: number, count: number, spread = 1): void {
  const { rng } = fx;
  const { deep, main } = fx.tone(style);
  const turn = rng.range(0, TAU);
  for (let i = 0; i < count; i++) {
    const [angle, reach] = [turn + (i / count) * TAU + rng.range(-0.3, 0.3), rng.range(50, 78) * spread];
    const life = duration * 0.62;
    fx.add(life, (ctx, t) => {
      const { x, y } = focus();
      const points = [0, 0.33, 0.66, 1].map((back) => {
        const s = Math.min(1, t * 1.25 - back * 0.25);
        const radius = reach * (1 - Math.max(0, s) ** 1.6);
        const around = angle + s * 1.5;
        return pt(x + Math.cos(around) * radius, y + Math.sin(around) * radius * 0.8);
      });
      ctx.globalAlpha = Math.min(1, t * 4, (1 - t) * 5) * 0.62;
      fx.brush(ctx, points, 3, i % 2 ? deep : main);
    }, i % 2 ? 'back' : 'front', (i / count) * duration * 0.38);
  }
}

/** 蹬地而出：腳後掃起兩筆塵痕 */
export function kickOff(fx: Vfx, x: number, facing: Facing): void {
  const { deep } = fx.tone('spark');
  const y = STAGE.ground + 4;
  fx.add(300, (ctx, t) => {
    ctx.globalAlpha = (1 - t) * 0.4;
    for (const i of [0, 1]) {
      const near = 10 + i * 12 + easeOut(t) * 22;
      const far = near + (34 - i * 8) * easeOut(Math.min(1, t * 2.4)) + 1;
      fx.brush(ctx, [pt(x - facing * near, y - i * 3), pt(x - facing * (near + far) * 0.5, y - 4 - i * 4), pt(x - facing * far, y - 9 - i * 6)], 3.4, deep);
    }
  }, 'ground');
}

/** 收招後留在身上的一道細痕 */
export function scar(fx: Vfx, at: Point, style: EffectStyle, reach: number, tilt: number): void {
  const { deep, core } = fx.tone(style);
  fx.add(280, (ctx, t) => {
    ctx.translate(at.x, at.y);
    ctx.rotate(tilt);
    ctx.globalAlpha = 1 - t * t;
    const go = reach * easeOut(Math.min(1, t * 4));
    const points = [pt(-go, 3), pt(0, -2), pt(go, 2)];
    fx.brush(ctx, points, 5 * (1 - t * 0.6), deep);
    fx.brush(ctx, points, 1.8 * (1 - t * 0.6), core);
  });
}

// ---- 天雷、地突、靈藤 ----

/** 鋸齒般的電光，取中點反覆偏移 */
function jagged(fx: Vfx, from: Point, to: Point, rough: number, depth: number, steep = 0.4): Point[] {
  let points = [from, to];
  for (let level = 0, sway = rough; level < depth; level++, sway *= 0.52) {
    points = points.flatMap((p, i) => {
      const next = points[i + 1];
      return next ? [p, { x: (p.x + next.x) / 2 + fx.rng.range(-sway, sway), y: (p.y + next.y) / 2 + fx.rng.range(-sway, sway) * steep }] : [p];
    });
  }
  return points;
}

/** 電光的一段主幹或分岔：由粗到細的折角長條，width 是起點的寬度 */
interface Bolt { points: Point[]; width: number }

/** 折角銳利的長條；圓滑的 tube 會讓電光看起來像樹枝 */
function shaft({ points, width }: Bolt, grow: number): Path2D {
  const last = points.length - 1;
  const [near, far]: [Point[], Point[]] = [[], []];
  points.forEach((p, i) => {
    const [a, b] = [points[Math.max(0, i - 1)]!, points[Math.min(last, i + 1)]!];
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    // 粗細忽寬忽窄，末端收成一點
    const half = (width / 2) * (1 - (i / last) ** 1.6 * 0.72) * (i % 2 ? 1.18 : 0.8) + grow;
    const reach = i === last ? grow * 0.5 : half;
    near.push(pt(p.x - ((b.y - a.y) / length) * reach, p.y + ((b.x - a.x) / length) * reach));
    far.push(pt(p.x + ((b.y - a.y) / length) * reach, p.y - ((b.x - a.x) / length) * reach));
  });
  const path = new Path2D();
  polyline(path, [...near, ...far.reverse()]);
  path.closePath();
  return path;
}

/** 濃墨為鞘、淡紫為身、月白為芯；靠墨色襯出亮，不用發光 */
function electric(fx: Vfx, ctx: Context, bolts: Bolt[]): void {
  const { deep, main, core } = TONES.bolt;
  // 夜裡墨鞘會沒入天色，改用沉一階的紫
  const sheath = fx.palette.night ? deep : '#25222f';
  for (const [grow, color] of [[2.6, sheath], [0, main]] as const) {
    ctx.fillStyle = color;
    for (const bolt of bolts) ctx.fill(shaft(bolt, grow));
  }
  ctx.fillStyle = core;
  for (const { points, width } of bolts) ctx.fill(shaft({ points, width: width * 0.62 }, 0));
}

function polyline(path: Path2D, points: Point[]): void {
  points.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
}

export function arc(fx: Vfx, from: Point, to: Point, life: number, delay = 0, width = 3): void {
  const bolt = { points: jagged(fx, from, to, 12, 3), width };
  fx.add(life, (ctx, t) => {
    ctx.globalAlpha = Math.min(1, (1 - t) * 1.8);
    electric(fx, ctx, [bolt]);
  }, 'front', delay);
}

/** 由主幹兩側岔出幾枝，愈靠末端愈短 */
function forked(fx: Vfx, points: Point[], width: number, count: number, reach: number): Bolt[] {
  const last = points.length - 1;
  const heading = Math.atan2(points[last]!.y - points[0]!.y, points[last]!.x - points[0]!.x);
  const branches = Array.from({ length: count }, (_, i): Bolt => {
    const at = Math.min(last - 1, Math.max(1, Math.round(((i + 0.6) / count) * last * 0.82)));
    const angle = heading + (i % 2 ? 1 : -1) * fx.rng.range(0.45, 0.95);
    const length = reach * fx.rng.range(0.6, 1.1) * (1 - (at / last) * 0.4);
    const root = points[at]!;
    return { points: jagged(fx, root, pt(root.x + Math.cos(angle) * length, root.y + Math.sin(angle) * length), 20, 3, 1), width: width * 0.42 };
  });
  return [...branches, { points, width }];
}

/** 粗細不同的兩道電光先後閃現：先是引路的細線，再是劈實的主雷，熄滅前又跳一下 */
function discharge(fx: Vfx, make: () => Bolt[], life: number, delay = 0): void {
  const [strike, echo] = [make(), make()];
  const LEAD = 40;
  fx.add(life, (ctx, t, age) => {
    if (age < LEAD) {
      electric(fx, ctx, strike.map(({ points, width }) => ({ points, width: width * 0.22 })));
      return;
    }
    // 中途換一次形，斷續才像電光
    const second = t > 0.42 && t < 0.62;
    ctx.globalAlpha = t > 0.36 && t < 0.42 ? 0.25 : Math.min(1, (1 - t) * 2.2);
    electric(fx, ctx, (second ? echo : strike).map(({ points, width }) => ({ points, width: width * (second ? 0.6 : 1 - t * 0.45) })));
  }, 'front', delay);
}

/** 一道電光由半空躍向目標 */
export function spark(fx: Vfx, from: Point, to: Point, life = 260, delay = 0, width = 9): void {
  discharge(fx, () => forked(fx, jagged(fx, from, to, 40, 4, 1.3), width, width > 6 ? 4 : 2, 90), life, delay);
}

/** 落雷處：電蛇貼地竄開，碎石與焦煙騰起 */
function grounding(fx: Vfx, x: number, heavy: boolean): void {
  const y = STAGE.ground + 6;
  for (let i = 0; i < (heavy ? 6 : 4); i++) {
    const side = i % 2 ? 1 : -1;
    const reach = fx.rng.range(50, 90) * (heavy ? 1.5 : 1);
    arc(fx, { x, y }, { x: x + side * reach, y: y + fx.rng.range(-12, 16) }, 190, 45 + i * 28, heavy ? 6 : 4);
  }
  const floor = { x, y };
  fx.spray('rock', 'spike', floor, heavy ? 9 : 4, { direction: -Math.PI / 2, spread: 2, speed: [0.14, heavy ? 0.46 : 0.3], gravity: 0.0013, size: [2, heavy ? 5.5 : 3.5], life: [380, 680] });
  fx.lift('smoke', 'bolt', floor, heavy ? 5 : 2, heavy ? 66 : 34, 14);
  fx.decal('scorch', { x, y: 0 }, 'bolt', heavy ? 104 : 62);
  if (heavy) fx.decal('crack', { x, y: 0 }, 'bolt', 92);
}

/** 天雷：自天頂直劈到地 */
export function lightning(fx: Vfx, { x }: Body, heavy: boolean): void {
  const top = { x: x + fx.rng.range(-60, 60), y: -24 };
  discharge(fx, () => forked(fx, jagged(fx, top, { x, y: STAGE.ground + 6 }, heavy ? 70 : 54, 4), heavy ? 40 : 24, heavy ? 6 : 3, heavy ? 150 : 100), heavy ? 380 : 280);
  grounding(fx, x, heavy);
}

/** 皴法岩峰破土而出：一側留白、一側皴擦 */
export function pillars(fx: Vfx, { x }: Body, heavy: boolean): void {
  const { deep } = fx.tone('spike');
  // 夜裡岩面沉下去，只有輪廓映著月色
  const [main, light] = fx.palette.night ? [TONES.spike.deep, TONES.spike.main] : [TONES.spike.main, TONES.spike.light];
  const count = heavy ? 6 : 5;
  const rocks = Array.from({ length: count }, (_, i) => {
    const across = i / (count - 1) - 0.5;
    return {
      x: x + across * 146, y: STAGE.ground + 10 - Math.abs(across) * 8 + (i % 2) * 6, lean: across * 44 + fx.rng.range(-8, 8),
      height: (1 - Math.abs(across) * 0.9) * fx.rng.range(92, 128) * (heavy ? 1.2 : 1), half: fx.rng.range(15, 22), delay: Math.abs(across) * 0.12,
      notch: fx.rng.range(0.35, 0.6),
    };
  }).sort((a, b) => a.y - b.y);
  fx.add(560, (ctx, t) => {
    const fade = t > 0.68 ? (1 - t) / 0.32 : 1;
    for (const { x: base, y, lean, height, half, delay, notch } of rocks) {
      const top = height * easeOut(Math.max(0, Math.min(1, (t - delay) * 8)));
      if (top <= 1) continue;
      const at = (side: number, up: number): Point => pt(base + lean * up + side * half * (1 - up * 0.92), y - top * up);
      const face = new Path2D();
      const outline = [at(-1, 0), at(-1.1, notch * 0.8), at(-0.7, notch), at(-0.5, 0.86), at(0, 1), at(0.6, 0.78), at(0.8, notch), at(1.15, notch * 0.7), at(1, 0), at(0.4, -0.05), at(-0.5, -0.04)];
      polyline(face, outline);
      ctx.globalAlpha = fade;
      ctx.fillStyle = light;
      ctx.fill(face);
      ctx.save();
      ctx.clip(face);
      // 背光面染赭石，再拖幾筆斧劈皴
      ctx.globalAlpha = fade * 0.5;
      ctx.fillStyle = main;
      ctx.beginPath();
      for (const p of [at(0, 1), at(0.05, 0.6), at(-0.1, 0), at(2, 0), at(2, 0.9)]) ctx.lineTo(p.x, p.y);
      ctx.fill();
      ctx.globalAlpha = fade * 0.8;
      for (const [side, from, to] of [[0.15, 0.86, 0.5], [0.45, 0.66, 0.24], [0.1, 0.46, 0.1], [-0.35, 0.56, 0.3], [0.7, 0.34, 0.06]] as const) {
        fx.brush(ctx, [at(side, from), at(side + 0.05, (from + to) / 2), at(side + 0.22, to)], 2.2, deep);
      }
      ctx.restore();
      // 輪廓一筆筆接起，留著筆與筆之間的粗細
      ctx.globalAlpha = fade;
      fx.brush(ctx, [outline[4]!, outline[3]!, outline[2]!, outline[1]!, outline[0]!], 2.6, deep);
      fx.brush(ctx, [outline[4]!, outline[5]!, outline[6]!, outline[7]!, outline[8]!], 3.4, deep);
    }
  });
}

/** 書法枯藤：幾筆自地面盤旋而上，帶著疏落的枝芽 */
export function vines(fx: Vfx, { x }: Body, heavy: boolean): void {
  const { deep, main } = fx.tone('vine');
  const strands = Array.from({ length: heavy ? 4 : 3 }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    const height = fx.rng.range(118, 168);
    const wide = fx.rng.range(34, 52);
    return {
      layer: i % 2 ? 'back' as const : 'front' as const, thick: fx.rng.range(4.5, 6.5),
      points: [pt(x + side * wide * 1.7, STAGE.ground + 10), pt(x + side * wide * 0.9, STAGE.ground - height * 0.2), pt(x - side * wide, STAGE.ground - height * 0.44),
        pt(x + side * wide * 0.8, STAGE.ground - height * 0.7), pt(x - side * wide * 0.3, STAGE.ground - height * 0.94), pt(x - side * wide * 0.75, STAGE.ground - height * 0.86)],
    };
  });
  for (const { layer, thick, points } of strands) {
    fx.add(700, (ctx, t) => {
      const grown = 1 + (points.length - 2) * easeOut(Math.min(1, t * 2.8));
      const whole = Math.floor(grown);
      const shown = [...points.slice(0, whole + 1), ...(points[whole + 1] ? [between(points[whole]!, points[whole + 1]!, grown - whole)] : [])];
      ctx.globalAlpha = t > 0.7 ? (1 - t) / 0.3 : 1;
      ctx.fillStyle = deep;
      ctx.fill(tube(shown, shown.map((_, i) => (i === shown.length - 1 ? 0.2 : (thick / 2) * (1 - (i / points.length) * 0.6)))));
      shown.slice(1, -1).forEach((p, i) => {
        const turn = i % 2 ? 1 : -1;
        fx.brush(ctx, [p, pt(p.x + turn * 7, p.y - 7), pt(p.x + turn * 16, p.y - 8)], 1.8, deep);
        ctx.fillStyle = main;
        ctx.fill(tube([pt(p.x + turn * 10, p.y - 8), pt(p.x + turn * 16, p.y - 12), pt(p.x + turn * 23, p.y - 11)], [0.3, 2.8, 0.2]));
      });
    }, layer);
  }
}

/** 掌風：兩道淡墨弧線 */
export function fistWind(fx: Vfx, at: Point, facing: Facing): void {
  const { deep } = fx.tone('spike');
  fx.add(220, (ctx, t) => {
    ctx.translate(at.x, at.y);
    ctx.scale(facing, 1);
    for (const i of [0, 1]) {
      const go = easeOut(Math.min(1, t * 1.8));
      const size = (16 + i * 12) * go;
      ctx.globalAlpha = (1 - t) * (0.75 - i * 0.3);
      fx.brush(ctx, [-1, -0.5, 0, 0.5, 1].map((a) => pt(go * (22 + i * 20) + Math.cos(a) * size * 0.6, Math.sin(a) * size)), 3, deep);
    }
  });
}

// ---- 命中 ----

interface Hit { at: Point; heavy: boolean; facing: Facing }

/** 每種屬性命中時的飛沫與一點特徵 */
const IMPACTS: Partial<Record<EffectStyle, (fx: Vfx, hit: Hit) => void>> = {
  slash: (fx, { at, heavy }) => heavy && scar(fx, at, 'slash', 88, 0.6),
  fire: (fx, { at, heavy }) => {
    fx.spray('flame', 'fire', at, heavy ? 8 : 5, { speed: [0.04, 0.16], lift: 0.05, gravity: -0.0002, size: [2.5, 5] });
    fx.decal('scorch', at, 'fire', heavy ? 54 : 38);
  },
  bolt: (fx, { at, heavy }) => {
    for (let i = 0; i < (heavy ? 3 : 2); i++) {
      const angle = fx.rng.range(0, TAU);
      arc(fx, at, pt(at.x + Math.cos(angle) * 58, at.y + Math.sin(angle) * 50), 180, i * 40);
    }
  },
  ice: (fx, { at, heavy }) => {
    // 一朵冰花，只勾枝線
    const { deep } = fx.tone('ice');
    const size = heavy ? 46 : 34;
    fx.add(420, (ctx, t) => {
      ctx.translate(at.x, at.y);
      ctx.globalAlpha = t < 0.5 ? 0.85 : (1 - t) * 1.7;
      const reach = size * easeOut(Math.min(1, t * 4));
      for (let arm = 0; arm < 6; arm++) {
        ctx.rotate(TAU / 6);
        fx.brush(ctx, [pt(3, 0), pt(reach * 0.5, 0), pt(reach, 0)], 2.4, deep);
        for (const side of [-1, 1]) fx.brush(ctx, [pt(reach * 0.5, 0), pt(reach * 0.62, side * reach * 0.12), pt(reach * 0.74, side * reach * 0.24)], 1.6, deep);
      }
    });
    fx.spray('flake', 'ice', at, 5, { gravity: 0.0002, size: [2, 4], life: [360, 640] });
    fx.decal('frost', at, 'ice', heavy ? 60 : 44);
  },
  water: (fx, { at, heavy }) => {
    fx.spray('drop', 'water', at, heavy ? 10 : 6, { speed: [0.08, 0.28], lift: 0.1, gravity: 0.001, life: [320, 560] });
    fx.decal('ripple', at, 'water', heavy ? 62 : 46);
  },
  poison: (fx, { at }) => {
    fx.spray('smoke', 'poison', at, 5, { speed: [0.01, 0.07], gravity: -0.0001, size: [7, 13], life: [460, 760] });
    fx.decal('stain', at, 'poison', 44);
  },
  vine: (fx, { at, heavy }) => fx.spray('leaf', 'vine', at, heavy ? 8 : 5, { gravity: 0.0002, size: [2.5, 4.5], life: [420, 760] }),
  spike: (fx, { at, heavy }) => {
    const floor = pt(at.x, STAGE.ground);
    fx.spray('rock', 'spike', floor, heavy ? 7 : 4, { direction: -Math.PI / 2, spread: 1.8, speed: [0.12, 0.34], gravity: 0.0012, size: [2, 4.5], life: [360, 600] });
    fx.lift('smoke', 'spike', floor, 3, 50, 8);
    fx.decal('crack', at, 'spike', heavy ? 70 : 50);
  },
  mind: (fx, { at, heavy }) => {
    for (let i = 0; i < (heavy ? 3 : 2); i++) fx.ring(at, 'mind', 44 + i * 16, { delay: i * 80, life: 420, width: 1.8 });
  },
  soul: (fx, { at }) => {
    // 魂絲纏身兩匝
    const { deep } = fx.tone('soul');
    for (const [y, layer] of [[-22, 'front'], [14, 'front'], [-22, 'back'], [14, 'back']] as const) {
      fx.add(480, (ctx, t) => {
        ctx.translate(at.x, at.y + y);
        ctx.rotate(-0.16);
        ctx.globalAlpha = (1 - t) * 0.8;
        const wide = 54 - t * 20;
        const sign = layer === 'front' ? 1 : -1;
        fx.brush(ctx, [-1, -0.6, 0, 0.6, 1].map((s) => pt(s * wide, sign * Math.sqrt(1 - s * s) * 12)), 2.6, deep);
      }, layer);
    }
    fx.spray('dot', 'soul', at, 5, { gravity: -0.0002, life: [420, 760] });
  },
  blood: (fx, { at, heavy, facing }) => {
    fx.spray('blot', 'blood', at, heavy ? 9 : 5, { direction: facing > 0 ? -0.3 : Math.PI + 0.3, spread: 1.8, gravity: 0.0008, size: [1.5, 4.5], life: [320, 560] });
    fx.decal('stain', at, 'blood', 42);
  },
  charm: (fx, { at, heavy }) => fx.spray('petal', 'charm', at, heavy ? 10 : 6, { gravity: 0.0001, size: [2.5, 5], life: [520, 900] }),
  corpse: (fx, { at, facing }) => {
    const { deep } = fx.tone('corpse');
    fx.add(340, (ctx, t) => {
      ctx.translate(at.x, at.y);
      ctx.scale(facing, 1);
      ctx.rotate(0.5);
      ctx.globalAlpha = 1 - t ** 2;
      for (const i of [-1, 0, 1]) {
        const go = 70 * easeOut(Math.max(0, Math.min(1, t * 5 - (i + 1) * 0.25))) + 2;
        fx.brush(ctx, [pt(i * 15, -36), pt(i * 15 + 7, -36 + go / 2), pt(i * 15, -36 + go)], 5, deep);
      }
    });
    fx.spray('smoke', 'corpse', at, 3, { speed: [0.01, 0.05], gravity: 0, size: [7, 11] });
  },
};

export function impact(fx: Vfx, at: Point, style: EffectStyle, facing: Facing, heavy: boolean): void {
  fx.splash(at, style, heavy ? 62 : 42, heavy ? 9 : 6);
  fx.spray('streak', style, at, heavy ? 7 : 4, { direction: facing > 0 ? 0 : Math.PI, spread: 2, speed: [0.12, 0.42], size: [1.5, 3] });
  if (heavy) fx.bleed(at, style, 118);
  IMPACTS[style]?.(fx, { at, heavy, facing });
}

// ---- 身上的氣息 ----

const RISING: Partial<Record<EffectStyle, ParticleKind>> = {
  fire: 'flame', ice: 'flake', water: 'drop', poison: 'smoke', spike: 'smoke', vine: 'leaf', slash: 'shard', blood: 'blot', charm: 'petal', corpse: 'smoke',
};

/** 蓄力與異常狀態時，由身邊升起的幾縷氣 */
export function aura(fx: Vfx, body: Body, style: EffectStyle, count: number): void {
  const at = feet(body);
  fx.threads(at, style, Math.max(2, Math.round(count / 2)), 620);
  const kind = RISING[style] ?? 'dot';
  if (kind === 'smoke') fx.lift(kind, style, at, Math.ceil(count / 2), 36, 80);
  else fx.lift(kind, style, at, count);
  if (style === 'bolt') arc(fx, pt(body.x - 34, body.chest.y + 30), pt(body.x + 34, body.chest.y - 10), 220, 60);
}

/** 腳下展開八卦細環，數縷靈絲緩緩上升 */
export function blessing(fx: Vfx, body: Body, style: EffectStyle, life: number): void {
  const at = feet(body);
  fx.sigil(at, style, 92, life);
  fx.threads(at, style, 5, life);
  fx.ring(at, style, 118, { flat: FLAT, layer: 'ground', life: life * 0.7, width: 1.4 });
}
