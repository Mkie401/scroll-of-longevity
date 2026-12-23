import type { BattleLine, Side } from '../../core/battle';
import { anySkill, type Skill } from '../../core/data';
import { FIGURE_SCALE, type PoseName } from './rig';
import type { Actor, EffectStyle, Stage } from './stage';

const REACH = 92 * FIGURE_SCALE;
const other = (side: Side): Side => (side === 'player' ? 'enemy' : 'player');

const ELEMENT_STYLES: Record<string, EffectStyle> = {
  metal: 'slash', sword: 'slash', wood: 'vine', earth: 'spike', thunder: 'bolt',
  water: 'water', fire: 'fire', ice: 'ice', poison: 'poison',
  body: 'spike', alchemy: 'fire', mind: 'mind', soul: 'soul', blood: 'blood', charm: 'charm', corpse: 'corpse',
};
const MINION_STYLES: Record<string, EffectStyle> = { pillSpirit: 'fire', corpse: 'corpse', wraith: 'soul', ninefoldSpirit: 'fire' };
const MELEE: PoseName[] = ['jab', 'kick', 'cross'];

/** 血條依命中段數逐步下降：傳入目前已結算的比例 */
type OnProgress = (ratio: number) => void;

/** 把一行戰報演成一段動作，結束時雙方回到對峙位置（倒地者除外）。 */
export async function perform(stage: Stage, line: BattleLine, index: number, onProgress: OnProgress): Promise<void> {
  const { action, side } = line;
  if (action.type === 'ailment') {
    const target = stage.actors[line.hit!.target];
    const style = ({ burn: 'fire', chill: 'ice', poison: 'poison' } as const)[action.status];
    stage.rise(target, style, 16);
    stage.flash(target);
    stage.damage(target, line.hit!.amount, false);
    onProgress(1);
    if (line.hp[target.side] <= 0) await knockOut(stage, target);
    else await stage.wait(420);
    return;
  }
  if (action.type === 'recover') {
    stage.muster(line);
    stage.rise(stage.actors[action.side], 'heal', 12);
    onProgress(1);
    await stage.wait(320);
    return;
  }
  if (!side) return;

  const actor = stage.actors[side];
  const target = stage.actors[other(side)];
  if (action.type === 'disabled') {
    onProgress(1);
    await stage.pose(actor, 'dizzy', 180);
    stage.burst({ x: actor.x, y: actor.chest.y - 85 }, 'bolt', 8, 0.5);
    await stage.wait(420);
    await stage.pose(actor, 'idle', 160);
    return;
  }

  if (action.type === 'minion') {
    const style = MINION_STYLES[action.minion] ?? 'spark';
    const count = line.minions[side].filter(({ id }) => id === action.minion).length;
    await Promise.all(Array.from({ length: count }, async (_, i) => {
      await stage.wait(i * 90);
      await stage.projectile(stage.minionAt(side, i), { ...target.chest }, style, 220);
    }));
    strike(stage, target, style, false);
    stage.damage(target, line.hit!.amount, false);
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

  if (action.type === 'formation') {
    // 劍光依序落下，劍再多也在差不多的時間內結束
    await Promise.all(Array.from({ length: action.blades }, async (_, i) => {
      await stage.wait(i * (260 / action.blades));
      await stage.projectile(stage.bladeAt(side, i, action.blades), { x: target.chest.x, y: target.chest.y + (i % 3 - 1) * 16 }, 'slash', 170);
      stage.slash(target.chest, actor.facing, i);
    }));
    strike(stage, target, 'slash', false);
    stage.damage(target, line.hit!.amount, false);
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
    stage.rise(actor, 'charm', 20);
    await stage.pose(actor, 'dizzy', 200);
    stage.impact(actor.chest, 'charm', false);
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
  const land = (ratio: number, style: EffectStyle, critical: boolean) => {
    const last = ratio >= 1;
    strike(stage, target, style, critical && last);
    if (last && line.hit) stage.damage(target, line.hit.amount, critical);
    onProgress(ratio);
  };

  if (action.type === 'attack') {
    await approach(stage, actor, target);
    if (actor.weapon) {
      // 持兵刃時改以劈砍與上撩交替
      const [ready, swing]: [PoseName, PoseName] = index % 2 ? ['slashUp', 'slashDown'] : ['windup', 'slashUp'];
      await stage.pose(actor, ready, 90);
      await stage.pose(actor, swing, 70);
      stage.slash(target.chest, actor.facing, index);
      land(1, 'slash', action.critical);
    } else {
      const move = MELEE[index % MELEE.length] ?? 'jab';
      await stage.pose(actor, 'windup', 90);
      await stage.pose(actor, move, 70);
      land(1, 'spark', action.critical);
    }
    await stage.wait(action.critical ? 130 : 80);
  } else {
    const skill = anySkill(action.skillId);
    const style = ELEMENT_STYLES[skill.element] ?? 'spark';
    stage.callout(actor, skill.name, style);
    if (action.hits > 0) {
      await castAttack(stage, actor, target, style, action.hits, (ratio) => land(ratio, style, action.critical));
    } else {
      await castSupport(stage, actor, target, style, skill);
      onProgress(1);
    }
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

async function approach(stage: Stage, actor: Actor, target: Actor): Promise<void> {
  void stage.pose(actor, 'dash', 80);
  const reach = REACH * Math.max(1, (actor.look.scale + target.look.scale) / 2);
  await stage.move(actor, target.x - actor.facing * reach, 200, true);
}

function strike(stage: Stage, target: Actor, style: EffectStyle, heavy: boolean): void {
  stage.impact(target.chest, style, heavy);
  stage.flash(target);
  stage.shake(heavy ? 13 : 6);
  void stage.pose(target, 'hurt', 60);
  void stage.move(target, target.x - target.facing * (heavy ? 44 : 20), 130);
}

async function castAttack(
  stage: Stage, actor: Actor, target: Actor, style: EffectStyle, hits: number, land: (ratio: number) => void,
): Promise<void> {
  stage.rise(actor, style, 18);

  if (style === 'slash') {
    const weapon = actor.weapon;
    actor.weapon = weapon ?? 'sword';
    await stage.pose(actor, 'slashUp', 200);
    await approach(stage, actor, target);
    for (let i = 0; i < hits; i++) {
      await stage.pose(actor, i % 2 ? 'slashUp' : 'slashDown', 75);
      stage.slash(target.chest, actor.facing, i);
      land((i + 1) / hits);
      await stage.wait(75);
    }
    await stage.wait(90);
    actor.weapon = weapon;
    return;
  }

  if (style === 'bolt' || style === 'spike' || style === 'vine') {
    await stage.pose(actor, 'raise', 240);
    await stage.wait(110);
    for (let i = 0; i < hits; i++) {
      await stage.pose(actor, 'slam', 90);
      if (style === 'bolt') stage.lightning(target);
      else stage.eruption(target, style);
      land((i + 1) / hits);
      await stage.wait(150);
    }
    await stage.wait(150);
    return;
  }

  await stage.pose(actor, 'charge', 220);
  await stage.wait(110);
  await stage.pose(actor, 'release', 80);
  await Promise.all(Array.from({ length: hits }, async (_, i) => {
    await stage.wait(i * 130);
    await stage.projectile({ ...actor.hand }, { ...target.chest }, style);
    land((i + 1) / hits);
  }));
  await stage.wait(130);
}

/** 不造成傷害的技法：增益與回復作用在自己身上，控制與疊毒作用在對方身上 */
async function castSupport(stage: Stage, actor: Actor, target: Actor, style: EffectStyle, skill: Skill): Promise<void> {
  const heals = skill.effects.some((effect) => effect.type === 'heal');
  const hostile = skill.effects.some(
    (e) => ['control', 'poison', 'weaken', 'confuse'].includes(e.type) || e.type === 'seal' || (e.type === 'modifier' && e.target === 'enemy'),
  );
  await stage.pose(actor, hostile ? 'raise' : 'meditate', 200);
  stage.rise(actor, heals ? 'heal' : style, 26);
  await stage.wait(260);
  if (hostile) {
    await stage.pose(actor, 'release', 80);
    if (style === 'spike') stage.eruption(target, style);
    stage.rise(target, style, 28);
    stage.burst(target.chest, style, 18);
    void stage.pose(target, 'dizzy', 120);
  }
  await stage.wait(320);
}

async function knockOut(stage: Stage, target: Actor): Promise<void> {
  target.breathing = false;
  stage.disperse(target.side);
  stage.shake(16);
  void stage.slowMotion(900);
  void stage.pose(target, 'fall', 160);
  const from = target.x;
  await stage.tween(430, (t) => {
    target.x = from - target.facing * 110 * t;
    target.lift = Math.sin(t * Math.PI) * 74;
  });
  await stage.pose(target, 'down', 120);
  stage.shake(9);
  stage.burst({ x: target.x, y: 366 }, 'spike', 16, 0.8);
  await stage.wait(260);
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
