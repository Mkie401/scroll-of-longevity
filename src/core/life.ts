import { facilityValue, inAbode } from './abode';
import { attunedRoot } from './arts';
import { balance, byId, consequences, elements, heaven, heavenlyGrades, immortalForms, locations, origins, physiques, ranks, rootGrades, sects, type RootElement, type RootGrade } from './data';
import { drainOf, isVeiled } from './heaven-rules';
import { veinAura } from './late-rules';
import { boonCombat, boonFactor, boonSum } from './boons';
import { relicSum } from './relic-effects';
import type { Physique, PhysiqueTraits } from './physique-rules';
import { LAST_STAGE, isMajorStage, realmIndex, realmOf, requiredCultivation, subMultiplier } from './stages';
import { isClear, scarred, storms } from './storm-rules';
import type { CombatId, EntryKind, Life } from './types';

const LOG_LIMIT = 60;

/** 這一世服過丹藥 */
export const PILL = 'pill';

/** 走完一座秘境時留下的線頭，成就以此判定 */
export const conqueredFlag = (place: string): string => `conquered:${place}`;

export function clampAttribute(value: number): number {
  return Math.min(balance.attributeMax, Math.max(balance.attributeMin, value));
}

export function rootGrade(roots: string[]): RootGrade {
  const special = roots.some((id) => byId(elements, id).special);
  const grade = rootGrades.find((g) => g.special === special && g.count === roots.length);
  if (!grade) throw new Error(`沒有對應的靈根品級：${roots.join(',')}`);
  return grade;
}

/** 靈根的全貌：身上全部的，加上哪一種是附生、是否淬成天靈根 */
export type Roots = Pick<Life, 'roots' | 'graft' | 'heavenly'>;

/** 本命靈根，不含附生的。品級、純度與相剋都只看它 */
export const naturalRoots = ({ roots, graft }: Pick<Roots, 'roots' | 'graft'>): string[] => (graft ? roots.filter((id) => id !== graft) : roots);

export function gradeOf(life: Roots): RootGrade {
  const grade = rootGrade(naturalRoots(life));
  return life.heavenly ? heavenlyGrades.find(({ special }) => special === grade.special)! : grade;
}

type Body = Pick<Life, 'physique' | 'bodyState'>;

/** 這一世的體質；仙體看解開了幾道封印 */
export const bodyOf = ({ physique, bodyState }: Body): Physique | null =>
  (!physique ? null : physique === immortalForms[0]!.id ? immortalForms[bodyState.unsealed]! : byId(physiques, physique));

/** 體質帶來的修行規則 */
export const traitsOf = (life: Body): PhysiqueTraits => bodyOf(life)?.traits ?? {};

/** 體質能駕馭任何靈根的技法 */
export const embracesAll = (life: Body): boolean => bodyOf(life)?.passive.anyElement ?? false;

/** 生來沒有靈根，走淬體一途 */
export const isRootless = ({ roots }: Pick<Life, 'roots'>): boolean => roots.length === 0;

/** 特殊靈根的代價，附生的也算；淬成天靈根的本命靈根沒有代價 */
export function rootDrawback(life: Roots): NonNullable<RootElement['drawback']> | undefined {
  const costs = life.roots.filter((id) => !(life.heavenly && id !== life.graft)).flatMap((id) => byId(elements, id).drawback ?? []);
  if (costs.length <= 1) return costs[0];
  const majorBonus = costs.reduce((sum, cost) => sum + (cost.majorBonus ?? 0), 0);
  return Object.assign({}, ...costs, { combat: Object.assign({}, ...costs.map(({ combat }) => combat)) }, majorBonus && { majorBonus });
}

/** 主修附生靈根的功法時，比照特殊靈根的相合倍率 */
export const GRAFT_MULTIPLIER = rootGrades.find(({ special }) => special)!.matchedMultiplier!;

/** 靈根的修練倍率；特殊靈根要主修相合的功法才快，無靈根依淬體的固定曲線 */
export function rootMultiplier(life: Life): number {
  const { lockRootMultiplier } = traitsOf(life);
  if (lockRootMultiplier) return lockRootMultiplier;
  if (isRootless(life)) return balance.tempering[realmIndex(life.stage)]!;
  const { multiplier, matchedMultiplier = 0 } = gradeOf(life);
  const root = attunedRoot(life);
  return root ? Math.max(multiplier, root === life.graft ? GRAFT_MULTIPLIER : matchedMultiplier) : multiplier;
}

export function rootName(life: Roots): string {
  const roots = naturalRoots(life);
  if (roots.length === 0) return rootGrade(roots).name;
  const chars = roots.map((id) => byId(elements, id).name).join('');
  const name = life.heavenly ? `天${chars}靈根` : `${chars}．${rootGrade(roots).name}`;
  return life.graft ? `${name}，附生${byId(elements, life.graft).name}` : name;
}

export const goldenCoreOf = (life: Life) =>
  life.goldenCore ? byId(balance.goldenCore.grades, life.goldenCore) : null;

/** 金丹的潛力到元嬰才顯現 */
const potentialOf = (life: Life) => (life.stage >= balance.secondArt.minStage ? goldenCoreOf(life) : null);

/** 噬道之體吞噬對手累積的全屬性加成 */
export function devouredBonus(life: Life): number {
  const { deadlyWinPermanentAllStats: growth = 0, deadlyWinMaxStats: most = Infinity } = traitsOf(life);
  return Math.min(most, growth * life.bodyState.devoured);
}

export function combatStats(life: Life): Record<CombatId, number> {
  const factors = boonCombat(life, byId(origins, life.originId).combat);
  for (const [id, factor] of Object.entries(rootDrawback(life)?.combat ?? {})) factors[id as CombatId] = (factors[id as CombatId] ?? 1) * factor;
  factors.hp = (factors.hp ?? 1) * scarred(life);
  return stageStats(life.stage, factors, (potentialOf(life)?.combat ?? 1) * (1 + devouredBonus(life)));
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

/** 含靈玉蟬記得壽盡的滋味：壽元將盡時修為加快 */
const dusk = (life: Life): number =>
  remainingMonths(life) < life.lifespanMonths * relicSum(life, 'duskShare') ? relicSum(life, 'duskCultivation') : 0;

/** 修為增加；圓滿後多出來的，帶著納元珠時存下一部分。傳回實際增加的量 */
export function addCultivation(life: Life, amount: number): number {
  const required = requirementOf(life);
  const before = life.cultivation;
  life.cultivation = Math.min(required, before + amount);
  const spilled = amount - (life.cultivation - before);
  const share = spilled > 0 ? relicSum(life, 'pearlShare') : 0;
  if (share) life.relicState.pearl = Math.max(life.relicState.pearl, Math.min(required * relicSum(life, 'pearlCap'), life.relicState.pearl + spilled * share));
  return life.cultivation - before;
}

/** 靈根、悟性與身上後果合計的修練倍率 */
export function cultivationMultiplier(life: Life): number {
  const base =
    (potentialOf(life)?.cultivation ?? 1) *
    rootMultiplier(life) *
    (1 + (life.attributes.insight - 5) * balance.cultivation.insightPerPoint) *
    (1 + dusk(life)) * boonFactor(life, 'cultivationFactor') * (realmIndex(life.stage) === 0 ? boonFactor(life, 'qiRealmFactor') : 1);
  return life.afflictions.reduce(
    (total, affliction) =>
      total * (byId(consequences, affliction.id).cultivationMultiplier ?? 1),
    base,
  );
}

/** 所在地的打坐倍率；坐空了的地方靈氣稀薄；洞府的聚靈陣另有加成；在自家山門依階級另有加成，外人只能在山腳打坐。無靈根的人到哪裡都一樣 */
export function auraOf(life: Life): number {
  if (isRootless(life) ) return 1;
  const { aura, kind, id } = byId(locations, life.location);
  const left = 1 - drainOf(life);
  if (kind !== 'sect') return (aura + facilityValue(life, 'array') + (inAbode(life) ? veinAura(life) : 0)) * left;
  if (!life.sect || byId(sects, life.sect.id).location !== id) return left;
  return (aura + ranks[life.sect.rank]!.aura) * left;
}

/** 打坐一個月的平均修為 */
export function monthlyGain(life: Life): number {
  const realm = realmOf(life.stage);
  const sit = realm.sitGain * (byId(origins, life.originId).sitMultiplier ?? 1);
  return (sit * auraOf(life) + realm.passiveGain) * cultivationMultiplier(life);
}

/** 打坐一個月的平均修為；情境與體質的倍率只影響打坐，不影響以打坐月數計算的其他收穫 */
export const sittingGain = (life: Life): number => monthlyGain(life) * boonFactor(life, 'sitFactor') * (traitsOf(life).sitFactor ?? 1) * (isVeiled(life) ? heaven.veil.cultivation : 1) * (isClear(life) ? storms.clear.sit : 1);

export function remainingMonths(life: Life): number {
  return Math.max(0, life.lifespanMonths - life.ageMonths);
}

/** 這一階圓滿所需的修為；有些體質衝擊大境界前要積累更多 */
export function requirementOf(life: Life): number {
  const upcoming = life.stage < LAST_STAGE && isMajorStage(life.stage + 1);
  const { cultivationReqFactor = 1, majorCultivationReqFactor = 1 } = traitsOf(life);
  return Math.round(requiredCultivation(life.stage) * cultivationReqFactor * (upcoming ? majorCultivationReqFactor + boonSum(life, 'majorRequirement') : 1));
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
