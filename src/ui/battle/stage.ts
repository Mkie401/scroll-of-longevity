import type { BattleLine, Roster, Side } from '../../core/battle';
import type { Look } from '../../core/data';
import { Rng } from '../../core/rng';
import { h } from '../dom';
import { POSES, blend, drawFigure, type Figure, type Pose, type PoseName } from './rig';

export const STAGE = { width: 1080, height: 466, ground: 410 };
const HOME: Record<Side, number> = { player: 330, enemy: 750 };
const FONT = '"LXGW WenKai TC", "DFKai-SB", BiauKai, KaiTi, serif';

interface Point { x: number; y: number }

export type EffectStyle = 'fire' | 'water' | 'ice' | 'poison' | 'bolt' | 'spike' | 'vine' | 'slash' | 'spark' | 'heal'
  | 'mind' | 'soul' | 'blood' | 'charm' | 'corpse';

export const EFFECT_COLORS: Record<EffectStyle, [string, string]> = {
  fire: ['#e2562a', '#f8c24e'], water: ['#2b7ba6', '#bfe4ef'], ice: ['#4583a3', '#f2fbff'],
  poison: ['#5c8a3a', '#b7df6a'], bolt: ['#7a5fc4', '#fdf6c8'], spike: ['#7b5a34', '#c9a368'],
  vine: ['#2f6b45', '#8cbf6a'], slash: ['#b98a2b', '#fff6d6'], spark: ['#a5321f', '#fbe3b0'],
  heal: ['#3f8f5f', '#d5f0c0'], mind: ['#5f5aa8', '#e9e4fb'], soul: ['#3f7f7a', '#cdeee4'],
  blood: ['#8f1d20', '#e8786a'], charm: ['#b8527a', '#fbd3df'], corpse: ['#5d6142', '#b9c48a'],
};

interface Particle { x: number; y: number; vx: number; vy: number; gravity: number; age: number; life: number; size: number; color: string }
interface Drawing { age: number; life: number; draw: (ctx: CanvasRenderingContext2D, progress: number, age: number) => void }
interface Tween { age: number; duration: number; step: (progress: number) => void; done: () => void }

export interface Actor extends Figure {
  side: Side;
  home: number;
  /** 待機時的呼吸起伏；出招與倒地時關閉 */
  breathing: boolean;
  chest: Point;
  hand: Point;
}

/** 數字跳出的位置：身後的肩膀旁，避開上方血條、狀態框與正面的特效 */
const beside = (actor: Actor, row = 0): Point => ({ x: actor.x - actor.facing * 92, y: 240 + row * 44 });
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeIn = (t: number) => t * t;

/**
 * 戰鬥舞台。所有動作都掛在同一個時鐘上，倍速、慢動作與停止因此只需調整時鐘。
 */
export class Stage {
  readonly canvas = h('canvas', { width: STAGE.width * 2, height: STAGE.height * 2, 'aria-hidden': 'true' });
  readonly actors: Record<Side, Actor>;
  speed = 1;
  private readonly ctx: CanvasRenderingContext2D;
  /** 只影響畫面，與遊戲結果無關 */
  private readonly rng = new Rng(7);
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private time = 0;
  private last = 0;
  private frame = 0;
  private slow = 1;
  private shaking = 0;
  /** 雙方場上的召喚物 */
  private minions: Roster = { player: [], enemy: [] };
  /** 雙方劍陣的劍數 */
  private blades: Record<Side, number> = { player: 0, enemy: 0 };
  private particles: Particle[] = [];
  private drawings: Drawing[] = [];
  private tweens: Tween[] = [];

  constructor(looks: Record<Side, Look>) {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('瀏覽器不支援 Canvas');
    this.ctx = ctx;
    const actor = (side: Side): Actor => ({
      side, look: looks[side], home: HOME[side], x: HOME[side], lift: 0, facing: side === 'player' ? 1 : -1,
      pose: POSES.idle as Pose, flash: 0, opacity: 1, breathing: true, weapon: looks[side].weapon,
      chest: { x: HOME[side], y: 270 }, hand: { x: HOME[side], y: 270 },
    });
    this.actors = { player: actor('player'), enemy: actor('enemy') };
  }

  /** 更新場上的召喚物與劍陣 */
  muster({ minions, blades }: Pick<BattleLine, 'minions' | 'blades'>): void {
    this.minions = minions;
    this.blades = blades;
  }

  /** 主人倒下，劍陣隨之散去 */
  disperse(side: Side): void {
    this.blades = { ...this.blades, [side]: 0 };
  }

  /** 劍陣在主人身後排成半圓 */
  bladeAt(side: Side, index: number, count: number): Point {
    const { x, facing, chest } = this.actors[side];
    const angle = -Math.PI / 2 + (count > 1 ? index / (count - 1) - 0.5 : 0) * Math.PI * 0.95;
    return { x: x - facing * 14 + Math.cos(angle) * 96, y: chest.y + 6 + Math.sin(angle) * 92 };
  }

  /** 召喚物站在主人身後，前後交錯 */
  minionAt(side: Side, index: number): Point {
    const { home, facing } = this.actors[side];
    return { x: home - facing * (118 + index * 46), y: STAGE.ground - 54 - (index % 2) * 10 };
  }

  start(): void {
    this.last = performance.now();
    const loop = (now: number) => {
      // 分頁切到背景再回來時，不要一次跳過大段動作
      this.advance(Math.min(50, now - this.last));
      this.last = now;
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
  }

  /** 中止進行中的動作與特效，等待中的動作不會再繼續 */
  clear(): void {
    this.tweens = [];
    this.particles = [];
    this.drawings = [];
    this.slow = 1;
    this.shaking = 0;
  }

  tween(duration: number, step: (progress: number) => void): Promise<void> {
    return new Promise((done) => this.tweens.push({ age: 0, duration, step, done }));
  }

  wait(duration: number): Promise<void> {
    return this.tween(duration, () => {});
  }

  pose(actor: Actor, name: PoseName, duration = 90): Promise<void> {
    const from = actor.pose;
    const to: Pose = POSES[name] as Pose;
    actor.breathing = name === 'idle';
    return this.tween(duration, (t) => {
      actor.pose = blend(from, to, easeOut(t));
    });
  }

  move(actor: Actor, x: number, duration: number, accelerate = false): Promise<void> {
    const from = actor.x;
    return this.tween(duration, (t) => {
      actor.x = from + (x - from) * (accelerate ? easeIn(t) : easeOut(t));
    });
  }

  flash(actor: Actor): void {
    void this.tween(260, (t) => {
      actor.flash = 1 - t;
    });
  }

  shake(power: number): void {
    if (!this.calm) this.shaking = Math.max(this.shaking, power);
  }

  /** 決定性一擊的慢動作 */
  async slowMotion(duration: number): Promise<void> {
    this.slow = 0.3;
    await this.wait(duration * 0.3);
    this.slow = 1;
  }

  burst(at: Point, style: EffectStyle, count: number, power = 1): void {
    const colors = EFFECT_COLORS[style];
    for (let i = 0; i < count; i++) {
      const angle = this.rng.range(0, Math.PI * 2);
      const speed = this.rng.range(0.08, 0.42) * power;
      this.particles.push({
        x: at.x, y: at.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.08,
        gravity: 0.0007, age: 0, life: this.rng.range(260, 620), size: this.rng.range(2, 7), color: this.rng.pick(colors),
      });
    }
  }

  /** 由腳邊升起的光點：蓄力、增益、回復與異常狀態 */
  rise(actor: Actor, style: EffectStyle, count: number): void {
    const colors = EFFECT_COLORS[style];
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: actor.x + this.rng.range(-48, 48), y: STAGE.ground - this.rng.range(0, 110), vx: 0, vy: -this.rng.range(0.06, 0.2),
        gravity: 0, age: -this.rng.range(0, 220), life: this.rng.range(380, 760), size: this.rng.range(2, 6), color: this.rng.pick(colors),
      });
    }
  }

  private readonly lastNumber = new Map<Actor, { time: number; row: number }>();

  private add(life: number, draw: Drawing['draw']): void {
    this.drawings.push({ age: 0, life, draw });
  }

  impact(at: Point, style: EffectStyle, critical: boolean): void {
    const [dark, light] = EFFECT_COLORS[style];
    const size = critical ? 92 : 58;
    const turn = this.rng.range(0, 1);
    this.add(200, (ctx, t) => {
      ctx.globalAlpha = 1 - t;
      ctx.beginPath();
      for (let i = 0; i < 18; i++) {
        const radius = (i % 2 ? 0.34 : 1) * size * (0.5 + easeOut(t) * 0.6);
        const angle = turn + (i / 18) * Math.PI * 2;
        ctx.lineTo(at.x + Math.cos(angle) * radius, at.y + Math.sin(angle) * radius);
      }
      ctx.closePath();
      ctx.fillStyle = light;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = dark;
      ctx.stroke();
    });
    this.burst(at, style, critical ? 26 : 14, critical ? 1.5 : 1);
  }

  /** 同時跳出好幾個數字時往下錯開，不互相蓋住 */
  private nextRow(actor: Actor): Point {
    const recent = this.time - (this.lastNumber.get(actor)?.time ?? -Infinity) < 320;
    const row = recent ? (this.lastNumber.get(actor)!.row + 1) % 3 : 0;
    this.lastNumber.set(actor, { time: this.time, row });
    return beside(actor, row);
  }

  damage(actor: Actor, amount: number, critical: boolean): void {
    if (amount === 0) {
      this.text(this.nextRow(actor), '擋下', 36, '#f3e6c8', '#3d3524', 850);
      return;
    }
    this.text(this.nextRow(actor), `-${amount}`, critical ? 60 : 42, critical ? '#f5b63a' : '#f3e6c8', '#7e1f12', 850);
  }

  healing(actor: Actor, amount: number): void {
    this.text(this.nextRow(actor), `+${amount}`, 38, '#d5f0c0', '#24573a', 850);
  }

  private text(at: Point, value: string, size: number, fill: string, outline: string, life: number): void {
    this.add(life, (ctx, t) => {
      const pop = t < 0.12 ? 1.5 - (t / 0.12) * 0.5 : 1;
      ctx.globalAlpha = t < 0.65 ? 1 : 1 - (t - 0.65) / 0.35;
      ctx.translate(at.x, at.y - easeOut(t) * 34);
      ctx.scale(pop, pop);
      ctx.font = `bold ${size}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 9;
      ctx.strokeStyle = outline;
      ctx.strokeText(value, 0, 0);
      ctx.fillStyle = fill;
      ctx.fillText(value, 0, 0);
    });
  }

  /** 畫面中央的大字：回合、招式與勝負 */
  banner(value: string, life: number, size = 84, color = '#241f18'): void {
    this.add(life, (ctx, _progress, age) => {
      ctx.globalAlpha = Math.min(1, age / 110, (life - age) / 180);
      ctx.translate(STAGE.width / 2, 236);
      const scale = 1 + (1 - Math.min(1, age / 150)) * 0.7;
      ctx.scale(scale, scale);
      ctx.font = `${size}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 12;
      ctx.strokeStyle = 'rgb(243 230 200 / 0.9)';
      ctx.strokeText(value, 0, 0);
      ctx.fillStyle = color;
      ctx.fillText(value, 0, 0);
    });
  }

  /** 出招者頭上的招式名 */
  callout(actor: Actor, value: string, style: EffectStyle): void {
    const [dark] = EFFECT_COLORS[style];
    const x = actor.home + (actor.side === 'player' ? -150 : 150);
    this.add(900, (ctx, t) => {
      ctx.globalAlpha = Math.min(1, t * 8, (1 - t) * 5);
      ctx.translate(x + (actor.side === 'player' ? -1 : 1) * (1 - easeOut(Math.min(1, t * 5))) * 60, 246);
      ctx.font = `34px ${FONT}`;
      const width = ctx.measureText(value).width + 40;
      ctx.fillStyle = dark;
      ctx.fillRect(-width / 2, -34, width, 48);
      ctx.fillStyle = '#fbf1d8';
      ctx.textAlign = 'center';
      ctx.fillText(value, 0, 2);
    });
  }

  async projectile(from: Point, to: Point, style: EffectStyle, duration = 260): Promise<void> {
    const [dark, light] = EFFECT_COLORS[style];
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    this.add(duration, (ctx, t) => {
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      this.particles.push({ x, y, vx: 0, vy: this.rng.range(-0.05, 0.05), gravity: 0, age: 0, life: 240, size: this.rng.range(3, 8), color: dark });
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      if (style === 'fire' || style === 'poison') ctx.arc(0, 0, 19, 0, Math.PI * 2);
      else {
        ctx.moveTo(30, 0);
        ctx.lineTo(-14, -10);
        ctx.lineTo(-26, 0);
        ctx.lineTo(-14, 10);
        ctx.closePath();
      }
      ctx.fillStyle = light;
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = dark;
      ctx.stroke();
    });
    await this.wait(duration);
  }

  lightning(target: Actor): void {
    const [dark, light] = EFFECT_COLORS.bolt;
    const points = Array.from({ length: 9 }, (_, i) => ({
      x: target.x + (i === 8 ? 0 : this.rng.range(-26, 26)), y: (i / 8) * (STAGE.ground - 60),
    }));
    this.add(240, (ctx, t) => {
      ctx.globalAlpha = 1 - t * t;
      ctx.beginPath();
      points.forEach((p) => ctx.lineTo(p.x, p.y));
      for (const [width, color] of [[20, dark], [8, light]] as const) {
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.stroke();
      }
    });
  }

  /** 自地面竄出的石筍或藤蔓 */
  eruption(target: Actor, style: 'spike' | 'vine'): void {
    const [dark, light] = EFFECT_COLORS[style];
    const shapes = Array.from({ length: 6 }, (_, i) => ({ x: target.x - 62 + i * 25, height: this.rng.range(60, 140), lean: this.rng.range(-22, 22) }));
    this.add(520, (ctx, t) => {
      const grow = Math.min(1, t * 6) * (t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1);
      ctx.lineWidth = 3;
      for (const { x, height, lean } of shapes) {
        const top = STAGE.ground + 8 - height * grow;
        ctx.beginPath();
        if (style === 'spike') {
          ctx.moveTo(x - 15, STAGE.ground + 8);
          ctx.lineTo(x + lean, top);
          ctx.lineTo(x + 15, STAGE.ground + 8);
          ctx.closePath();
          ctx.fillStyle = light;
          ctx.fill();
          ctx.strokeStyle = dark;
          ctx.stroke();
        } else {
          ctx.moveTo(x, STAGE.ground + 8);
          ctx.bezierCurveTo(x + lean * 3, STAGE.ground - height * grow * 0.4, x - lean * 3, STAGE.ground - height * grow * 0.6, x + lean, top);
          for (const [width, color] of [[11, dark], [5, light]] as const) {
            ctx.lineWidth = width;
            ctx.strokeStyle = color;
            ctx.stroke();
          }
        }
      }
    });
  }

  slash(at: Point, facing: 1 | -1, index: number): void {
    const [dark, light] = EFFECT_COLORS.slash;
    const tilt = [-0.5, 0.6, 0.05, -0.9, 1][index % 5] ?? 0;
    this.add(230, (ctx, t) => {
      ctx.globalAlpha = 1 - t;
      ctx.translate(at.x, at.y);
      ctx.scale(facing, 1);
      ctx.rotate(tilt);
      const reach = 60 + easeOut(t) * 80;
      ctx.beginPath();
      ctx.moveTo(-reach, -14);
      ctx.quadraticCurveTo(0, 30, reach, -14);
      ctx.quadraticCurveTo(0, 6, -reach, -14);
      ctx.fillStyle = light;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = dark;
      ctx.stroke();
    });
  }

  private advance(elapsed: number): void {
    const step = elapsed * this.speed * this.slow;
    this.time += step;
    this.shaking = Math.max(0, this.shaking - step * 0.045);

    const running = this.tweens;
    this.tweens = [];
    const finished: Tween[] = [];
    for (const tween of running) {
      tween.age += step;
      tween.step(Math.min(1, tween.duration ? tween.age / tween.duration : 1));
      if (tween.age >= tween.duration) finished.push(tween);
      else this.tweens.push(tween);
    }
    finished.forEach((tween) => tween.done());

    this.particles = this.particles.filter((p) => {
      p.age += step;
      if (p.age < 0) return true;
      p.vy += p.gravity * step;
      p.x += p.vx * step;
      p.y += p.vy * step;
      return p.age < p.life;
    });
    this.drawings = this.drawings.filter((d) => (d.age += step) < d.life);
    this.render();
  }

  private render(): void {
    const { ctx } = this;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, STAGE.width, STAGE.height);
    if (this.shaking > 0) {
      ctx.translate(this.rng.range(-1, 1) * this.shaking, this.rng.range(-1, 1) * this.shaking * 0.6);
    }
    this.renderGround();
    this.renderMinions();
    this.renderBlades();
    // 出招的一方畫在前面
    const { player, enemy } = this.actors;
    const order = player.breathing ? [player, enemy] : [enemy, player];
    for (const actor of order) {
      const breath = actor.breathing ? Math.sin(this.time / 260 + actor.home) : 0;
      const pose: Pose = breath
        ? { ...actor.pose, lean: actor.pose.lean + breath * 1.6, armF: [actor.pose.armF[0] + breath * 4, actor.pose.armF[1]], legF: [actor.pose.legF[0] + breath * 1.5, actor.pose.legF[1] - breath * 3], legB: [actor.pose.legB[0], actor.pose.legB[1] - breath * 3] }
        : actor.pose;
      const { hand, chest } = drawFigure(ctx, { ...actor, pose }, STAGE.ground, this.time);
      actor.hand = hand;
      actor.chest = chest;
    }
    for (const p of this.particles) {
      if (p.age < 0) continue;
      ctx.globalAlpha = 1 - p.age / p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const d of this.drawings) {
      ctx.save();
      ctx.lineCap = 'round';
      d.draw(ctx, d.age / d.life, d.age);
      ctx.restore();
    }
  }

  private renderBlades(): void {
    const { ctx } = this;
    for (const side of ['player', 'enemy'] as const) {
      const count = this.blades[side];
      for (let i = 0; i < count; i++) {
        const { x, y } = this.bladeAt(side, i, count);
        ctx.save();
        ctx.translate(x, y + Math.sin(this.time / 300 + i) * 4);
        ctx.rotate((count > 1 ? i / (count - 1) - 0.5 : 0) * Math.PI * 0.95);
        ctx.beginPath();
        for (const [px, py] of [[-4, 14], [-4, -20], [0, -30], [4, -20], [4, 14]] as const) ctx.lineTo(px, py);
        ctx.closePath();
        ctx.fillStyle = '#dfe6e6';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#241f18';
        ctx.stroke();
        ctx.fillStyle = '#b08a45';
        ctx.fillRect(-9, 13, 18, 4);
        ctx.fillRect(-2, 17, 4, 9);
        ctx.restore();
      }
    }
  }

  private renderMinions(): void {
    const { ctx } = this;
    for (const side of ['player', 'enemy'] as const) {
      this.minions[side].forEach(({ id, ratio }, index) => {
        const { x, y } = this.minionAt(side, index);
        const { facing } = this.actors[side];
        const sway = Math.sin(this.time / 240 + index * 1.7);
        if (id === 'corpse') {
          const look = { robe: '#5d6142', trim: '#b9c48a', skin: '#93a08a', feature: 'masked', scale: 0.5, bulk: 1.05 } as const;
          const pose: Pose = { ...(POSES.charge as Pose), lean: 6 + sway * 3 };
          drawFigure(ctx, { look, x, lift: 0, facing, pose, flash: 0, opacity: 1, weapon: undefined }, STAGE.ground - (index % 2) * 10, this.time);
        } else {
          this.renderSpirit(x, y - 18 + sway * 7, id === 'wraith' ? 'soul' : 'fire', facing);
        }
        if (id === 'wraith') return;
        ctx.fillStyle = '#241f18';
        ctx.fillRect(x - 17, STAGE.ground + 14, 34, 6);
        ctx.fillStyle = '#b3402c';
        ctx.fillRect(x - 16, STAGE.ground + 15, 32 * ratio, 4);
      });
    }
  }

  /** 丹靈是一團有眼睛的火，怨魂則拖著長尾 */
  private renderSpirit(x: number, y: number, style: EffectStyle, facing: 1 | -1): void {
    const { ctx } = this;
    const [dark, light] = EFFECT_COLORS[style];
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing, 1);
    ctx.globalAlpha = style === 'soul' ? 0.8 : 1;
    ctx.beginPath();
    if (style === 'soul') {
      ctx.moveTo(20, 0);
      ctx.bezierCurveTo(20, -34, -22, -34, -22, 0);
      ctx.bezierCurveTo(-24, 24, -34, 34, -46, 40);
      ctx.bezierCurveTo(-18, 44, 14, 34, 20, 0);
    } else {
      ctx.moveTo(-4, -40);
      ctx.bezierCurveTo(10, -24, 26, -10, 22, 8);
      ctx.bezierCurveTo(18, 28, -18, 28, -22, 8);
      ctx.bezierCurveTo(-24, -8, -10, -18, -4, -40);
    }
    ctx.fillStyle = light;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = dark;
    ctx.stroke();
    ctx.fillStyle = '#241f18';
    for (const eye of [2, 12]) {
      ctx.beginPath();
      ctx.arc(eye, 0, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderGround(): void {
    const { ctx } = this;
    const top = STAGE.ground - 14;
    ctx.fillStyle = '#b9a274';
    ctx.fillRect(-40, top, STAGE.width + 80, STAGE.height);
    ctx.fillStyle = '#241f18';
    ctx.fillRect(-40, top, STAGE.width + 80, 3);
    ctx.strokeStyle = 'rgb(36 31 24 / 0.25)';
    ctx.lineWidth = 2;
    // 石板縫向畫面中心收斂，帶出地面的縱深
    for (let i = -9; i <= 9; i++) {
      ctx.beginPath();
      ctx.moveTo(STAGE.width / 2 + i * 72, top);
      ctx.lineTo(STAGE.width / 2 + i * 104, STAGE.height + 10);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-40, top + 32);
    ctx.lineTo(STAGE.width + 40, top + 32);
    ctx.stroke();
  }
}
