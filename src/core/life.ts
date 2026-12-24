import { facilityValue } from './abode';
import { isAttuned } from './arts';
import { balance, byId, consequences, elements, locations, origins, physiques, ranks, rootGrades, sects, type RootGrade } from './data';
import { boonCombat, boonFactor, boonSum } from './boons';
import { LAST_STAGE, isMajorStage, realmIndex, realmOf, requiredCultivation, subMultiplier } from './stages';
import type { CombatId, EntryKind, Life } from './types';

const LOG_LIMIT = 60;

/** 這一世服過丹藥 */
export const PILL = 'pill';

export function clampAttribute(value: number): number {
  return Math.min(balance.attributeMax, Math.max(balance.attributeMin, value));
}

export function rootGrade(roots: string[]): RootGrade {
  const special = roots.some((id) => byId(elements, id).special);
  const grade = rootGrades.find((g) => g.special === special && g.count === roots.length);
  if (!grade) throw new Error(`沒有對應的靈根品級：${roots.join(',')}`);
  return grade;
}

/** 生來沒有靈根，走淬體一途 */
export const isRootless = ({ roots }: Pick<Life, 'roots'>): boolean => roots.length === 0;

/** 特殊靈根的代價；特殊靈根只會單獨出現 */
export const rootDrawback = ({ roots }: Life) => (roots[0] ? byId(elements, roots[0]).drawback : undefined);

/** 靈根的修練倍率；特殊靈根要主修相合的功法才快，無靈根依淬體的固定曲線 */
export function rootMultiplier(life: Life): number {
  if (isRootless(life)) return balance.tempering[realmIndex(life.stage)]!;
  const { multiplier, matchedMultiplier } = rootGrade(life.roots);
  return matchedMultiplier && isAttuned(life) ? matchedMultiplier : multiplier;
}

export function rootName(roots: string[]): string {
  if (roots.length === 0) return rootGrade(roots).name;
  const chars = roots.map((id) => byId(elements, id).name).join('');
  return `${chars}．${rootGrade(roots).name}`;
}

export const goldenCoreOf = (life: Life) =>
  life.goldenCore ? byId(balance.goldenCore.grades, life.goldenCore) : null;

/** 金丹的潛力到元嬰才顯現 */
const potentialOf = (life: Life) => (life.stage >= balance.secondArt.minStage ? goldenCoreOf(life) : null);

export function combatStats(life: Life): Record<CombatId, number> {
  const factors = boonCombat(life, byId(origins, life.originId).combat);
  for (const [id, factor] of Object.entries(rootDrawback(life)?.combat ?? {})) factors[id as CombatId] = (factors[id as CombatId] ?? 1) * factor;
  return stageStats(life.stage, factors, potentialOf(life)?.combat);
}

/** 某階段的基礎戰鬥屬性，乘上各項倍率 */
export function stageStats(
  stage: number,
  factors: Partial<Record<CombatId, number>> = {},
  overall = 1,
): Record<CombatId, number> {
  const growth = balance.combatRealmGrowth ** realmIndex(stage) * subMultiplier(stage) * overall;
  const stat = (id: CombatId) =>
    Math.round(balance.combatBase[id] * growth * (factors[id] ?? 1));
  return {
    hp: stat('hp'),
    qi: stat('qi'),
    attack: stat('attack'),
    defense: stat('defense'),
    speed: stat('speed'),
    spirit: stat('spirit'),
  };
}

/** 靈根、悟性與身上後果合計的修練倍率 */
export function cultivationMultiplier(life: Life): number {
  const base =
    (potentialOf(life)?.cultivation ?? 1) *
    rootMultiplier(life) *
    (1 + (life.attributes.insight - 5) * balance.cultivation.insightPerPoint) *
    boonFactor(life, 'cultivationFactor') * (realmIndex(life.stage) === 0 ? boonFactor(life, 'qiRealmFactor') : 1);
  return life.afflictions.reduce(
    (total, affliction) =>
      total * (byId(consequences, affliction.id).cultivationMultiplier ?? 1),
    base,
  );
}

/** 所在地的打坐倍率；洞府的聚靈陣另有加成；在自家山門依階級另有加成，外人只能在山腳打坐。無靈根不吃靈氣，到哪裡都一樣 */
export function auraOf(life: Life): number {
  if (isRootless(life)) return 1;
  const { aura, kind, id } = byId(locations, life.location);
  if (kind !== 'sect') return aura + facilityValue(life, 'array');
  if (!life.sect || byId(sects, life.sect.id).location !== id) return 1;
  return aura + ranks[life.sect.rank]!.aura;
}

/** 打坐一個月的平均修為 */
export function monthlyGain(life: Life): number {
  const realm = realmOf(life.stage);
  const early = realmIndex(life.stage) <= 1 ? bodyOf(life)?.earlySitFactor ?? 1 : 1;
  const sit = realm.sitGain * (byId(origins, life.originId).sitMultiplier ?? 1) * early;
  return (sit * auraOf(life) + realm.passiveGain) * cultivationMultiplier(life);
}

/** 打坐一個月的平均修為；情境只影響打坐，不影響以打坐月數計算的其他收穫 */
export const sittingGain = (life: Life): number => monthlyGain(life) * boonFactor(life, 'sitFactor');

export function remainingMonths(life: Life): number {
  return Math.max(0, life.lifespanMonths - life.ageMonths);
}

const bodyOf = (life: Life) => (life.physique ? byId(physiques, life.physique) : null);

/** 這一階圓滿所需的修為；有些體質衝擊大境界前要積累更多 */
export function requirementOf(life: Life): number {
  const upcoming = life.stage < LAST_STAGE && isMajorStage(life.stage + 1);
  return Math.round(requiredCultivation(life.stage) * (1 + (upcoming ? (bodyOf(life)?.majorRequirement ?? 0) + boonSum(life, 'majorRequirement') : 0)));
}

export function isFull(life: Life): boolean {
  return life.cultivation >= requirementOf(life);
}

export function isAtCap(life: Life): boolean {
  return life.stage >= LAST_STAGE && isFull(life);
}

export function addLog(life: Life, text: string, kind: EntryKind = 'normal'): void {
  life.log.push({ age: life.ageMonths, text, kind });
  if (life.log.length > LOG_LIMIT) life.log.splice(0, life.log.length - LOG_LIMIT);
}

export function addChronicle(life: Life, text: string, kind: EntryKind = 'normal'): void {
  life.chronicle.push({ age: life.ageMonths, text, kind });
}
