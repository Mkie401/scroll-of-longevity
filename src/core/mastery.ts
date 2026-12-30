import type { BattleReport } from './battle';
import { boonFactor, boonSum } from './boons';
import { arts, balance, byId, skills, type MasteryBranch, type Skill, type SkillEffect } from './data';
import { addChronicle } from './life';
import type { Life } from './types';

const { levels, names, enemyLevels } = balance.mastery;

/** 最高幾重 */
export const MASTERY_MAX = levels.length;
/** 第 1 重起算的名稱 */
export const masteryName = (level: number): string => names[level - 1]!;

/** 累積到這個熟練度時是第幾重，1 起算 */
export const levelAt = (points: number): number => levels.filter(({ need }) => points >= need).length;

/** 前世練得最熟的技法，再學會時保有的底子 */
const inherited = (life: Life, id: string): number => (life.remembered === id ? levels[boonSum(life, 'inheritSkill')]!.need : 0);
export const masteryPoints = (life: Life, id: string): number => Math.max(life.mastery[id] ?? 0, inherited(life, id));
export const masteryLevel = (life: Life, id: string): number => levelAt(masteryPoints(life, id));

/** 主修這門功法修到第幾重，依主修的年月累積 */
export const artLevel = (life: Life, id: string): number => balance.artYears.filter((years) => (life.artMonths[id] ?? 0) >= years * 12).length;

/** 升到下一重所需的累積熟練度，已達五重則為 null */
export const nextNeed = (level: number): number | null => levels[level]?.need ?? null;

/** 敵人的熟練度隨大境界提高 */
export const enemyMastery = (realm: number): number => enemyLevels[realm]!;

/** factor 提高傷害與回復，support 微幅提高增益、削弱與控制 */
function strengthen(effect: SkillEffect, factor: number, support: number): SkillEffect {
  switch (effect.type) {
    case 'damage':
      return { ...effect, power: effect.power * factor, ...(effect.perTier && { perTier: effect.perTier * factor }), ...(effect.bodyPower && { bodyPower: effect.bodyPower * factor }), ...(effect.defensePower && { defensePower: effect.defensePower * factor }) };
    case 'dot':
    case 'detonate':
      return { ...effect, power: effect.power * factor };
    case 'summon':
      return { ...effect, potency: (effect.potency ?? 1) * factor };
    case 'burst':
      return { ...effect, ratio: effect.ratio * factor };
    case 'poison':
      return { ...effect, potency: (effect.potency ?? 1) * factor };
    case 'heal':
    case 'renew':
      return { ...effect, ratio: effect.ratio * factor };
    case 'mirrorArt':
    case 'diceSword':
      return { ...effect, power: effect.power * factor };
    case 'collapse':
      return { ...effect, power: effect.power * factor };
    case 'burnout':
      return { ...effect, attack: effect.attack * support, blood: effect.blood * support };
    case 'gatherMomentum':
      return { ...effect, power: effect.power * support };
    case 'shield':
    case 'drainQi':
      return { ...effect, ratio: effect.ratio * support };
    case 'modifier':
    case 'guard':
    case 'weaken':
    case 'empower':
    case 'thorns':
    case 'expose':
      return { ...effect, value: effect.value * support };
    case 'confuse':
      return { ...effect, chance: Math.min(1, effect.chance * support) };
    case 'control':
      // 必中的控制沒有機率可加，改為較不易被對方的神識抵抗
      return effect.chance < 1 ? { ...effect, chance: Math.min(1, effect.chance * support) } : { ...effect, grip: support };
    default:
      return effect;
  }
}

/** 技法在某一重的實際效果：傷害與回復提高，靈力消耗與冷卻降低 */
export function refineSkill(skill: Skill, level: number): Skill {
  const { power, support, cost, cooldown } = levels[level - 1]!;
  if (level === 1) return skill;
  return {
    ...skill,
    qiCost: skill.qiCost * cost,
    // 冷卻至少留一回合，本來就沒有冷卻的不變
    cooldown: Math.min(skill.cooldown, Math.max(1, Math.round(skill.cooldown * cooldown))),
    // 功法與裝備對「冷卻長的技法」的加成看原本的冷卻，不會因為練熟了反而失去
    originalCooldown: skill.cooldown,
    effects: skill.effects.map((effect) => strengthen(effect, power, support)),
  };
}

/** 參悟化境之後的技法，尚未計入熟練度 */
export function evolveSkill(skill: Skill, { cooldown = skill.cooldown, qiCost = skill.qiCost, change = {}, add = [] }: MasteryBranch): Skill {
  return { ...skill, cooldown, qiCost, effects: [...skill.effects.map((effect) => ({ ...effect, ...change[effect.type] }) as SkillEffect), ...add] };
}

/** 還沒圓滿、可以押出去的技法，由熟到生 */
export const stakeable = (life: Life): string[] =>
  life.loadout.skills.filter((id) => masteryPoints(life, id) > 0 && masteryPoints(life, id) < levels.at(-1)!.need).sort((a, b) => masteryPoints(life, b) - masteryPoints(life, a));

/** 直接增減熟練度，不受倍率影響 */
export function shiftMastery(life: Life, id: string, change: number): string[] {
  const before = masteryLevel(life, id);
  life.mastery[id] = Math.min(levels.at(-1)!.need, Math.max(0, Math.round((life.mastery[id] ?? 0) + change)));
  const after = masteryLevel(life, id);
  const { name } = byId(skills, id);
  return [`${name}熟練度 ${change < 0 ? '-' : '+'}${Math.round(Math.abs(change))}`, ...(after === before ? [] : [`${name}${after > before ? '練至' : '退回'}${masteryName(after)}`])];
}

/** 練到這一重、選了這個化境的技法；化境要五重才生效 */
export function masteredSkill(id: string, level: number, branchId?: string): Skill {
  const skill = byId(skills, id);
  const branch = level >= MASTERY_MAX ? skill.branches?.find((b) => b.id === branchId) : undefined;
  return refineSkill(branch ? evolveSkill(skill, branch) : skill, level);
}

/** 已經生效的化境 */
export const activeBranch = (life: Life, id: string): MasteryBranch | undefined =>
  (masteryLevel(life, id) >= MASTERY_MAX ? byId(skills, id).branches?.find((branch) => branch.id === life.masteryBranches[id]) : undefined);

/** 練至五重，還沒有選定化境 */
export const canAttain = (life: Life, id: string): boolean =>
  life.knownSkills.includes(id) && masteryLevel(life, id) >= MASTERY_MAX && Boolean(byId(skills, id).branches) && !life.masteryBranches[id];

/** 二選一參悟化境，這一世不能更改 */
export function chooseMasteryBranch(life: Life, id: string, branchId: string): void {
  if (life.masteryBranches[id]) throw new Error('這門技法的化境已經選定');
  if (!canAttain(life, id)) throw new Error('這門技法還不能參悟化境');
  const { name, branches } = byId(skills, id);
  const branch = byId(branches!, branchId);
  life.masteryBranches[id] = branch.id;
  addChronicle(life, `${name}臻至化境，參得「${branch.name}」。`, 'milestone');
}

const RECAST = 'recastUsed';

/** 這一世還能重參化境或道統 */
export const canRecast = (life: Life): boolean => boonSum(life, 'recasts') > 0 && !life.flags.includes(RECAST);

/** 化境重參：抹去一門技法的化境或一門鎮派功法的道統，之後可重新二選一。每世只有一次 */
export function recast(life: Life, target: 'skill' | 'art', id: string): void {
  if (!boonSum(life, 'recasts')) throw new Error('須先在輪迴樹點亮「化境重參」');
  if (!canRecast(life)) throw new Error('這一世已經重參過了');
  const chosen = target === 'skill' ? life.masteryBranches : life.artBranches;
  if (!chosen[id]) throw new Error('還沒有選定，不必重參');
  delete chosen[id];
  life.flags.push(RECAST);
  addChronicle(life, `重參${byId<{ id: string; name: string }>(target === 'skill' ? skills : arts, id).name}，舊路盡去。`, 'milestone');
}

/** 這個角色施展時的技法 */
export const ownSkill = (life: Life, id: string): Skill => masteredSkill(id, masteryLevel(life, id), life.masteryBranches[id]);

/** 依這一戰施放的次數累積熟練度，不論勝敗；冷卻愈長的技法，每次施放累積愈多。回傳晉升的說明 */
export function practise(life: Life, report: BattleReport): string[] {
  const gains = new Map<string, number>();
  for (const { side, action } of report.rounds.flatMap((round) => round.lines)) {
    if (side !== 'player' || action.type !== 'skill') continue;
    const { skillId } = action;
    // 體質的神通與生俱來，不必練
    if (!life.knownSkills.includes(skillId)) continue;
    gains.set(skillId, (gains.get(skillId) ?? 0) + 1 + byId(skills, skillId).cooldown);
  }
  return [...gains].flatMap(([id, gain]) => gainMastery(life, id, gain));
}

/** 增加一門技法的熟練度，回傳晉升的說明 */
export function gainMastery(life: Life, id: string, gain: number): string[] {
  const before = masteryLevel(life, id);
  life.mastery[id] = Math.min(levels.at(-1)!.need, masteryPoints(life, id) + gain * boonFactor(life, 'masteryFactor'));
  const after = masteryLevel(life, id);
  return after > before ? [`${byId(skills, id).name}練至${masteryName(after)}`] : [];
}
