import { balance, byId, consequences, elements, locations, origins, ranks, rootGrades, sects, type RootGrade } from './data';
import { boonCombat, boonFactor } from './boons';
import { LAST_STAGE, realmIndex, realmOf, requiredCultivation, subMultiplier } from './stages';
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

export function rootName(roots: string[]): string {
  const chars = roots.map((id) => byId(elements, id).name).join('');
  return `${chars}．${rootGrade(roots).name}`;
}

export const goldenCoreOf = (life: Life) =>
  life.goldenCore ? byId(balance.goldenCore.grades, life.goldenCore) : null;

export function combatStats(life: Life): Record<CombatId, number> {
  return stageStats(life.stage, boonCombat(life, byId(origins, life.originId).combat), goldenCoreOf(life)?.combat);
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
    (goldenCoreOf(life)?.cultivation ?? 1) *
    rootGrade(life.roots).multiplier *
    (1 + (life.attributes.insight - 5) * balance.cultivation.insightPerPoint) *
    boonFactor(life, 'cultivationFactor');
  return life.afflictions.reduce(
    (total, affliction) =>
      total * (byId(consequences, affliction.id).cultivationMultiplier ?? 1),
    base,
  );
}

/** 所在地的打坐倍率；在自家山門依階級另有加成，外人只能在山腳打坐 */
export function auraOf(life: Life): number {
  const { aura, kind, id } = byId(locations, life.location);
  if (kind !== 'sect') return aura;
  if (!life.sect || byId(sects, life.sect.id).location !== id) return 1;
  return aura + ranks[life.sect.rank]!.aura;
}

/** 打坐一個月的平均修為 */
export function monthlyGain(life: Life): number {
  const realm = realmOf(life.stage);
  const sit = realm.sitGain * (byId(origins, life.originId).sitMultiplier ?? 1);
  return (sit * auraOf(life) + realm.passiveGain) * cultivationMultiplier(life);
}

export function remainingMonths(life: Life): number {
  return Math.max(0, life.lifespanMonths - life.ageMonths);
}

export function isFull(life: Life): boolean {
  return life.cultivation >= requiredCultivation(life.stage);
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
