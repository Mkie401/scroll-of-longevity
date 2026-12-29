import { abodeRules, gearRules, realms, texts, type Art, type Elixir, type Pill, type Skill } from '../core/data';

/** 裝備、丹藥與飾品的品階；飾品自成一階，排在最後 */
export const GEAR_GRADES = [...gearRules.tiers, '輪迴'];
export const RELIC_GRADE = gearRules.tiers.length;
/** 異寶不跨世，歸在裝備最高的一階 */
export const CURIO_GRADE = RELIC_GRADE - 1;
/** 功法、技法、陣法與秘傳的品階 */
export const ART_GRADES = texts.grades;

export const RANK_GRADES: Record<Skill['rank'], number> = { outer: 0, inner: 1, true: 2, wander: 3, secret: 3 };
export const gradeOfArt = (art: Art): number => (art.secret ? 3 : art.sect ? 2 : art.basic ? 1 : 0);
/** 依衝擊的大境界，合體以上都算最高的一階 */
export const gradeOfPill = ({ target }: Pill): number =>
  target === 'major' ? 3 : Math.min(RELIC_GRADE - 1, Math.max(0, realms.findIndex(({ id }) => id === target)));
/** 依丹方要求的丹房等級 */
export const gradeOfElixir = ({ id }: Elixir): number => Math.min(3, Math.floor((abodeRules.recipes.find((recipe) => recipe.id === id)?.level ?? 0) / 2));
