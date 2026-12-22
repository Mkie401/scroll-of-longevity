import { byId, perks, relics, type BoonEffects } from './data';
import { STAT_NAMES } from './gear';
import { effectsAt, perkLevel } from './perks';
import type { AttributeId, CombatId, Life } from './types';

/** 可加總的效果；倍率類另外以相乘計算 */
type SumKey = 'lifespanYears' | 'rootQuality' | 'breakthroughBonus' | 'mediumSeverity' | 'startingStones' | 'startingArts' | 'startingSkills';
type FactorKey = 'specialRootFactor' | 'deadlyFactor' | 'winGainFactor' | 'adventureFactor' | 'demonicFactor' | 'lootFactor' | 'cultivationFactor';

/** 跨世帶來的加成：輪迴樹節點與飾品 */
export type Boons = Partial<Pick<Life, 'perks' | 'relics'>>;

const effectsOf = ({ perks: ids = [], relics: held = [] }: Boons): BoonEffects[] => [
  ...[...new Set(ids)].map((id) => effectsAt(byId(perks, id), perkLevel(ids, id))),
  ...held.map((id) => byId(relics, id).effects),
];

export const boonSum = (boons: Boons, key: SumKey): number =>
  effectsOf(boons).reduce((sum, effects) => sum + (effects[key] ?? 0), 0);

export const boonFactor = (boons: Boons, key: FactorKey): number =>
  effectsOf(boons).reduce((product, effects) => product * (effects[key] ?? 1), 1);

export const boonAttribute = (boons: Boons, id: AttributeId): number =>
  effectsOf(boons).reduce((sum, effects) => sum + (effects.attributes?.[id] ?? 0), 0);

/** 出身的戰鬥倍率乘上各項加成 */
export function boonCombat(boons: Boons, base: Partial<Record<CombatId, number>> = {}): Partial<Record<CombatId, number>> {
  const factors = { ...base };
  for (const { combat } of effectsOf(boons)) {
    for (const [id, bonus] of Object.entries(combat ?? {}) as [CombatId, number][]) {
      factors[id] = (factors[id] ?? 1) * (1 + bonus);
    }
  }
  return factors;
}

/** 給玩家看的效果，例如「壽元 +10 年」 */
export function describeBoons(effects: BoonEffects): string {
  const { attributes = {}, combat = {} } = effects;
  const share = (value: number | undefined) => value && `${Math.round(value * 100)}%`;
  const beyond = (factor: number | undefined) => factor && share(factor - 1);
  const amounts: [string, string | number | undefined][] = [
    ['修為獲得', beyond(effects.cultivationFactor)],
    ['壽元', effects.lifespanYears && `${effects.lifespanYears} 年`],
    ['根骨', effects.rootQuality],
    ['悟性', attributes.insight],
    ['心境', attributes.mood],
    ['運氣', attributes.luck],
    ...(Object.entries(combat) as [CombatId, number][]).map(([id, value]): [string, string | number | undefined] => [STAT_NAMES[id], share(value)]),
    ['突破成功率', share(effects.breakthroughBonus)],
    ['領悟機率', beyond(effects.lootFactor)],
    ['奇遇機率', beyond(effects.adventureFactor)],
    ['開局靈石', effects.startingStones],
  ];
  const parts = amounts.flatMap(([name, value]) => (value ? [`${name} +${value}`] : []));
  if (effects.deadlyFactor && effects.deadlyFactor < 1) parts.push(`死鬥機率 -${share(1 - effects.deadlyFactor)}`);
  return parts.join('，');
}
