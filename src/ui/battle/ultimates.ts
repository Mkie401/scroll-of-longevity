import type { Point } from './camera';
import { GROUND, above, brow, chant, command, feet, petals, type Show } from './cue';
import * as forms from './forms';
import { TONES, type EffectStyle } from './palette';
import { STAGE } from './scene';
import * as schools from './schools';
import * as spectacle from './spectacle';

/**
 * 各宗的真傳絕招。共同的節奏：天地變色、巨象成形、停一息、一擊、餘勢；
 * 每一招都要動到整個場地，彼此不用同一種巨象。內門與外門的技法在 repertoire.ts，刻意收斂。
 */

const { width: WIDTH } = STAGE;
/** 天色：墨、焦、寒、毒、血、魂、幽 */
const SKY = { ink: '#1d2024', ember: '#3a1712', frost: '#26404d', venom: '#222a17', blood: '#2c0f10', soul: '#12211f', mind: '#1b2036', rose: '#3b1c28' };
/** 巨象落定時全場的震動 */
const quake = { x: 0, y: 1 };

/** 庚金宗：天幕裂開，遮天巨劍自裂口斬落 */
export const goldRend: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const [DROP, FALL] = [980, 120];
  const x = target.x + actor.facing * 18;
  spectacle.dusk(fx, SKY.ink, 0.62, 2500);
  spectacle.rift(fx, x, 58, 300, 2150);
  void stage.wait(240).then(() => spectacle.skySword(fx, x, DROP - 240, FALL, 1750));
  await chant(cue, 860, 'invoke');
  await command(cue);
  await stage.wait(DROP + FALL - 960);
  forms.rupture(fx, target.x, target.x + 330, 260);
  forms.rupture(fx, target.x, target.x - 330, 260);
  spectacle.groundBlast(fx, target.x, 'slash');
  fx.decal('crack', feet(target), 'slash', 150);
  stage.shake(12, quake);
  land(1);
  void stage.pose(target, 'down', 140, 'snap');
  await stage.wait(980);
};

/** 長青門：萬物先枯，巨木拔地參天，春色一路漫過全場 */
export const witheredSpring: Show = async (cue) => {
  const { stage, fx, actor } = cue;
  const LIFE = 2700;
  const root = { x: actor.x - actor.facing * 74, y: GROUND + 4 };
  spectacle.dusk(fx, '#4a4334', 0.5, 1150);
  forms.tree(spectacle.grand(fx, root, 1.75), actor, LIFE, 760, 6);
  void chant(cue, 1250, 'invoke');
  await stage.wait(620);
  spectacle.meadow(fx, root.x, 0, LIFE - 620);
  await stage.wait(320);
  schools.blessing(fx, actor, 'heal', 900);
  for (let i = 0; i < 5; i++) {
    for (let k = 0; k < 9; k++) {
      fx.emit(k % 3 ? 'petal' : 'leaf', k % 3 ? 'charm' : 'vine', { x: fx.rng.range(0, WIDTH), y: fx.rng.range(-30, 170) }, { vx: actor.facing * fx.rng.range(0.03, 0.1), vy: fx.rng.range(0.06, 0.13), life: fx.rng.range(1100, 1700), size: fx.rng.range(3, 5.4) });
    }
    await stage.wait(200);
  }
  await stage.wait(560);
};

/** 烈陽谷：大日壓境而落，全場化為火海 */
export const scorchHeaven: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const [DROP, FALL] = [1040, 260];
  spectacle.dusk(fx, SKY.ember, 0.6, 2700);
  const from = { x: target.x - actor.facing * 190, y: 116 };
  spectacle.fallenSun(fx, from, { x: target.x, y: GROUND - 70 }, 112, DROP, FALL);
  fx.lift('flame', 'fire', { x: WIDTH / 2, y: GROUND }, 16, WIDTH / 2, 20);
  await chant(cue, DROP - 100, 'invoke');
  await command(cue);
  await stage.wait(FALL);
  for (const [i, off] of [0, 170, -170, 340, -340, 520, -520].entries()) {
    const x = target.x + off;
    if (x < -80 || x > WIDTH + 80) continue;
    const near = off === 0;
    void stage.wait(i * 34).then(() => forms.flames(fx, x, near ? 230 : 190, near ? 330 : 190 - Math.abs(off) * 0.12, 1120 - i * 40, near ? 11 : 7));
  }
  spectacle.groundBlast(fx, target.x, 'fire');
  fx.decal('scorch', feet(target), 'fire', 150);
  stage.shake(11, quake);
  land(1);
  await stage.wait(1080);
};

/** 鎮嶽門：群峰合圍，一座山嶽連根而起，壓在對手頭上 */
export const mountainCrush: Show = async (cue) => {
  const { stage, fx, target, land } = cue;
  const [HANG, FALL, LIFE] = [900, 190, 2150];
  spectacle.dusk(fx, '#2b241a', 0.5, 2500);
  spectacle.peaks(fx, [{ x: target.x - 270, size: 0.62, delay: 0 }, { x: target.x + 260, size: 0.7, delay: 130 }, { x: target.x - 400, size: 0.44, delay: 230 }, { x: target.x + 400, size: 0.5, delay: 300 }], 2350);
  void stage.wait(260).then(() => spectacle.mountainFall(fx, target.x, GROUND - 122 * target.look.scale, { hang: HANG - 260, fall: FALL, life: LIFE - 260 }));
  stage.shake(3, quake);
  await chant(cue, HANG - 90, 'invoke');
  await command(cue);
  await stage.wait(FALL);
  void stage.pose(target, 'down', 110, 'snap');
  forms.rupture(fx, target.x, target.x + 300, 240);
  forms.rupture(fx, target.x, target.x - 300, 240);
  spectacle.groundBlast(fx, target.x, 'spike');
  fx.decal('crack', feet(target), 'spike', 160);
  stage.shake(13, quake);
  land(1);
  await stage.wait(1050);
};

/** 太白劍宮：萬籟俱寂，只出一劍；劍過之後，整幅天地才沿劍痕錯開 */
export const oneSword: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const { facing } = actor;
  const at = above(actor, 128, 16, facing);
  const flight = { size: 2.3 };
  spectacle.dusk(fx, SKY.ink, 0.78, 2500);
  schools.conjure(fx, at, target.chest, 'slash', 700, 1010, flight, 9);
  forms.enso(fx, at, 92, 1080);
  await chant(cue, 850);
  // 出劍前的一息靜止
  await stage.wait(90);
  await command(cue);
  const slope = (target.chest.y - at.y) / (target.x - at.x);
  const along = (x: number): Point => ({ x, y: at.y + slope * (x - at.x) });
  schools.launch(fx, at, along(target.x + facing * 460), 'slash', 150, { ...flight, formed: true, arch: 0 });
  forms.hairline(fx, along(at.x - facing * 260), along(target.x + facing * 460), 40, 520);
  // 劍已過身，天地還沒反應過來
  await stage.wait(430);
  spectacle.sever(fx, along(at.x), along(target.x), 520, 900);
  await stage.wait(70);
  stage.shake(5, { x: facing, y: slope });
  land(1);
  await stage.wait(980);
};

/** 無相魔宗：五行萬象輪番碾過，盡數歸於虛無 */
export const formlessArt: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const center = above(actor, 22);
  spectacle.dusk(fx, SKY.ink, 0.66, 3000);
  forms.enso(fx, center, 150, 1250);
  forms.fiveOrbs(fx, center, center, 150, 900, 640);
  void stage.pose(actor, cue.beast ? 'raise' : 'open', 300, 'gather');
  await stage.billow(actor, 1, 640);
  void command(cue);
  // 金木水火土各現一瞬
  schools.launch(fx, { x: target.x - actor.facing * 60, y: -30 }, target.chest, 'slash', 170, { formed: true, size: 2.4, arch: 0 });
  await stage.wait(130);
  schools.vines(fx, target, true);
  await stage.wait(130);
  forms.wave(fx, target.x - actor.facing * 230, target.x + actor.facing * 60, 190, 340, 'water');
  await stage.wait(130);
  forms.flames(fx, target.x, 220, 250, 620, 9);
  await stage.wait(130);
  schools.pillars(spectacle.grand(fx, feet(target), 1.5), target, true);
  stage.shake(5, quake);
  await stage.wait(200);
  const [COLLAPSE, LIFE] = [620, 900];
  spectacle.hollow(fx, target, 150, COLLAPSE, LIFE);
  await stage.wait(LIFE - 40);
  const FIVE: EffectStyle[] = ['slash', 'vine', 'water', 'fire', 'spike'];
  FIVE.forEach((style, i) => fx.spray('streak', style, target.chest, 5, { direction: (i / 5) * Math.PI * 2, spread: 0.9, speed: [0.3, 0.8], size: [3, 6], life: [300, 520] }));
  spectacle.crackle(fx, target.chest, 230, 9, fx.palette.night ? '#e4dcc8' : '#17161a');
  fx.ring(target.chest, 'spark', 330, { life: 460, width: 5 });
  stage.shake(11, quake);
  land(1);
  await stage.wait(620);
};

/** 九霄雷宮：黑雲壓滿全天，八道雷一路劈來，第九道才是真雷 */
export const ninthThunder: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const { facing } = actor;
  spectacle.dusk(fx, '#16171f', 0.72, 3000);
  for (const [i, x] of [target.x, target.x - facing * 330, target.x - facing * 640, target.x + facing * 260].entries()) forms.stormCloud(spectacle.grand(fx, { x, y: 20 }, 1.5), x, 56 + (i % 2) * 12, 2750);
  await chant(cue, 620, 'invoke');
  schools.arc(fx, { x: 120, y: 60 }, { x: 420, y: 88 }, 240, 0, 8);
  schools.arc(fx, { x: 960, y: 50 }, { x: 640, y: 84 }, 240, 110, 9);
  await stage.wait(220);
  await command(cue);
  // 雷自施法者身前步步逼近，最後兩道夾住對手
  const span = target.x - facing * 74 - (actor.x + facing * 118);
  for (let i = 0; i < 8; i++) {
    const x = i < 6 ? actor.x + facing * 118 + (span * i) / 5 : target.x + facing * (i === 6 ? 92 : -58);
    schools.lightning(fx, { ...target, x }, false);
    stage.shake(3 + i * 0.4, quake);
    await stage.wait(i < 5 ? 82 : 62);
  }
  await stage.wait(330);
  const pillar = spectacle.grand(fx, { x: target.x, y: GROUND }, 1.9);
  schools.lightning(pillar, target, true);
  await stage.wait(40);
  spectacle.groundBlast(fx, target.x, 'bolt');
  for (const side of [-1, 1]) for (const reach of [150, 260]) schools.arc(fx, { x: target.x, y: GROUND + 8 }, { x: target.x + side * reach, y: GROUND + 14 }, 340, 40, 9);
  forms.rupture(fx, target.x, target.x + 260, 200);
  forms.rupture(fx, target.x, target.x - 260, 200);
  stage.shake(14, quake);
  land(1);
  await stage.wait(900);
};

/** 凌霜閣：寒氣漫過全場，冰峰一路長到對手身上，再齊聲碎裂 */
export const frozenWorld: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const [TRAVEL, SHATTER] = [560, 1120];
  spectacle.dusk(fx, SKY.frost, 0.55, 2700);
  for (let i = 0; i < 40; i++) fx.emit('flake', 'ice', { x: fx.rng.range(0, WIDTH), y: fx.rng.range(-60, 260) }, { vx: actor.facing * fx.rng.range(0.03, 0.12), vy: fx.rng.range(0.05, 0.12), age: -fx.rng.range(0, 500), life: fx.rng.range(1300, 2000), size: fx.rng.range(3, 6.5) });
  await chant(cue, 560, 'invoke');
  await command(cue);
  spectacle.glacier(fx, actor.x + actor.facing * 60, target.x, TRAVEL, SHATTER);
  await stage.wait(TRAVEL * 0.72);
  void stage.coat(target, 'ice', 160, SHATTER - TRAVEL - 60, 0.6);
  stage.shake(4, quake);
  await stage.wait(SHATTER - TRAVEL * 0.72);
  spectacle.groundBlast(fx, target.x, 'ice');
  fx.ring(target.chest, 'ice', 260, { life: 460, width: 5 });
  stage.shake(11, quake);
  land(1);
  await stage.wait(820);
};

/** 金剛寺：躍起震地，身化古銅；火輪中現出三目六臂的忿怒明王 */
export const tyrantBody: Show = async (cue) => {
  const { stage, fx, actor } = cue;
  const LIFE = 1800;
  spectacle.dusk(fx, '#2a2017', 0.6, 2500);
  await stage.pose(actor, 'coil', 240, 'gather');
  void stage.pose(actor, cue.beast ? 'raise' : 'loom', 200);
  await stage.leap(actor, 74, 350);
  void stage.pose(actor, cue.beast ? 'slam' : 'brace', 70, 'snap');
  stage.shake(11, quake);
  forms.rupture(fx, actor.x, actor.x + 300, 220);
  forms.rupture(fx, actor.x, actor.x - 300, 220);
  spectacle.groundBlast(fx, actor.x, 'spike');
  spectacle.mandala(fx, actor.x, 250, LIFE);
  fx.decal('crack', feet(actor), 'spike', 150);
  void stage.coat(actor, 'bronze', 260, LIFE - 700, 0.62);
  await stage.wait(160);
  const throne = spectacle.grand(fx, { x: actor.x, y: GROUND }, 1.1);
  forms.halo(throne, { x: actor.x, y: GROUND - 226 }, 128, LIFE - 160);
  forms.wrath(throne, actor.x, LIFE - 160);
  void stage.billow(actor, 1, 300);
  await stage.wait(420);
  // 明王一聲怒喝
  for (const delay of [0, 130, 260]) fx.ring({ x: actor.x, y: GROUND - 250 }, 'spike', 520, { delay, life: 620, width: 5, layer: 'back' });
  stage.shake(6, { x: 1, y: 0.4 });
  await stage.wait(LIFE - 1040);
  void stage.billow(actor, 0, 300);
  await stage.wait(300);
};

/** 丹鼎閣：丹靈引巨鼎罩住對手，煉到極處，鼎開而丹火沖天 */
export const spiritBurst: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const [REFINE, LIFE] = [1020, 1420];
  spectacle.dusk(fx, SKY.ember, 0.55, 2900);
  const urn = spectacle.grand(fx, { x: target.x, y: GROUND + 6 }, 3.1);
  forms.cauldron(urn, { x: target.x, y: GROUND - 54 }, LIFE, REFINE);
  void chant(cue, REFINE - 80, 'invoke');
  stage.shake(4, quake);
  await stage.wait(300);
  await stage.sacrifice(actor.side, 420);
  fx.ring({ x: target.x, y: GROUND - 150 }, 'fire', 190, { life: 360, width: 4 });
  // 鼎身愈震愈急
  for (const power of [2, 3, 4]) {
    stage.shake(power, { x: 1, y: 0.2 });
    await stage.wait((REFINE - 720) / 3);
  }
  await command(cue);
  forms.whirl(fx, target, 400, 1250, 'fire');
  forms.flames(fx, target.x, 330, 210, 900, 11);
  spectacle.groundBlast(fx, target.x, 'fire');
  spectacle.crackle(fx, { x: target.x, y: GROUND - 160 }, 240, 9, fx.palette.night ? '#d79a58' : '#6e2a1c');
  fx.decal('scorch', feet(target), 'fire', 150);
  stage.shake(13, quake);
  land(1);
  await stage.wait(1120);
};

/** 太清神宮：天上睜開遮天巨目，萬道神念自四面八方同時刺下 */
export const thoughtStorm: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const sky = { x: (actor.x + target.x) / 2, y: 128 };
  spectacle.dusk(fx, SKY.mind, 0.66, 2800);
  spectacle.heavenlyEyes(fx, sky, 190, target, 2350);
  await chant(cue, 940);
  forms.closeIn(fx, brow(target), 'mind', 260, 4, 80);
  await stage.wait(180);
  await command(cue);
  const COUNT = 26;
  for (let i = 0; i < COUNT; i++) {
    const angle = Math.PI + (i / (COUNT - 1)) * Math.PI;
    const from = i % 4 === 0 ? sky : { x: target.x + Math.cos(angle) * 420, y: target.chest.y + 40 + Math.sin(angle) * 330 };
    const to = { x: target.x + fx.rng.range(-20, 20), y: target.chest.y + fx.rng.range(-60, 50) };
    void stage.wait(((i * 7) % COUNT) * 17).then(() => forms.psychicNeedle(fx, from, to, 150, 6));
  }
  await stage.wait(COUNT * 17 + 90);
  for (const i of [0, 1, 2, 3]) fx.ring(brow(target), 'mind', 120 + i * 100, { delay: i * 70, life: 560, width: 4 });
  spectacle.crackle(fx, brow(target), 170, 8, fx.palette.night ? '#bfc7da' : '#20263d');
  stage.shake(9, { x: 1, y: 0.3 });
  land(1);
  await stage.wait(840);
};

/** 千蠱門：百丈蜈蚣自對手身後破土，一口咬下，積毒盡數爆開 */
export const venomBurst: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const { facing } = actor;
  const [RISE, BITE] = [620, 150];
  spectacle.dusk(fx, SKY.venom, 0.62, 2900);
  forms.blisters(fx, target, 1250);
  await chant(cue, 380, 'invoke');
  const hole = target.x + facing * 232;
  forms.rupture(fx, hole, hole - facing * 170, 160);
  fx.lift('smoke', 'poison', { x: hole, y: GROUND }, 6, 80, 20);
  stage.shake(6, quake);
  spectacle.centipede(fx, target, facing, { rise: RISE, bite: BITE, life: 1950 });
  void stage.pose(target, 'dizzy', 300);
  await stage.wait(RISE - 20);
  await command(cue);
  await stage.wait(BITE + 10);
  fx.bleed(target.chest, 'poison', 260);
  fx.spray('blot', 'poison', target.chest, 22, { speed: [0.14, 0.6], gravity: 0.0009, size: [3, 8], life: [420, 820] });
  fx.lift('smoke', 'poison', target.chest, 12, 150, 90);
  spectacle.groundBlast(fx, target.x, 'poison');
  fx.decal('stain', feet(target), 'poison', 130);
  stage.shake(12, quake);
  land(1);
  await stage.wait(1080);
};

/** 殘劍谷：滿地斷劍應聲而起，聚成一柄遮天殘劍，連天帶地劈下 */
export const heavenBreaker: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const { facing } = actor;
  const [GATHER, STRIKE, SWING] = [640, 720, 150];
  const pivot = { x: actor.x - facing * 46, y: GROUND - 148 };
  spectacle.dusk(fx, '#201a1b', 0.66, 3200);
  forms.siphon(fx, { x: actor.x, y: GROUND - 20 }, actor.chest, 'blood', 10, 620);
  spectacle.swordGrave(fx, actor.x, GATHER, { x: actor.x - facing * 120, y: 40 });
  void stage.billow(actor, 1, 500);
  await stage.pose(actor, cue.beast ? 'raise' : actor.weapon ? 'coil' : 'seal', 380, 'gather');
  await stage.wait(GATHER - 160);
  spectacle.titanCleave(fx, pivot, facing, { strike: STRIKE, swing: SWING, life: 1950 });
  await stage.wait(160);
  await stage.pose(actor, cue.beast ? 'raise' : actor.weapon ? 'loom' : 'invoke', 360, 'gather');
  await stage.wait(STRIKE - 520 - 40);
  void stage.billow(actor, 0, 260);
  await stage.pose(actor, cue.beast ? 'slam' : actor.weapon ? 'slashDown' : 'bid', 90, 'snap');
  await stage.wait(SWING - 50);
  forms.rupture(fx, actor.x + facing * 120, target.x + facing * 330, 200);
  spectacle.groundBlast(fx, target.x, 'slash');
  fx.spray('shard', 'slash', target.chest, 18, { speed: [0.16, 0.6], gravity: 0.0009, size: [3, 7] });
  fx.decal('crack', feet(target), 'slash', 150);
  stage.shake(13, quake);
  land(1);
  void stage.pose(target, 'down', 140, 'snap');
  await stage.wait(1080);
};

/** 萬魂殿：魂幡遮日，鬼王自幡後現身，百鬼繞天而行 */
export const soulBanner: Show = async (cue) => {
  const { stage, fx, actor } = cue;
  const { facing } = actor;
  const LIFE = 2700;
  spectacle.dusk(fx, SKY.soul, 0.74, LIFE + 200);
  forms.soulFlag(spectacle.grand(fx, { x: actor.x - facing * 66, y: GROUND }, 1.34), actor, LIFE);
  void chant(cue, 1500, 'invoke');
  await stage.wait(520);
  spectacle.ghostKing(fx, { x: WIDTH / 2, y: 212 }, facing, LIFE - 560);
  await stage.wait(420);
  stage.shake(6, { x: 1, y: 0.4 });
  spectacle.procession(fx, { x: actor.x - facing * 60, y: GROUND - 210 }, facing, 15, 0, 1150);
  await stage.wait(900);
  await command(cue);
  await stage.projectile({ x: WIDTH / 2, y: 250 }, stage.minionAt(actor.side, 0), 'soul', 460, { head: schools.wraithHead, size: 1.7, arch: -30 });
  await stage.wait(420);
};

/** 血煞宗：血月當空，血海漫地，九天血河倒灌而下 */
export const bloodRiver: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const { facing } = actor;
  const LIFE = 3000;
  spectacle.dusk(fx, SKY.blood, 0.7, LIFE);
  spectacle.moon(fx, spectacle.ORB, 90, 'blood', LIFE);
  forms.siphon(fx, actor.chest, { x: actor.x, y: GROUND + 10 }, 'blood', 10, 520);
  await stage.wait(180);
  forms.sea(fx, 40, LIFE - 380, 'blood');
  await chant(cue, 700, 'invoke');
  await command(cue);
  const TRAVEL = 480;
  spectacle.cataract(fx, { x: actor.x - facing * 250, y: -50 }, target, 'blood', 124, TRAVEL, 1500);
  await stage.wait(TRAVEL * 0.86);
  fx.spray('drop', 'blood', { x: target.x, y: GROUND - 30 }, 20, { direction: -Math.PI / 2, spread: 2.4, speed: [0.2, 0.62], gravity: 0.0013, size: [3, 7], life: [420, 760] });
  spectacle.groundBlast(fx, target.x, 'blood');
  stage.shake(11, quake);
  land(1);
  await stage.wait(420);
  forms.siphon(fx, target.chest, actor.chest, 'blood', 14, 760);
  await stage.wait(940);
};

/** 合歡宗：回眸一笑，花開如海；對手身後的繁華城闕應聲而傾 */
export const ruinousBeauty: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const FALL = 1180;
  spectacle.dusk(fx, SKY.rose, 0.6, 3000);
  forms.peony(fx, above(actor, 30), 215, 2700);
  void stage.pose(actor, cue.beast ? 'raise' : 'open', 460, 'gather');
  void stage.billow(actor, 1, 900);
  await stage.wait(320);
  spectacle.fallingCity(fx, target.x + actor.facing * 10, FALL - 320, 2350);
  await stage.wait(FALL - 320 - 480);
  petals(fx, above(actor, 60), target.chest, 46, 720);
  await stage.wait(300);
  await command(cue);
  await stage.wait(100);
  stage.shake(7, quake);
  await stage.wait(200);
  land(1);
  void stage.pose(target, 'dizzy', 200);
  for (let i = 0; i < 34; i++) fx.emit('petal', 'charm', { x: target.x + fx.rng.range(-280, 280), y: GROUND - fx.rng.range(20, 260) }, { vx: fx.rng.range(-0.06, 0.06), vy: -fx.rng.range(0.02, 0.12), gravity: 0.0001, age: -fx.rng.range(0, 420), life: fx.rng.range(800, 1300), size: fx.rng.range(3.4, 6.4) });
  fx.lift('smoke', 'charm', { x: target.x, y: GROUND }, 8, 240, 20);
  await stage.wait(1080);
};

/** 屍陰宗：屍月升起，滿場巨手破土，黑壓壓的屍群一齊站起 */
export const corpseTide: Show = async (cue) => {
  const { stage, fx, actor } = cue;
  const { facing } = actor;
  spectacle.dusk(fx, TONES.corpse.deep, 0.72, 2900);
  spectacle.moon(fx, spectacle.ORB, 82, 'corpse', 2900);
  await chant(cue, 560, 'invoke');
  for (const [i, off] of [-150, 40, 250, 430].entries()) {
    const x = actor.x + facing * off;
    forms.graveHand(spectacle.grand(fx, { x, y: GROUND + 4 }, [2.9, 2.2, 2.6, 1.9][i]!, 'back'), x, GROUND + 4, i % 2 ? facing : (-facing as typeof facing), 1650, i * 110);
  }
  stage.shake(6, quake);
  await stage.wait(420);
  await command(cue, 'bid');
  forms.rupture(fx, actor.x, actor.x - facing * 330, 300);
  forms.rupture(fx, actor.x, actor.x + facing * 330, 300);
  stage.horde(actor, 1600);
  stage.shake(6, quake);
  fx.lift('smoke', 'corpse', { x: actor.x, y: GROUND }, 10, 330, 14);
  await stage.wait(1560);
};

/** 沸血訣：天色燒成焦紅，一身的血化作火沖上去，最後只剩胸口一點 */
export const lastEmber: Show = async (cue) => {
  const { stage, fx, actor } = cue;
  const BURN = 1250;
  spectacle.dusk(fx, SKY.blood, 0.62, 2700);
  void stage.billow(actor, 1, 260);
  await stage.pose(actor, cue.beast ? 'raise' : 'invoke', 300, 'gather');
  forms.closeIn(fx, actor.chest, 'blood', 190, 4);
  await stage.wait(420);
  forms.flames(fx, actor.x, 210, 330, BURN, 11);
  fx.lift('flame', 'fire', feet(actor), 9, 150, 10);
  fx.decal('scorch', feet(actor), 'fire', 120);
  stage.shake(9, quake);
  void stage.pose(actor, cue.beast ? 'slam' : 'brace', 110, 'snap');
  spectacle.groundBlast(fx, actor.x, 'fire');
  await stage.wait(BURN - 200);
  // 火盡，人還站著
  void stage.billow(actor, 0, 300);
  fx.lift('smoke', 'corpse', feet(actor), 5, 80, 90);
  fx.bleed(actor.chest, 'blood', 70);
  await stage.wait(420);
};

/** 巨靈真身：頂天的身影一寸寸收回來，全收進一隻拳頭。那一拳沒有聲音，隔了一息，整片場地才裂開 */
export const titanFold: Show = async (cue) => {
  const { stage, fx, actor, target, land } = cue;
  const { facing } = actor;
  spectacle.dusk(fx, SKY.ink, 0.66, 3000);
  stage.avatar(actor, 900);
  await stage.pose(actor, cue.beast ? 'raise' : 'loom', 320, 'gather');
  await stage.wait(420);
  forms.closeIn(fx, actor.chest, 'spike', 230, 5);
  void stage.pose(actor, cue.beast ? 'coil' : 'draw', 420, 'gather');
  await stage.grow(actor, 0, 460);
  await stage.move(actor, target.x - facing * 104, 170, true);
  await stage.pose(actor, cue.beast ? 'pounce' : 'jab', 80, 'snap');
  // 停一息
  await stage.wait(260);
  const fist = { x: target.x - facing * 22, y: target.chest.y };
  spectacle.crackle(fx, fist, 300, 11, fx.palette.line);
  forms.shockwave(fx, fist, facing, 330);
  forms.rupture(fx, target.x - facing * 10, target.x + facing * 330, 240);
  spectacle.groundBlast(fx, target.x, 'spike');
  stage.shake(13, { x: facing, y: 0.5 });
  land(1);
  void stage.move(target, target.x + facing * 126, 360);
  void stage.leap(target, 40, 360);
  await stage.wait(860);
};
