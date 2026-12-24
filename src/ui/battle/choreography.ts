import type { BattleLine, Side } from '../../core/battle';
import { anySkill, innateSkills, type Skill, type SkillEffect } from '../../core/data';
import { BEAST_FRONT } from './beasts';
import type { Point } from './camera';
import { ailmentStyle, minionStyle, styleOf, type EffectStyle } from './palette';
import { FIGURE_SCALE, type PoseName } from './rig';
import * as schools from './schools';
import type { Actor, Stage } from './stage';

/** 近身出招時手或兵刃搆得到的距離；異獸以自己的頭爪迎上去 */
const REACH = { bare: 72, armed: 106, claw: 22 };
const frontOf = ({ look }: Actor): number => (look.feature === 'human' || look.feature === 'masked' ? 0 : BEAST_FRONT[look.feature]);
const reachOf = (actor: Actor, target: Actor): number => {
  const front = frontOf(actor);
  const reach = front ? front + REACH.claw : actor.weapon ? REACH.armed : REACH.bare;
  return (reach * actor.look.scale + (frontOf(target) * 0.8 + 10) * target.look.scale) * FIGURE_SCALE;
};
const other = (side: Side): Side => (side === 'player' ? 'enemy' : 'player');
const MELEE: PoseName[] = ['jab', 'kick', 'cross'];
/** 連擊到這個段數以上，最後一段當作終結技 */
const FINISHER_HITS = 3;

/** 一擊的份量：普通、連擊的終結、暴擊 */
type Weight = 'light' | 'finisher' | 'critical';
/** 血條依命中段數逐步下降：傳入目前已結算的比例 */
type OnProgress = (ratio: number) => void;
type Land = (ratio: number) => void;

/** 真傳、秘傳與神通是大招 */
const isGrand = ({ id, rank }: Skill): boolean => rank === 'true' || rank === 'secret' || innateSkills.some((innate) => innate.id === id);

/** 演完一行戰報；反震一類的旁生傷害也可能讓人倒下，補上倒地的動作 */
export async function perform(stage: Stage, line: BattleLine, index: number, onProgress: OnProgress): Promise<void> {
  await act(stage, line, index, onProgress);
  for (const actor of Object.values(stage.actors)) if (line.hp[actor.side] <= 0 && actor.breathing) await knockOut(stage, actor);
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
    await approach(stage, actor, target);
    if (actor.weapon) {
      // 持兵刃時改以劈砍與上撩交替
      const [ready, swing]: [PoseName, PoseName] = index % 2 ? ['slashUp', 'slashDown'] : ['windup', 'slashUp'];
      await stage.pose(actor, ready, 130);
      await stage.pose(actor, swing, 80);
      schools.slash(stage.fx, target.chest, actor.facing, index);
      land(1, 'slash', action.critical);
    } else {
      const move = MELEE[index % MELEE.length] ?? 'jab';
      await stage.pose(actor, 'windup', 120);
      await stage.pose(actor, move, 80);
      schools.fistWind(stage.fx, actor.hand, actor.facing);
      land(1, 'spark', action.critical);
    }
    await stage.wait(action.critical ? 200 : 140);
  } else if (action.type === 'skill') {
    const skill = anySkill(action.skillId);
    const style = styleOf(skill.element);
    const { critical, hits } = action;
    stage.callout(actor, skill.name);
    if (hits > 0) {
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
    stage.pose(target, 'idle', 220),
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

/** 俐落的短距滑步 */
async function approach(stage: Stage, actor: Actor, target: Actor): Promise<void> {
  void stage.pose(actor, 'dash', 90);
  actor.dashing = true;
  await stage.move(actor, target.x - actor.facing * reachOf(actor, target), 190, true);
  actor.dashing = false;
}

function strike(stage: Stage, target: Actor, style: EffectStyle, weight: Weight): void {
  const heavy = weight !== 'light';
  stage.impact(target, style, heavy);
  stage.flash(target);
  stage.shake({ light: 2.5, finisher: 4, critical: 7 }[weight], { x: -target.facing, y: 0.2 });
  if (weight === 'critical') stage.hitstop(target.chest, 55, 1.03);
  void stage.pose(target, 'hurt', 90);
  void stage.move(target, target.x - target.facing * (heavy ? 26 : 12), 160);
}

interface Cast { style: EffectStyle; hits: number; heavy: boolean; /** 體修以拳腳近身 */ brawl: boolean }

async function castAttack(stage: Stage, actor: Actor, target: Actor, { style, hits, heavy, brawl }: Cast, land: Land): Promise<void> {
  const { fx } = stage;

  // 持劍者近身出劍；徒手的劍修則留在原地，以劍訣御劍
  if (style === 'slash' && actor.weapon) {
    await stage.pose(actor, 'charge', 180);
    await stage.wait(80);
    await approach(stage, actor, target);
    for (let i = 0; i < hits; i++) {
      await stage.pose(actor, i % 2 ? 'slashUp' : 'slashDown', 90);
      schools.slash(fx, target.chest, actor.facing, i);
      land((i + 1) / hits);
      await stage.wait(100);
    }
    await stage.wait(140);
    return;
  }

  if (brawl) {
    await stage.pose(actor, 'windup', 200);
    await approach(stage, actor, target);
    for (let i = 0; i < hits; i++) {
      await stage.pose(actor, 'windup', 70);
      await stage.pose(actor, i % 2 ? 'jab' : 'cross', 60);
      schools.fistWind(fx, actor.hand, actor.facing);
      land((i + 1) / hits);
      await stage.wait(110);
    }
    await stage.wait(110);
    return;
  }

  stage.aura(actor, style, 5);
  if (style === 'bolt' || style === 'spike' || style === 'vine') {
    await stage.pose(actor, 'raise', 260);
    await stage.wait(140);
    for (let i = 0; i < hits; i++) {
      await stage.pose(actor, 'slam', 90);
      if (style === 'bolt') schools.lightning(fx, target, heavy);
      else if (style === 'spike') schools.pillars(fx, target, heavy);
      else schools.vines(fx, target, heavy);
      land((i + 1) / hits);
      await stage.wait(150);
    }
    await stage.wait(150);
    return;
  }

  await stage.pose(actor, 'charge', 240);
  await stage.wait(160);
  await stage.pose(actor, 'release', 90);
  await Promise.all(Array.from({ length: hits }, async (_, i) => {
    await stage.wait(i * 130);
    await stage.projectile({ ...actor.hand }, { ...target.chest }, style, 280);
    land((i + 1) / hits);
  }));
  await stage.wait(200);
}

/** 作用在對方身上的效果，其餘算作自身的增益 */
const HOSTILE: SkillEffect['type'][] = ['control', 'poison', 'weaken', 'confuse', 'seal', 'dot', 'expose', 'drainQi', 'forbidArts', 'shiftAilment', 'shatterWard', 'mirrorArt'];

/** 不造成傷害的技法：增益與回復作用在自己身上，控制與疊毒作用在對方身上 */
async function castSupport(stage: Stage, actor: Actor, target: Actor, style: EffectStyle, skill: Skill): Promise<void> {
  const heals = skill.effects.some((effect) => effect.type === 'heal');
  const hostile = skill.effects.some(
    (e) => HOSTILE.includes(e.type) || (e.type === 'modifier' && e.target === 'enemy'),
  );
  const { fx } = stage;
  await stage.pose(actor, hostile ? 'raise' : 'meditate', 200);
  if (hostile) stage.aura(actor, style, 4);
  else schools.blessing(fx, actor, heals ? 'heal' : style, 860);
  await stage.wait(260);
  if (hostile) {
    await stage.pose(actor, 'release', 80);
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
  stage.hitstop(target.chest, 80, 1.05);
  stage.shake(8, { x: -target.facing, y: 0.3 });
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
