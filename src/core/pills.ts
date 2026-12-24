import { byId, pillRules, pills, realms, type Pill } from './data';
import { PILL } from './life';
import type { Rng } from './rng';
import { LAST_STAGE, isMajorStage, realmIndex } from './stages';
import { addToxicity } from './toxicity';
import type { Life } from './types';

/** 進入某個小階段時用得上的丹藥 */
export function pillFor(targetStage: number): Pill {
  const target = isMajorStage(targetStage) ? realms[realmIndex(targetStage)]!.id : 'minor';
  return pills.find((pill) => pill.target === target)!;
}

/** 破境丹藥的用途，例如「衝擊築基」 */
export const describePill = ({ target, bonus }: Pill): string =>
  `${target === 'minor' ? '小階段突破' : `衝擊${byId(realms, target).name}`}時服用，成功率 +${Math.round(bonus * 100)}%`;

export const pillCount = (life: Life, id: string): number => life.pills.filter((held) => held === id).length;

/** 這輩子往後是否還用得上；修為盡廢後重修也算 */
export function isPillUseful(life: Life, pill: Pill): boolean {
  if (life.stage >= LAST_STAGE) return false;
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

/** 突破前服下一枚丹藥 */
export function swallow(life: Life, id: string): void {
  life.pills.splice(life.pills.indexOf(id), 1);
  addToxicity(life, byId(pills, id).toxicity);
  takePill(life);
}
