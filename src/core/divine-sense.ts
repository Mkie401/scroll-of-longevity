import { boostedStats } from './battle';
import { boonBest } from './boons';
import { balance, byId, enemies, skillConditions, type Passive, type Skill } from './data';
import { playerFighter } from './fighter';
import { enemyMastery } from './mastery';
import { realmIndex } from './stages';
import { enemyFighter } from './travel';
import type { Encounter, Life } from './types';

export interface Probe {
  /** 神識夠強，看得見全部底細；門檻可由輪迴樹放寬 */
  clear: boolean;
  element: string;
  /** 依出手的先後排列 */
  skills: { skill: Skill; level: string; condition: string }[];
  passives: Passive[];
  /** 威力最大的一招；神識不如人時只認得出它的名字 */
  strongest: Skill | null;
}

/** 一門技法的總威力，只用來比較哪一招最強 */
const mightOf = ({ effects }: Skill): number =>
  effects.reduce((sum, effect) => sum + (effect.type === 'damage' ? effect.power * effect.hits : 0), 0);

/** 化神後以神識探查眼前的敵人 */
export function probe(life: Life, encounter: Encounter): Probe {
  const foe = enemyFighter(encounter);
  const level = balance.mastery.names[enemyMastery(realmIndex(encounter.stage)) - 1]!;
  const skills = foe.skills.map((skill) => ({ skill, level, condition: byId(skillConditions, skill.condition ?? 'always').name }));
  return {
    clear: boostedStats(playerFighter(life)).spirit >= boostedStats(foe).spirit * (1 - boonBest(life, 'probeEase')),
    element: byId(enemies, encounter.enemyId).element,
    skills,
    passives: foe.passives,
    strongest: foe.skills.reduce<Skill | null>((best, skill) => (!best || mightOf(skill) > mightOf(best) ? skill : best), null),
  };
}
