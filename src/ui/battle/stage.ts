import type { BattleLine, Roster, Side } from '../../core/battle';
import { byId, enemies, type Look } from '../../core/data';
import { Rng } from '../../core/rng';
import { h } from '../dom';
import { Camera, type Point } from './camera';
import { Cloth } from './cloth';
import { banner, callout, damageNumber, type BannerKind, type Lettering } from './lettering';
import { minionStyle, scenePalette, type EffectStyle } from './palette';
import { POSES, blend, drawFigure, flow, type Figure, type Pose, type PoseName } from './rig';
import { STAGE, Scene } from './scene';
import { between, tube } from './ink';
import * as schools from './schools';
import { alpha, surface } from './sprites';
import { Vfx, easeOut } from './vfx';

const HOME: Record<Side, number> = { player: 330, enemy: 750 };
const SIDES = ['player', 'enemy'] as const;
const other = (side: Side): Side => (side === 'player' ? 'enemy' : 'player');
/** 飛劍的站位：離主人往前的距離與高度，依現身順序 */
const BLADE_SLOTS: [ahead: number, y: number][] = [
  [-92, 218], [104, 198], [-66, 148], [122, 286], [-112, 278], [70, 140], [-168, 182], [-158, 118], [-178, 246],
];
/** 飛劍瞄準的高度，約在胸口 */
const BLADE_AIM = 250;
/** 人物先畫在自己的圖層，才能整體罩上天色與留下殘影 */
const FRAME = { width: 560, height: 470, x: 280, y: 430 };
/** 巨靈真身每一重放大多少；三重時還在 FRAME 之內 */
const STATURE = 0.12;
const GHOST_LIFE = 200;
/** 滑步時最多留下的淡墨殘影 */
const MAX_GHOSTS = 2;
/** 畫布解析度倍率；畫面跟不上時逐級降低 */
const QUALITY = [2, 1.5, 1];

/** 罩住全身的一層質地：石化、鐵骨、冰封；level 是由腳往上蓋到第幾成 */
interface Coat { level: number; strength: number; color: string; line: string; cracks: Point[][]; /** 衣料也一併定住 */ frozenAt: number | null }
const COATS = {
  stone: { color: '#8d8069', line: '#3b3227', cracked: true, still: true },
  ice: { color: '#b9d3da', line: '#4d7180', cracked: false, still: true },
  iron: { color: '#565c62', line: '#25282b', cracked: false, still: false },
  bronze: { color: '#a5793f', line: '#5a3c1c', cracked: true, still: false },
};

interface Tween { age: number; duration: number; step: (progress: number) => void; done: () => void }
interface Letter { age: number; life: number; world: boolean; draw: Lettering }
interface Ghost { image: CanvasRenderingContext2D; x: number; age: number }

export interface Actor extends Figure {
  side: Side;
  home: number;
  /** 巨靈真身長到第幾重，人物跟著放大 */
  stature: number;
  /** 待機時的呼吸起伏；出招與倒地時關閉 */
  breathing: boolean;
  /** 滑步掠進時在身後留下殘影 */
  dashing: boolean;
  chest: Point;
  hand: Point;
  /** 捏訣的指尖 */
  sign: Point;
  tip: Point;
  cloth?: Cloth;
  coat?: Coat | undefined;
}

/** 數字跳出的位置：身後的肩膀旁，避開上方血條、狀態與正面的特效 */
const beside = (actor: Actor, row: number): Point => ({ x: actor.x - actor.facing * 62, y: 236 + row * 32 });
const easeIn = (t: number) => t * t;
const easeInOut = (t: number) => t * t * (3 - 2 * t);
/** 出手收勢時略微過頭再回正 */
const easeSnap = (t: number) => 1 + 1.9 * (t - 1) ** 3 + 0.9 * (t - 1) ** 2;
/** settle 平順落定、gather 緩緩蓄勢、snap 一放即收 */
const EASES = { settle: easeOut, gather: easeInOut, snap: easeSnap };
/** 頓幀時人物停住，墨跡與衣料仍慢慢化開的速度 */
const HELD_PACE = 0.35;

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
  private readonly themeWatcher = new MutationObserver(() => this.dress());
  private quality = 0;
  /** 近期每格的平均間隔 */
  private pace = 16;
  private time = 0;
  private last = 0;
  private frame = 0;
  private slow = 1;
  private frozen = 0;
  /** 頓幀期間受擊的一方細微震顫 */
  private struck: { actor: Actor; power: number } | null = null;
  /** 衣料自己的時鐘，頓幀時也不全停 */
  private drift = 0;
  /** 雙方場上的召喚物 */
  private minions: Roster = { player: [], enemy: [] };
  /** 召喚物捨身撲出的進度，1 為已撞上對手 */
  private sally: Record<Side, number> = { player: 0, enemy: 0 };
  /** 雙方劍陣的劍數 */
  private blades: Record<Side, number> = { player: 0, enemy: 0 };
  /** 每柄飛劍從何時起現身 */
  private readonly bladeSince: Record<Side, number[]> = { player: [], enemy: [] };
  private letters: Letter[] = [];
  private tweens: Tween[] = [];
  private ghosts: Record<Side, Ghost[]> = { player: [], enemy: [] };
  private sinceGhost: Record<Side, number> = { player: 0, enemy: 0 };
  private readonly lastNumber = new Map<Actor, { time: number; row: number }>();

  constructor(looks: Record<Side, Look>, private readonly deadly: boolean) {
    const ctx = this.canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('瀏覽器不支援 Canvas');
    this.ctx = ctx;
    const actor = (side: Side): Actor => {
      const at = () => ({ x: HOME[side], y: 270 });
      return {
        side, look: { ...looks[side] }, stature: 0, home: HOME[side], x: HOME[side], lift: 0, facing: side === 'player' ? 1 : -1,
        pose: POSES.idle as Pose, flash: 0, opacity: 1, breathing: true, dashing: false, weapon: looks[side].weapon, shadow: false,
        chest: at(), hand: at(), sign: at(), tip: at(), ...(!this.calm && { cloth: new Cloth() }),
      };
    };
    this.actors = { player: actor('player'), enemy: actor('enemy') };
    this.camera = new Camera({ x: STAGE.width / 2, y: 300 }, this.rng, this.calm);
    const palette = scenePalette(deadly);
    this.scene = new Scene(palette, this.calm);
    this.fx = new Vfx(palette, this.rng, this.calm);
  }

  /** 依目前的深淺色系重新佈景 */
  private dress(): void {
    const palette = scenePalette(this.deadly);
    if (palette === this.scene.palette) return;
    this.scene = new Scene(palette, this.calm);
    this.fx.palette = palette;
  }

  /** 更新場上的召喚物與劍陣 */
  muster({ minions, blades }: Pick<BattleLine, 'minions' | 'blades'>): void {
    this.minions = minions;
    this.sally = { player: 0, enemy: 0 };
    for (const side of SIDES) {
      for (let i = this.blades[side]; i < blades[side]; i++) this.bladeSince[side][i] = this.time;
    }
    this.blades = blades;
  }

  /** 主人倒下，劍陣隨之散去 */
  disperse(side: Side): void {
    this.blades = { ...this.blades, [side]: 0 };
  }

  /** 飛劍前後錯落、橫列在主人身旁；主人走動時留在原處 */
  bladeAt(side: Side, index: number): Point {
    const { home, facing } = this.actors[side];
    const [ahead, y] = BLADE_SLOTS[index % BLADE_SLOTS.length]!;
    return { x: home + facing * ahead, y };
  }

  /** 放出一柄飛劍；原位空著，稍後才凝出新的一柄 */
  async loose(side: Side, index: number, to: Point, duration: number): Promise<void> {
    this.bladeSince[side][index] = this.time + duration + 120;
    schools.launch(this.fx, this.bladeAt(side, index), to, 'slash', duration, { layer: 'back' });
    await this.wait(duration);
  }

  /** 召喚物捨身撲向對手，到了就不再現身，等下一次更新場上的召喚物 */
  async sacrifice(side: Side, duration: number): Promise<void> {
    await this.tween(duration, (t) => {
      this.sally[side] = easeIn(t);
    });
  }

  /** 身形長高或收回；每重放大一成二，衣角與出招的距離跟著變 */
  async grow(actor: Actor, tier: number, duration = 420): Promise<void> {
    if (tier === actor.stature) return;
    const base = actor.look.scale / (1 + actor.stature * STATURE);
    const from = actor.look.scale;
    const to = base * (1 + tier * STATURE);
    actor.stature = tier;
    await this.tween(duration, (t) => {
      actor.look = { ...actor.look, scale: from + (to - from) * easeOut(t) };
    });
  }

  /** 施法者的巨大虛影立在身後，與本人同一個姿勢 */
  avatar(actor: Actor, life: number): void {
    const SIZE = 2;
    const image = surface(FRAME.width * SIZE, FRAME.height * SIZE);
    const { palette } = this.scene;
    image.scale(SIZE, SIZE);
    drawFigure(image, { ...actor, x: FRAME.x, lift: 0, flash: 0, opacity: 1, cloth: undefined, line: palette.line }, FRAME.y, this.drift);
    image.globalCompositeOperation = 'source-atop';
    image.fillStyle = alpha(palette.ghost, 0.55);
    image.fillRect(0, 0, FRAME.width, FRAME.height);
    const [x, y] = [actor.x - actor.facing * 34, STAGE.ground + 8];
    this.fx.add(life, (ctx, t, age) => {
      ctx.globalAlpha = Math.min(1, age / 420, ((1 - t) * life) / 320) * 0.5;
      const grown = 1.5 + easeOut(Math.min(1, age / 520)) * 0.38;
      ctx.drawImage(image.canvas, x - FRAME.x * grown, y - FRAME.y * grown, FRAME.width * grown, FRAME.height * grown);
    }, 'back');
  }

  /** 屍群自主人身後的土裡一一站起，愈遠愈暗 */
  horde(actor: Actor, life: number): void {
    const look = { robe: '#4c5038', trim: '#8f9a70', skin: '#8a957f', feature: 'masked', scale: 0.92, bulk: 1.05 } as const;
    const postures = [{ ...(POSES.charge as Pose), lean: 12 }, { ...(POSES.raise as Pose), lean: 14, head: 12 }, { ...(POSES.dizzy as Pose), armF: [82, 6], armB: [70, 4] } as Pose];
    const { palette } = this.scene;
    const images = postures.map((pose, i) => {
      const image = surface(FRAME.width, FRAME.height);
      drawFigure(image, { look, pose, x: FRAME.x, lift: 0, facing: actor.facing, flash: 0, opacity: 1, shadow: false, line: palette.line }, FRAME.y, i * 400);
      image.globalCompositeOperation = 'source-atop';
      image.fillStyle = alpha(palette.night ? '#20271f' : '#2c3024', 0.42);
      image.fillRect(0, 0, FRAME.width, FRAME.height);
      return image.canvas;
    });
    const spots = [-330, -262, -206, -150, -96, 74, 128];
    spots.forEach((offset, i) => {
      const ahead = i % 2 === 0;
      const [size, base] = ahead ? [0.98, STAGE.ground + 14] : [0.84, STAGE.ground - 4];
      const x = actor.x + actor.facing * offset;
      const delay = 90 + ((i * 3) % 7) * 70;
      this.fx.add(life - delay, (ctx, t, age) => {
        const up = easeOut(Math.min(1, age / 420));
        const sway = Math.sin(age / 130 + i * 1.8) * 3;
        ctx.globalAlpha = Math.min(1, ((1 - t) * (life - delay)) / 300);
        ctx.beginPath();
        ctx.rect(x - 200, base - 400, 400, 402);
        ctx.clip();
        ctx.translate(x + sway + actor.facing * t * 26, base + (1 - up) * 190);
        ctx.scale(size, size);
        ctx.drawImage(images[i % 3]!, -FRAME.x, -FRAME.y);
      }, 'back', delay);
    });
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
    this.struck = null;
    this.fx.clear();
    this.camera.reset();
    for (const side of SIDES) {
      const actor = this.actors[side];
      actor.dashing = false;
      actor.opacity = 1;
      actor.coat = undefined;
      this.sally[side] = 0;
      if (actor.cloth) actor.cloth.billow = 0;
      this.ghosts[side] = [];
    }
  }

  // ---- 動作 ----

  tween(duration: number, step: (progress: number) => void): Promise<void> {
    return new Promise((done) => this.tweens.push({ age: 0, duration, step, done }));
  }

  wait(duration: number): Promise<void> {
    return this.tween(duration, () => {});
  }

  pose(actor: Actor, name: PoseName, duration = 90, ease: keyof typeof EASES = 'settle'): Promise<void> {
    const from = actor.pose;
    const to: Pose = POSES[name] as Pose;
    actor.breathing = name === 'idle';
    return this.tween(duration, (t) => {
      actor.pose = flow(from, to, t, EASES[ease]);
    });
  }

  /** 接觸的一瞬就已被打得變形，頓幀才停在有力的一格 */
  buckle(actor: Actor, name: PoseName, amount: number): void {
    actor.breathing = false;
    actor.pose = blend(actor.pose, POSES[name] as Pose, amount);
  }

  /** 衣袂鼓起或落下 */
  async billow(actor: Actor, to: number, duration: number): Promise<void> {
    const { cloth } = actor;
    if (!cloth) return;
    const from = cloth.billow;
    await this.tween(duration, (t) => {
      cloth.billow = from + (to - from) * easeInOut(t);
    });
  }

  /** 質地由腳往上漫過全身，停留一陣再褪去 */
  async coat(actor: Actor, kind: keyof typeof COATS, spread: number, hold: number, strength = 0.8): Promise<void> {
    const { color, line, cracked, still } = COATS[kind];
    const { rng } = this;
    const cracks = Array.from({ length: cracked ? 9 : 0 }, () => {
      let at = { x: rng.range(-62, 62), y: -rng.range(20, 200) };
      return [at, ...[0, 1, 2].map(() => (at = { x: at.x + rng.range(-15, 15), y: at.y + rng.range(9, 22) }))];
    });
    const coat: Coat = { level: 0, strength, color, line, cracks, frozenAt: still ? this.drift : null };
    actor.coat = coat;
    await this.tween(spread, (t) => {
      coat.level = easeOut(t);
    });
    await this.wait(hold);
    await this.tween(180, (t) => {
      coat.strength = strength * (1 - t);
    });
    if (actor.coat === coat) actor.coat = undefined;
  }

  /** 躍起再落下，與 move 同時進行 */
  leap(actor: Actor, height: number, duration: number): Promise<void> {
    return this.tween(duration, (t) => {
      actor.lift = Math.sin(t * Math.PI) * height;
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

  /** 命中頓幀：雙方停在接觸的一刻，受擊者細微震顫；zoom 大於 1 時鏡頭略略拉近 */
  hitstop(target: Actor, duration: number, zoom = 1): void {
    if (this.calm) return;
    this.frozen = Math.max(this.frozen, duration);
    this.struck = { actor: target, power: Math.min(3, duration / 28) };
    if (zoom > 1) this.camera.punch({ x: target.chest.x, y: target.chest.y + 20 }, zoom, duration + 150);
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

  /** 出招前的蓄力：衣袂鼓起，幾縷墨氣收向手中或劍上 */
  async gather(actor: Actor, style: EffectStyle, duration: number, count: number): Promise<void> {
    schools.gather(this.fx, () => (actor.weapon && style === 'slash' ? between(actor.hand, actor.tip, 0.55) : actor.sign), style, duration, count);
    await this.billow(actor, 1, duration);
  }

  /** 法術在施法者身周成形的位置：頭頂上方排成一道扁弧，射出時不會掠過自己的臉；狐火則懸在尾尖 */
  orbit(actor: Actor, count: number): Point[] {
    const fox = actor.look.feature === 'fox';
    const center = fox ? { x: actor.x - actor.facing * 66, y: actor.chest.y - 46 } : { x: actor.x + actor.facing * 6, y: actor.chest.y - 68 };
    const radius = (fox ? 100 : 94) * actor.look.scale;
    const spread = Math.min(2.5, (count - 1) * 0.72);
    return Array.from({ length: count }, (_, i) => {
      // 前方的先發
      const angle = -Math.PI / 2 + (count > 1 ? spread / 2 - (i / (count - 1)) * spread : 0.2);
      return { x: center.x + actor.facing * Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius * 0.7 };
    });
  }

  async projectile(from: Point, to: Point, style: EffectStyle, duration = 260, flight: schools.Flight = {}): Promise<void> {
    schools.launch(this.fx, from, to, style, duration, flight);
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

  /** 畫面中央的題字：開場與勝負 */
  banner(value: string, kind: BannerKind, life: number): void {
    this.letter(life, false, banner(value, kind, life, this.calm, this.scene.palette));
  }

  /** 出招者身後的招式名 */
  callout(actor: Actor, value: string): void {
    this.letter(980, false, callout(value, actor.x - actor.facing * 130, this.scene.palette));
  }

  // ---- 時鐘 ----

  private advance(elapsed: number): void {
    const real = elapsed * this.speed;
    this.camera.advance(real);
    const held = Math.min(real, this.frozen);
    this.frozen -= held;
    if (held > 0) this.fx.advance(held * HELD_PACE);
    if (this.frozen <= 0) this.struck = null;
    const step = (real - held) * this.slow;
    this.drift += step + held * HELD_PACE;
    this.update(step);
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
    ctx.restore();
    for (const { draw, age, life, world } of this.letters) {
      ctx.save();
      if (world) camera.apply(ctx);
      draw(ctx, age / life, age);
      ctx.restore();
    }
  }

  /** 腳下的影子 */
  private renderFooting(actor: Actor): void {
    const { ctx } = this;
    const { x, lift, look, opacity } = actor;
    const width = 76 * look.scale * (1 - lift / 320);
    const y = STAGE.ground + 5;
    ctx.save();
    ctx.globalAlpha = opacity * 0.24 * (1 - lift / 160);
    ctx.fillStyle = '#17181a';
    ctx.beginPath();
    ctx.ellipse(x, y - 3, width * 0.78, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderActor(actor: Actor): void {
    const { ctx, body, scene: { palette } } = this;
    const breath = actor.breathing ? Math.sin(this.time / 520 + actor.home) : 0;
    const pose: Pose = breath
      ? { ...actor.pose, lean: actor.pose.lean + breath * 0.7, armF: [actor.pose.armF[0] + breath * 1.6, actor.pose.armF[1]], armB: [actor.pose.armB[0] + breath * 1.2, actor.pose.armB[1]] }
      : actor.pose;

    const tremor = this.struck?.actor === actor ? Math.sin(this.frozen / 5) * this.struck.power : 0;
    const left = actor.x - FRAME.x;
    const top = STAGE.ground - FRAME.y;
    body.setTransform(1, 0, 0, 1, 0, 0);
    body.clearRect(0, 0, body.canvas.width, body.canvas.height);
    const scale = QUALITY[this.quality]!;
    body.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
    Object.assign(actor, drawFigure(body, { ...actor, x: actor.x + tremor, pose, line: palette.line }, STAGE.ground, actor.coat?.frozenAt ?? this.drift));

    body.save();
    body.globalCompositeOperation = 'source-atop';
    // 命中的瞬間淡淡一白，隨後泛起赭紅；全身都不刺眼
    const pale = Math.max(0, (actor.flash - 0.7) / 0.3) * 0.16;
    for (const [color, strength] of [palette.veil, ['#f4efe0', pale]] as const) {
      if (strength <= 0) continue;
      body.fillStyle = alpha(color, strength);
      body.fillRect(left, top, FRAME.width, FRAME.height);
    }
    if (actor.coat) this.renderCoat(actor, actor.coat);
    body.restore();

    this.renderGhosts(actor);
    ctx.drawImage(body.canvas, left, top, FRAME.width, FRAME.height);
  }

  /** 只染在人物的輪廓之內；上緣參差，像水漬往上滲 */
  private renderCoat({ x, facing, lift }: Actor, { level, strength, color, line, cracks }: Coat): void {
    const { body } = this;
    const reach = 268 * level;
    body.save();
    body.translate(x, STAGE.ground - lift + 6);
    body.scale(facing, 1);
    body.beginPath();
    body.moveTo(-FRAME.x, 10);
    for (let i = 0; i <= 28; i++) body.lineTo(-FRAME.x + i * 20, -reach + Math.sin(i * 2.7) * 9 + (level >= 1 ? -30 : 0));
    body.lineTo(FRAME.x, 10);
    body.clip();
    body.globalAlpha = strength;
    body.fillStyle = color;
    body.fillRect(-FRAME.x, -FRAME.y, FRAME.width, FRAME.height);
    body.fillStyle = line;
    for (const crack of cracks) body.fill(tube(crack, [0.3, 1.5, 1.1, 0.2]));
    body.restore();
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
    for (const { image, x, age } of ghosts) {
      ctx.globalAlpha = (1 - age / GHOST_LIFE) * 0.2;
      ctx.drawImage(image.canvas, x - FRAME.x, STAGE.ground - FRAME.y, FRAME.width, FRAME.height);
    }
    ctx.restore();
    if (this.calm || !actor.dashing || this.sinceGhost[actor.side] < 70 || ghosts.length >= MAX_GHOSTS) return;
    this.sinceGhost[actor.side] = 0;
    const image = surface(FRAME.width / 2, FRAME.height / 2);
    this.silhouette(image, palette.ghost);
    ghosts.push({ image, x: actor.x, age: 0 });
  }

  private renderBlades(): void {
    const { ctx } = this;
    for (const side of SIDES) {
      const { facing } = this.actors[side];
      const { home } = this.actors[other(side)];
      for (let i = 0; i < this.blades[side]; i++) {
        const shown = Math.min(1, (this.time - (this.bladeSince[side][i] ?? 0)) / 220);
        if (shown <= 0) continue;
        const { x, y } = this.bladeAt(side, i);
        const tilt = Math.atan2(BLADE_AIM - y, Math.abs(home - x)) * 0.45;
        ctx.save();
        ctx.globalAlpha = shown;
        ctx.translate(x, y + Math.sin(this.time / 420 + i * 1.9) * 3);
        // 劍尖朝向對手，彼此大致平行，只略略收攏
        ctx.rotate(facing === 1 ? tilt : Math.PI - tilt);
        schools.flyingSword(ctx, this.fx.swordTone, this.time + i * 400);
        ctx.restore();
      }
    }
  }

  private renderMinions(): void {
    const { ctx } = this;
    for (const side of SIDES) {
      const rush = this.sally[side];
      if (rush >= 1) continue;
      this.minions[side].forEach(({ id, ratio }, index) => {
        const { facing } = this.actors[side];
        const post = this.minionAt(side, index);
        const { x, y } = rush ? between(post, { x: this.actors[other(side)].x - facing * 34, y: post.y - Math.sin(rush * Math.PI) * 40 }, rush) : post;
        const sway = Math.sin(this.time / 240 + index * 1.7);
        if (id === 'corpse') {
          const look = { robe: '#5d6142', trim: '#b9c48a', skin: '#93a08a', feature: 'masked', scale: 0.5, bulk: 1.05 } as const;
          const pose: Pose = { ...(POSES.charge as Pose), lean: 6 + sway * 3 };
          drawFigure(ctx, { look, x, lift: 0, facing, pose, flash: 0, opacity: 1, line: this.scene.palette.line }, STAGE.ground - (index % 2) * 10, this.time);
        } else if (id === 'royalAlly' || id === 'stolenVoice') {
          const { look } = byId(enemies, id === 'royalAlly' ? 'royalHeir' : 'voiceThief');
          drawFigure(ctx, { look: { ...look, scale: 0.72 }, x: x - facing * 18, lift: 0, facing, pose: rush ? POSES.charge as Pose : POSES.idle as Pose, flash: 0, opacity: 1, line: this.scene.palette.line }, STAGE.ground - 8, this.time);
          return;
        } else {
          this.renderSpirit(x, y - 18 + sway * 7, minionStyle(id), facing);
        }
        if (id === 'wraith') return;
        ctx.fillStyle = 'rgb(40 36 30 / 0.35)';
        ctx.fillRect(x - 16, STAGE.ground + 15, 32, 3);
        ctx.fillStyle = '#a8483a';
        ctx.fillRect(x - 16, STAGE.ground + 15, 32 * ratio, 3);
      });
    }
  }

  /** 丹靈是一簇小火，怨魂是一縷長煙，各點上一雙眼 */
  private renderSpirit(x: number, y: number, style: EffectStyle, facing: 1 | -1): void {
    const { ctx, fx, time } = this;
    const { deep, main, light } = fx.tone(style);
    const flicker = this.calm ? 0 : Math.sin(time / 140 + x);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing, 1);
    const at = (px: number, py: number): Point => ({ x: px, y: py });
    const soul = style === 'soul';
    ctx.globalAlpha = soul ? 0.75 : 0.95;
    const shape = soul
      ? tube([at(8, -12), at(2, 0), at(-10, 18), at(-22 + flicker * 3, 32), at(-40 - flicker * 4, 38)], [9, 13, 9, 5, 0.3])
      : tube([at(flicker * 3 - 3, -36), at(3, -18), at(0, 2), at(-1, 12)], [0.3, 7, 13, 9]);
    ctx.fillStyle = main;
    ctx.fill(shape);
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = deep;
    ctx.stroke(shape);
    ctx.fillStyle = light;
    ctx.fill(soul ? tube([at(9, -12), at(4, 0), at(-4, 12)], [4, 6, 0.4]) : tube([at(1, -16), at(2, 2), at(0, 11)], [0.4, 7, 4]));
    ctx.fillStyle = '#26231f';
    const [eyeX, eyeY] = soul ? [6, -9] : [2, -1];
    for (const dx of [0, 7]) ctx.fillRect(eyeX + dx, eyeY, 3.4, 1.6);
    ctx.restore();
    if (!this.calm && this.frozen <= 0 && this.rng.chance(0.03)) fx.emit(soul ? 'dot' : 'flame', style, { x: x + this.rng.range(-10, 10), y: y - 18 }, { vy: -0.04, size: 2, life: 460 });
  }
}
