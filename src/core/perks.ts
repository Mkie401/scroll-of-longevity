import { byId, perks, type Perk, type PerkEffects } from './data';
import type { CombatId, AttributeId, Life, Meta } from './types';

/** 可加總的效果；倍率類另外以相乘計算 */
type SumKey = 'lifespanYears' | 'rootQuality' | 'breakthroughBonus' | 'mediumSeverity' | 'startingStones' | 'startingArts' | 'startingSkills';
type FactorKey = 'specialRootFactor' | 'deadlyFactor' | 'winGainFactor' | 'adventureFactor' | 'demonicFactor' | 'lootFactor';

const effectsOf = (ids: string[]): PerkEffects[] => ids.map((id) => byId(perks, id).effects);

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

export function unlockPerk(meta: Meta, id: string): void {
  const perk = byId(perks, id);
  if (meta.perks.includes(id)) throw new Error('這個節點已經點亮');
  if (!isReachable(meta, perk)) throw new Error('須先點亮前一個節點');
  if (perk.cost > meta.points) throw new Error('輪迴點數不足');
  meta.points -= perk.cost;
  meta.perks.push(id);
}

export function togglePerk(meta: Meta, id: string): void {
  if (!byId(perks, id).toggle) throw new Error('這個節點不能關閉');
  if (!meta.perks.includes(id)) throw new Error('尚未點亮這個節點');
  meta.perksOff = meta.perksOff.includes(id)
    ? meta.perksOff.filter((other) => other !== id)
    : [...meta.perksOff, id];
}
