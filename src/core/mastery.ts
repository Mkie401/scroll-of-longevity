import type { BattleReport } from './battle';
import { boonFactor, boonSum } from './boons';
import { balance, byId, skills, type Skill, type SkillEffect } from './data';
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

function strengthen(effect: SkillEffect, factor: number): SkillEffect {
  switch (effect.type) {
    case 'damage':
      return { ...effect, power: effect.power * factor, ...(effect.bodyPower && { bodyPower: effect.bodyPower * factor }), ...(effect.defensePower && { defensePower: effect.defensePower * factor }) };
    case 'dot':
    case 'detonate':
      return { ...effect, power: effect.power * factor };
    case 'summon':
      return { ...effect, potency: factor };
    case 'burst':
      return { ...effect, ratio: effect.ratio * factor };
    case 'poison':
      return { ...effect, potency: factor };
    case 'heal':
      return { ...effect, ratio: effect.ratio * factor };
    default:
      return effect;
  }
}

/** 技法在某一重的實際效果：傷害與回復提高，靈力消耗與冷卻降低 */
export function refineSkill(skill: Skill, level: number): Skill {
  const { power, cost, cooldown } = levels[level - 1]!;
  if (level === 1) return skill;
  return {
    ...skill,
    qiCost: skill.qiCost * cost,
    // 冷卻至少留一回合，本來就沒有冷卻的不變
    cooldown: Math.min(skill.cooldown, Math.max(1, Math.round(skill.cooldown * cooldown))),
    // 功法與裝備對「冷卻長的技法」的加成看原本的冷卻，不會因為練熟了反而失去
    originalCooldown: skill.cooldown,
    effects: skill.effects.map((effect) => strengthen(effect, power)),
  };
}

/** 這個角色施展時的技法 */
export const ownSkill = (life: Life, id: string): Skill => refineSkill(byId(skills, id), masteryLevel(life, id));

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
