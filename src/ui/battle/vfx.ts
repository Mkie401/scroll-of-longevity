import type { Rng } from '../../core/rng';
import type { Point } from './camera';
import { TONES, type EffectStyle, type ScenePalette, type Tone } from './palette';
import { STAGE } from './scene';
import { BLOTS, ROCKS, SIGIL, alpha, glowSprite } from './sprites';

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
  /** 全畫面的電閃 */
  private lit = { level: 0, color: '#ffffff' };

  constructor(public palette: ScenePalette, readonly rng: Rng, readonly calm: boolean) {}

  /** 中止進行中的特效；地上的痕跡留著自行淡去 */
  clear(): void {
    this.particles = [];
    this.drawings = [];
    this.lit.level = 0;
  }

  // ---- 元件 ----

  add(life: number, draw: Drawing['draw'], layer: Layer = 'front', delay = 0): void {
    this.drawings.push({ layer, age: -delay, life, draw });
  }

  /** 光暈：暗底疊加發光，亮底鋪上濃色 */
  glow(ctx: Context, at: Point, radius: number, color: string, opacity = 1, flat = 1): void {
    ctx.save();
    if (this.palette.luminous) ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= opacity;
    ctx.drawImage(glowSprite(color), at.x - radius, at.y - radius * flat, radius * 2, radius * 2 * flat);
    ctx.restore();
  }

  /** 發光核心：兩種底色都用加亮疊色 */
  core(ctx: Context, at: Point, radius: number, color: string, opacity = 1): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= opacity;
    ctx.drawImage(glowSprite(color), at.x - radius, at.y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  /** 依序以外光、主色、亮芯描同一條路徑 */
  strokes(ctx: Context, path: Path2D, width: number, { deep, main, light, core }: Tone, opacity = 1): void {
    const { luminous } = this.palette;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const passes: [number, string, number][] = luminous
      ? [[3.4, main, 0.22], [2, main, 0.45], [1, light, 0.9], [0.4, core, 1]]
      : [[2.6, main, 0.25], [1.7, deep, 0.85], [1, main, 1], [0.45, core, 1]];
    if (luminous) ctx.globalCompositeOperation = 'lighter';
    const base = ctx.globalAlpha;
    for (const [scale, color, strength] of passes) {
      ctx.globalAlpha = base * opacity * strength;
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
    const { deep, main, light } = TONES[style];
    this.add(life, (ctx, t) => {
      const size = radius * easeOut(t);
      const fade = (1 - t) ** 1.4;
      ctx.translate(at.x, at.y);
      ctx.scale(1, flat);
      if (this.palette.luminous) ctx.globalCompositeOperation = 'lighter';
      for (const [scale, color, opacity] of [[1, this.palette.luminous ? main : deep, 0.45], [0.35, light, 1]] as const) {
        ctx.globalAlpha = fade * opacity;
        ctx.lineWidth = Math.max(0.5, width * scale * (1 - t * 0.7));
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, size, 0, TAU);
        ctx.stroke();
      }
    }, layer, delay);
  }

  /** 命中瞬間的星芒 */
  star(at: Point, style: EffectStyle, size: number): void {
    const { main, light, core } = TONES[style];
    const turn = this.rng.range(0, 0.6);
    this.add(220, (ctx, t) => {
      const fade = 1 - t * t;
      this.glow(ctx, at, size * (1 + t * 0.6), main, fade * 0.9);
      this.core(ctx, at, size * 0.7, light, fade);
      ctx.save();
      ctx.translate(at.x, at.y);
      ctx.rotate(turn);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = fade;
      ctx.fillStyle = core;
      for (let i = 0; i < 4; i++) {
        const reach = size * (i % 2 ? 0.65 : 1.25) * (0.5 + easeOut(t) * 0.7);
        const waist = size * 0.09 * (1 - t);
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(-reach, 0);
        ctx.lineTo(0, -waist);
        ctx.lineTo(reach, 0);
        ctx.lineTo(0, waist);
        ctx.fill();
      }
      ctx.restore();
    });
  }

  /** 腳下的八卦陣 */
  sigil(at: Point, style: EffectStyle, radius: number, life: number, layer: Layer = 'ground'): void {
    const { deep, main, light } = TONES[style];
    const { luminous } = this.palette;
    this.add(life, (ctx, t, age) => {
      const open = easeOut(Math.min(1, age / 220));
      const fade = Math.min(1, age / 120, (life - age) / 260);
      this.glow(ctx, at, radius * 1.35 * open, main, fade * 0.6, FLAT);
      ctx.translate(at.x, at.y);
      ctx.scale(1, FLAT);
      ctx.rotate((this.calm ? 0 : t * 1.6) + (1 - open) * 1.4);
      ctx.scale((radius * open) / 100, (radius * open) / 100);
      if (luminous) ctx.globalCompositeOperation = 'lighter';
      for (const [width, color, opacity] of [[5, luminous ? main : deep, luminous ? 0.4 : 0.55], [1.8, luminous ? light : main, 1]] as const) {
        ctx.globalAlpha = fade * opacity;
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.stroke(SIGIL);
      }
    }, layer);
  }

  /** 由地面升起的光柱 */
  pillar(at: Point, style: EffectStyle, width: number, height: number, life: number): void {
    const { main, light } = TONES[style];
    this.add(life, (ctx, _t, age) => {
      const fade = Math.min(1, age / 140, (life - age) / 280);
      const top = at.y - height * easeOut(Math.min(1, age / 260));
      if (this.palette.luminous) ctx.globalCompositeOperation = 'lighter';
      for (const [scale, color, opacity] of [[1, main, 0.32], [0.55, light, 0.42]] as const) {
        const beam = ctx.createLinearGradient(0, at.y, 0, top);
        beam.addColorStop(0, alpha(color, opacity));
        beam.addColorStop(1, alpha(color, 0));
        ctx.globalAlpha = fade;
        ctx.fillStyle = beam;
        const half = (width / 2) * scale;
        ctx.beginPath();
        ctx.ellipse(at.x, at.y, half, half * FLAT, 0, 0, Math.PI);
        ctx.lineTo(at.x - half, top);
        ctx.lineTo(at.x + half, top);
        ctx.fill();
      }
    }, 'back');
  }

  flash(style: EffectStyle, level: number): void {
    if (!this.calm) this.lit = { level, color: TONES[style].core };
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

  /** 電閃不受頓幀影響，否則會整片亮白停在畫面上 */
  fadeFlash(step: number): void {
    this.lit.level = Math.max(0, this.lit.level - step * 0.0026);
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

  renderFlash(ctx: Context): void {
    if (this.lit.level <= 0) return;
    ctx.fillStyle = alpha(this.lit.color, this.lit.level);
    ctx.fillRect(-60, -60, STAGE.width + 120, STAGE.height + 120);
  }

  private drawDecal(ctx: Context, { kind, x, y, size, age, tone, lines }: Decal): void {
    const { luminous } = this.palette;
    const fade = Math.min(1, age / 60, (DECAL_LIFE - age) / 3500);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, FLAT);
    const patch = (color: string, scale: number, opacity: number) => {
      ctx.globalAlpha = fade * opacity;
      ctx.drawImage(glowSprite(color), -size * scale, -size * scale, size * scale * 2, size * scale * 2);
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
      patch(tone.light, 1.2, luminous ? 0.35 : 0.8);
      trace(luminous ? tone.light : tone.main, 3, 0.8);
    } else if (kind === 'ripple') {
      patch(tone.main, 1.1, 0.35);
      for (const ring of [0.45, 0.8, 1.15]) {
        const spread = size * ring * (0.7 + Math.min(1, age / 1500) * 0.5);
        ctx.globalAlpha = fade * 0.6 * ember;
        ctx.lineWidth = 3;
        ctx.strokeStyle = tone.light;
        ctx.beginPath();
        ctx.arc(0, 0, spread, 0, TAU);
        ctx.stroke();
      }
    } else if (kind === 'stain') {
      patch(tone.deep, 1.2, 0.85);
      ctx.globalAlpha = fade * 0.55;
      ctx.fillStyle = tone.deep;
      ctx.scale(size * 0.6, size * 0.6);
      ctx.fill(BLOTS[Math.floor(size) % BLOTS.length]!);
    } else {
      patch('#120c08', kind === 'scorch' ? 1.25 : 0.8, kind === 'scorch' ? 0.85 : 0.5);
      trace('#120c08', kind === 'crack' ? 5 : 3, 0.8);
      ctx.globalCompositeOperation = 'lighter';
      trace(tone.main, 2.5, ember);
      patch(tone.main, 0.9, ember * 0.6);
    }
    ctx.restore();
  }

  private drawParticle(ctx: Context, p: Particle): void {
    const { luminous } = this.palette;
    const { deep, main, light, core } = p.tone;
    const t = p.age / p.life;
    const fade = 1 - t;
    ctx.save();
    ctx.globalAlpha = Math.min(1, fade * 1.6);
    switch (p.kind) {
      case 'streak': {
        const speed = Math.hypot(p.vx, p.vy);
        const reach = Math.min(70, 6 + speed * 110) / (speed || 1);
        ctx.lineCap = 'round';
        if (luminous) ctx.globalCompositeOperation = 'lighter';
        for (const [width, color] of [[1, luminous ? main : deep], [0.45, luminous ? core : light]] as const) {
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
        this.glow(ctx, p, p.size * 3, main, 0.9);
        this.core(ctx, p, p.size * 1.3, light);
        break;
      case 'flame': {
        const size = p.size * (1 - t * 0.5);
        const color = t < 0.3 ? light : t < 0.65 ? main : deep;
        ctx.globalAlpha = fade * 0.95;
        if (luminous || t < 0.3) ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(glowSprite(color), p.x - size * 1.6, p.y - size * 3, size * 3.2, size * 5);
        break;
      }
      case 'smoke': {
        const size = p.size * (1.6 + t * 3);
        ctx.globalAlpha = Math.min(1, t * 6) * fade * 0.5;
        ctx.drawImage(glowSprite(luminous ? main : deep), p.x - size, p.y - size, size * 2, size * 2);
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
    const { luminous } = this.palette;
    const { deep, main, light, core } = tone;
    ctx.rotate(kind === 'drop' ? Math.atan2(vy, vx) : angle);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    switch (kind) {
      case 'blot':
        ctx.scale(size * (1 + t * 0.6), size * (1 + t * 0.6));
        ctx.fillStyle = luminous ? main : deep;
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
        if (luminous) ctx.globalCompositeOperation = 'lighter';
        ctx.moveTo(size * 3, 0);
        ctx.lineTo(0, size * 0.55);
        ctx.lineTo(-size * 1.6, 0);
        ctx.lineTo(0, -size * 0.55);
        ctx.closePath();
        ctx.fillStyle = light;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = luminous ? main : deep;
        ctx.stroke();
        break;
      case 'rune':
        // 卦爻形的符文
        ctx.rotate(-angle + Math.sin(age / 300 + variant) * 0.3);
        if (luminous) ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = luminous ? light : deep;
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
        ctx.strokeStyle = luminous ? main : deep;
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
        ctx.strokeStyle = luminous ? light : deep;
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
        ctx.fillStyle = luminous ? light : main;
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
        ctx.strokeStyle = luminous ? light : main;
        ctx.stroke();
        break;
    }
  }
}
