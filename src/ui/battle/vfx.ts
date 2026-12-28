import type { Rng } from '../../core/rng';
import type { Point } from './camera';
import { tube } from './ink';
import { FLYING_SWORD, TONES, nightTone, type EffectStyle, type ScenePalette, type Tone } from './palette';
import { STAGE } from './scene';
import { BLOTS, ROCKS, SIGIL, washOf } from './sprites';

type Context = CanvasRenderingContext2D;

export type ParticleKind = 'streak' | 'dot' | 'blot' | 'shard' | 'petal' | 'leaf' | 'drop' | 'flake' | 'smoke' | 'rock' | 'flame';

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

export const MAX_PARTICLES = 120;
const MAX_DECALS = 6;
const DECAL_LIFE = 3600;
/** 地面透視：圓形在石台上壓扁的比例 */
export const FLAT = 0.24;

export const easeOut = (t: number) => 1 - (1 - t) ** 3;
const TAU = Math.PI * 2;

/** 特效引擎：粒子、一次性筆觸與地面痕跡。各流派的演出在 schools.ts，用這裡的元件組成。 */
export class Vfx {
  private particles: Particle[] = [];
  private drawings: Drawing[] = [];
  private decals: Decal[] = [];

  constructor(public palette: ScenePalette, readonly rng: Rng, readonly calm: boolean) {}

  tone(style: EffectStyle): Tone {
    return this.palette.night ? nightTone(TONES[style]) : TONES[style];
  }

  get swordTone(): Tone {
    return FLYING_SWORD[this.palette.night ? 'night' : 'day'];
  }

  /** 中止進行中的特效；地上的痕跡留著自行淡去 */
  clear(): void {
    this.particles = [];
    this.drawings = [];
  }

  // ---- 元件 ----

  add(life: number, draw: Drawing['draw'], layer: Layer = 'front', delay = 0): void {
    this.drawings.push({ layer, age: -delay, life, draw });
  }

  /** 一筆：起筆略重、收筆出鋒 */
  brush(ctx: Context, points: Point[], width: number, color: string, opacity = 1): void {
    const last = points.length - 1;
    const base = ctx.globalAlpha;
    ctx.globalAlpha = base * opacity;
    ctx.fillStyle = color;
    ctx.fill(tube(points, points.map((_, i) => (width / 2) * (i === 0 ? 0.5 : i === last ? 0.08 : 1))));
    ctx.globalAlpha = base;
  }

  emit(kind: ParticleKind, style: EffectStyle, at: Point, change: Partial<Particle> = {}): void {
    if (this.particles.length >= MAX_PARTICLES) return;
    const { rng } = this;
    this.particles.push({
      kind, x: at.x, y: at.y, vx: 0, vy: 0, gravity: 0, drag: 0, age: 0, life: rng.range(300, 560), size: rng.range(1.5, 3.5),
      angle: rng.range(0, TAU), spin: rng.range(-0.004, 0.004), tone: this.tone(style), variant: rng.int(0, 11), ...change,
    });
  }

  /** 向四周飛濺；direction 為主要方向，spread 為張角 */
  spray(kind: ParticleKind, style: EffectStyle, at: Point, count: number, change: {
    speed?: [number, number]; size?: [number, number]; life?: [number, number]; direction?: number; spread?: number; lift?: number;
  } & Partial<Pick<Particle, 'gravity' | 'drag'>> = {}): void {
    const { rng } = this;
    const { speed = [0.06, 0.28], size = [1.5, 3.5], life = [220, 460], direction = 0, spread = TAU, lift = 0, gravity = 0.0005, drag = 0.003 } = change;
    for (let i = 0; i < count; i++) {
      const angle = direction + rng.range(-spread / 2, spread / 2);
      const pace = rng.range(...speed);
      this.emit(kind, style, at, {
        vx: Math.cos(angle) * pace, vy: Math.sin(angle) * pace - lift, gravity, drag, size: rng.range(...size), life: rng.range(...life), angle,
      });
    }
  }

  /** 自一片區域緩緩升起 */
  lift(kind: ParticleKind, style: EffectStyle, at: Point, count: number, width = 42, height = 100): void {
    const { rng } = this;
    for (let i = 0; i < count; i++) {
      this.emit(kind, style, { x: at.x + rng.range(-width, width), y: at.y - rng.range(0, height) }, {
        vx: rng.range(-0.012, 0.012), vy: -rng.range(0.03, 0.09), age: -rng.range(0, 260), life: rng.range(420, 760),
      });
    }
  }

  /** 一圈漸漸散開的細線；flat 小於 1 時貼著地面 */
  ring(at: Point, style: EffectStyle, radius: number, { life = 380, width = 2, flat = 1, layer = 'front' as Layer, delay = 0 } = {}): void {
    const { deep } = this.tone(style);
    this.add(life, (ctx, t) => {
      ctx.translate(at.x, at.y);
      ctx.scale(1, flat);
      ctx.globalAlpha = (1 - t) * 0.6;
      ctx.lineWidth = width * (1 - t * 0.6);
      ctx.strokeStyle = deep;
      ctx.beginPath();
      ctx.arc(0, 0, radius * (0.3 + easeOut(t) * 0.7), 0, TAU);
      ctx.stroke();
    }, layer, delay);
  }

  /** 腳下的八卦環 */
  sigil(at: Point, style: EffectStyle, radius: number, life: number): void {
    const { main } = this.tone(style);
    this.add(life, (ctx, t, age) => {
      const open = easeOut(Math.min(1, age / 260));
      ctx.translate(at.x, at.y);
      ctx.scale(1, FLAT);
      ctx.rotate(this.calm ? 0 : t * 0.5);
      ctx.scale((radius * open) / 100, (radius * open) / 100);
      ctx.globalAlpha = Math.min(1, age / 160, (life - age) / 260) * 0.75;
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = main;
      ctx.stroke(SIGIL);
    }, 'ground');
  }

  /** 細微靈絲，緩緩上升散去 */
  threads(at: Point, style: EffectStyle, count: number, life: number): void {
    const { deep, main } = this.tone(style);
    for (let i = 0; i < count; i++) {
      const x = at.x + ((i + 0.5) / count - 0.5) * 104 + this.rng.range(-8, 8);
      const [reach, bend, phase] = [this.rng.range(46, 78), this.rng.range(5, 11), this.rng.range(0, TAU)];
      this.add(life, (ctx, t, age) => {
        const rise = 30 + t * 150;
        ctx.globalAlpha = Math.sin(t * Math.PI) * 0.6;
        const points = [0, 0.33, 0.66, 1].map((s) => ({ x: x + Math.sin(phase + s * 3 + age / 420) * bend * (0.4 + s), y: at.y - rise - s * reach }));
        this.brush(ctx, points, 2, i % 2 ? deep : main);
      }, i % 2 ? 'back' : 'front', i * 60);
    }
  }

  /** 在身後緩緩暈開的一團淡墨，只用在重擊 */
  bleed(at: Point, style: EffectStyle, size: number, life = 900): void {
    const image = washOf(this.tone(style).deep, this.rng.int(0, 2));
    const turn = this.rng.range(-0.5, 0.5);
    // 夜裡的墨色偏亮，濃了會像發光
    const strength = this.palette.night ? 0.22 : 0.5;
    this.add(life, (ctx, t) => {
      const reach = size * (0.55 + easeOut(t) * 0.45);
      ctx.translate(at.x, at.y);
      ctx.rotate(turn);
      ctx.globalAlpha = Math.min(1, t * 9) * (1 - t) ** 1.3 * strength;
      ctx.drawImage(image, -reach, -reach, reach * 2, reach * 2);
    }, 'back', -life * 0.04);
  }

  /** 命中處濺開的幾筆墨 */
  splash(at: Point, style: EffectStyle, size: number, count: number): void {
    const { deep, main } = this.tone(style);
    const turn = this.rng.range(0, TAU);
    const strokes = Array.from({ length: count }, (_, i) => {
      const angle = turn + (i / count) * TAU + this.rng.range(-0.3, 0.3);
      return { cos: Math.cos(angle), sin: Math.sin(angle), reach: size * this.rng.range(0.6, 1.1), width: this.rng.range(2, 4.5) };
    });
    this.add(240, (ctx, t) => {
      ctx.globalAlpha = 1 - t * t;
      const go = easeOut(Math.min(1, t * 2));
      strokes.forEach(({ cos, sin, reach, width }, i) => {
        const point = (d: number): Point => ({ x: at.x + cos * d, y: at.y + sin * d });
        const near = reach * (0.18 + t * 0.4);
        this.brush(ctx, [point(near), point(mixReach(near, reach * go, 0.45)), point(Math.max(near + 1, reach * go))], width * (1 - t * 0.5), i % 3 ? deep : main);
      });
      // 頓幀停住的那一格就看得見墨跡
    }, 'front', -45);
  }

  decal(kind: DecalKind, at: Point, style: EffectStyle, size: number): void {
    const { rng } = this;
    const lines = Array.from({ length: kind === 'stain' || kind === 'ripple' ? 0 : 6 }, (_, i) => {
      const angle = (i / 6) * TAU + rng.range(-0.3, 0.3);
      const reach = size * rng.range(0.5, 1.1);
      return [0.12, 0.4, 0.7, 1].map((part) => ({
        x: Math.cos(angle + rng.range(-0.22, 0.22)) * reach * part, y: Math.sin(angle + rng.range(-0.22, 0.22)) * reach * part,
      }));
    });
    // 連擊時同一種痕跡只留最新的一道，疊在一起會糊成一片
    this.decals = this.decals.filter((old) => old.kind !== kind || Math.abs(old.x - at.x) > size * 1.5);
    this.decals.push({ kind, x: at.x + rng.range(-8, 8), y: STAGE.ground + rng.range(4, 12), size, age: 0, tone: this.tone(style), lines });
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
    for (const d of this.drawings) {
      if (d.layer !== layer || d.age < 0) continue;
      ctx.save();
      d.draw(ctx, d.age / d.life, d.age);
      ctx.restore();
    }
  }

  private drawDecal(ctx: Context, { kind, x, y, size, age, tone, lines }: Decal): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, FLAT);
    ctx.globalAlpha = Math.min(1, age / 60, (DECAL_LIFE - age) / 2200) * 0.5;
    ctx.strokeStyle = tone.deep;
    if (kind === 'ripple') {
      ctx.lineWidth = 2;
      for (const ring of [0.5, 0.95]) {
        ctx.beginPath();
        ctx.arc(0, 0, size * ring * (0.7 + Math.min(1, age / 1500) * 0.4), 0, TAU);
        ctx.stroke();
      }
    } else if (kind === 'stain') {
      ctx.fillStyle = tone.deep;
      ctx.scale(size * 0.45, size * 0.45);
      ctx.fill(BLOTS[Math.floor(size) % BLOTS.length]!);
    } else {
      ctx.lineWidth = kind === 'crack' ? 2.4 : 1.6;
      ctx.strokeStyle = kind === 'frost' ? tone.main : tone.deep;
      ctx.beginPath();
      for (const line of lines) line.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawParticle(ctx: Context, p: Particle): void {
    const { deep, main, light } = p.tone;
    const { size } = p;
    const t = p.age / p.life;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (1 - t) * 1.6) * 0.85;
    if (p.kind === 'streak') {
      const speed = Math.hypot(p.vx, p.vy) || 1;
      const reach = Math.min(34, 5 + speed * 90) / speed;
      const tail = { x: p.x - p.vx * reach, y: p.y - p.vy * reach };
      this.brush(ctx, [{ x: p.x, y: p.y }, { x: (p.x + tail.x) / 2, y: (p.y + tail.y) / 2 }, tail], size * (1 - t * 0.6), p.variant % 3 ? deep : main);
      ctx.restore();
      return;
    }
    ctx.translate(p.x, p.y);
    ctx.rotate(p.kind === 'drop' ? Math.atan2(p.vy, p.vx) : p.kind === 'flame' || p.kind === 'smoke' ? 0 : p.angle);
    const leaf = (long: number, wide: number, fill: string) => {
      ctx.beginPath();
      ctx.moveTo(-long, 0);
      ctx.quadraticCurveTo(0, -wide, long, 0);
      ctx.quadraticCurveTo(0, wide, -long, 0);
      ctx.fillStyle = fill;
      ctx.fill();
    };
    switch (p.kind) {
      case 'dot':
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.6, 0, TAU);
        ctx.fillStyle = main;
        ctx.fill();
        break;
      case 'blot':
        ctx.scale(size, size);
        ctx.fillStyle = deep;
        ctx.fill(BLOTS[p.variant % BLOTS.length]!);
        break;
      case 'rock':
        ctx.scale(size, size);
        ctx.fillStyle = main;
        ctx.fill(ROCKS[p.variant % ROCKS.length]!);
        ctx.lineWidth = 0.3;
        ctx.strokeStyle = deep;
        ctx.stroke(ROCKS[p.variant % ROCKS.length]!);
        break;
      case 'flame': {
        const sway = Math.sin(p.age / 80 + p.variant) * size * 0.5;
        ctx.beginPath();
        ctx.moveTo(sway, -size * 2.4);
        ctx.quadraticCurveTo(size * 0.9, 0, 0, size * 0.8);
        ctx.quadraticCurveTo(-size * 0.9, 0, sway, -size * 2.4);
        ctx.fillStyle = t < 0.4 ? light : main;
        ctx.fill();
        break;
      }
      case 'smoke':
        // 淡墨一縷，愈散愈寬
        ctx.globalAlpha = Math.min(1, t * 5, (1 - t) * 1.6) * 0.22;
        ctx.scale(size * (1 + t), size * (0.7 + t * 0.5));
        ctx.fillStyle = deep;
        ctx.fill(BLOTS[p.variant % BLOTS.length]!);
        break;
      case 'shard': leaf(size * 2, size * 0.6, light); break;
      case 'petal': leaf(size * 1.4, size * (0.5 + Math.abs(Math.sin(p.age / 200 + p.variant)) * 1.1), p.variant % 3 ? light : main); break;
      case 'leaf': leaf(size * 1.8, size * 1.1, p.variant % 2 ? main : deep); break;
      case 'drop': leaf(size * 1.7, size * 0.9, main); break;
      case 'flake':
        ctx.beginPath();
        for (let arm = 0; arm < 3; arm++) {
          const [x, y] = [Math.cos((arm * Math.PI) / 3) * size, Math.sin((arm * Math.PI) / 3) * size];
          ctx.moveTo(-x, -y);
          ctx.lineTo(x, y);
        }
        ctx.lineWidth = 0.9;
        ctx.strokeStyle = main;
        ctx.stroke();
        break;
    }
    ctx.restore();
  }
}

const mixReach = (near: number, far: number, t: number) => near + (Math.max(near + 1, far) - near) * t;
