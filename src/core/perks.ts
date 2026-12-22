import { byId, perks, type Perk, type PerkEffects } from './data';
import type { CombatId, AttributeId, Life, Meta } from './types';

/** 可加總的效果；倍率類另外以相乘計算 */
type SumKey = 'lifespanYears' | 'rootQuality' | 'breakthroughBonus' | 'mediumSeverity' | 'startingStones' | 'startingArts' | 'startingSkills';
type FactorKey = 'specialRootFactor' | 'deadlyFactor' | 'winGainFactor' | 'adventureFactor' | 'demonicFactor' | 'lootFactor';

/** 節點的等級：同一個 id 在清單中出現幾次就是幾級，沒點亮為 0 */
export const perkLevel = (ids: string[], id: string): number => ids.filter((other) => other === id).length;

/** 某個節點在指定等級的完整效果 */
export function effectsAt(perk: Perk, level: number): PerkEffects {
  const step = perk.stepEffects ?? perk.effects;
  const grow = (first: object, next: object): object => Object.fromEntries(Object.entries(first).map(([key, value]) => {
    const more = (next as Record<string, unknown>)[key];
    if (typeof value !== 'number') return [key, grow(value as object, (more ?? {}) as object)];
    // 倍率以 1 為基準累加，1.3 之後每級 1.1 即為 1.3、1.4、1.5
    const base = key.endsWith('Factor') ? 1 : 0;
    return [key, value + ((more as number) - base) * (level - 1)];
  }));
  return grow(perk.effects, step) as PerkEffects;
}

const effectsOf = (ids: string[]): PerkEffects[] =>
  [...new Set(ids)].map((id) => effectsAt(byId(perks, id), perkLevel(ids, id)));

export const perkSum = (ids: string[], key: SumKey): number =>
  effectsOf(ids).reduce((sum, effects) => sum + (effects[key] ?? 0), 0);

export const perkFactor = (ids: string[], key: FactorKey): number =>
  effectsOf(ids).reduce((product, effects) => product * (effects[key] ?? 1), 1);

export const perkAttribute = (ids: string[], id: AttributeId): number =>
  effectsOf(ids).reduce((sum, effects) => sum + (effects.attributes?.[id] ?? 0), 0);

/** 出身的戰鬥倍率乘上節點加成 */
export function perkCombat(life: Life, base: Partial<Record<CombatId, number>> = {}): Partial<Record<CombatId, number>> {
  const factors = { ...base };
  for (const { combat } of effectsOf(life.perks)) {
    for (const [id, bonus] of Object.entries(combat ?? {}) as [CombatId, number][]) {
      factors[id] = (factors[id] ?? 1) * (1 + bonus);
    }
  }
  return factors;
}

/** 前置節點點亮任一個即可 */
export function isReachable(meta: Meta, perk: Perk): boolean {
  return perk.requires.length === 0 || perk.requires.some((id) => meta.perks.includes(id));
}

/** 下次投胎會生效的節點：已點亮且沒有關閉 */
export function activePerks(meta: Meta): string[] {
  return meta.perks.filter((id) => !meta.perksOff.includes(id));
}

/** 點亮或升到下一級的花費，已滿級為 null */
export const nextCost = (meta: Meta, perk: Perk): number | null => perk.costs[perkLevel(meta.perks, perk.id)] ?? null;

/** 點亮節點，或把已點亮的節點升一級 */
export function unlockPerk(meta: Meta, id: string): void {
  const perk = byId(perks, id);
  const cost = nextCost(meta, perk);
  if (cost === null) throw new Error('這個節點已經滿級');
  if (!isReachable(meta, perk)) throw new Error('須先點亮前一個節點');
  if (cost > meta.points) throw new Error('輪迴點數不足');
  meta.points -= cost;
  meta.perks.push(id);
}

export function togglePerk(meta: Meta, id: string): void {
  if (!byId(perks, id).toggle) throw new Error('這個節點不能關閉');
  if (!meta.perks.includes(id)) throw new Error('尚未點亮這個節點');
  meta.perksOff = meta.perksOff.includes(id)
    ? meta.perksOff.filter((other) => other !== id)
    : [...meta.perksOff, id];
}
