import { assembly, byId } from './data';
import type { Fighter } from './battle';

/** 論道會每一屆的規矩，雙方都要守 */
export function underRule(fighter: Fighter, id: string | undefined): Fighter {
  switch (id) {
    case undefined: return fighter;
    case 'noFormation': return { ...fighter, passives: fighter.passives.map(({ formation: _, array: __, ...passive }) => passive) };
    case 'noMinions': return { ...fighter, skills: fighter.skills.filter(({ effects }) => !effects.some(({ type }) => type === 'summon')) };
    case 'fewer': return { ...fighter, skills: fighter.skills.length > 1 ? fighter.skills.slice(0, -1) : fighter.skills };
    default: return { ...fighter, energy: Math.min(fighter.energy ?? 1, byId(assembly.rules, id).energy ?? 1) };
  }
}
