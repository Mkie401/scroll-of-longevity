import type { Point } from './camera';
import { TONES, type EffectStyle } from './palette';
import { STAGE } from './scene';
import { FLAT, easeOut, type Vfx } from './vfx';

type Context = CanvasRenderingContext2D;
type Facing = 1 | -1;
/** 人物的腳下與身體中心 */
export interface Body { x: number; chest: Point; facing: Facing }

const TAU = Math.PI * 2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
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

// ---- 飛行物 ----

type Path = (t: number) => Point;
type Flight = (fx: Vfx, path: Path, angle: number) => (ctx: Context, at: Point, t: number, age: number) => void;

/** 各屬性飛行時偏離直線的方式 */
function route(style: EffectStyle, from: Point, to: Point, turn: number): Path {
  const line = (t: number): Point => ({ x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t) });
  const bend = (offset: (t: number) => number): Path => (t) => {
    const at = line(t);
    return { x: at.x, y: at.y + offset(t) };
  };
  switch (style) {
    case 'fire': return bend((t) => -Math.sin(t * Math.PI) * 26);
    case 'poison': return bend((t) => -Math.sin(t * Math.PI) * 74);
    case 'water': return bend((t) => Math.sin(t * Math.PI * 2 + turn * 2) * 30 * (1 - t * 0.6));
    case 'soul': return bend((t) => Math.sin(t * Math.PI * 3 + turn * 3) * 34 * (1 - t));
    case 'charm': return bend((t) => Math.sin(t * Math.PI * 2 + turn * 3) * 24 * (1 - t));
    default: return line;
  }
}

/** 邊緣翻滾的不規則火團或霧團 */
function billow(ctx: Context, radius: number, age: number, rough: number, turn: number): void {
  ctx.beginPath();
  for (let i = 0; i <= 14; i++) {
    const angle = (i / 14) * TAU;
    const wobble = 1 + rough * (Math.sin(angle * 3 + age / 40 + turn) * 0.6 + Math.sin(angle * 5 - age / 27) * 0.4);
    ctx.lineTo(Math.cos(angle) * radius * wobble, Math.sin(angle) * radius * wobble);
  }
  ctx.closePath();
  ctx.fill();
}

/** 沿飛行路徑回溯的飄帶，由尾到頭漸粗 */
function ribbon(ctx: Context, path: Path, t: number, length: number, width: number, wave: (s: number) => number): void {
  const count = 12;
  const points = Array.from({ length: count + 1 }, (_, i) => {
    const s = i / count;
    const at = path(Math.max(0, t - length * (1 - s)));
    return { x: at.x, y: at.y + wave(s), half: width * s ** 0.8 };
  });
  ctx.beginPath();
  points.forEach(({ x, y, half }) => ctx.lineTo(x, y - half));
  points.reverse().forEach(({ x, y, half }) => ctx.lineTo(x, y + half));
  ctx.closePath();
  ctx.fill();
}

/** 以原點為心、朝 +x 凸出的彎月 */
function crescent(ctx: Context, radius: number, thickness: number, sweep = 1.15): void {
  ctx.beginPath();
  ctx.arc(-radius * 0.5, 0, radius, -sweep, sweep);
  ctx.quadraticCurveTo(-radius * 0.5 + (radius - thickness) * 1.15, 0, -radius * 0.5 + Math.cos(sweep) * radius, -Math.sin(sweep) * radius);
  ctx.closePath();
  ctx.fill();
}

const FLIGHTS: Partial<Record<EffectStyle, Flight>> = {
  fire: (fx) => {
    const { deep, main, light, core } = TONES.fire;
    const [trail, soot, turn] = [every(9), every(34), fx.rng.range(0, TAU)];
    return (ctx, at, _t, age) => {
      if (trail(age)) fx.emit('flame', 'fire', at, { vy: -fx.rng.range(0.02, 0.09), vx: fx.rng.range(-0.05, 0.05), size: fx.rng.range(7, 14), life: 300 });
      if (soot(age)) fx.emit('smoke', 'fire', at, { vy: -0.05, size: 9, life: 420 });
      fx.glow(ctx, at, 92, main, 0.75);
      ctx.translate(at.x, at.y);
      for (const [radius, color, rough] of [[27, deep, 0.2], [22, main, 0.2], [14, light, 0.16], [8, core, 0.08]] as const) {
        ctx.fillStyle = color;
        billow(ctx, radius, age, rough, turn);
      }
      fx.core(ctx, { x: 0, y: 0 }, 32, light, 0.8);
    };
  },
  ice: (fx, _path, angle) => {
    const { deep, main, light, core } = TONES.ice;
    const [trail, frost] = [every(16), every(40)];
    const spikes = [[0, 0, 1], [-20, -13, 0.62], [-24, 12, 0.7]] as const;
    return (ctx, at, _t, age) => {
      if (trail(age)) fx.emit('flake', 'ice', at, { vx: fx.rng.range(-0.05, 0.05), vy: fx.rng.range(-0.03, 0.08), size: fx.rng.range(3, 6), life: 420 });
      if (frost(age)) fx.emit('smoke', 'ice', at, { size: 8, life: 460 });
      fx.glow(ctx, at, 66, main, 0.6);
      ctx.translate(at.x, at.y);
      ctx.rotate(angle);
      for (const [x, y, scale] of spikes) {
        // 上下兩個晶面深淺不同，中央一道稜線
        for (const [side, color] of [[-1, light], [1, main]] as const) {
          ctx.globalAlpha = 0.86;
          ctx.beginPath();
          ctx.moveTo(x + 44 * scale, y);
          ctx.lineTo(x + 8 * scale, y + side * 11 * scale);
          ctx.lineTo(x - 30 * scale, y + side * 5 * scale);
          ctx.lineTo(x - 22 * scale, y);
          ctx.closePath();
          ctx.fillStyle = color;
          ctx.fill();
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = fx.palette.luminous ? core : deep;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = core;
        ctx.beginPath();
        ctx.moveTo(x + 42 * scale, y);
        ctx.lineTo(x - 22 * scale, y);
        ctx.stroke();
      }
    };
  },
  water: (fx, path) => {
    const { deep, main, light, core } = TONES.water;
    const spill = every(14);
    return (ctx, at, t, age) => {
      if (spill(age)) fx.emit('drop', 'water', at, { vx: fx.rng.range(-0.12, 0.12), vy: -fx.rng.range(0.02, 0.18), gravity: 0.0009, size: fx.rng.range(2, 5), life: 480 });
      fx.glow(ctx, at, 60, main, 0.6);
      const wave = (s: number) => Math.sin(s * 8 - age / 45) * 7 * (1 - s);
      for (const [width, color, opacity, shift] of [[22, deep, 0.8, 2], [17, main, 0.95, 0], [8, light, 0.95, -5], [3, core, 1, -9]] as const) {
        ctx.globalAlpha = opacity;
        ctx.fillStyle = color;
        ribbon(ctx, path, t, 0.55, width, (s) => wave(s) + shift * s);
      }
      // 浪頭捲起
      ctx.globalAlpha = 1;
      ctx.lineCap = 'round';
      ctx.lineWidth = 5;
      ctx.strokeStyle = light;
      ctx.beginPath();
      ctx.arc(at.x, at.y - 5, 12, 0.6, 5);
      ctx.stroke();
    };
  },
  poison: (fx) => {
    const { deep, main, light } = TONES.poison;
    const [fume, bubble] = [every(26), every(30)];
    return (ctx, at, _t, age) => {
      if (fume(age)) fx.emit('smoke', 'poison', at, { vy: -0.03, size: 13, life: 520 });
      if (bubble(age)) fx.emit('bubble', 'poison', at, { vx: fx.rng.range(-0.06, 0.06), vy: -fx.rng.range(0.02, 0.1), size: fx.rng.range(3, 7), life: 420 });
      fx.glow(ctx, at, 70, main, 0.7);
      ctx.translate(at.x, at.y);
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * TAU + age / 130;
        ctx.save();
        ctx.translate(Math.cos(angle) * 13, Math.sin(angle) * 10);
        ctx.globalAlpha = 0.8;
        ctx.fillStyle = i % 2 ? deep : main;
        billow(ctx, 14 + Math.sin(age / 60 + i) * 3, age, 0.12, i);
        ctx.restore();
      }
      ctx.fillStyle = light;
      ctx.globalAlpha = 0.7;
      billow(ctx, 9, age, 0.2, 1);
    };
  },
  slash: (fx, path, angle) => {
    const { deep, main, light, core } = TONES.slash;
    return (ctx, at, t) => {
      // 劍氣長線在前，飛劍在頭
      for (const [width, color, opacity] of [[8, main, 0.3], [3.5, light, 0.75], [1.4, core, 1]] as const) {
        ctx.globalAlpha = opacity;
        ctx.fillStyle = color;
        ribbon(ctx, path, t, 0.7, width, () => 0);
      }
      ctx.globalAlpha = 1;
      fx.glow(ctx, at, 40, main, 0.7);
      ctx.translate(at.x, at.y);
      ctx.rotate(angle);
      ctx.beginPath();
      for (const [x, y] of [[34, 0], [22, -4.5], [-14, -4.5], [-14, 4.5], [22, 4.5]] as const) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fillStyle = core;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = deep;
      ctx.stroke();
      ctx.fillStyle = main;
      ctx.fillRect(-17, -9, 4, 18);
      ctx.fillRect(-26, -2, 10, 4);
    };
  },
  mind: (fx, _path, angle) => {
    const { deep, main, light, core } = TONES.mind;
    const mark = every(46);
    return (ctx, at, t, age) => {
      if (mark(age)) fx.emit('rune', 'mind', at, { vy: -0.03, size: 6, life: 420, spin: 0 });
      fx.glow(ctx, at, 74, main, 0.6);
      ctx.translate(at.x, at.y);
      ctx.rotate(angle);
      ctx.lineCap = 'round';
      if (fx.palette.luminous) ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) {
        const pulse = (i + (age / 60) % 1) / 5;
        ctx.globalAlpha = (1 - pulse) * 0.95;
        ctx.save();
        ctx.translate(-pulse * 74, 0);
        ctx.scale(0.42, 1);
        for (const [width, color] of [[8, fx.palette.luminous ? main : deep], [3, i ? light : core]] as const) {
          ctx.lineWidth = width;
          ctx.strokeStyle = color;
          ctx.beginPath();
          ctx.arc(0, 0, 18 + t * 26 + i * 3, -1.25, 1.25);
          ctx.stroke();
        }
        ctx.restore();
      }
    };
  },
  soul: (fx, path) => {
    const { deep, main, light, core } = TONES.soul;
    const wisp = every(22);
    return (ctx, at, t, age) => {
      if (wisp(age)) fx.emit('orb', 'soul', at, { vy: -0.05, size: fx.rng.range(2, 5), life: 460 });
      fx.glow(ctx, at, 72, main, 0.75);
      for (const [width, color, opacity] of [[17, deep, 0.4], [13, main, 0.6], [7, light, 0.7]] as const) {
        ctx.globalAlpha = opacity;
        ctx.fillStyle = color;
        ribbon(ctx, path, t, 0.5, width, (s) => Math.sin(s * 9 - age / 50) * 9 * (1 - s));
      }
      ctx.globalAlpha = 0.85;
      ctx.translate(at.x, at.y);
      ctx.fillStyle = main;
      billow(ctx, 17, age, 0.14, 0);
      ctx.fillStyle = core;
      billow(ctx, 11, age, 0.14, 2);
      // 空洞的眼與張開的口
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = deep;
      for (const [x, y, w, h] of [[-4.5, -3, 2.4, 3.4], [4.5, -3, 2.4, 3.4], [0, 5, 2.4, 3.6]] as const) {
        ctx.beginPath();
        ctx.ellipse(x, y, w, h, 0, 0, TAU);
        ctx.fill();
      }
    };
  },
  blood: (fx, _path, angle) => {
    const { deep, main, light, core } = TONES.blood;
    const [drip, mist] = [every(15), every(34)];
    return (ctx, at, t) => {
      const age = t * 1000;
      if (drip(age)) fx.emit('blot', 'blood', at, { vx: fx.rng.range(-0.05, 0.05), vy: fx.rng.range(0, 0.1), gravity: 0.0007, size: fx.rng.range(2, 5), life: 460 });
      if (mist(age)) fx.emit('smoke', 'blood', at, { size: 9, life: 420 });
      fx.glow(ctx, at, 70, main, 0.6);
      ctx.translate(at.x, at.y);
      ctx.rotate(angle);
      // 前後三道血刃，愈後愈淡
      for (const [back, opacity] of [[34, 0.25], [17, 0.5], [0, 1]] as const) {
        ctx.save();
        ctx.translate(-back, 0);
        for (const [radius, thickness, color] of [[42, 20, deep], [40, 14, main], [38, 6, light], [37, 2.5, core]] as const) {
          ctx.globalAlpha = opacity;
          ctx.fillStyle = color;
          crescent(ctx, radius, thickness);
        }
        ctx.restore();
      }
    };
  },
  charm: (fx) => {
    const { main, light } = TONES.charm;
    const petal = every(11);
    return (ctx, at, _t, age) => {
      if (petal(age)) fx.emit('petal', 'charm', at, { vx: fx.rng.range(-0.08, 0.08), vy: fx.rng.range(-0.08, 0.06), gravity: 0.0001, size: fx.rng.range(4, 7), life: 620 });
      fx.glow(ctx, at, 74, main, 0.7);
      fx.core(ctx, at, 34, light, 0.8);
      ctx.translate(at.x, at.y);
      ctx.lineCap = 'round';
      for (let arm = 0; arm < 3; arm++) {
        ctx.rotate(TAU / 3);
        ctx.beginPath();
        for (let i = 0; i <= 10; i++) {
          const spin = i * 0.24 + age / 90;
          ctx.lineTo(Math.cos(spin) * (4 + i * 2.6), Math.sin(spin) * (4 + i * 2.6));
        }
        ctx.lineWidth = 3;
        ctx.strokeStyle = arm % 2 ? light : main;
        ctx.stroke();
      }
    };
  },
  corpse: (fx, _path, angle) => {
    const { deep, main, light } = TONES.corpse;
    const haze = every(18);
    return (ctx, at, _t, age) => {
      if (haze(age)) fx.emit('smoke', 'corpse', at, { vy: -0.02, size: fx.rng.range(9, 15), life: 560 });
      fx.glow(ctx, at, 66, deep, 0.9);
      ctx.translate(at.x, at.y);
      ctx.fillStyle = deep;
      ctx.globalAlpha = 0.85;
      billow(ctx, 23, age, 0.24, 1);
      // 煞氣凝成的鬼爪
      ctx.rotate(angle);
      ctx.globalAlpha = 1;
      for (let i = -1; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(-10, i * 8 - 7);
        ctx.quadraticCurveTo(20, i * 13 - 12, 36, i * 7 - 1);
        ctx.quadraticCurveTo(16, i * 11 - 6, -10, i * 8);
        ctx.fillStyle = i % 2 ? main : light;
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = '#14180d';
        ctx.stroke();
      }
    };
  },
};

/** 後備的水墨氣勁：墨色拖尾裹著一團氣 */
const qiFlight = (style: EffectStyle): Flight => (fx, path) => {
  const { deep, main, light, core } = TONES[style];
  const ink = every(20);
  return (ctx, at, t, age) => {
    if (ink(age)) fx.emit('blot', style, at, { vx: fx.rng.range(-0.05, 0.05), vy: fx.rng.range(-0.05, 0.05), size: fx.rng.range(2, 6), life: 320 });
    for (const [width, color, opacity] of [[15, deep, 0.55], [9, main, 0.8], [4, light, 0.9]] as const) {
      ctx.globalAlpha = opacity;
      ctx.fillStyle = color;
      ribbon(ctx, path, t, 0.45, width, (s) => Math.sin(s * 7 - age / 40) * 6 * (1 - s));
    }
    ctx.globalAlpha = 1;
    fx.glow(ctx, at, 62, main, 0.8);
    fx.core(ctx, at, 30, core, 1);
  };
};

/** 成團的飛行物放大後才壓得住舞台；飄帶形的長度由路徑決定，不能放大 */
const FLIGHT_SCALE: Partial<Record<EffectStyle, number>> = { fire: 1.4, ice: 1.45, poison: 1.6, mind: 1.3, blood: 1.45, charm: 1.45, corpse: 1.7 };

/** 放出一枚飛行物；抵達時間由呼叫者掌握 */
export function launch(fx: Vfx, from: Point, to: Point, style: EffectStyle, duration: number): void {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const path = route(style, from, to, fx.rng.range(-1, 1));
  const draw = (FLIGHTS[style] ?? qiFlight(style))(fx, path, angle);
  const scale = FLIGHT_SCALE[style] ?? 1;
  fx.add(duration, (ctx, t, age) => {
    const at = path(t);
    ctx.translate(at.x, at.y);
    ctx.scale(scale, scale);
    ctx.translate(-at.x, -at.y);
    draw(ctx, at, t, age);
  });
}

// ---- 命中 ----

interface Hit { at: Point; heavy: boolean; facing: Facing; size: number }

const IMPACTS: Record<EffectStyle, (fx: Vfx, hit: Hit) => void> = {
  slash: (fx, { at, heavy, facing, size }) => {
    fx.spray('streak', 'slash', at, heavy ? 26 : 13, { speed: [0.25, 0.95], direction: facing > 0 ? 0 : Math.PI, spread: 2.4, size: [2, 5], life: [180, 420] });
    fx.spray('shard', 'slash', at, heavy ? 9 : 3, { speed: [0.1, 0.4], size: [3, 6] });
    if (heavy) {
      crossScar(fx, at, 'slash', size * 1.7);
      fx.decal('crack', at, 'slash', 52);
    }
  },
  fire: (fx, { at, heavy, size }) => {
    fx.shockwave(at, 'fire', size * 1.5, { width: 20 });
    for (let i = 0; i < (heavy ? 24 : 14); i++) {
      const angle = (i / (heavy ? 24 : 14)) * TAU;
      fx.emit('flame', 'fire', at, { vx: Math.cos(angle) * 0.24, vy: Math.sin(angle) * 0.2, drag: 0.003, size: fx.rng.range(9, 17), life: 420 });
    }
    fx.spray('orb', 'fire', at, heavy ? 16 : 8, { speed: [0.05, 0.25], lift: 0.12, gravity: -0.0002, size: [1.5, 3.5], life: [500, 1000] });
    fx.lift('smoke', 'fire', { x: at.x, y: at.y }, 4, 26, 30);
    fx.decal('scorch', at, 'fire', heavy ? 74 : 48);
  },
  bolt: (fx, { at, heavy, size }) => {
    for (let i = 0; i < (heavy ? 7 : 4); i++) {
      const angle = fx.rng.range(0, TAU);
      arc(fx, at, { x: at.x + Math.cos(angle) * size * 1.4, y: at.y + Math.sin(angle) * size * 1.2 }, fx.rng.range(140, 320));
    }
    fx.spray('streak', 'bolt', at, heavy ? 22 : 12, { speed: [0.3, 0.9], size: [1.5, 4], life: [140, 340] });
  },
  ice: (fx, { at, heavy, size }) => {
    iceFlower(fx, at, size * (heavy ? 1.35 : 1.05));
    fx.spray('flake', 'ice', at, heavy ? 20 : 11, { speed: [0.08, 0.34], size: [3, 7], gravity: 0.0003, life: [420, 900] });
    fx.spray('shard', 'ice', at, heavy ? 12 : 6, { speed: [0.2, 0.55], size: [3, 6] });
    fx.lift('smoke', 'ice', at, 5, 40, 30);
    fx.decal('frost', at, 'ice', heavy ? 78 : 56);
  },
  water: (fx, { at, heavy, size }) => {
    fx.shockwave(at, 'water', size * 1.3, { width: 14 });
    fx.spray('drop', 'water', at, heavy ? 28 : 15, { speed: [0.12, 0.5], lift: 0.16, gravity: 0.0013, size: [2.5, 6], life: [420, 760] });
    fx.shockwave({ x: at.x, y: STAGE.ground + 6 }, 'water', size * 1.6, { flat: FLAT, layer: 'ground', width: 8, life: 620, delay: 90 });
    fx.decal('ripple', at, 'water', heavy ? 74 : 52);
  },
  poison: (fx, { at, heavy, size }) => {
    fx.spray('smoke', 'poison', at, heavy ? 12 : 7, { speed: [0.03, 0.16], gravity: -0.0001, size: [12, 22], life: [600, 1100] });
    fx.spray('bubble', 'poison', at, heavy ? 18 : 10, { speed: [0.04, 0.24], gravity: -0.0002, size: [3, 9], life: [360, 820] });
    fx.shockwave(at, 'poison', size * 1.1, { width: 9 });
    fx.decal('stain', at, 'poison', heavy ? 66 : 48);
  },
  vine: (fx, { at, heavy }) => {
    fx.spray('leaf', 'vine', at, heavy ? 22 : 12, { speed: [0.08, 0.38], gravity: 0.0002, size: [4, 8], life: [520, 1000] });
    fx.spray('orb', 'vine', at, heavy ? 14 : 8, { speed: [0.04, 0.2], gravity: -0.0002, size: [1.5, 3.5], life: [460, 880] });
  },
  spike: (fx, { at, heavy, size }) => {
    const floor = { x: at.x, y: STAGE.ground + 4 };
    fx.spray('rock', 'spike', { x: at.x, y: at.y + 30 }, heavy ? 22 : 12, { speed: [0.15, 0.55], lift: 0.2, gravity: 0.0016, size: [4, heavy ? 13 : 9], life: [480, 860] });
    fx.shockwave(floor, 'spike', size * (heavy ? 3.4 : 2.4), { flat: FLAT, width: 22, life: 460, layer: 'ground' });
    fx.lift('smoke', 'spike', floor, heavy ? 12 : 7, 76, 16);
    fx.decal('crack', at, 'spike', heavy ? 96 : 66);
  },
  mind: (fx, { at, heavy, size }) => {
    for (let i = 0; i < (heavy ? 4 : 3); i++) fx.shockwave(at, 'mind', size * (1 + i * 0.35), { width: 7, delay: i * 80, life: 460 });
    runeWheel(fx, at, size * 0.95);
    fx.spray('rune', 'mind', at, heavy ? 10 : 5, { speed: [0.06, 0.2], gravity: 0, size: [5, 8], life: [460, 820] });
  },
  soul: (fx, { at, heavy, size }) => {
    soulChain(fx, at, size);
    fx.spray('orb', 'soul', at, heavy ? 18 : 10, { speed: [0.05, 0.24], gravity: -0.0003, size: [2, 5], life: [500, 1000] });
    fx.spray('smoke', 'soul', at, 5, { speed: [0.03, 0.1], gravity: -0.0002, size: [10, 16], life: [500, 900] });
  },
  blood: (fx, { at, heavy, facing, size }) => {
    fx.add(260, (ctx, t) => {
      ctx.translate(at.x, at.y);
      ctx.scale(facing, 1);
      ctx.rotate(-0.5);
      ctx.globalAlpha = 1 - t;
      const { deep, main, light } = TONES.blood;
      for (const [radius, thickness, color] of [[1.35, 0.5, deep], [1.3, 0.32, main], [1.24, 0.1, light]] as const) {
        ctx.fillStyle = color;
        crescent(ctx, size * radius * (0.7 + easeOut(t) * 0.5), size * thickness, 1.35);
      }
    });
    fx.spray('blot', 'blood', at, heavy ? 26 : 14, { speed: [0.1, 0.55], direction: facing > 0 ? -0.3 : Math.PI + 0.3, spread: 2.6, gravity: 0.0011, size: [2, 9], life: [420, 800] });
    fx.spray('smoke', 'blood', at, 6, { speed: [0.02, 0.1], gravity: 0, size: [10, 20], life: [500, 900] });
    fx.decal('stain', at, 'blood', heavy ? 68 : 46);
  },
  charm: (fx, { at, heavy, size }) => {
    vortex(fx, at, size * 1.25);
    fx.spray('petal', 'charm', at, heavy ? 28 : 16, { speed: [0.06, 0.32], gravity: 0.0001, size: [4, 8], life: [700, 1300] });
  },
  corpse: (fx, { at, heavy, facing, size }) => {
    clawMarks(fx, at, facing, size * 1.15);
    fx.spray('smoke', 'corpse', at, heavy ? 12 : 7, { speed: [0.03, 0.14], gravity: -0.0001, size: [13, 24], life: [600, 1100] });
    fx.spray('blot', 'corpse', at, 8, { speed: [0.1, 0.35], size: [2, 5] });
    fx.decal('stain', at, 'corpse', 46);
  },
  spark: (fx, { at, heavy, facing, size }) => {
    fx.shockwave(at, 'spark', size * 1.25, { width: 11, life: 300 });
    fx.spray('streak', 'spark', at, heavy ? 22 : 11, { speed: [0.25, 0.8], direction: facing > 0 ? 0 : Math.PI, spread: 3, size: [2, 5], life: [160, 380] });
    fx.spray('blot', 'spark', at, heavy ? 14 : 7, { speed: [0.08, 0.4], size: [2, 7] });
    if (heavy) fx.decal('crack', at, 'spark', 60);
  },
  heal: (fx, { at }) => fx.spray('orb', 'heal', at, 12, { speed: [0.04, 0.2], gravity: -0.0002 }),
};

export function impact(fx: Vfx, at: Point, style: EffectStyle, facing: Facing, heavy: boolean): void {
  const size = heavy ? 88 : 56;
  fx.star(at, style, size);
  fx.add(260, (ctx, t) => fx.glow(ctx, { x: at.x, y: STAGE.ground + 4 }, size * 2.2, TONES[style].main, (1 - t) * 0.55, FLAT), 'ground');
  IMPACTS[style](fx, { at: { ...at }, heavy, facing, size });
}

// ---- 專屬圖形 ----

/** 交叉十字斬痕：先拉長再收細 */
export function crossScar(fx: Vfx, at: Point, style: EffectStyle, reach: number): void {
  const { deep, main, light, core } = TONES[style];
  fx.add(420, (ctx, t) => {
    ctx.translate(at.x, at.y);
    ctx.globalAlpha = 1 - t * t;
    for (const [i, tilt] of [-0.72, 0.62].entries()) {
      const grow = easeOut(Math.max(0, Math.min(1, t * 5 - i * 0.6)));
      ctx.save();
      ctx.rotate(tilt);
      fx.glow(ctx, { x: 0, y: 0 }, reach * grow, main, 0.5, 0.18);
      for (const [width, color] of [[11, fx.palette.luminous ? main : deep], [7, light], [3.5, core]] as const) {
        const half = width * (1 - t * 0.8);
        ctx.beginPath();
        ctx.moveTo(-reach * grow, 0);
        ctx.quadraticCurveTo(0, -half, reach * grow, 0);
        ctx.quadraticCurveTo(0, half, -reach * grow, 0);
        ctx.fillStyle = color;
        ctx.fill();
      }
      ctx.restore();
    }
  });
}

/** 新月刀氣：由起手掃向收手，後面跟著幾層漸淡的殘弧 */
export function slash(fx: Vfx, at: Point, facing: Facing, index: number): void {
  const { deep, main, light, core } = TONES.slash;
  const { luminous } = fx.palette;
  const tilt = [-0.5, 0.6, 0.05, -0.95, 1][index % 5] ?? 0;
  const flip = index % 2 ? -1 : 1;
  fx.add(280, (ctx, t) => {
    ctx.translate(at.x, at.y);
    ctx.scale(facing, 1);
    ctx.rotate(tilt);
    ctx.scale(1, flip);
    const sweep = easeOut(Math.min(1, t * 2.2));
    for (const [lag, strength] of [[0.34, 0.25], [0.17, 0.5], [0, 1]] as const) {
      const turn = -0.9 + (sweep - lag) * 1.1;
      ctx.save();
      ctx.rotate(turn);
      ctx.translate(12 + sweep * 26, 0);
      ctx.globalAlpha = strength * (1 - t) ** 0.8;
      fx.glow(ctx, { x: 30, y: 0 }, 92, main, 0.45);
      if (luminous) ctx.globalCompositeOperation = 'lighter';
      for (const [radius, thickness, color] of [[100, 40, luminous ? main : deep], [98, 30, main], [96, 17, light], [95, 7, core]] as const) {
        ctx.fillStyle = color;
        crescent(ctx, radius, thickness, 1.25);
      }
      ctx.restore();
    }
  });
}

function iceFlower(fx: Vfx, at: Point, size: number): void {
  const { deep, main, light, core } = TONES.ice;
  const turn = fx.rng.range(0, 1);
  fx.add(560, (ctx, t) => {
    const grow = easeOut(Math.min(1, t * 4));
    ctx.translate(at.x, at.y);
    ctx.rotate(turn);
    ctx.globalAlpha = t < 0.6 ? 0.92 : (1 - t) / 0.4;
    for (let arm = 0; arm < 6; arm++) {
      ctx.rotate(TAU / 6);
      const reach = size * grow;
      for (const [side, color] of [[-1, light], [1, main]] as const) {
        ctx.beginPath();
        ctx.moveTo(size * 0.12, 0);
        ctx.lineTo(reach * 0.45, side * reach * 0.13);
        ctx.lineTo(reach, 0);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(reach, 0);
      for (const branch of [0.5, 0.72]) {
        for (const side of [-1, 1]) {
          ctx.moveTo(reach * branch, 0);
          ctx.lineTo(reach * (branch + 0.17), side * reach * 0.19);
        }
      }
      ctx.lineCap = 'round';
      if (!fx.palette.luminous) {
        ctx.lineWidth = 4;
        ctx.strokeStyle = deep;
        ctx.stroke();
      }
      ctx.lineWidth = 2;
      ctx.strokeStyle = core;
      ctx.stroke();
    }
  });
}

/** 環繞著卦爻的符文光環 */
function runeWheel(fx: Vfx, at: Point, radius: number): void {
  const { deep, main, light } = TONES.mind;
  fx.add(620, (ctx, t) => {
    const color = fx.palette.luminous ? light : deep;
    ctx.translate(at.x, at.y);
    ctx.globalAlpha = Math.min(1, t * 8, (1 - t) * 2.5);
    ctx.rotate(t * 1.8);
    const size = radius * (0.7 + easeOut(t) * 0.4);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = main;
    for (const ring of [1.14, 0.84]) {
      ctx.beginPath();
      ctx.arc(0, 0, size * ring, 0, TAU);
      ctx.stroke();
    }
    ctx.fillStyle = color;
    for (let i = 0; i < 8; i++) {
      ctx.rotate(TAU / 8);
      for (let row = 0; row < 3; row++) {
        const x = size * (0.91 + row * 0.07);
        if ((i >> row) & 1) ctx.fillRect(x, -8, 3, 16);
        else {
          ctx.fillRect(x, -8, 3, 6.5);
          ctx.fillRect(x, 1.5, 3, 6.5);
        }
      }
    }
  });
}

/** 環環相扣的魂鏈，螺旋纏上身體再收緊 */
function soulChain(fx: Vfx, at: Point, size: number): void {
  const { deep, main, light } = TONES.soul;
  for (const layer of ['back', 'front'] as const) {
    fx.add(620, (ctx, t, age) => {
      ctx.globalAlpha = Math.min(1, (1 - t) * 2.4);
      const links = 22;
      const shown = links * easeOut(Math.min(1, t * 2.5));
      const width = size * (0.95 - t * 0.35);
      for (let i = 0; i < shown; i++) {
        const phase = i * 0.62 + age / 170;
        if (Math.sin(phase) > 0 !== (layer === 'front')) continue;
        ctx.save();
        ctx.translate(at.x + Math.cos(phase) * width, at.y + 74 - (i / links) * 160 + Math.sin(phase) * 9);
        ctx.rotate(Math.cos(phase) * 0.3 + (i % 2 ? 0.5 : -0.2));
        ctx.beginPath();
        ctx.ellipse(0, 0, 9, i % 2 ? 5.5 : 2.6, 0, 0, TAU);
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = fx.palette.luminous ? main : deep;
        ctx.stroke();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = light;
        ctx.stroke();
        ctx.restore();
      }
    }, layer);
  }
}

/** 粉紫光暈漩渦 */
function vortex(fx: Vfx, at: Point, size: number): void {
  const { deep, main, light } = TONES.charm;
  fx.add(640, (ctx, t, age) => {
    const fade = Math.min(1, t * 7, (1 - t) * 2);
    fx.glow(ctx, at, size * 1.3, main, fade * 0.8);
    ctx.translate(at.x, at.y);
    ctx.lineCap = 'round';
    for (let arm = 0; arm < 4; arm++) {
      ctx.rotate(TAU / 4);
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) {
        const spin = i * 0.2 - age / 150;
        const radius = (i / 16) * size * (0.5 + easeOut(t) * 0.6);
        ctx.lineTo(Math.cos(spin) * radius, Math.sin(spin) * radius * 0.8);
      }
      for (const [width, color, opacity] of [[8, fx.palette.luminous ? main : deep, 0.35], [2.5, arm % 2 ? light : main, 0.95]] as const) {
        ctx.globalAlpha = fade * opacity;
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.stroke();
      }
    }
  });
}

function clawMarks(fx: Vfx, at: Point, facing: Facing, size: number): void {
  const { main, light } = TONES.corpse;
  fx.add(460, (ctx, t) => {
    ctx.translate(at.x, at.y);
    ctx.scale(facing, 1);
    ctx.rotate(0.55);
    ctx.globalAlpha = 1 - t ** 3;
    for (let i = 0; i < 4; i++) {
      const grow = easeOut(Math.max(0, Math.min(1, t * 6 - i * 0.35)));
      const x = (i - 1.5) * size * 0.3;
      const [top, bottom] = [-size, -size + size * 2 * grow];
      for (const [half, color] of [[9, '#171b0e'], [5, main], [2, light]] as const) {
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.quadraticCurveTo(x + 16 + half, (top + bottom) / 2, x, bottom);
        ctx.quadraticCurveTo(x + 16 - half, (top + bottom) / 2, x, top);
        ctx.fillStyle = color;
        ctx.fill();
      }
    }
  });
}

/** 鋸齒般的電光，取中點反覆偏移 */
function jagged(fx: Vfx, from: Point, to: Point, rough: number, depth = 5): Point[] {
  let points = [from, to];
  for (let level = 0, sway = rough; level < depth; level++, sway *= 0.55) {
    points = points.flatMap((p, i) => {
      const next = points[i + 1];
      return next ? [p, { x: (p.x + next.x) / 2 + fx.rng.range(-sway, sway), y: (p.y + next.y) / 2 + fx.rng.range(-sway, sway) * 0.4 }] : [p];
    });
  }
  return points;
}

const trace = (path: Path2D, points: Point[]) => points.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));

function arc(fx: Vfx, from: Point, to: Point, life: number): void {
  const path = new Path2D();
  trace(path, jagged(fx, from, to, 16, 3));
  fx.add(life, (ctx, t, age) => {
    if (Math.floor(age / 34) % 3 === 2) return;
    fx.strokes(ctx, path, 3, TONES.bolt, 1 - t);
  });
}

/** 天雷：主幹帶多條分叉，閃動時換形，地面留下焦痕與殘電 */
export function lightning(fx: Vfx, { x, chest }: Body, heavy: boolean): void {
  const shapes = Array.from({ length: 3 }, () => {
    const trunk = jagged(fx, { x: x + fx.rng.range(-90, 90), y: -20 }, { x, y: STAGE.ground }, 62);
    const [main, forks] = [new Path2D(), new Path2D()];
    trace(main, trunk);
    for (let i = 0; i < (heavy ? 7 : 5); i++) {
      const root = trunk[fx.rng.int(4, trunk.length - 8)]!;
      const side = fx.rng.chance(0.5) ? 1 : -1;
      const tip = { x: root.x + side * fx.rng.range(50, 150), y: root.y + fx.rng.range(40, 130) };
      const fork = jagged(fx, root, tip, 24, 4);
      trace(forks, fork);
      const twig = fork[Math.floor(fork.length / 2)]!;
      trace(forks, jagged(fx, twig, { x: twig.x + side * fx.rng.range(20, 60), y: twig.y + fx.rng.range(-10, 60) }, 12, 3));
    }
    return { main, forks };
  });
  fx.flash('bolt', heavy ? 0.3 : 0.18);
  fx.add(340, (ctx, t, age) => {
    const { main, forks } = shapes[Math.min(2, Math.floor(age / 75))]!;
    const fade = (1 - t) ** 0.45;
    fx.glow(ctx, { x, y: chest.y }, 170, TONES.bolt.main, fade * 0.7);
    fx.strokes(ctx, forks, heavy ? 4 : 3, TONES.bolt, fade * 0.85);
    fx.strokes(ctx, main, heavy ? 10 : 7, TONES.bolt, fade);
  });
  fx.decal('scorch', { x, y: 0 }, 'bolt', heavy ? 82 : 60);
  // 殘電沿著地面竄走
  for (let i = 0; i < 4; i++) {
    const path = new Path2D();
    const y = STAGE.ground + 8;
    trace(path, jagged(fx, { x, y }, { x: x + fx.rng.range(-110, 110), y: y + fx.rng.range(-10, 22) }, 14, 4));
    fx.add(180, (ctx, t) => fx.strokes(ctx, path, 2, TONES.bolt, 1 - t), 'ground', 160 + i * 130);
  }
}

/** 岩柱破土而出，兩面受光不同 */
export function pillars(fx: Vfx, { x }: Body, heavy: boolean): void {
  const { deep, main, light } = TONES.spike;
  const sides = fx.palette.luminous ? [[-1, main], [1, deep]] as const : [[-1, light], [1, main]] as const;
  const count = heavy ? 8 : 6;
  const rocks = Array.from({ length: count }, (_, i) => {
    const across = i / (count - 1) - 0.5;
    return {
      x: x + across * 170, y: STAGE.ground + 12 - Math.abs(across) * 10 + (i % 2) * 8, lean: across * 70 + fx.rng.range(-10, 10),
      height: (1 - Math.abs(across) * 0.9) * fx.rng.range(130, 185) * (heavy ? 1.15 : 1), half: fx.rng.range(15, 23), delay: Math.abs(across) * 0.12,
    };
  }).sort((a, b) => a.y - b.y);
  fx.add(620, (ctx, t) => {
    const sink = t > 0.72 ? (t - 0.72) / 0.28 : 0;
    ctx.globalAlpha = 1 - sink;
    for (const { x: base, y, lean, height, half, delay } of rocks) {
      const top = height * easeOut(Math.max(0, Math.min(1, (t - delay) * 7))) * (1 - sink * 0.5);
      if (top <= 0) continue;
      const peak = { x: base + lean, y: y - top };
      const ridge = { x: base + lean * 0.35 - half * 0.2, y: y - top * 0.5 };
      for (const [side, color] of sides) {
        ctx.beginPath();
        ctx.moveTo(peak.x, peak.y);
        ctx.lineTo(base + lean * 0.45 + side * half * 0.75, y - top * 0.45);
        ctx.lineTo(base + side * half, y);
        ctx.lineTo(base, y + 4);
        ctx.lineTo(ridge.x, ridge.y);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineJoin = 'round';
        ctx.lineWidth = fx.palette.luminous ? 1.2 : 2.4;
        ctx.strokeStyle = fx.palette.luminous ? light : deep;
        ctx.stroke();
      }
    }
  });
}

/** 帶刺靈藤螺旋纏住目標，一半在身後、一半在身前 */
export function vines(fx: Vfx, { x }: Body, heavy: boolean): void {
  const { deep, main, light } = TONES.vine;
  const strands = Array.from({ length: heavy ? 4 : 3 }, (_, i) => ({
    phase: (i / 3) * TAU + fx.rng.range(-0.3, 0.3), height: fx.rng.range(150, 205), width: fx.rng.range(46, 62), turns: fx.rng.range(5, 7),
  }));
  const steps = 34;
  for (const layer of ['back', 'front'] as const) {
    fx.add(760, (ctx, t) => {
      const grown = steps * easeOut(Math.min(1, t * 3.2));
      ctx.globalAlpha = t > 0.75 ? (1 - t) / 0.25 : 1;
      ctx.lineCap = 'round';
      for (const { phase, height, width, turns } of strands) {
        const at = (i: number): Point & { depth: number } => {
          const s = i / steps;
          const angle = phase + s * turns;
          const spread = width * (1.7 - s) * (1 - Math.min(0.35, t * 0.5));
          return { x: x + Math.cos(angle) * spread, y: STAGE.ground + 10 - s * height + Math.sin(angle) * 8, depth: Math.sin(angle) };
        };
        for (const [thickness, color] of [[13, deep], [9, main], [3, light]] as const) {
          ctx.strokeStyle = color;
          for (let i = 0; i < grown - 1; i++) {
            const [a, b] = [at(i), at(i + 1)];
            if (a.depth > 0 !== (layer === 'front')) continue;
            ctx.lineWidth = thickness * (1 - (i / steps) * 0.65);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
        for (let i = 2; i < grown - 1; i += 3) {
          const p = at(i);
          if (p.depth > 0 !== (layer === 'front')) continue;
          const side = i % 2 ? 1 : -1;
          ctx.fillStyle = i % 4 ? light : deep;
          ctx.beginPath();
          ctx.moveTo(p.x - 3, p.y);
          ctx.quadraticCurveTo(p.x + side * 4, p.y - 13, p.x + side * 15, p.y - 11);
          ctx.quadraticCurveTo(p.x + side * 8, p.y - 1, p.x + 3, p.y + 2);
          ctx.fill();
        }
      }
    }, layer);
  }
  fx.decal('crack', { x, y: 0 }, 'vine', 50);
}

/** 拳風壓出的氣錐 */
export function fistWind(fx: Vfx, at: Point, facing: Facing): void {
  const { deep, main, light, core } = TONES.spike;
  fx.add(300, (ctx, t) => {
    ctx.translate(at.x, at.y);
    ctx.scale(facing, 1);
    if (fx.palette.luminous) ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const go = easeOut(Math.min(1, t * 1.6 + i * 0.05));
      ctx.globalAlpha = (1 - t) * (1 - i * 0.18);
      ctx.beginPath();
      ctx.ellipse(-30 + go * (50 + i * 34), 0, (10 + i * 5) * go, (22 + i * 17) * go, 0, -Math.PI / 2, Math.PI / 2);
      ctx.lineWidth = 9 - i;
      ctx.strokeStyle = fx.palette.luminous ? main : deep;
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = i ? light : core;
      ctx.stroke();
    }
  });
  fx.spray('streak', 'spike', at, 16, { speed: [0.5, 1.1], direction: facing > 0 ? 0 : Math.PI, spread: 0.9, size: [2, 5], life: [160, 320] });
}

// ---- 身上的氣息 ----

/** 蓄力與異常狀態時，由身邊升起的東西 */
export function aura(fx: Vfx, body: Body, style: EffectStyle, count: number): void {
  const at = feet(body);
  const rise = (kind: Parameters<Vfx['lift']>[0], share = 1) => fx.lift(kind, style, at, Math.ceil(count * share));
  switch (style) {
    case 'fire': rise('flame', 0.8); rise('orb', 0.4); break;
    case 'ice': rise('flake'); rise('smoke', 0.2); break;
    case 'water': rise('drop', 0.6); rise('orb', 0.4); break;
    case 'poison': rise('bubble', 0.7); rise('smoke', 0.4); break;
    case 'bolt':
      rise('streak', 0.7);
      for (let i = 0; i < 4; i++) {
        const y = body.chest.y + fx.rng.range(-50, 80);
        arc(fx, { x: body.x - 40, y }, { x: body.x + 40, y: y + fx.rng.range(-40, 40) }, 260);
      }
      break;
    case 'spike': rise('rock', 0.5); rise('smoke', 0.3); break;
    case 'vine': rise('leaf', 0.6); rise('orb', 0.5); break;
    case 'slash': rise('shard', 0.6); rise('streak', 0.4); break;
    case 'mind': rise('rune', 0.5); rise('orb', 0.4); break;
    case 'soul': rise('orb'); rise('smoke', 0.3); break;
    case 'blood': rise('blot', 0.7); rise('smoke', 0.3); break;
    case 'charm': rise('petal'); break;
    case 'corpse': rise('smoke', 0.6); rise('blot', 0.4); break;
    case 'spark': rise('orb', 0.6); rise('blot', 0.4); break;
    case 'heal': rise('orb'); break;
  }
}

/** 腳下展開八卦陣，靈氣盤旋而上 */
export function blessing(fx: Vfx, body: Body, style: EffectStyle, life: number): void {
  const at = feet(body);
  const { main, light } = TONES[style];
  fx.sigil(at, style, 98, life);
  fx.pillar(at, style, 128, 250, life);
  for (const layer of ['back', 'front'] as const) {
    fx.add(life, (ctx, _t, age) => {
      const fade = Math.min(1, age / 160, (life - age) / 240);
      for (let strand = 0; strand < 2; strand++) {
        for (let i = 0; i < 16; i++) {
          const s = ((i / 16) + age / 1500) % 1;
          const angle = s * 9 + strand * Math.PI + age / 260;
          if (Math.sin(angle) > 0 !== (layer === 'front')) continue;
          const p = { x: at.x + Math.cos(angle) * 56 * (1 - s * 0.35), y: at.y - s * 210 + Math.sin(angle) * 12 };
          fx.glow(ctx, p, 13 * (1 - s * 0.6), main, fade * (1 - s));
          fx.core(ctx, p, 6 * (1 - s * 0.6), light, fade * (1 - s));
        }
      }
    }, layer);
  }
}
