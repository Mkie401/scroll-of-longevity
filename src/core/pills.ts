import { byId, elixirs, pillRules, pills, realms, type Pill } from './data';
import { PILL, remainingMonths, traitsOf } from './life';
import type { Rng } from './rng';
import { LAST_STAGE, isMajorStage, realmIndex } from './stages';
import { addToxicity } from './toxicity';
import type { Life } from './types';

/** 丹方以煉成的丹藥為名 */
export const recipeName = (id: string): string => byId<{ id: string; name: string }>([...pills, ...elixirs], id).name;

/** 進入某個小階段時用得上的丹藥 */
export function pillFor(targetStage: number): Pill {
  const target = isMajorStage(targetStage) ? realms[realmIndex(targetStage)]!.id : 'minor';
  return pills.find((pill) => pill.target === target)!;
}

/** 下一次突破用得上的丹藥，尋常的在前 */
export const pillsFor = (targetStage: number): Pill[] => {
  const usual = pillFor(targetStage);
  return isMajorStage(targetStage) ? [usual, ...pills.filter(({ target }) => target === 'major')] : [usual];
};

/** 破境丹藥的用途，例如「衝擊築基」 */
export const describePill = ({ target, bonus, lifespanCost }: Pill): string =>
  `${target === 'minor' ? '小階段突破' : target === 'major' ? '衝擊任何大境界' : `衝擊${byId(realms, target).name}`}時服用，成功率 +${Math.round(bonus * 100)}%${lifespanCost ? `，折去剩餘壽元的 ${Math.round(lifespanCost * 100)}%` : ''}`;

export const pillCount = (life: Life, id: string): number => life.pills.filter((held) => held === id).length;

/** 這輩子往後是否還用得上；修為盡廢後重修也算 */
export function isPillUseful(life: Life, pill: Pill): boolean {
  if (life.stage >= LAST_STAGE || traitsOf(life).noPills) return false;
  if (pill.target === 'major') return realmIndex(life.stage) < realmIndex(LAST_STAGE);
  return pill.target === 'minor' || realms.findIndex((r) => r.id === pill.target) > realmIndex(life.stage);
}

/** 隨機得到的丹藥一定合乎往後的突破：小階段用的，或下一個大境界用的；已到盡頭則為 null */
export function rollPill(life: Life, rng: Rng, major = false): Pill | null {
  if (life.stage >= LAST_STAGE) return null;
  const minor = byId(pills, pillRules.minorId);
  const next = realms[realmIndex(life.stage) + 1];
  const greater = next && pills.find((pill) => pill.target === next.id);
  if (!greater) return minor;
  if (major || isMajorStage(life.stage + 1)) return greater;
  return rng.pick([minor, greater]);
}

export function gainPill(life: Life, pill: Pill): string {
  life.pills.push(pill.id);
  return `得到${pill.name}，${describePill(pill)}`;
}

/** 記下這一世服過丹藥，影響「不假外物」 */
export function takePill(life: Life): void {
  if (!life.flags.includes(PILL)) life.flags.push(PILL);
}

/** 手上這種丹藥有幾枚是極品 */
export const superbCount = (life: Life, id: string): number => life.superb.filter((held) => held === id).length;

/** 取出一枚丹藥，回傳是不是極品；服用先取極品，拿去換東西則先取尋常的 */
export function takeOut(life: Life, held: string[], id: string, finest = true): boolean {
  const superb = superbCount(life, id);
  const chosen = superb > 0 && (finest || superb >= held.filter((other) => other === id).length);
  held.splice(held.indexOf(id), 1);
  if (chosen) life.superb.splice(life.superb.indexOf(id), 1);
  return chosen;
}

/** 突破前服下一枚丹藥；極品不留丹毒 */
export function swallow(life: Life, id: string): void {
  const { toxicity, lifespanCost = 0 } = byId(pills, id);
  if (!takeOut(life, life.pills, id)) addToxicity(life, toxicity);
  life.lifespanMonths -= Math.floor(remainingMonths(life) * lifespanCost);
  takePill(life);
}
