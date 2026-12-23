import { byId, consequences, type Crippled, type Skill, type SkillEffect } from './data';
import type { Life } from './types';

/** 這一世的殘軀，沒有則為 null */
export const crippledOf = (life: Life): Crippled | null =>
  life.afflictions.map(({ id }) => byId(consequences, id).crippled).find((crippled) => crippled !== undefined) ?? null;

/** 要靠肉身或靈力出手的攻擊；神識攻擊、召喚與引爆召喚物不算 */
const isBodily = (effect: SkillEffect): boolean =>
  (effect.type === 'damage' && !effect.sense) || ['dot', 'poison', 'detonate'].includes(effect.type);

export function bodyAllowsSkill(life: Life, { element, effects }: Skill): boolean {
  const crippled = crippledOf(life);
  if (!crippled) return true;
  return (crippled.schools?.includes(element) ?? true) && !(crippled.bodiless && effects.some(isBodily));
}

/** element 為功法所屬的靈根或流派，一般功法為 null */
export function bodyAllowsArt(life: Life, element: string | null): boolean {
  const schools = crippledOf(life)?.schools;
  return !schools || (element !== null && schools.includes(element));
}
