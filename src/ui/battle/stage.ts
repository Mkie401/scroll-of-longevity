import type { BattleLine, Roster, Side } from '../../core/battle';
import type { Look } from '../../core/data';
import { Rng } from '../../core/rng';
import { h } from '../dom';
import { Camera, type Point } from './camera';
import { banner, bannerSparks, callout, damageNumber, type BannerKind, type Lettering } from './lettering';
import { TONES, minionStyle, scenePalette, type EffectStyle } from './palette';
import { POSES, blend, drawFigure, type Figure, type Pose, type PoseName } from './rig';
import { STAGE, Scene } from './scene';
import * as schools from './schools';
import { alpha, glowSprite, surface } from './sprites';
import { FLAT, Vfx, easeOut } from './vfx';

const HOME: Record<Side, number> = { player: 330, enemy: 750 };
const SIDES = ['player', 'enemy'] as const;
/** 人物先畫在自己的圖層，才能整體加上邊光、閃白與殘影 */
const FRAME = { width: 560, height: 470, x: 280, y: 430 };
const GHOST_LIFE = 260;
/** 畫布解析度倍率；畫面跟不上時逐級降低 */
const QUALITY = [2, 1.5, 1];

interface Tween { age: number; duration: number; step: (progress: number) => void; done: () => void }
interface Letter { age: number; life: number; world: boolean; draw: Lettering }
interface Ghost { image: CanvasRenderingContext2D; x: number; age: number }

export interface Actor extends Figure {
  side: Side;
  home: number;
  /** 待機時的呼吸起伏；出招與倒地時關閉 */
  breathing: boolean;
  /** 突進或連斬時在身後留下殘影 */
  dashing: boolean;
  /** 揮動兵刃時留下光弧 */
  swinging: boolean;
  chest: Point;
  hand: Point;
  tip: Point;
}

export interface StageOptions {
  deadly: boolean;
  /** 大境界序：愈高，腳下氣旋愈盛 */
  realms: Record<Side, number>;
  /** 氣旋的顏色 */
  auras: Record<Side, EffectStyle>;
}

/** 數字跳出的位置：身後的肩膀旁，避開上方血條、狀態與正面的特效 */
const beside = (actor: Actor, row: number): Point => ({ x: actor.x - actor.facing * 74, y: 262 + row * 40 });
const easeIn = (t: number) => t * t;

/**
 * 戰鬥舞台。所有動作都掛在同一個時鐘上，倍速、慢動作、頓幀與停止因此只需調整時鐘。
 */
export class Stage {
  readonly canvas = h('canvas', { width: STAGE.width * QUALITY[0]!, height: STAGE.height * QUALITY[0]!, 'aria-hidden': 'true' });
  readonly actors: Record<Side, Actor>;
  readonly fx: Vfx;
  speed = 1;
  private readonly ctx: CanvasRenderingContext2D;
  /** 只影響畫面，與遊戲結果無關 */
  private readonly rng = new Rng(7);
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly camera: Camera;
  private scene: Scene;
  private body = surface(FRAME.width * QUALITY[0]!, FRAME.height * QUALITY[0]!);
  private readonly mask = surface(FRAME.width / 2, FRAME.height / 2);
  private readonly themeWatcher = new MutationObserver(() => this.dress());
  private quality = 0;
  /** 近期每格的平均間隔 */
  private pace = 16;
  private time = 0;
  private last = 0;
  private frame = 0;
  private slow = 1;
  private frozen = 0;
  private qi: Record<Side, number> = { player: 1, enemy: 1 };
  /** 雙方場上的召喚物 */
  private minions: Roster = { player: [], enemy: [] };
  /** 雙方劍陣的劍數 */
  private blades: Record<Side, number> = { player: 0, enemy: 0 };
  private letters: Letter[] = [];
  private tweens: Tween[] = [];
  private ghosts: Record<Side, Ghost[]> = { player: [], enemy: [] };
  private sinceGhost: Record<Side, number> = { player: 0, enemy: 0 };
  /** 兵刃尖端最近經過的位置，用來畫揮動的光弧 */
  private trails: Record<Side, { tip: Point; hand: Point }[]> = { player: [], enemy: [] };
  private readonly lastNumber = new Map<Actor, { time: number; row: number }>();

  constructor(looks: Record<Side, Look>, private readonly options: StageOptions) {
    const ctx = this.canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('瀏覽器不支援 Canvas');
    this.ctx = ctx;
    const actor = (side: Side): Actor => {
      const at = () => ({ x: HOME[side], y: 270 });
      return {
        side, look: looks[side], home: HOME[side], x: HOME[side], lift: 0, facing: side === 'player' ? 1 : -1,
        pose: POSES.idle as Pose, flash: 0, opacity: 1, breathing: true, dashing: false, swinging: false, weapon: looks[side].weapon, shadow: false,
        chest: at(), hand: at(), tip: at(),
      };
    };
    this.actors = { player: actor('player'), enemy: actor('enemy') };
    this.camera = new Camera({ x: STAGE.width / 2, y: 300 }, this.rng, this.calm);
    const palette = scenePalette(options.deadly);
    this.scene = new Scene(palette, this.calm);
    this.fx = new Vfx(palette, this.rng, this.calm);
  }

  /** 依目前的深淺色系重新佈景 */
  private dress(): void {
    const palette = scenePalette(this.options.deadly);
    if (palette === this.scene.palette) return;
    this.scene = new Scene(palette, this.calm);
    this.fx.palette = palette;
  }

  /** 更新場上的召喚物與劍陣 */
  muster({ minions, blades }: Pick<BattleLine, 'minions' | 'blades'>): void {
    this.minions = minions;
    this.blades = blades;
  }

  setQi(side: Side, ratio: number): void {
    this.qi[side] = Math.max(0, Math.min(1, ratio));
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
    this.themeWatcher.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    this.last = performance.now();
    const loop = (now: number) => {
      const elapsed = now - this.last;
      this.last = now;
      this.adapt(elapsed);
      // 分頁切到背景再回來時，不要一次跳過大段動作
      this.advance(Math.max(0, Math.min(50, elapsed)));
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.themeWatcher.disconnect();
  }

  /** 裝置跟不上時降低畫布解析度，動作的節奏不受影響 */
  private adapt(elapsed: number): void {
    if (elapsed > 250) return;
    this.pace += (elapsed - this.pace) * 0.04;
    if (this.pace < 27 || this.quality === QUALITY.length - 1) return;
    this.quality += 1;
    this.pace = 16;
    this.canvas.width = STAGE.width * QUALITY[this.quality]!;
    this.canvas.height = STAGE.height * QUALITY[this.quality]!;
    this.body = surface(FRAME.width * QUALITY[this.quality]!, FRAME.height * QUALITY[this.quality]!);
  }

  /** 中止進行中的動作與特效，等待中的動作不會再繼續 */
  clear(): void {
    this.tweens = [];
    this.letters = [];
    this.slow = 1;
    this.frozen = 0;
    this.fx.clear();
    this.camera.reset();
    for (const side of SIDES) {
      const actor = this.actors[side];
      actor.dashing = false;
      // 徒手施展劍招時會暫時凝出一把劍
      actor.weapon = actor.look.weapon;
      this.ghosts[side] = [];
      this.trails[side] = [];
    }
  }

  // ---- 動作 ----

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
    actor.swinging = name === 'slashUp' || name === 'slashDown';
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

  // ---- 鏡頭 ----

  shake(power: number, direction?: Point): void {
    this.camera.shake(power, direction);
  }

  /** 命中頓幀，並把鏡頭拉近到命中處 */
  hitstop(at: Point, duration: number, zoom: number): void {
    if (this.calm) return;
    this.frozen = Math.max(this.frozen, duration);
    this.camera.punch({ x: at.x, y: at.y + 20 }, zoom, duration + 150);
  }

  /** 壓暗背景，突顯人物與特效 */
  dim(level: number, duration: number): void {
    this.camera.dim(level, duration);
  }

  /** 決定性一擊的慢動作 */
  async slowMotion(duration: number): Promise<void> {
    this.slow = 0.3;
    await this.wait(duration * 0.3);
    this.slow = 1;
  }

  // ---- 特效 ----

  impact(target: Actor, style: EffectStyle, critical: boolean): void {
    schools.impact(this.fx, target.chest, style, target.facing === 1 ? -1 : 1, critical);
  }

  aura(actor: Actor, style: EffectStyle, count: number): void {
    schools.aura(this.fx, actor, style, count);
  }

  async projectile(from: Point, to: Point, style: EffectStyle, duration = 260): Promise<void> {
    schools.launch(this.fx, from, to, style, duration);
    await this.wait(duration);
  }

  // ---- 文字 ----

  private letter(life: number, world: boolean, draw: Lettering): void {
    this.letters.push({ age: 0, life, world, draw });
  }

  /** 同時跳出好幾個數字時往下錯開，不互相蓋住 */
  private nextRow(actor: Actor): Point {
    const recent = this.time - (this.lastNumber.get(actor)?.time ?? -Infinity) < 320;
    const row = recent ? (this.lastNumber.get(actor)!.row + 1) % 3 : 0;
    this.lastNumber.set(actor, { time: this.time, row });
    return beside(actor, row);
  }

  damage(actor: Actor, amount: number, critical: boolean): void {
    const kind = amount === 0 ? 'blocked' : critical ? 'critical' : 'hit';
    const drift = this.rng.range(0.02, 0.055);
    this.letter(critical ? 1100 : 900, true, damageNumber(amount === 0 ? '擋下' : `-${amount}`, kind, this.nextRow(actor), actor.facing === 1 ? -1 : 1, drift));
  }

  /** 畫面中央的大字：開場與勝負 */
  banner(value: string, kind: BannerKind, life: number): void {
    this.letter(life, false, banner(value, kind, life, this.calm));
    const { fx, rng } = this;
    for (let i = 0; i < 30; i++) {
      const at = { x: STAGE.width / 2 + rng.range(-260, 260), y: 246 + rng.range(-40, 40) };
      fx.emit(i % 3 ? 'orb' : 'blot', bannerSparks[kind], at, {
        vx: (at.x - STAGE.width / 2) * 0.0005, vy: rng.range(-0.12, 0.05), gravity: 0.0002, drag: 0.001, size: rng.range(2, 5), life: rng.range(600, 1300), age: -rng.range(60, 300),
      });
    }
  }

  /** 出招者身旁的招式名 */
  callout(actor: Actor, value: string, style: EffectStyle): void {
    this.letter(980, false, callout(value, style, actor.home, actor.side === 'player'));
  }

  // ---- 時鐘 ----

  private advance(elapsed: number): void {
    const real = elapsed * this.speed;
    this.camera.advance(real);
    this.fx.fadeFlash(real);
    const held = Math.min(real, this.frozen);
    this.frozen -= held;
    this.update((real - held) * this.slow);
    this.render();
  }

  private update(step: number): void {
    if (step <= 0) return;
    this.time += step;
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
    this.fx.advance(step);
    this.letters = this.letters.filter((letter) => (letter.age += step) < letter.life);
    for (const side of SIDES) {
      this.ghosts[side] = this.ghosts[side].filter((ghost) => (ghost.age += step) < GHOST_LIFE);
      this.sinceGhost[side] += step;
    }
  }

  // ---- 繪製 ----

  private render(): void {
    const { ctx, camera, fx } = this;
    const scale = QUALITY[this.quality]!;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.globalAlpha = 1;
    this.scene.render(ctx, camera, this.time, scale);
    if (camera.dimming > 0.01) {
      ctx.fillStyle = `rgb(4 6 12 / ${camera.dimming})`;
      ctx.fillRect(0, 0, STAGE.width, STAGE.height);
    }
    ctx.save();
    camera.apply(ctx);
    for (const side of SIDES) this.renderFooting(this.actors[side]);
    fx.render(ctx, 'ground');
    this.renderMinions();
    this.renderBlades();
    fx.render(ctx, 'back');
    // 出招的一方畫在前面
    const { player, enemy } = this.actors;
    for (const actor of player.breathing ? [player, enemy] : [enemy, player]) this.renderActor(actor);
    fx.render(ctx, 'front');
    fx.renderFlash(ctx);
    ctx.restore();
    for (const { draw, age, life, world } of this.letters) {
      ctx.save();
      if (world) camera.apply(ctx);
      draw(ctx, age / life, age);
      ctx.restore();
    }
  }

  /** 腳下的影子與氣旋；境界愈高、靈力愈足，氣旋愈盛 */
  private renderFooting(actor: Actor): void {
    const { ctx, fx } = this;
    const { side, x, lift, look, opacity } = actor;
    const width = 76 * look.scale * (1 - lift / 320);
    const y = STAGE.ground + 5;
    ctx.save();
    ctx.globalAlpha = opacity * 0.75 * (1 - lift / 160);
    ctx.drawImage(glowSprite('#0a0806'), x - width, y - 16, width * 2, 32);
    ctx.restore();
    if (!actor.breathing && lift > 0) return;
    const realm = this.options.realms[side];
    const strength = (0.25 + Math.min(1, realm / 4) * 0.55) * (0.3 + this.qi[side] * 0.7);
    const { main, light } = TONES[this.options.auras[side]];
    const pulse = this.calm ? 0 : Math.sin(this.time / 520 + actor.home);
    fx.glow(ctx, { x, y }, 84 + realm * 8 + pulse * 5, main, strength * 0.5, FLAT);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, FLAT);
    if (!this.calm) ctx.rotate(this.time / 700);
    if (fx.palette.luminous) ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let arm = 0; arm < 3 + Math.min(3, realm); arm++) {
      const start = (arm / (3 + Math.min(3, realm))) * Math.PI * 2;
      const radius = 50 + (arm % 3) * 13;
      ctx.globalAlpha = strength * 0.8;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = arm % 2 ? light : main;
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const angle = start + i * 0.14;
        ctx.lineTo(Math.cos(angle) * (radius + i * 2), Math.sin(angle) * (radius + i * 2));
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderActor(actor: Actor): void {
    const { ctx, body, scene: { palette } } = this;
    const breath = actor.breathing ? Math.sin(this.time / 260 + actor.home) : 0;
    const pose: Pose = breath
      ? { ...actor.pose, lean: actor.pose.lean + breath * 1.6, armF: [actor.pose.armF[0] + breath * 4, actor.pose.armF[1]], legF: [actor.pose.legF[0] + breath * 1.5, actor.pose.legF[1] - breath * 3], legB: [actor.pose.legB[0], actor.pose.legB[1] - breath * 3] }
      : actor.pose;

    const left = actor.x - FRAME.x;
    const top = STAGE.ground - FRAME.y;
    body.setTransform(1, 0, 0, 1, 0, 0);
    body.clearRect(0, 0, body.canvas.width, body.canvas.height);
    const scale = QUALITY[this.quality]!;
    body.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
    Object.assign(actor, drawFigure(body, { ...actor, pose }, STAGE.ground, this.time));

    body.save();
    body.globalCompositeOperation = 'source-atop';
    const [night, depth] = palette.night;
    // 命中的第一瞬間全身閃白，隨後才轉為紅色
    const white = Math.max(0, (actor.flash - 0.6) / 0.4) * 0.85;
    for (const [color, strength] of [[night, depth], ['#ffffff', white]] as const) {
      if (strength <= 0) continue;
      body.fillStyle = alpha(color, strength);
      body.fillRect(left, top, FRAME.width, FRAME.height);
    }
    body.restore();

    this.renderGhosts(actor);
    if (palette.rim) {
      this.silhouette(this.mask, palette.rim);
      ctx.save();
      ctx.globalAlpha = actor.opacity * 0.8;
      // 月光自舞台中央上方灑落，只在朝光的一側留一線
      ctx.drawImage(this.mask.canvas, left + actor.facing * 1.8, top - 1.5, FRAME.width, FRAME.height);
      ctx.restore();
    }
    ctx.drawImage(body.canvas, left, top, FRAME.width, FRAME.height);
    this.renderTrail(actor);
  }

  /** 把目前的人物畫成單一顏色的剪影 */
  private silhouette(target: CanvasRenderingContext2D, color: string): void {
    const { width, height } = target.canvas;
    target.globalCompositeOperation = 'copy';
    target.drawImage(this.body.canvas, 0, 0, width, height);
    target.globalCompositeOperation = 'source-in';
    target.fillStyle = color;
    target.fillRect(0, 0, width, height);
  }

  private renderGhosts(actor: Actor): void {
    const { ctx, scene: { palette } } = this;
    const ghosts = this.ghosts[actor.side];
    ctx.save();
    if (palette.luminous) ctx.globalCompositeOperation = 'lighter';
    for (const { image, x, age } of ghosts) {
      ctx.globalAlpha = (1 - age / GHOST_LIFE) * 0.34;
      ctx.drawImage(image.canvas, x - FRAME.x, STAGE.ground - FRAME.y, FRAME.width, FRAME.height);
    }
    ctx.restore();
    if (this.calm || !actor.dashing || this.sinceGhost[actor.side] < 46 || ghosts.length >= 4) return;
    this.sinceGhost[actor.side] = 0;
    const image = surface(FRAME.width / 2, FRAME.height / 2);
    this.silhouette(image, palette.ghost);
    ghosts.push({ image, x: actor.x, age: 0 });
  }

  /** 兵刃揮過的光弧 */
  private renderTrail(actor: Actor): void {
    const trail = this.trails[actor.side];
    if (!actor.weapon || !actor.swinging || this.calm) {
      trail.length = 0;
      return;
    }
    if (this.frozen <= 0) trail.push({ tip: actor.tip, hand: actor.hand });
    if (trail.length > 9) trail.shift();
    const { ctx, fx } = this;
    const { main, light } = TONES.slash;
    ctx.save();
    if (fx.palette.luminous) ctx.globalCompositeOperation = 'lighter';
    for (let i = 1; i < trail.length; i++) {
      const [a, b] = [trail[i - 1]!, trail[i]!];
      const inner = ({ tip, hand }: typeof a): Point => ({ x: tip.x + (hand.x - tip.x) * 0.45, y: tip.y + (hand.y - tip.y) * 0.45 });
      const [c, d] = [inner(b), inner(a)];
      ctx.globalAlpha = (i / trail.length) * 0.4;
      ctx.fillStyle = i % 2 ? light : main;
      ctx.beginPath();
      for (const p of [a.tip, b.tip, c, d]) ctx.lineTo(p.x, p.y);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderBlades(): void {
    const { ctx, fx } = this;
    const { main, light, core } = TONES.slash;
    for (const side of SIDES) {
      const count = this.blades[side];
      for (let i = 0; i < count; i++) {
        const { x, y } = this.bladeAt(side, i, count);
        const float = Math.sin(this.time / 300 + i) * 4;
        fx.glow(ctx, { x, y: y + float - 6 }, 34, main, 0.45 + Math.sin(this.time / 260 + i * 2) * 0.15);
        ctx.save();
        ctx.translate(x, y + float);
        ctx.rotate((count > 1 ? i / (count - 1) - 0.5 : 0) * Math.PI * 0.95);
        // 劍柄下垂著一縷劍氣
        const tail = ctx.createLinearGradient(0, 20, 0, 74);
        tail.addColorStop(0, alpha(light, 0.7));
        tail.addColorStop(1, alpha(light, 0));
        ctx.fillStyle = tail;
        ctx.beginPath();
        ctx.moveTo(-3, 20);
        ctx.quadraticCurveTo(Math.sin(this.time / 220 + i) * 9, 48, Math.sin(this.time / 280 + i) * 12, 74);
        ctx.quadraticCurveTo(Math.sin(this.time / 220 + i) * 9 + 3, 48, 3, 20);
        ctx.fill();
        ctx.beginPath();
        for (const [px, py] of [[-4, 14], [-4, -20], [0, -30], [4, -20], [4, 14]] as const) ctx.lineTo(px, py);
        ctx.closePath();
        const steel = ctx.createLinearGradient(-4, 0, 4, 0);
        steel.addColorStop(0, '#9fb0b4');
        steel.addColorStop(0.5, core);
        steel.addColorStop(1, '#c4d0d2');
        ctx.fillStyle = steel;
        ctx.fill();
        ctx.lineWidth = 1.6;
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
    for (const side of SIDES) {
      this.minions[side].forEach(({ id, ratio }, index) => {
        const { x, y } = this.minionAt(side, index);
        const { facing } = this.actors[side];
        const sway = Math.sin(this.time / 240 + index * 1.7);
        if (id === 'corpse') {
          const look = { robe: '#5d6142', trim: '#b9c48a', skin: '#93a08a', feature: 'masked', scale: 0.5, bulk: 1.05 } as const;
          const pose: Pose = { ...(POSES.charge as Pose), lean: 6 + sway * 3 };
          this.fx.glow(ctx, { x, y: y + 10 }, 62, TONES.corpse.main, 0.45);
          drawFigure(ctx, { look, x, lift: 0, facing, pose, flash: 0, opacity: 1 }, STAGE.ground - (index % 2) * 10, this.time);
        } else {
          this.renderSpirit(x, y - 18 + sway * 7, minionStyle(id), facing);
        }
        if (id === 'wraith') return;
        ctx.fillStyle = '#17130e';
        ctx.fillRect(x - 17, STAGE.ground + 14, 34, 6);
        ctx.fillStyle = '#c9452e';
        ctx.fillRect(x - 16, STAGE.ground + 15, 32 * ratio, 4);
      });
    }
  }

  /** 丹靈是一團有眼睛的火，怨魂則拖著長尾 */
  private renderSpirit(x: number, y: number, style: EffectStyle, facing: 1 | -1): void {
    const { ctx, fx, time } = this;
    const { deep, main, light, core } = TONES[style];
    const flicker = this.calm ? 0 : Math.sin(time / 90 + x) * 0.5 + Math.sin(time / 57) * 0.5;
    fx.glow(ctx, { x, y }, 78 + flicker * 6, main, 0.75);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing, 1);
    ctx.globalAlpha = style === 'soul' ? 0.8 : 1;
    const shape = new Path2D();
    if (style === 'soul') {
      shape.moveTo(20, 0);
      shape.bezierCurveTo(20, -34, -22, -34, -22, 0);
      shape.bezierCurveTo(-24, 24, -34, 34, -46 - flicker * 4, 40);
      shape.bezierCurveTo(-18, 44, 14, 34, 20, 0);
    } else {
      shape.moveTo(-4 + flicker * 3, -40 - flicker * 4);
      shape.bezierCurveTo(10, -24, 26, -10, 22, 8);
      shape.bezierCurveTo(18, 28, -18, 28, -22, 8);
      shape.bezierCurveTo(-24, -8, -10, -18, -4 + flicker * 3, -40 - flicker * 4);
    }
    const flame = ctx.createRadialGradient(2, 6, 2, 0, 0, 40);
    for (const [stop, color] of [[0, core], [0.45, light], [1, main]] as const) flame.addColorStop(stop, color);
    ctx.fillStyle = flame;
    ctx.fill(shape);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = deep;
    ctx.stroke(shape);
    ctx.fillStyle = '#241f18';
    for (const eye of [2, 12]) {
      ctx.beginPath();
      ctx.arc(eye, 0, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    if (!this.calm && this.frozen <= 0 && this.rng.chance(0.08)) fx.emit(style === 'soul' ? 'orb' : 'flame', style, { x: x + this.rng.range(-14, 14), y: y - 16 }, { vy: -0.06, size: 4, life: 520 });
  }
}
