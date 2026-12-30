import type { Point } from './camera';
import { GROUND, above, afflict, brow, chant, closeQuarters, command, feet, petals, type Cue, type Show } from './cue';
import * as forms from './forms';
import { VOLLEY } from './moves';
import type { EffectStyle } from './palette';
import * as schools from './schools';
import type { Actor } from './stage';
import * as ultimates from './ultimates';

/**
 * 十八宗技法各自的演出，以技法 id 對應；沒有列在這裡的技法用 choreography.ts 依屬性的通用演法。
 * 內門與外門的技法寫在這裡；真傳絕招的大場面在 ultimates.ts。
 * 共同的演法：背劍捏訣、法術在身周或對手身上成形，再以劍指號令，不從手裡或劍尖噴出。
 */
/** 法術在身周成形後逐一射出 */
async function muster(cue: Cue, { count, forming, slots, shape = {}, beat = VOLLEY }: { count: number; forming: number; slots: Point[]; shape?: schools.Shape; beat?: number }): Promise<void> {
  const { fx, target, style } = cue;
  for (let i = 0; i < count; i++) schools.conjure(fx, slots[i]!, target.chest, style, forming, forming + 160 + i * beat, shape);
  await chant(cue, forming + 60);
  await command(cue);
}

// ---- 庚金宗 ----

const goldenBell: Show = async (cue) => {
  const { stage, fx, actor } = cue;
  void stage.pose(actor, cue.beast ? 'raise' : 'brace', 220, 'gather');
  forms.bell(fx, actor, 1250);
  await stage.wait(320);
  fx.ring(feet(actor), 'slash', 130, { flat: 0.24, layer: 'ground', life: 520 });
  fx.ring(actor.chest, 'slash', 128, { life: 460, width: 1.6 });
  stage.shake(1.6, { x: 0, y: 1 });
  await stage.wait(760);
};

const goldSlash: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  if (!actor.weapon) return fallingBlade(cue, 460, { size: 1.7 });
  await closeQuarters(cue, 420, async () => {
    await stage.pose(actor, 'loom', 130, 'gather');
    await stage.wait(70);
    await stage.pose(actor, 'slashDown', 80, 'snap');
    const { x, y } = target.chest;
    forms.greatStroke(fx, { x: x - actor.facing * 70, y: y - 104 }, { x: x + actor.facing * 74, y: y + 98 }, actor.facing * 26, 'slash', { width: 19 });
    fx.spray('shard', 'slash', target.chest, 7, { direction: actor.facing > 0 ? 0.5 : Math.PI - 0.5, spread: 1.4, speed: [0.12, 0.36], gravity: 0.0009 });
    land(1);
    await stage.pose(actor, 'followDown', 130);
  });
  await stage.wait(200);
};

/** 對手頭頂懸起一柄大劍，劍尖朝下，號令一出筆直落下 */
async function fallingBlade(cue: Cue, forming: number, shape: schools.Shape & { size: number }): Promise<void> {
  const { stage, fx, target, land } = cue;
  const { size } = shape;
  const from = { x: target.x, y: 72 };
  const to = { x: target.x, y: target.chest.y + 6 };
  schools.conjure(fx, from, to, 'slash', forming, forming + 160, shape, 5);
  await chant(cue, forming + 60, 'invoke');
  await command(cue);
  await stage.projectile(from, to, 'slash', 130, { ...shape, formed: true, arch: 0 });
  forms.greatStroke(fx, { x: target.x, y: 20 }, { x: target.x, y: GROUND + 4 }, 0, 'slash', { width: 10 * size, broken: shape.head === schools.brokenSword });
  fx.decal('crack', target.chest, 'slash', 34 * size);
  land(1);
  await stage.wait(340);
}

// ---- 長青門 ----

const rejuvenate: Show = async (cue) => {
  const { stage, fx, actor } = cue;
  fx.sigil(feet(actor), 'heal', 88, 1050);
  forms.infuse(fx, actor, 'vine', 5, 900);
  void chant(cue, 700);
  await stage.wait(480);
  fx.lift('leaf', 'vine', feet(actor), 9, 44, 130);
  await stage.wait(520);
};

const vineBind: Show = async (cue) => {
  const { stage, fx, target, land } = cue;
  await chant(cue, 340, 'invoke');
  await command(cue);
  schools.vines(fx, target, true);
  await stage.wait(170);
  land(1);
  await stage.wait(60);
  void stage.pose(target, 'dizzy', 160);
  await stage.wait(380);
};

// ---- 滄瀾宗 ----

/** 浪由身後湧來，一道接一道；每道浪結算幾段 */
async function surf(cue: Cue, waves: number, height: number): Promise<void> {
  const { stage, fx, actor, target, hits, land } = cue;
  const TRAVEL = 430;
  const GAP = 260;
  await chant(cue, 340, 'invoke');
  await command(cue);
  let done = 0;
  await Promise.all(Array.from({ length: waves }, async (_, i) => {
    await stage.wait(i * GAP);
    forms.wave(fx, actor.x - actor.facing * 60, target.x + actor.facing * 40, height * (1 + i * 0.16), TRAVEL, 'water', i % 2 ? 'back' : 'front');
    await stage.wait(TRAVEL * 0.86);
    const until = Math.round((hits * (i + 1)) / waves);
    while (done < until) {
      done += 1;
      land(done / hits);
      if (done < until) await stage.wait(70);
    }
  }));
  await stage.wait(260);
}
const tideSurge: Show = (cue) => surf(cue, Math.min(2, cue.hits), 92);

/** 滄海倒灌：水漫全場，一道遮天巨浪自身後立起，越過頭頂拍下，海水再繞著對手旋成水龍捲 */
const boundlessWaves: Show = async (cue) => {
  const { stage, fx, actor, target, hits, land } = cue;
  const [RISE, SWEEP, BREAK] = [760, 420, 260];
  const SURGE = 125;
  const total = RISE + SWEEP + BREAK + hits * SURGE;
  forms.sea(fx, 54, total + 420);
  forms.greatWave(fx, actor.x - actor.facing * 170, target.x - actor.facing * 120, 372, RISE, SWEEP, BREAK);
  // 人隨水勢浮起
  void stage.tween(RISE, (t) => {
    actor.lift = 38 * t * t * (3 - 2 * t);
  });
  await chant(cue, RISE - 90, 'invoke');
  await command(cue);
  await stage.wait(SWEEP + BREAK * 0.45);
  stage.shake(7, { x: 0, y: 1 });
  void stage.tween(700, (t) => {
    actor.lift = 38 * (1 - t);
  });
  forms.whirl(fx, target, 330, hits * SURGE + 520);
  await stage.wait(110);
  for (let i = 0; i < hits; i++) {
    land((i + 1) / hits);
    await stage.wait(SURGE);
  }
  await stage.wait(380);
};

// ---- 烈陽谷 ----

const blazingBody: Show = async (cue) => {
  const { stage, fx, actor } = cue;
  void stage.pose(actor, cue.beast ? 'raise' : 'brace', 240, 'gather');
  void stage.billow(actor, 1, 300);
  await stage.wait(240);
  forms.flames(fx, actor.x, 150, 168, 900, 8);
  forms.infuse(fx, actor, 'fire', 4, 800);
  fx.decal('scorch', feet(actor), 'fire', 58);
  await stage.wait(420);
  void stage.pose(actor, cue.beast ? 'release' : 'open', 220);
  void stage.billow(actor, 0, 400);
  await stage.wait(420);
};

// ---- 鎮嶽門 ----

const petrify: Show = async (cue) => {
  const { stage, fx, target } = cue;
  await chant(cue, 340, 'invoke');
  await command(cue);
  fx.sigil(feet(target), 'spike', 88, 1100);
  void stage.pose(target, 'hurt', 260);
  void stage.coat(target, 'stone', 420, 640);
  await stage.wait(1080);
  fx.spray('rock', 'spike', target.chest, 8, { speed: [0.05, 0.2], gravity: 0.001, size: [2, 4.5], life: [380, 620] });
  await stage.wait(220);
};

// ---- 太白劍宮 ----

const swordQi: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const flight = { head: schools.swordArc, size: 1.25, arch: 0 };
  if (actor.weapon) {
    // 原地撩劍，劍氣隨劍勢脫刃而出
    await Promise.all([stage.pose(actor, 'coil', 280, 'gather'), stage.gather(actor, 'slash', 340, 5)]);
    void stage.billow(actor, 0, 260);
    await stage.pose(actor, 'slashUp', 90, 'snap');
    void stage.pose(actor, 'followUp', 140);
    await stage.projectile({ x: actor.x + actor.facing * 78, y: actor.chest.y - 4 }, target.chest, 'slash', 260, { ...flight, formed: true });
  } else {
    const [slot] = stage.orbit(actor, 1);
    await muster(cue, { count: 1, forming: 340, slots: [slot!], shape: flight });
    await stage.projectile(slot!, target.chest, 'slash', 250, { ...flight, formed: true });
  }
  schools.slash(fx, target.chest, actor.facing, 1);
  land(1);
  await stage.wait(260);
};

const myriadSwords: Show = async (cue) => {
  const { stage, fx, actor, target, hits, land } = cue;
  // 劍在身後上方排成三列，前後錯落；每一段由數柄同時命中
  const count = Math.min(15, Math.max(9, hits * 2));
  const FORMING = 520;
  const BEAT = 62;
  const slots = Array.from({ length: count }, (_, i): Point => {
    const [row, column] = [i % 3, Math.floor(i / 3)];
    return { x: actor.x + actor.facing * (66 - column * 58 - row * 17), y: 62 + row * 42 + column * 7 };
  });
  slots.forEach((at, i) => void stage.wait(i * 26).then(() => schools.conjure(fx, at, target.chest, 'slash', 260, FORMING + 160 + i * (BEAT - 26), { size: 0.82 }, 1)));
  await chant(cue, FORMING + 60, 'seal');
  await command(cue);
  await Promise.all(slots.map(async (from, i) => {
    await stage.wait(i * BEAT);
    await stage.projectile(from, { x: target.x, y: target.chest.y + ((i * 37) % 80) - 34 }, 'slash', 230, { formed: true, size: 0.82, arch: 0 });
    const before = Math.floor((i * hits) / count);
    const after = Math.floor(((i + 1) * hits) / count);
    if (after > before) land(after / hits);
  }));
  await stage.wait(220);
};

// ---- 無相魔宗 ----

const FIVE: EffectStyle[] = ['slash', 'vine', 'water', 'fire', 'spike'];

const fiveElements: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const slot = above(actor, 92, 40, actor.facing);
  const LIFE = 820;
  forms.fiveOrbs(fx, above(actor, 88, 0), slot, 84, LIFE, LIFE - 220);
  await chant(cue, LIFE - 60);
  await command(cue);
  // 五色氣勁散開又合攏，同時打在一點上
  await Promise.all(FIVE.map((style, i) => stage.projectile(slot, target.chest, style, 280, { head: schools.qi, formed: true, arch: (i - 2) * 34 })));
  FIVE.forEach((style, i) => fx.spray('dot', style, target.chest, 2, { direction: (i / 5) * Math.PI * 2, spread: 0.7, speed: [0.12, 0.26], size: [5, 8] }));
  land(1);
  await stage.wait(300);
};

const heavenlyForm: Show = async (cue) => {
  const { stage, fx, actor } = cue;
  await stage.pose(actor, cue.beast ? 'raise' : 'seal', 260, 'gather');
  stage.avatar(actor, 1350);
  void stage.billow(actor, 1, 500);
  fx.threads(feet(actor), 'spark', 5, 1100);
  await stage.wait(1050);
  void stage.billow(actor, 0, 300);
  await stage.wait(260);
};

// ---- 九霄雷宮 ----

const palmThunder: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const at = above(actor, 104, 30, actor.facing);
  schools.gather(fx, () => at, 'bolt', 380, 5, 0.7);
  // 電光在半空聚成一團，愈跳愈密、愈粗
  for (let i = 0; i < 12; i++) {
    const [angle, reach] = [i * 2.3, 24 + i * 1.6];
    schools.arc(fx, { x: at.x + Math.cos(angle) * reach, y: at.y + Math.sin(angle) * reach }, { x: at.x - Math.cos(angle + 0.5) * reach, y: at.y - Math.sin(angle + 0.5) * reach }, 130, 90 + i * 36, 3 + i * 0.35);
  }
  await chant(cue, 470);
  await command(cue);
  schools.spark(fx, at, target.chest, 330, 0, 28);
  await stage.wait(50);
  // 電勁透體，再從腳下竄入地面
  for (const side of [-1, 1]) schools.arc(fx, target.chest, { x: target.x + side * 52, y: GROUND + 6 }, 230, 60, 7);
  fx.decal('scorch', feet(target), 'bolt', 74);
  land(1);
  await stage.wait(320);
};

const thunderStep: Show = async (cue) => {
  const { stage, fx, actor } = cue;
  await stage.pose(actor, 'coil', 160, 'gather');
  // 身化電光，在場中閃了兩處再回到原位
  let last = { ...actor.chest };
  for (const offset of [150, -70, 0]) {
    schools.arc(fx, { x: actor.x, y: GROUND }, { x: actor.x + 8, y: actor.chest.y - 60 }, 190, 0, 14);
    actor.opacity = 0;
    await stage.wait(70);
    actor.x = actor.home + actor.facing * offset;
    const next = { x: actor.x, y: last.y };
    schools.spark(fx, last, next, 260, 0, 17);
    fx.decal('scorch', feet(actor), 'bolt', 46);
    last = next;
    actor.opacity = 1;
    void stage.pose(actor, offset ? 'dash' : 'idle', 90, 'snap');
    fx.spray('streak', 'bolt', { x: actor.x, y: GROUND }, 3, { direction: -Math.PI / 2, spread: 2.2, speed: [0.1, 0.28] });
    await stage.wait(110);
  }
  schools.aura(fx, actor, 'bolt', 4);
  await stage.wait(320);
};

// ---- 凌霜閣 ----

const iceSeal: Show = async (cue) => {
  const { stage, fx, target } = cue;
  await chant(cue, 360);
  await command(cue);
  fx.decal('frost', feet(target), 'ice', 72);
  void stage.pose(target, 'stand', 160);
  forms.iceTomb(fx, target, 1080);
  void stage.coat(target, 'ice', 260, 640, 0.45);
  await stage.wait(1000);
  fx.spray('flake', 'ice', target.chest, 9, { gravity: 0.0002, size: [2, 4.5], life: [400, 720] });
  await stage.wait(220);
};

// ---- 金剛寺 ----

/** 對手身後拔起一座孤峰；一拳貫穿，人倒飛，山從中裂開 */
const crushingFist: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const { facing } = actor;
  const COCK = 430;
  await closeQuarters(cue, 340, async () => {
    forms.sunder(fx, target.x + facing * 70, facing, COCK + 60);
    fx.lift('rock', 'spike', feet(actor), 6, 90, 5);
    await stage.pose(actor, cue.beast ? 'coil' : 'draw', 240, 'gather');
    await stage.wait(COCK - 240);
    await stage.pose(actor, cue.beast ? 'pounce' : 'smash', 60, 'snap');
    const fist = { x: target.x - facing * 26, y: target.chest.y };
    forms.shockwave(fx, fist, facing, 230);
    forms.rupture(fx, target.x - facing * 10, target.x + facing * 260, 260);
    stage.shake(10, { x: facing, y: 0.3 });
    land(1);
    // 整個人被打得離地倒飛
    void stage.move(target, target.x + facing * 118, 330);
    void stage.leap(target, 34, 330);
  });
  await stage.wait(720);
};

/** 一口血噴在自己拳上，低頭整個人撞過去；血燒滾時一撞分成幾記 */
const recklessRam: Show = async (cue) => {
  const { stage, fx, actor, target, land, hits } = cue;
  const { facing } = actor;
  const count = Math.max(1, hits);
  fx.spray('drop', 'blood', actor.chest, 12, { direction: facing > 0 ? -0.5 : Math.PI + 0.5, spread: 1.1, speed: [0.12, 0.36], gravity: 0.0009, size: [2, 5], life: [360, 640] });
  stage.flash(actor);
  await closeQuarters(cue, 300, async () => {
    for (let i = 0; i < count; i++) {
      await stage.pose(actor, cue.beast ? 'pounce' : i % 2 ? 'cross' : 'smash', 70, 'snap');
      forms.shockwave(fx, { x: target.x - facing * 30, y: target.chest.y + i * 12 }, facing, count > 1 ? 130 : 200);
      stage.shake(count > 1 ? 5 : 9, { x: facing, y: 0.2 });
      land((i + 1) / count);
      if (i < count - 1) {
        await stage.wait(110);
        await stage.pose(actor, 'draw', 90);
      }
    }
    void stage.move(target, target.x + facing * 84, 280);
  });
  await stage.wait(420);
};

/** 一腳抬起，落下時地面一路裂到對手腳下；身形愈高裂得愈寬 */
const mountainTread: Show = async (cue) => {
  const { stage, fx, actor, target, land, hits } = cue;
  const { facing, stature } = actor;
  const count = Math.max(1, hits);
  await stage.pose(actor, cue.beast ? 'raise' : 'kick', 300, 'gather');
  await stage.wait(120);
  for (let i = 0; i < count; i++) {
    void stage.pose(actor, cue.beast ? 'slam' : 'brace', 70, 'snap');
    fx.decal('crack', feet(actor), 'spike', 90 + stature * 26);
    fx.ring(feet(actor), 'spike', 120 + stature * 50, { flat: 0.24, layer: 'ground', life: 480 });
    forms.rupture(fx, actor.x + facing * 30, target.x + facing * (20 + stature * 30), 230);
    stage.shake(6 + stature * 2, { x: 0, y: 1 });
    await stage.wait(230);
    fx.lift('rock', 'spike', feet(target), 6 + stature * 2, 90, 6);
    void stage.leap(target, 20 + stature * 12, 300);
    land((i + 1) / count);
    await stage.wait(i < count - 1 ? 200 : 460);
  }
};

/** 三根降魔杵接連釘進身前的地裡，排成一道鐵壁 */
const ironWall: Show = async (cue) => {
  const { stage, fx, actor } = cue;
  const [FALL, BEAT, LIFE] = [170, 150, 1500];
  await stage.pose(actor, cue.beast ? 'raise' : 'invoke', 220, 'gather');
  void stage.billow(actor, 1, 200);
  const spots = [{ off: 82, tall: 236 }, { off: 176, tall: 236 }, { off: 129, tall: 286 }];
  spots.forEach(({ off, tall }, i) => forms.vajra(fx, actor.x + actor.facing * off, tall, i * BEAT, FALL, LIFE));
  await stage.wait(FALL);
  for (const [i, { off }] of spots.entries()) {
    const last = i === spots.length - 1;
    const floor = { x: actor.x + actor.facing * off, y: GROUND + 10 };
    fx.decal('crack', floor, 'spike', last ? 120 : 76);
    fx.spray('rock', 'spike', floor, last ? 9 : 5, { direction: -Math.PI / 2, spread: 2.2, speed: [0.14, 0.4], gravity: 0.0013, size: [2.5, 5.5], life: [400, 700] });
    fx.lift('smoke', 'spike', floor, 3, 60, 8);
    stage.shake(last ? 8 : 4, { x: 0, y: 1 });
    if (!last) await stage.wait(BEAT);
  }
  void stage.pose(actor, cue.beast ? 'slam' : 'guard', 110, 'snap');
  void stage.billow(actor, 0, 260);
  void stage.coat(actor, 'bronze', 200, 640, 0.5);
  await stage.wait(LIFE - FALL - BEAT * 2 - 120);
};

// ---- 丹鼎閣 ----

const hearth = ({ x, facing }: Actor): Point => ({ x: x + facing * 84, y: GROUND - 58 });

const callPillSpirit: Show = async (cue) => {
  const { stage, fx, actor } = cue;
  const at = hearth(actor);
  const OPEN = 640;
  forms.cauldron(fx, at, 1420, OPEN);
  await chant(cue, OPEN);
  await command(cue, 'invoke');
  const mouth = { x: at.x, y: at.y - 26 };
  fx.spray('flame', 'fire', mouth, 5, { direction: -Math.PI / 2, spread: 0.9, speed: [0.06, 0.16], gravity: -0.0001, size: [2.5, 4.5] });
  // 丹靈躍出鼎口，越過頭頂落到身後
  await stage.projectile(mouth, stage.minionAt(actor.side, 0), 'fire', 520, { arch: 210, size: 1.3, layer: 'back' });
  schools.gather(fx, () => stage.minionAt(actor.side, 0), 'fire', 240, 4, 0.5);
  await stage.wait(260);
};

const temperedFlame: Show = async (cue) => {
  const { stage, fx, actor } = cue;
  const OPEN = 420;
  forms.cauldron(fx, hearth(actor), 1500, OPEN);
  await chant(cue, OPEN);
  forms.infuse(fx, actor, 'fire', 5, 860);
  await stage.wait(780);
  fx.ring(actor.chest, 'fire', 72, { life: 380 });
  schools.aura(fx, actor, 'fire', 6);
  await stage.wait(360);
};

/** 召喚物捨身相撲，在對手身上炸開 */
async function detonate(cue: Cue, after: () => void): Promise<void> {
  const { stage, actor, land } = cue;
  await chant(cue, 340);
  void command(cue);
  await stage.sacrifice(actor.side, 380);
  after();
  land(1);
  await stage.wait(420);
}

// ---- 太清神宮 ----

const mindSpike: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  forms.closeIn(fx, brow(actor), 'mind', 54, 3, 80);
  await chant(cue, 420);
  await command(cue);
  forms.psychicNeedle(fx, brow(actor), brow(target), 130);
  await stage.wait(120);
  fx.ring(brow(target), 'mind', 46, { life: 380 });
  land(1);
  await stage.wait(300);
};

const soulSeize: Show = async (cue) => {
  const { stage, fx, actor, target } = cue;
  forms.eye(fx, above(actor, 132, 20, actor.facing), 62, 1500);
  await chant(cue, 560);
  await command(cue);
  forms.closeIn(fx, brow(target), 'mind', 96, 4);
  forms.siphon(fx, brow(target), above(actor, 132, 20, actor.facing), 'mind', 6, 700);
  await stage.wait(300);
  afflict(cue);
  await stage.wait(560);
};

// ---- 千蠱門 ----

const boneVenom: Show = async (cue) => {
  const { stage, fx, target, land } = cue;
  const slots = stage.orbit(cue.actor, 3);
  await muster(cue, { count: 3, forming: 380, slots, beat: 60 });
  await Promise.all(slots.map(async (from, i) => {
    await stage.wait(i * 60);
    await stage.projectile(from, { x: target.x, y: target.chest.y + (i - 1) * 22 }, 'poison', 280, { formed: true });
  }));
  fx.lift('smoke', 'poison', feet(target), 4, 30, 120);
  land(1);
  await stage.wait(280);
};

const venomSwarm: Show = async (cue) => {
  const { stage, fx, actor, target } = cue;
  const at = above(actor, 96, 20, actor.facing);
  schools.gather(fx, () => at, 'poison', 420, 5, 0.8);
  fx.spray('smoke', 'poison', at, 4, { speed: [0.01, 0.04], gravity: 0, size: [9, 14], life: [600, 900] });
  await chant(cue, 440);
  await command(cue);
  forms.swarm(fx, at, target.chest, 26, 620, 1500);
  await stage.wait(620);
  afflict(cue);
  await stage.wait(700);
};

// ---- 殘劍谷 ----

const brokenSlash: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  if (!actor.weapon) return shards(cue, 1);
  // 先以血餵劍
  forms.siphon(fx, actor.chest, actor.tip, 'blood', 7, 380);
  await closeQuarters(cue, 380, async () => {
    await stage.pose(actor, 'slashUp', 80, 'snap');
    const { x, y } = target.chest;
    forms.greatStroke(fx, { x: x - actor.facing * 84, y: y + 78 }, { x: x + actor.facing * 82, y: y - 74 }, actor.facing * -22, 'slash', { width: 15, broken: true });
    fx.spray('shard', 'slash', target.chest, 8, { speed: [0.1, 0.34], gravity: 0.0009 });
    fx.spray('blot', 'blood', target.chest, 4, { gravity: 0.0008 });
    land(1);
    await stage.pose(actor, 'followUp', 130);
  });
  await stage.wait(200);
};

/** 數柄斷劍懸起，各繞一道弧追向對手 */
async function shards(cue: Cue, count: number): Promise<void> {
  const { stage, actor, target, hits, land } = cue;
  const slots = stage.orbit(actor, count);
  const shape = { head: schools.brokenSword, size: count > 1 ? 1.05 : 1.5 };
  await muster(cue, { count, forming: 380, slots, shape, beat: 170 });
  await Promise.all(slots.map(async (from, i) => {
    await stage.wait(i * 170);
    await stage.projectile(from, target.chest, 'slash', 300, { ...shape, formed: true, arch: [70, -46, 104][i % 3]! });
    schools.scar(cue.fx, target.chest, 'slash', 58, [0.7, -0.6, 0.1][i % 3]!);
    land(Math.min(1, (i + 1) / Math.max(count, hits)));
  }));
  await stage.wait(220);
}
const soulChaser: Show = (cue) => shards(cue, Math.min(6, cue.hits));

// ---- 萬魂殿 ----

const soulBite: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const [slot] = stage.orbit(actor, 1);
  const shape = { head: schools.wraithHead, size: 1.5 };
  await muster(cue, { count: 1, forming: 420, slots: [slot!], shape });
  await stage.projectile(slot!, target.chest, 'soul', 340, { ...shape, formed: true });
  land(1);
  // 咬下的一縷神魂帶回來
  forms.siphon(fx, brow(target), actor.chest, 'soul', 7, 620);
  await stage.wait(560);
};

const soulLock: Show = async (cue) => {
  const { stage, fx, target } = cue;
  await chant(cue, 360);
  await command(cue);
  forms.chains(fx, target, 1200);
  await stage.wait(340);
  stage.buckle(target, 'dizzy', 0.5);
  void stage.pose(target, 'dizzy', 140);
  fx.ring(target.chest, 'soul', 58, { life: 320 });
  await stage.wait(760);
};

// ---- 血煞宗 ----

const bloodBlade: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const [slot] = stage.orbit(actor, 1);
  forms.siphon(fx, actor.chest, slot!, 'blood', 9, 420);
  await muster(cue, { count: 1, forming: 460, slots: [slot!], shape: { size: 1.7 } });
  await stage.projectile(slot!, target.chest, 'blood', 260, { formed: true, size: 1.7 });
  schools.scar(fx, target.chest, 'blood', 78, 0.7);
  land(1);
  await stage.wait(280);
};

const bloodRite: Show = async (cue) => {
  const { stage, fx, actor } = cue;
  fx.sigil(feet(actor), 'blood', 104, 1350);
  void stage.pose(actor, cue.beast ? 'raise' : 'seal', 220, 'gather');
  void stage.billow(actor, 1, 500);
  forms.siphon(fx, actor.chest, feet(actor), 'blood', 7, 420);
  fx.decal('stain', feet(actor), 'blood', 62);
  await stage.wait(400);
  forms.infuse(fx, actor, 'blood', 6, 860);
  await stage.wait(700);
  void stage.pose(actor, cue.beast ? 'release' : 'open', 200);
  void stage.billow(actor, 0, 300);
  await stage.wait(300);
};

// ---- 合歡宗 ----

const beguile: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const from = above(actor, 40, 30, actor.facing);
  void stage.pose(actor, cue.beast ? 'raise' : 'open', 300, 'gather');
  await stage.billow(actor, 1, 380);
  void command(cue);
  petals(fx, from, target.chest, 20, 520);
  forms.river(fx, from, { x: target.x + actor.facing * 40, y: target.chest.y - 10 }, 'charm', 16, 420, 760, 4);
  await stage.wait(440);
  land(1);
  await stage.wait(60);
  void stage.pose(target, 'dizzy', 180);
  await stage.wait(360);
};

const heartChaos: Show = async (cue) => {
  const { stage, fx, target, land } = cue;
  await chant(cue, 360);
  await command(cue);
  forms.bindThreads(fx, target, 'charm', 1050);
  await stage.wait(460);
  land(1);
  await stage.wait(80);
  void stage.pose(target, 'dizzy', 180);
  await stage.wait(420);
};

// ---- 屍陰宗 ----

/** 符紙落地，枯手次第破土 */
async function exhume(cue: Cue, hands: number): Promise<void> {
  const { stage, fx, actor } = cue;
  const [slot] = stage.orbit(actor, 1);
  const talismans = Math.min(3, Math.ceil(hands / 2));
  const graves = Array.from({ length: talismans }, (_, i): Point => ({ x: actor.x - actor.facing * (96 + i * 56), y: GROUND + 4 }));
  for (const grave of graves) schools.conjure(fx, slot!, grave, 'corpse', 340, 460);
  await chant(cue, 400);
  await command(cue, 'invoke');
  await Promise.all(graves.map((grave) => stage.projectile(slot!, grave, 'corpse', 240, { formed: true, arch: 40 })));
  for (const grave of graves) {
    fx.decal('crack', grave, 'corpse', 52);
    fx.lift('smoke', 'corpse', grave, 3, 40, 10);
  }
  for (let i = 0; i < hands; i++) forms.graveHand(fx, actor.x - actor.facing * (74 + i * (150 / hands) + (i % 2) * 14), GROUND + (i % 2 ? 14 : 2), actor.facing, 760, i * 90);
  stage.shake(1.6, { x: 0, y: 1 });
  await stage.wait(700 + hands * 50);
}
const raiseCorpse: Show = (cue) => exhume(cue, 2);

const corpseBlast: Show = (cue) => detonate(cue, () => {
  const { fx, target } = cue;
  fx.bleed(target.chest, 'corpse', 160);
  fx.spray('blot', 'corpse', target.chest, 12, { speed: [0.1, 0.36], gravity: 0.0008, size: [2, 5.5], life: [360, 640] });
  fx.lift('smoke', 'corpse', target.chest, 6, 60, 60);
  fx.decal('stain', feet(target), 'corpse', 70);
});

export const REPERTOIRE: Partial<Record<string, Show>> = {
  ...ultimates,
  goldenBell, goldSlash,
  rejuvenate, vineBind,
  tideSurge, boundlessWaves,
  blazingBody,
  petrify,
  swordQi, myriadSwords,
  fiveElements, heavenlyForm,
  palmThunder, thunderStep,
  iceSeal,
  crushingFist, ironWall, recklessRam, mountainTread,
  callPillSpirit, temperedFlame,
  mindSpike, soulSeize,
  boneVenom, venomSwarm,
  brokenSlash, soulChaser,
  soulBite, soulLock,
  bloodBlade, bloodRite,
  beguile, heartChaos,
  raiseCorpse, corpseBlast,
};
