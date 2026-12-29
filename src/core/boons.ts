import { byId, origins, relics, type BoonEffects, type Passive } from './data';
import { STAT_NAMES } from './gear';
import { treeEffects } from './perks';
import { describeWay } from './way-rules';
import type { AttributeId, CombatId, Life } from './types';

type NumberKey = { [K in keyof BoonEffects]-?: BoonEffects[K] extends number | undefined ? K : never }[keyof BoonEffects];
type FactorKey = Extract<NumberKey, `${string}Factor`>;
type SumKey = Exclude<NumberKey, FactorKey>;

/** 跨世帶來的加成：輪迴樹的節點與情境、飾品、特殊出身，以及改版前投胎時的加成 */
export type Boons = Partial<Pick<Life, 'upgrades' | 'scenarios' | 'relics' | 'carried' | 'originId'>>;

const effectsOf = (boons: Boons): BoonEffects[] => [
  ...treeEffects(boons),
  ...(boons.carried ?? []),
  ...(boons.relics ?? []).map((id) => byId(relics, id).effects),
  ...(boons.originId ? [byId(origins, boons.originId).effects ?? {}] : []),
];

/** 只看輪迴樹，不含飾品與出身 */
export const treeOnly = ({ upgrades, scenarios, carried }: Boons): Boons => ({ upgrades, scenarios, carried });

export const boonSum = (boons: Boons, key: SumKey): number =>
  effectsOf(boons).reduce((sum, effects) => sum + (effects[key] ?? 0), 0);

/** 不能相加的加成取最好的一項，沒有則為 0 */
export const boonBest = (boons: Boons, key: SumKey): number => Math.max(0, ...effectsOf(boons).map((effects) => effects[key] ?? 0));

export const boonFactor = (boons: Boons, key: FactorKey): number =>
  effectsOf(boons).reduce((product, effects) => product * (effects[key] ?? 1), 1);

export const boonPassives = (boons: Boons): Passive[] => effectsOf(boons).flatMap(({ passive }) => passive ?? []);

export const boonRootPool = (boons: Boons): string | undefined => effectsOf(boons).find(({ rootPool }) => rootPool)?.rootPool;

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

/** 在秘境失手時，行囊原本遺落的比例 */
export const LOSS = 0.5;
/** 這個人失手時會遺落多少 */
export const lossRate = (boons: Boons): number => LOSS - boonBest(boons, 'haulKept');

/** 給玩家看的效果，例如「壽元 +10 年」 */
export function describeBoons(effects: BoonEffects): string {
  const { attributes = {}, combat = {} } = effects;
  const share = (value: number | undefined) => value && `${Math.round(value * 100)}%`;
  const beyond = (factor: number | undefined) => factor && share(factor - 1);
  const amounts: [string, string | number | undefined][] = [
    ['修為獲得', beyond(effects.cultivationFactor)],
    ['壽元', effects.lifespanYears && `${effects.lifespanYears} 年`],
    ['悟性', attributes.insight],
    ['心境', attributes.mood],
    ['運氣', attributes.luck],
    ...(Object.entries(combat) as [CombatId, number][]).map(([id, value]): [string, string | number | undefined] => [STAT_NAMES[id], share(value)]),
    ['突破成功率', share(effects.breakthroughBonus)],
    ['領悟機率', beyond(effects.lootFactor)],
    ['奇遇機率', beyond(effects.adventureFactor)],
    ['開局靈石', effects.startingStones],
  ];
  amounts.push(
    ['壽元', beyond(effects.lifespanFactor)],
    ['突破大境界成功率', share(effects.majorBonus)],
    ['丹毒消退速度', beyond(effects.toxicityDecayFactor)],
    ['沉澱上限', share(effects.settleCap)],
    ['單、雙靈根機率權重', share(effects.highRoot)],
    ['高階體質機率權重', share(effects.highPhysique)],
    ['熟練度獲得', beyond(effects.masteryFactor)],
    ['體質免費重抽', effects.freeRedraws && `${effects.freeRedraws} 次`],
    ['體質選項', effects.extraChoices],
    ['飾品欄位', effects.relicSlots],
    ['特殊出身機率', beyond(effects.specialOriginFactor)],
    ['再入秘境', effects.extraRealms && `${effects.extraRealms} 次`],
  );
  const parts = amounts.flatMap(([name, value]) => (value ? [`${name} +${value}`] : []));
  if (effects.deadlyFactor && effects.deadlyFactor < 1) parts.push(`死鬥機率 -${share(1 - effects.deadlyFactor)}`);
  const lowered: [string, number | undefined][] = [['走火入魔機率', effects.deviationFactor], ['心魔強度', effects.demonFactor], ['輕、中度後果機率', effects.mildFactor], ['坊市價格', effects.priceFactor], ['指定特殊出身的花費', effects.originPriceFactor]];
  for (const [name, factor] of lowered) if (factor) parts.push(`${name} -${share(1 - factor)}`);
  if (effects.batchSit) parts.push('練氣期可坐至瓶頸');
  if (effects.secondRealm) parts.push('金丹起可輔修，效果五折');
  if (effects.secondRatio) parts.push(`元嬰輔修效果 ${share(effects.secondRatio)}`);
  if (effects.resonanceRatio) parts.push(`元嬰起共鳴時輔修效果 ${share(effects.resonanceRatio)}`);
  if (effects.loreFactor) parts.push(`野外失傳之物的權重 +${beyond(effects.loreFactor)}`);
  if (effects.probeEase) parts.push(`神識達對方 ${share(1 - effects.probeEase)} 即可看穿`);
  if (effects.passive?.clashSense) parts.push(`領域對撞神識 +${share(effects.passive.clashSense)}`);
  if (effects.passive?.lawWard) parts.push(`殘界法則的傷害 -${share(effects.passive.lawWard)}`);
  if (effects.rhymePower) parts.push(`每道道韻的加成 +${share(effects.rhymePower)}`);
  const gains: [string, string | number | undefined][] = [
    ['入門貢獻', effects.joinMerit], ['三人的初始情誼', effects.circleBond], ['煉丹成功率', share(effects.brewBonus)], ['極品機率', beyond(effects.superbFactor)],
    ['裝備掉落機率', beyond(effects.gearFactor)], ['陣盤與陣法效果', beyond(effects.formationFactor)], ['氣力、水與燈火', effects.realmSupply], ['秘境交手傷害', share(effects.realmDamage)],
    ['佩劍時暴擊機率', share(effects.swordCritical)], ['血鬥、守位與魔令的傷害', share(effects.duelDamage)], ['惡名帶來的加成', beyond(effects.infamyFactor)],
    ['惡名滿時的攻擊', share(effects.infamyAttack)], ['勝過仇家、追兵與挑戰者的修為', beyond(effects.feudFactor)],
  ];
  parts.push(...gains.flatMap(([name, value]) => (value ? [`${name} +${value}`] : [])));
  if (effects.abodeCostFactor) parts.push(`洞府升級花費 -${share(1 - effects.abodeCostFactor)}`);
  if (effects.haulKept) parts.push(`失手時遺落 ${share(LOSS - effects.haulKept)} 行囊`);
  if (effects.mishapFactor) parts.push(`魔令節外生枝的機率 -${share(1 - effects.mishapFactor)}`);
  if (effects.writSteal) parts.push(`魔令得手時 ${share(effects.writSteal)} 機率另學一門技法`);
  const { passive = {} } = effects;
  parts.push(...describeWay(passive));
  if (passive.defenseAttack) parts.push(`防禦的 ${share(passive.defenseAttack)} 化為攻擊`);
  if (passive.alternate) parts.push(`連續施放不同屬性的技法時傷害 +${share(passive.alternate)}`);
  if (passive.minionPower) parts.push(`召喚物傷害 +${share(passive.minionPower)}`);
  if (effects.rhymeKept) parts.push('突破失敗保留道韻');
  return parts.join('，');
}
