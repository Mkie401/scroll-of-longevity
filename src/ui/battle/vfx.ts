import type { Rng } from '../../core/rng';
import type { Point } from './camera';
import { TONES, type EffectStyle, type ScenePalette, type Tone } from './palette';
import { STAGE } from './scene';
import { BLOTS, ROCKS, SIGIL, alpha } from './sprites';

type Context = CanvasRenderingContext2D;

export type ParticleKind = 'streak' | 'orb' | 'blot' | 'shard' | 'rune' | 'petal' | 'leaf' | 'bubble' | 'drop' | 'flake'
  | 'smoke' | 'rock' | 'flame';

interface Particle {
  kind: ParticleKind;
  x: number; y: number; vx: number; vy: number;
  gravity: number;
  /** 每毫秒損失的速度比例 */
  drag: number;
  age: number; life: number;
  size: number; angle: number; spin: number;
  tone: Tone;
  variant: number;
}

/** ground 在人物腳下，back 在人物身後，front 在人物身前 */
export type Layer = 'ground' | 'back' | 'front';
interface Drawing { layer: Layer; age: number; life: number; draw: (ctx: Context, progress: number, age: number) => void }

export type DecalKind = 'scorch' | 'crack' | 'frost' | 'stain' | 'ripple';
interface Decal { kind: DecalKind; x: number; y: number; size: number; age: number; tone: Tone; lines: Point[][] }

const MAX_PARTICLES = 420;
const MAX_DECALS = 14;
const DECAL_LIFE = 7000;
/** 地面透視：圓形在石台上壓扁的比例 */
export const FLAT = 0.26;

export const easeOut = (t: number) => 1 - (1 - t) ** 3;
const TAU = Math.PI * 2;

/** 特效引擎：粒子、一次性圖形與地面痕跡。各流派的演出在 schools.ts，用這裡的元件組成。 */
export class Vfx {
  private particles: Particle[] = [];
  private drawings: Drawing[] = [];
  private decals: Decal[] = [];

  constructor(public palette: ScenePalette, readonly rng: Rng, readonly calm: boolean) {}

  /** 中止進行中的特效；地上的痕跡留著自行淡去 */
  clear(): void {
    this.particles = [];
    this.drawings = [];
  }

  // ---- 元件 ----

  add(life: number, draw: Drawing['draw'], layer: Layer = 'front', delay = 0): void {
    this.drawings.push({ layer, age: -delay, life, draw });
  }

  /** 同一條路徑依序描墨邊、主色與亮芯 */
  strokes(ctx: Context, path: Path2D, width: number, { deep, main, light }: Tone, opacity = 1): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const passes: [number, string][] = [[1.9, deep], [1, main], [0.4, light]];
    const base = ctx.globalAlpha;
    ctx.globalAlpha = base * opacity;
    for (const [scale, color] of passes) {
      ctx.lineWidth = width * scale;
      ctx.strokeStyle = color;
      ctx.stroke(path);
    }
    ctx.restore();
  }

  emit(kind: ParticleKind, style: EffectStyle, at: Point, change: Partial<Particle> = {}): void {
    if (this.particles.length >= MAX_PARTICLES) return;
    const { rng } = this;
    this.particles.push({
      kind, x: at.x, y: at.y, vx: 0, vy: 0, gravity: 0, drag: 0, age: 0, life: rng.range(320, 640), size: rng.range(3, 7),
      angle: rng.range(0, TAU), spin: rng.range(-0.006, 0.006), tone: TONES[style], variant: rng.int(0, 11), ...change,
    });
  }

  /** 向四周噴散；direction 為主要方向，spread 為張角 */
  spray(kind: ParticleKind, style: EffectStyle, at: Point, count: number, change: {
    speed?: [number, number]; size?: [number, number]; life?: [number, number]; direction?: number; spread?: number; lift?: number;
  } & Partial<Pick<Particle, 'gravity' | 'drag'>> = {}): void {
    const { rng } = this;
    const { speed = [0.1, 0.45], size = [2, 6], life = [260, 620], direction = 0, spread = TAU, lift = 0, gravity = 0.0007, drag = 0.0015 } = change;
    for (let i = 0; i < count; i++) {
      const angle = direction + rng.range(-spread / 2, spread / 2);
      const pace = rng.range(...speed);
      this.emit(kind, style, at, {
        vx: Math.cos(angle) * pace, vy: Math.sin(angle) * pace - lift, gravity, drag, size: rng.range(...size), life: rng.range(...life), angle,
      });
    }
  }

  /** 自一片區域緩緩升起 */
  lift(kind: ParticleKind, style: EffectStyle, at: Point, count: number, width = 48, height = 110): void {
    const { rng } = this;
    for (let i = 0; i < count; i++) {
      this.emit(kind, style, { x: at.x + rng.range(-width, width), y: at.y - rng.range(0, height) }, {
        vx: rng.range(-0.02, 0.02), vy: -rng.range(0.06, 0.2), age: -rng.range(0, 260), life: rng.range(420, 820), size: rng.range(2.5, 6),
      });
    }
  }

  /** 氣浪：flat 小於 1 時貼著地面擴散 */
  shockwave(at: Point, style: EffectStyle, radius: number, { life = 380, width = 12, flat = 1, layer = 'front' as Layer, delay = 0 } = {}): void {
    const { deep, light } = TONES[style];
    this.add(life, (ctx, t) => {
      const size = radius * easeOut(t);
      const fade = (1 - t) ** 1.4;
      ctx.translate(at.x, at.y);
      ctx.scale(1, flat);
      for (const [scale, color, opacity] of [[1, deep, 0.45], [0.35, light, 1]] as const) {
        ctx.globalAlpha = fade * opacity;
        ctx.lineWidth = Math.max(0.5, width * scale * (1 - t * 0.7));
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, size, 0, TAU);
        ctx.stroke();
      }
    }, layer, delay);
  }

  /** 命中瞬間濺開的一團彩墨 */
  star(at: Point, style: EffectStyle, size: number): void {
    const { deep, main, light } = TONES[style];
    const turn = this.rng.range(0, TAU);
    const blot = this.rng.pick(BLOTS);
    this.add(210, (ctx, t) => {
      const reach = size * (0.3 + easeOut(t) * 0.3);
      ctx.translate(at.x, at.y);
      ctx.rotate(turn);
      ctx.globalAlpha = t < 0.5 ? 1 : (1 - t) / 0.5;
      for (const [scale, color] of [[1.12, deep], [1, main], [0.5, light]] as const) {
        ctx.save();
        ctx.scale(reach * scale, reach * scale);
        ctx.fillStyle = color;
        ctx.fill(blot);
        ctx.restore();
      }
    });
  }

  /** 腳下的八卦陣 */
  sigil(at: Point, style: EffectStyle, radius: number, life: number, layer: Layer = 'ground'): void {
    const { deep, light } = TONES[style];
    this.add(life, (ctx, t, age) => {
      const open = easeOut(Math.min(1, age / 220));
      const fade = Math.min(1, age / 120, (life - age) / 260);
      ctx.translate(at.x, at.y);
      ctx.scale(1, FLAT);
      ctx.rotate((this.calm ? 0 : t * 1.6) + (1 - open) * 1.4);
      ctx.scale((radius * open) / 100, (radius * open) / 100);
      for (const [width, color, opacity] of [[5, deep, 1], [1.8, light, 1]] as const) {
        ctx.globalAlpha = fade * opacity;
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.stroke(SIGIL);
      }
    }, layer);
  }

  /** 由地面往上竄的幾道筆觸 */
  pillar(at: Point, style: EffectStyle, width: number, height: number, life: number): void {
    const { main, light } = TONES[style];
    const lines = Array.from({ length: 9 }, (_, i) => ({ x: (i / 8 - 0.5) * width, reach: this.rng.range(0.45, 1), lag: this.rng.range(0, 200) }));
    this.add(life, (ctx, _t, age) => {
      ctx.globalAlpha = Math.min(1, age / 140, (life - age) / 280);
      ctx.lineCap = 'round';
      lines.forEach(({ x, reach, lag }, i) => {
        const rise = height * reach * easeOut(Math.min(1, Math.max(0, age - lag) / 320));
        ctx.lineWidth = i % 2 ? 2 : 3.5;
        ctx.strokeStyle = i % 2 ? light : main;
        ctx.beginPath();
        ctx.moveTo(at.x + x, at.y - rise * 0.45);
        ctx.lineTo(at.x + x, at.y - rise);
        ctx.stroke();
      });
    }, 'back');
  }

  /** 由中心向外岔開的裂紋，也用來當霜痕與焦痕上的電弧 */
  decal(kind: DecalKind, at: Point, style: EffectStyle, size: number): void {
    const { rng } = this;
    const lines = Array.from({ length: kind === 'stain' || kind === 'ripple' ? 0 : 8 }, (_, i) => {
      const angle = (i / 8) * TAU + rng.range(-0.3, 0.3);
      const reach = size * rng.range(0.55, 1.15);
      return [0.12, 0.4, 0.7, 1].map((part) => ({
        x: Math.cos(angle + rng.range(-0.22, 0.22)) * reach * part, y: Math.sin(angle + rng.range(-0.22, 0.22)) * reach * part,
      }));
    });
    // 連擊時同一種痕跡只留最新的一道，半透明的色塊疊在一起會糊成漸層
    this.decals = this.decals.filter((old) => old.kind !== kind || Math.abs(old.x - at.x) > size * 1.5);
    this.decals.push({ kind, x: at.x + rng.range(-10, 10), y: STAGE.ground + rng.range(2, 16), size, age: 0, tone: TONES[style], lines });
    if (this.decals.length > MAX_DECALS) this.decals.shift();
  }

  // ---- 時鐘與繪製 ----

  advance(step: number): void {
    this.particles = this.particles.filter((p) => {
      p.age += step;
      if (p.age < 0) return true;
      const slow = Math.exp(-p.drag * step);
      p.vx *= slow;
      p.vy = p.vy * slow + p.gravity * step;
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.angle += p.spin * step;
      return p.age < p.life;
    });
    this.drawings = this.drawings.filter((d) => (d.age += step) < d.life);
    this.decals = this.decals.filter((d) => (d.age += step) < DECAL_LIFE);
  }

  render(ctx: Context, layer: Layer): void {
    if (layer === 'ground') this.decals.forEach((decal) => this.drawDecal(ctx, decal));
    if (layer === 'front') this.particles.forEach((particle) => particle.age >= 0 && this.drawParticle(ctx, particle));
    // 繪製途中可能再加入圖形，留到下一格才畫
    for (const d of [...this.drawings]) {
      if (d.layer !== layer || d.age < 0) continue;
      ctx.save();
      d.draw(ctx, d.age / d.life, d.age);
      ctx.restore();
    }
  }

  private drawDecal(ctx: Context, { kind, x, y, size, age, tone, lines }: Decal): void {
    const fade = Math.min(1, age / 60, (DECAL_LIFE - age) / 3500);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, FLAT);
    const patch = (color: string, scale: number, opacity: number) => {
      ctx.globalAlpha = fade * opacity;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, size * scale * 0.55, 0, TAU);
      ctx.fill();
    };
    const trace = (color: string, width: number, opacity: number) => {
      ctx.globalAlpha = fade * opacity;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const line of lines) line.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    };
    // 剛留下時還帶著餘熱或寒光
    const ember = Math.max(0, 1 - age / 1600);
    if (kind === 'frost') {
      patch(tone.light, 1.2, 0.6);
      trace(tone.main, 3, 0.9);
    } else if (kind === 'ripple') {
      patch(tone.main, 1.4, 0.7);
      for (const ring of [0.45, 0.8, 1.15]) {
        const spread = size * ring * (0.7 + Math.min(1, age / 1500) * 0.5);
        ctx.globalAlpha = fade * Math.min(1, ember * 3);
        ctx.lineWidth = 3;
        ctx.strokeStyle = tone.deep;
        ctx.beginPath();
        ctx.arc(0, 0, spread, 0, TAU);
        ctx.stroke();
      }
    } else if (kind === 'stain') {
      ctx.globalAlpha = fade * 0.55;
      ctx.fillStyle = tone.deep;
      ctx.scale(size * 0.6, size * 0.6);
      ctx.fill(BLOTS[Math.floor(size) % BLOTS.length]!);
    } else {
      if (kind === 'scorch') patch('#1f1b16', 1.1, 0.5);
      trace('#120c08', kind === 'crack' ? 5 : 3, 0.8);
      trace(tone.main, 2.5, ember);
    }
    ctx.restore();
  }

  private drawParticle(ctx: Context, p: Particle): void {
    const { deep, main, light } = p.tone;
    const t = p.age / p.life;
    const fade = 1 - t;
    ctx.save();
    ctx.globalAlpha = Math.min(1, fade * 1.6);
    switch (p.kind) {
      case 'streak': {
        const speed = Math.hypot(p.vx, p.vy);
        const reach = Math.min(70, 6 + speed * 110) / (speed || 1);
        ctx.lineCap = 'round';
        for (const [width, color] of [[1, deep], [0.45, light]] as const) {
          ctx.lineWidth = Math.max(0.4, p.size * width * fade);
          ctx.strokeStyle = color;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * reach, p.y - p.vy * reach);
          ctx.stroke();
        }
        break;
      }
      case 'orb':
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.9, 0, TAU);
        ctx.fillStyle = light;
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = deep;
        ctx.stroke();
        break;
      case 'flame': {
        // 尖端朝上、微微擺動的火舌
        const size = p.size * (1 - t * 0.5);
        const sway = Math.sin(p.age / 60 + p.variant) * size * 0.4;
        ctx.beginPath();
        ctx.moveTo(p.x + sway, p.y - size * 2);
        ctx.quadraticCurveTo(p.x + size * 1.3, p.y, p.x, p.y + size * 0.8);
        ctx.quadraticCurveTo(p.x - size * 1.3, p.y, p.x + sway, p.y - size * 2);
        ctx.fillStyle = t < 0.3 ? light : t < 0.65 ? main : deep;
        ctx.fill();
        break;
      }
      case 'smoke': {
        // 三個圓疊成的雲團
        const size = p.size * (0.7 + t * 0.9);
        ctx.globalAlpha = Math.min(1, t * 6, fade * 2) * 0.5;
        ctx.fillStyle = p.variant % 2 ? main : deep;
        ctx.beginPath();
        for (const [x, y, radius] of [[-0.7, 0.1, 0.65], [0, -0.3, 0.85], [0.75, 0.15, 0.6]] as const) {
          ctx.moveTo(p.x + (x + radius) * size, p.y + y * size);
          ctx.arc(p.x + x * size, p.y + y * size, radius * size, 0, TAU);
        }
        ctx.fill();
        break;
      }
      default:
        ctx.translate(p.x, p.y);
        this.drawSolid(ctx, p, t);
    }
    ctx.restore();
  }

  /** 有形狀的粒子，在自身座標系繪製 */
  private drawSolid(ctx: Context, { kind, size, angle, tone, variant, vx, vy, age }: Particle, t: number): void {
    const { deep, main, light, core } = tone;
    ctx.rotate(kind === 'drop' ? Math.atan2(vy, vx) : angle);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    switch (kind) {
      case 'blot':
        ctx.scale(size * (1 + t * 0.6), size * (1 + t * 0.6));
        ctx.fillStyle = deep;
        ctx.fill(BLOTS[variant % BLOTS.length]!);
        break;
      case 'rock':
        ctx.scale(size, size);
        ctx.fillStyle = main;
        ctx.fill(ROCKS[variant % ROCKS.length]!);
        ctx.lineWidth = 0.28;
        ctx.strokeStyle = deep;
        ctx.stroke(ROCKS[variant % ROCKS.length]!);
        break;
      case 'shard':
        ctx.moveTo(size * 3, 0);
        ctx.lineTo(0, size * 0.55);
        ctx.lineTo(-size * 1.6, 0);
        ctx.lineTo(0, -size * 0.55);
        ctx.closePath();
        ctx.fillStyle = light;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = deep;
        ctx.stroke();
        break;
      case 'rune':
        // 卦爻形的符文
        ctx.rotate(-angle + Math.sin(age / 300 + variant) * 0.3);
        ctx.fillStyle = deep;
        for (let row = 0; row < 3; row++) {
          const y = (row - 1) * size * 0.75;
          if ((variant >> row) & 1) ctx.fillRect(-size, y, size * 2, size * 0.36);
          else {
            ctx.fillRect(-size, y, size * 0.8, size * 0.36);
            ctx.fillRect(size * 0.2, y, size * 0.8, size * 0.36);
          }
        }
        break;
      case 'petal':
        ctx.scale(1, 0.5 + 0.5 * Math.abs(Math.sin(age / 180 + variant)));
        ctx.moveTo(-size * 1.4, 0);
        ctx.bezierCurveTo(-size * 0.6, -size * 1.2, size, -size, size * 1.3, -size * 0.2);
        ctx.lineTo(size * 0.95, 0);
        ctx.lineTo(size * 1.3, size * 0.2);
        ctx.bezierCurveTo(size, size, -size * 0.6, size * 1.2, -size * 1.4, 0);
        ctx.fillStyle = variant % 3 ? light : main;
        ctx.fill();
        ctx.lineWidth = 0.8;
        ctx.strokeStyle = deep;
        ctx.stroke();
        break;
      case 'leaf':
        ctx.moveTo(-size * 1.8, 0);
        ctx.quadraticCurveTo(0, -size * 1.2, size * 1.8, 0);
        ctx.quadraticCurveTo(0, size * 1.2, -size * 1.8, 0);
        ctx.fillStyle = variant % 2 ? main : light;
        ctx.fill();
        ctx.moveTo(-size * 2.2, 0);
        ctx.lineTo(size, 0);
        ctx.lineWidth = 0.9;
        ctx.strokeStyle = deep;
        ctx.stroke();
        break;
      case 'bubble': {
        // 將滅時脹大破開
        const swell = t > 0.85 ? 1.5 : 1;
        ctx.rotate(-angle);
        ctx.arc(0, 0, size * swell, 0, TAU);
        ctx.fillStyle = alpha(main, t > 0.85 ? 0 : 0.45);
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = deep;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-size * 0.35, -size * 0.35, size * 0.22, 0, TAU);
        ctx.fillStyle = core;
        ctx.fill();
        break;
      }
      case 'drop':
        ctx.moveTo(size, 0);
        ctx.quadraticCurveTo(size * 0.4, size * 0.8, -size * 2.2, 0);
        ctx.quadraticCurveTo(size * 0.4, -size * 0.8, size, 0);
        ctx.fillStyle = main;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(size * 0.3, -size * 0.1, size * 0.25, 0, TAU);
        ctx.fillStyle = core;
        ctx.fill();
        break;
      case 'flake':
        for (let arm = 0; arm < 3; arm++) {
          const [x, y] = [Math.cos((arm * Math.PI) / 3) * size, Math.sin((arm * Math.PI) / 3) * size];
          ctx.moveTo(-x, -y);
          ctx.lineTo(x, y);
        }
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = main;
        ctx.stroke();
        break;
    }
  }
}
