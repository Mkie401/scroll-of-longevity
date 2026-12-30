import type { BattleLine, Side } from '../../core/battle';
import { anySkill, innateSkills, type Skill, type SkillEffect } from '../../core/data';
import type { Point } from './camera';
import { VOLLEY, approach, isBeast, swing, volley, type Land } from './moves';
import { ailmentStyle, minionStyle, styleOf, type EffectStyle } from './palette';
import { REPERTOIRE } from './repertoire';
import type { PoseName } from './rig';
import * as schools from './schools';
import { crackle, dusk } from './spectacle';
import type { Actor, Stage } from './stage';

const other = (side: Side): Side => (side === 'player' ? 'enemy' : 'player');
const MELEE: PoseName[] = ['jab', 'kick', 'cross'];
/** 連擊到這個段數以上，最後一段當作終結技 */
const FINISHER_HITS = 3;

/** 一擊的份量：普通、連擊的終結、暴擊 */
type Weight = 'light' | 'finisher' | 'critical';
type OnProgress = Land;

/** 真傳、秘傳與神通是大招，燃盡此身與收身也是 */
const isGrand = ({ id, rank, effects }: Skill): boolean => rank === 'true' || rank === 'secret' || effects.some(({ type }) => type === 'burnout' || type === 'collapse') || innateSkills.some((innate) => innate.id === id);

/** 本該造成傷害的技法 */
const isStrike = ({ effects }: Skill): boolean => effects.some(({ type }) => type === 'damage' || type === 'detonate' || type === 'burst' || type === 'collapse');

/** 演完一行戰報；反震一類的旁生傷害也可能讓人倒下，補上倒地的動作 */
export async function perform(stage: Stage, line: BattleLine, index: number, onProgress: OnProgress): Promise<void> {
  await act(stage, line, index, onProgress);
  // 開戰就有的身形，或散去之後，以當下的狀態為準
  for (const actor of Object.values(stage.actors)) void stage.grow(actor, line.statuses[actor.side].find(({ id }) => id === 'colossus')?.count ?? 0);
  for (const actor of Object.values(stage.actors)) if (line.hp[actor.side] <= 0 && actor.breathing) await knockOut(stage, actor);
}

const CALLS = { phantom: '幻影', bared: '真身', woke: '夢醒', snuffed: '滅燈' };

/** 守關者換了一副樣子：身形淡去或凝實、睜眼、一拂袖天地俱黑 */
async function transform(stage: Stage, actor: Actor, change: keyof typeof CALLS): Promise<void> {
  stage.callout(actor, CALLS[change]);
  if (change === 'phantom' || change === 'bared') {
    const [from, to] = [actor.opacity, change === 'phantom' ? 0.4 : 1];
    await stage.tween(380, (t) => {
      actor.opacity = from + (to - from) * t;
    });
    await stage.wait(200);
    return;
  }
  if (change === 'snuffed') dusk(stage.fx, '#1b2027', 0.7, 3600);
  await stage.pose(actor, change === 'woke' ? 'open' : 'invoke', 320, 'gather');
  await stage.wait(300);
  await stage.pose(actor, 'idle', 220);
}

/** 把一行戰報演成一段動作，結束時雙方回到對峙位置（倒地者除外）。 */
async function act(stage: Stage, line: BattleLine, index: number, onProgress: OnProgress): Promise<void> {
  const { action, side } = line;
  if (action.type === 'ailment') {
    const target = stage.actors[line.hit!.target];
    stage.aura(target, ailmentStyle(action.status), 6);
    stage.flash(target);
    stage.damage(target, line.hit!.amount, false);
    onProgress(1);
    if (line.hp[target.side] <= 0) await knockOut(stage, target);
    else await stage.wait(420);
    return;
  }
  if (action.type === 'recover') {
    stage.muster(line);
    stage.aura(stage.actors[action.side], 'heal', 6);
    onProgress(1);
    await stage.wait(320);
    return;
  }
  if (action.type === 'array') {
    // 宗門陣法不屬於哪一方的身手：地上亮一圈陣紋，該落在誰身上就落在誰身上
    const target = line.hit && stage.actors[line.hit.target];
    const style = styleOf(action.element);
    for (const actor of target ? [target] : Object.values(stage.actors)) stage.fx.sigil({ x: actor.x, y: 414 }, style, 84, 700);
    await stage.wait(200);
    onProgress(1);
    stage.muster(line);
    if (!target) {
      await stage.wait(300);
      return;
    }
    if (line.hit!.amount > 0) strike(stage, target, style, 'light');
    stage.damage(target, line.hit!.amount, false);
    if (line.hp[target.side] <= 0) {
      await knockOut(stage, target);
      return;
    }
    await stage.wait(260);
    await Promise.all([stage.pose(target, 'idle', 180), stage.move(target, target.home, 200)]);
    return;
  }
  if (action.type === 'thunder') {
    // 殘缺劫雷自天頂劈下，不屬於任何一方
    const target = stage.actors[line.hit!.target];
    schools.lightning(stage.fx, target, true);
    stage.impact(target, 'bolt', true);
    stage.flash(target);
    stage.shake(5, { x: 0, y: 1 });
    void stage.pose(target, 'hurt', 90);
    stage.damage(target, line.hit!.amount, false);
    onProgress(1);
    if (line.hp[target.side] <= 0) {
      await knockOut(stage, target);
      return;
    }
    await stage.wait(460);
    await stage.pose(target, 'idle', 200);
    return;
  }
  if (action.type === 'domain' || action.type === 'shift') {
    // 展開領域是腳下的一圈法印；倒轉只是一陣短促的氣息
    const opening = action.type === 'domain';
    for (const actor of Object.values(stage.actors)) {
      if (opening) stage.fx.sigil({ x: actor.x, y: 414 }, 'mind', 120, 1100);
      else stage.aura(actor, 'spark', 4);
    }
    onProgress(1);
    await stage.wait(opening ? 900 : 320);
    return;
  }
  if (action.type === 'guise') {
    await transform(stage, stage.actors[action.side], action.change);
    onProgress(1);
    return;
  }
  if (action.type === 'grow') {
    const actor = stage.actors[action.side];
    stage.callout(actor, `身形${['一', '二', '三'][action.tier - 1]}重`);
    stage.fx.ring({ x: actor.x, y: 418 }, 'spike', 90 + action.tier * 40, { flat: 0.24, layer: 'ground', life: 520 });
    stage.fx.lift('rock', 'spike', { x: actor.x, y: 418 }, 4 + action.tier * 2, 90, 5);
    if (action.torn.length) {
      dusk(stage.fx, '#1d2024', 0.6, 1500);
      crackle(stage.fx, { x: actor.x, y: 170 }, 330, 9, stage.fx.palette.line);
    }
    void stage.pose(actor, isBeast(actor) ? 'raise' : 'brace', 260, 'gather');
    await stage.grow(actor, action.tier, 460);
    stage.shake(action.torn.length ? 11 : 4 + action.tier, { x: 0, y: 1 });
    onProgress(1);
    await stage.wait(action.torn.length ? 620 : 180);
    await stage.pose(actor, 'idle', 220);
    return;
  }
  if (action.type === 'spent') {
    const actor = stage.actors[action.side];
    stage.fx.lift('smoke', 'corpse', { x: actor.x, y: 414 }, 8, 60, 90);
    onProgress(1);
    await stage.wait(480);
    await knockOut(stage, actor);
    return;
  }
  if (action.type === 'omen') {
    stage.aura(stage.actors[action.side], action.lucky ? 'mind' : 'charm', 6);
    onProgress(1);
    await stage.wait(320);
    return;
  }
  if (!side) {
    onProgress(1);
    return;
  }

  const actor = stage.actors[side];
  const target = stage.actors[other(side)];
  if (action.type === 'disabled') {
    onProgress(1);
    await stage.pose(actor, 'dizzy', 180);
    await stage.wait(420);
    await stage.pose(actor, 'idle', 160);
    return;
  }

  if (action.type === 'still') {
    onProgress(1);
    if (line.statuses[side].some(({ id }) => id === 'slumber')) await stage.pose(actor, 'down', 260);
    await stage.wait(520);
    return;
  }

  if (action.type === 'ask') {
    // 收手仰頭，久久沒有回音
    stage.callout(actor, '問天');
    await stage.pose(actor, 'invoke', 420, 'gather');
    onProgress(1);
    await stage.wait(620);
    await stage.pose(actor, 'idle', 260);
    return;
  }

  if (action.type === 'minion' || action.type === 'formation') {
    if (action.type === 'minion') await minionAttack(stage, line, action.minion, target);
    else await formationAttack(stage, actor, target, action.blades);
    strike(stage, target, action.type === 'minion' ? minionStyle(action.minion) : 'slash', 'light');
    if (line.hit) stage.damage(target, line.hit.amount, false);
    onProgress(1);
    stage.muster(line);
    if (line.hp[target.side] <= 0) {
      await knockOut(stage, target);
      return;
    }
    await stage.wait(160);
    await Promise.all([stage.pose(target, 'idle', 180), stage.move(target, target.home, 200)]);
    return;
  }

  // 神智迷亂時，打中的是自己
  if (line.hit?.target === side) {
    stage.aura(actor, 'charm', 6);
    await stage.pose(actor, 'dizzy', 200);
    stage.impact(actor, 'charm', false);
    stage.flash(actor);
    stage.damage(actor, line.hit.amount, false);
    onProgress(1);
    if (line.hp[side] <= 0) await knockOut(stage, actor);
    else {
      await stage.wait(320);
      await stage.pose(actor, 'idle', 180);
    }
    return;
  }

  const knockout = line.hp[target.side] <= 0;
  const land = (ratio: number, style: EffectStyle, critical: boolean, finisher = false) => {
    const last = ratio >= 1;
    strike(stage, target, style, !last ? 'light' : critical ? 'critical' : finisher ? 'finisher' : 'light');
    if (last && line.hit) stage.damage(target, line.hit.amount, critical);
    onProgress(ratio);
  };

  if (action.type === 'attack') {
    // 先蓄勢再近身，暴擊蓄得更久
    const brace = action.critical ? 260 : 170;
    if (isBeast(actor)) {
      await stage.pose(actor, 'coil', brace, 'gather');
      await stage.wait(50);
      await approach(stage, actor, target, 'pounce');
      schools.rake(stage.fx, target.chest, actor.facing);
      land(1, 'spark', action.critical);
      await stage.wait(60);
    } else if (actor.weapon) {
      // 上撩與劈落交替
      const rising = index % 2 === 0;
      await stage.pose(actor, 'coil', brace, 'gather');
      await approach(stage, actor, target);
      await stage.pose(actor, rising ? 'coil' : 'loom', 90);
      await swing(stage, actor, target, rising, index, () => land(1, 'slash', action.critical));
    } else {
      const move = MELEE[index % MELEE.length] ?? 'jab';
      await stage.pose(actor, 'coil', brace, 'gather');
      await approach(stage, actor, target);
      await stage.pose(actor, 'windup', 90);
      await stage.pose(actor, move, 80, 'snap');
      schools.fistWind(stage.fx, actor.hand, actor.facing);
      land(1, 'spark', action.critical);
    }
    await stage.wait(action.critical ? 200 : 140);
  } else if (action.type === 'skill') {
    const skill = anySkill(action.skillId);
    const style = styleOf(skill.element);
    const { critical, hits } = action;
    stage.callout(actor, skill.name);
    // 有專屬演出的宗門技法；傷害技法被擋下、一擊未中時仍走一般的收場
    const signature = hits > 0 || !isStrike(skill) ? REPERTOIRE[skill.id] : undefined;
    if (signature) {
      let settled = 0;
      const settle = (ratio: number) => {
        settled = ratio;
        if (hits > 0) land(ratio, style, critical, isGrand(skill) || hits >= FINISHER_HITS);
      };
      await signature({ stage, fx: stage.fx, actor, target, style, hits, heavy: critical || isGrand(skill), beast: isBeast(actor), land: settle });
      if (settled < 1) settle(1);
      if (hits === 0) onProgress(1);
    } else if (hits > 0) {
      await castAttack(stage, actor, target, { style, hits, heavy: critical || isGrand(skill), brawl: skill.element === 'body' },
        (ratio) => land(ratio, style, critical, isGrand(skill) || hits >= FINISHER_HITS));
    } else {
      await castSupport(stage, actor, target, style, skill);
      onProgress(1);
    }
  } else {
    // 日後新增、還沒有專屬演出的行動
    stage.aura(actor, 'spark', 5);
    if (line.hit) land(1, 'spark', false);
    onProgress(1);
    await stage.wait(320);
  }

  stage.muster(line);
  if (knockout) {
    await knockOut(stage, target);
    return;
  }
  await Promise.all([
    stage.pose(actor, 'idle', 200),
    stage.move(actor, actor.home, 240),
    // 收招輕退一步，離原位愈遠躍得愈明顯
    stage.leap(actor, Math.min(12, Math.abs(actor.x - actor.home) / 16), 220),
    stage.billow(actor, 0, 200),
    stage.pose(target, 'idle', 260),
    stage.move(target, target.home, 240),
  ]);
  await stage.wait(90);
}

async function minionAttack(stage: Stage, line: BattleLine, minion: string, target: Actor): Promise<void> {
  const side = other(target.side);
  const count = line.minions[side].filter(({ id }) => id === minion).length;
  await Promise.all(Array.from({ length: count }, async (_, i) => {
    await stage.wait(i * 90);
    await stage.projectile(stage.minionAt(side, i), { ...target.chest }, minionStyle(minion), 240);
  }));
}

/** 劍光依序落下，劍再多也在差不多的時間內結束 */
async function formationAttack(stage: Stage, actor: Actor, target: Actor, blades: number): Promise<void> {
  await Promise.all(Array.from({ length: blades }, async (_, i) => {
    await stage.wait(i * (260 / blades));
    const to: Point = { x: target.chest.x, y: target.chest.y + (i % 3 - 1) * 16 };
    await stage.loose(actor.side, i, to, 190);
  }));
  schools.scar(stage.fx, target.chest, 'slash', 72, 0.5);
}

/** 命中時停頓多久（毫秒）、鏡頭晃動與拉近的程度 */
const BLOW: Record<Weight, { hold: number; shake: number; zoom: number; push: number }> = {
  light: { hold: 38, shake: 2, zoom: 1, push: 12 },
  finisher: { hold: 72, shake: 3.5, zoom: 1, push: 26 },
  critical: { hold: 105, shake: 5.5, zoom: 1.03, push: 32 },
};

function strike(stage: Stage, target: Actor, style: EffectStyle, weight: Weight): void {
  const { hold, shake, zoom, push } = BLOW[weight];
  const heavy = weight !== 'light';
  const pose: PoseName = heavy ? 'reel' : 'hurt';
  stage.impact(target, style, heavy);
  stage.flash(target);
  stage.shake(shake, { x: -target.facing, y: 0.2 });
  stage.buckle(target, pose, 0.6);
  stage.hitstop(target, hold, zoom);
  void stage.pose(target, pose, 110);
  void stage.move(target, target.x - target.facing * push, 180);
}

interface Cast { style: EffectStyle; hits: number; heavy: boolean; /** 體修以拳腳近身 */ brawl: boolean }

async function castAttack(stage: Stage, actor: Actor, target: Actor, { style, hits, heavy, brawl }: Cast, land: Land): Promise<void> {
  const { fx } = stage;

  /** 大招與暴擊蓄得更久，墨氣也多幾縷 */
  const brace = heavy ? 460 : 320;
  const gather = (pose: PoseName) => Promise.all([stage.pose(actor, pose, brace * 0.8, 'gather'), stage.gather(actor, style, brace, heavy ? 7 : 5)]);

  // 持劍者近身出劍；徒手的劍修則留在原地，以劍訣御劍
  if (style === 'slash' && actor.weapon) {
    await gather('coil');
    void stage.billow(actor, 0, 260);
    await approach(stage, actor, target);
    for (let i = 0; i < hits; i++) {
      const rising = i % 2 === 1;
      if (i === 0) await stage.pose(actor, 'loom', 80);
      await swing(stage, actor, target, rising, i, () => land((i + 1) / hits));
    }
    await stage.wait(150);
    return;
  }

  if (brawl) {
    await gather('coil');
    void stage.billow(actor, 0, 260);
    await approach(stage, actor, target);
    for (let i = 0; i < hits; i++) {
      await stage.pose(actor, 'windup', 80);
      await stage.pose(actor, i % 2 ? 'jab' : 'cross', 60, 'snap');
      schools.fistWind(fx, actor.hand, actor.facing);
      land((i + 1) / hits);
      await stage.wait(100);
    }
    await stage.wait(110);
    return;
  }

  if (style === 'bolt' || style === 'spike' || style === 'vine') {
    // 修士劍指朝天再揮落；異獸揚起前身踏下
    const [up, down]: [PoseName, PoseName] = isBeast(actor) ? ['raise', 'slam'] : ['invoke', 'bid'];
    await gather(up);
    void stage.billow(actor, 0, 260);
    for (let i = 0; i < hits; i++) {
      if (i > 0) await stage.pose(actor, up, 80);
      await stage.pose(actor, down, 90, 'snap');
      if (style === 'bolt') schools.lightning(fx, target, heavy);
      else if (style === 'spike') schools.pillars(fx, target, heavy);
      else schools.vines(fx, target, heavy);
      land((i + 1) / hits);
      await stage.wait(150);
    }
    await stage.wait(150);
    return;
  }

  // 口吐爪揮的異獸由自身發出；修士與狐則讓法術先在身周成形，再一聲號令射出
  if (isBeast(actor) && actor.look.feature !== 'fox') {
    await gather('coil');
    void stage.billow(actor, 0, 260);
    await stage.pose(actor, 'release', 90, 'snap');
    await volley(stage, hits, () => ({ ...actor.hand }), target, style, land);
    return;
  }
  const slots = stage.orbit(actor, hits);
  const size = hits === 1 ? 1.35 : 1;
  // 出手前有一段收訣與指出的時間，成形的法術要懸到輪到它為止
  const BID = 100;
  void stage.pose(actor, isBeast(actor) ? 'coil' : 'seal', 220, 'gather');
  slots.forEach((at, i) => schools.conjure(fx, at, target.chest, style, brace, brace + 70 + BID + i * VOLLEY, { size }));
  await stage.billow(actor, 1, brace);
  await stage.wait(70 + (actor.cloth ? 0 : brace));
  void stage.billow(actor, 0, 260);
  await stage.pose(actor, 'bid', BID, 'snap');
  await volley(stage, hits, (i) => slots[i]!, target, style, land, { formed: true, size });
}

/** 作用在對方身上的效果，其餘算作自身的增益 */
const HOSTILE: SkillEffect['type'][] = ['control', 'poison', 'weaken', 'confuse', 'seal', 'dot', 'expose', 'drainQi', 'forbidArts', 'shiftAilment', 'shatterWard', 'mirrorArt', 'devour'];

/** 不造成傷害的技法：增益與回復作用在自己身上，控制與疊毒作用在對方身上 */
async function castSupport(stage: Stage, actor: Actor, target: Actor, style: EffectStyle, skill: Skill): Promise<void> {
  const heals = skill.effects.some((effect) => effect.type === 'heal');
  const hostile = skill.effects.some(
    (e) => HOSTILE.includes(e.type) || (e.type === 'modifier' && e.target === 'enemy'),
  );
  const { fx } = stage;
  const human = !isBeast(actor);
  await stage.pose(actor, human ? 'seal' : hostile ? 'raise' : 'meditate', 220);
  if (hostile) stage.aura(actor, style, 4);
  else schools.blessing(fx, actor, heals ? 'heal' : style, 860);
  await stage.wait(260);
  if (hostile) {
    await stage.pose(actor, human ? 'bid' : 'release', 90, 'snap');
    if (style === 'spike') schools.pillars(fx, target, false);
    if (style === 'vine') schools.vines(fx, target, false);
    fx.sigil({ x: target.x, y: 414 }, style, 88, 640);
    stage.impact(target, style, false);
    void stage.pose(target, 'dizzy', 120);
  }
  await stage.wait(320);
}

async function knockOut(stage: Stage, target: Actor): Promise<void> {
  target.breathing = false;
  stage.disperse(target.side);
  stage.hitstop(target, 130, 1.05);
  stage.shake(6, { x: -target.facing, y: 0.3 });
  void stage.slowMotion(620);
  void stage.pose(target, 'fall', 180);
  const from = target.x;
  await stage.tween(400, (t) => {
    target.x = from - target.facing * 64 * t;
    target.lift = Math.sin(t * Math.PI) * 20;
  });
  await stage.pose(target, 'down', 220);
  const floor = { x: target.x, y: 414 };
  stage.fx.lift('smoke', 'spark', floor, 4, 60, 8);
  await stage.wait(300);
}

/** 略過演出時直接擺出結局，與逐行播放後的樣子一致 */
export async function finale(stage: Stage, winner: Side, knockout: boolean): Promise<void> {
  const victor = stage.actors[winner];
  const loser = stage.actors[other(winner)];
  if (knockout) stage.disperse(loser.side);
  await Promise.all([
    stage.move(victor, victor.home, 200),
    stage.move(loser, loser.home - loser.facing * 60, 200),
    stage.pose(victor, 'win', 240),
    stage.pose(loser, knockout ? 'down' : 'dizzy', 200),
    stage.tween(160, () => {
      loser.lift = 0;
      loser.flash = 0;
      victor.flash = 0;
    }),
  ]);
}
