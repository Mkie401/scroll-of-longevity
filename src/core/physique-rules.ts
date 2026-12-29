import type { Innate, Passive, SkillEffect } from './data';
import type { AttributeId } from './types';

/** 體質帶來的規則：只影響修行、不進戰鬥的部分 */
export interface PhysiqueTraits {
  initAttributes?: Partial<Record<AttributeId, number>>;
  /** 運氣鎖定在這個值 */
  luckLock?: number;
  /** 打坐所得的倍率 */
  sitFactor?: number;
  /** 沉澱累積突破成功率的倍率 */
  settleFactor?: number;
  /** 打坐不吃靈氣，到哪裡都一樣 */
  ignoreAura?: boolean;
  /** 靈根的修練倍率鎖定在這個值 */
  lockRootMultiplier?: number;
  /** 每一階所需修為的倍率 */
  cultivationReqFactor?: number;
  /** 衝擊大境界前，那一階所需修為的倍率 */
  majorCultivationReqFactor?: number;
  breakthroughBonus?: number;
  majorBreakthroughBonus?: number;
  /** 閉關突破所花時間的倍率 */
  breakthroughMonthsFactor?: number;
  /** 突破成功時另外出現的異象 */
  breakthroughOmenText?: string;
  /** 大境界突破不必打心魔戰，也不會走火入魔 */
  immuneInnerDemon?: boolean;
  /** 突破失敗不會傷到肉身 */
  immuneBreakthroughBodyConsequence?: boolean;
  /** 走火入魔的權重倍率 */
  deviationFactor?: number;
  /** 突破大境界後，前世的仇家找上門 */
  majorBreakthroughNemesis?: boolean;
  /** 突破時想通線索的機率倍率 */
  clueBreakthroughFactor?: number;
  toxicityGainFactor?: number;
  healPillPotency?: number;
  /** 服什麼丹藥都沒有用 */
  noPills?: boolean;
  /** 療傷的丹藥沒有用 */
  noHealPills?: boolean;
  noGear?: boolean;
  /** 遇敵不能避開或逃離 */
  cannotFlee?: boolean;
  /** 天生的靈根封著，等同沒有靈根 */
  rootsSealed?: boolean;
  /** 靈根天賦與出身的神通都不生效 */
  talentsSealed?: boolean;
  /** 渡劫時敵人的強度倍率 */
  tribulationFactor?: number;
  /** 遊歷遇上死鬥的機率倍率 */
  deadlyFactor?: number;
  /** 越階取勝時，修為與靈石的倍率 */
  overcomeRewardFactor?: number;
  /** 地點的境界門檻放寬幾階；秘境不在此列 */
  trespassStages?: number;
  /** 越階取勝後，下一次大境界突破不受體質拖累 */
  overcomeClearsBreakthroughPenalty?: boolean;
  /** 魔道的功法與技法不犯正派門規，正魔雙修也不會被識破 */
  ignoreAlignmentSkillLimit?: boolean;
  extraSkillSlots?: number;
  /** 帶著上一世最熟練的技法 */
  inheritTopSkill?: boolean;
  /** 每世幾次，死鬥落敗時回到戰前 */
  fatalRewindPerLife?: number;
  fatalRewindLifespanCost?: number;
  /** 回溯後，所有技法各退幾重 */
  fatalRewindMasteryLoss?: number;
  /** 每次死鬥取勝，全屬性永久提高的比例與上限 */
  deadlyWinPermanentAllStats?: number;
  deadlyWinMaxStats?: number;
  winExtraCultivationFactor?: number;
  winStealSkillChance?: number;
  /** 超過這麼多個月沒有取勝，就開始挨餓；閉關時不計 */
  hungerMonthsLimit?: number;
  hungerMonthlyCultivationLoss?: number;
  hungerMonthlyLifespanYearsLoss?: number;
}

/** 直接搬進戰鬥被動的規則，名稱與 Passive 相同 */
const COMBAT_TRAITS = [
  'elementVulnerability', 'selfBleedPerRound', 'healingReceivedFactor', 'leechFactor', 'noShield', 'noWoodHeal', 'qiCostFactor', 'noNaturalQiRegen', 'castWithHpWhenOom', 'reverseSuppression',
] as const;

type RawEffect =
  | SkillEffect
  | { type: 'shield'; ratio: number; basis: 'maxHp' | 'maxQi'; onBreakCounterPower?: number }
  | { type: 'immuneAllDebuffs'; rounds: number }
  | { type: 'revive'; ratio: number }
  | { type: 'reviveSequence'; ratios: number[] }
  | { type: 'burnRemainingLifespan'; ratio: number };

/** 使用者寫的體質資料，欄位名稱照原稿 */
export interface RawPhysique {
  id: string;
  name: string;
  grade: string;
  routes?: string[];
  lore: string;
  lifespanFactor?: number;
  passive: Omit<Passive, 'haste' | 'fury'> & { spiritDefense?: number; controlResist?: number; haste?: number; fury?: number };
  traits?: PhysiqueTraits & Pick<Passive, (typeof COMBAT_TRAITS)[number]> & { furyCap?: number };
  innate?: {
    id: string;
    name: string;
    when: 'opening' | 'passive' | 'hpBelow' | 'onMinionDeathOrEnemyDebuff' | 'onLethal' | 'preBattleToggle' | 'everyNRounds';
    threshold?: number;
    usesPerBattle?: number;
    maxStacks?: number;
    interval?: number;
    element: string;
    cost?: { remainingLifespanRatio: number; minYears: number };
    effects?: RawEffect[];
    summary?: string;
  };
  pending?: string;
}

/** 整理成規則用的體質 */
export interface Physique {
  id: string;
  name: string;
  grade: string;
  /** 適合的路線，符合任一條就相合；沒有寫的不拘路線，加成也不會放大 */
  routes: string[];
  lore: string;
  lifespanFactor: number;
  /** 路線相合時放大 */
  passive: Passive;
  /** 不隨路線放大的部分：代價，以及常駐的神通 */
  fixed: Passive[];
  traits: PhysiqueTraits;
  /** 要施展的神通 */
  innate?: Innate;
  /** 常駐的神通：替死重塑，或只有說明的特性 */
  trait?: { id: string; name: string; summary?: string; revives?: number[]; stun?: number; lifespanCost?: number };
  /** 開戰前付出壽元才會發動的神通 */
  vow?: { innate: Innate; ratio: number; minYears: number };
  pending?: string;
}

function readPassive({ spiritDefense, controlResist, haste, fury, ...rest }: RawPhysique['passive']): Passive {
  return {
    ...rest,
    ...(spiritDefense && { senseGuard: spiritDefense }),
    ...(controlResist && { steadfast: controlResist }),
    // 體質的急速至少留一回合冷卻，煞氣加的是傷害而不是攻擊，與功法的同名效果不同
    ...(haste && { swift: haste }),
    ...(fury && { rage: fury }),
  };
}

function readEffect(effect: RawEffect): SkillEffect[] {
  switch (effect.type) {
    case 'shield':
      return 'basis' in effect ? [{ type: 'shield', ratio: effect.ratio, basis: effect.basis, reflect: ('onBreakCounterPower' in effect && effect.onBreakCounterPower) || 0 }] : [effect];
    case 'immuneAllDebuffs': return [{ type: 'sanctity', rounds: effect.rounds }];
    case 'revive':
    case 'reviveSequence':
    case 'burnRemainingLifespan': return [];
    default: return [effect];
  }
}

const WHEN = { opening: 'opening', hpBelow: 'desperate', onMinionDeathOrEnemyDebuff: 'feast', everyNRounds: 'cycle', preBattleToggle: 'opening' } as const;

/** 把原稿翻譯成戰鬥與修行讀得懂的規則 */
export function readPhysique(raw: RawPhysique, desperateRatio: number): Physique {
  const { innate, traits = {}, routes = [], lifespanFactor = 1 } = raw;
  const burden = Object.fromEntries(COMBAT_TRAITS.flatMap((key) => (traits[key] === undefined ? [] : [[key, traits[key]]]))) as Passive;
  const physique: Physique = {
    id: raw.id, name: raw.name, grade: raw.grade, routes, lore: raw.lore, lifespanFactor, traits,
    passive: { ...readPassive(raw.passive), ...(traits.furyCap && { rageCap: traits.furyCap }) }, fixed: Object.keys(burden).length ? [burden] : [], ...(raw.pending && { pending: raw.pending }),
  };
  if (!innate) return physique;
  const { id, name, when, effects = [], cost } = innate;
  if (when === 'passive') return { ...physique, trait: { id, name, summary: innate.summary! } };
  if (when === 'onLethal') {
    const revives = effects.flatMap((effect) => (effect.type === 'revive' ? [effect.ratio] : effect.type === 'reviveSequence' ? effect.ratios : []));
    const burn = effects.find((effect) => effect.type === 'burnRemainingLifespan');
    const stun = effects.find((effect) => effect.type === 'control');
    physique.fixed.push(...revives.slice(0, innate.usesPerBattle).map((undying): Passive => ({ undying, ...(burn && { fated: true }), ...(stun && { quake: stun.rounds }) })));
    return { ...physique, trait: { id, name, revives, ...(stun && { stun: stun.rounds }), ...(burn && { lifespanCost: burn.ratio }) } };
  }
  const skill: Innate = {
    id, name, when: WHEN[when], element: innate.element, effects: effects.flatMap(readEffect),
    ...(when === 'hpBelow' && { below: innate.threshold ?? desperateRatio }),
    ...(innate.interval && { interval: innate.interval }),
    ...(innate.maxStacks && { stacks: innate.maxStacks }),
  };
  return cost ? { ...physique, vow: { innate: skill, ratio: cost.remainingLifespanRatio, minYears: cost.minYears } } : { ...physique, innate: skill };
}

/** 神通施展時的效果，戰鬥與說明共用 */
export type InnateEffect =
  /** 幾回合內技法的靈力消耗降低 */
  | { type: 'thriftBuff'; value: number; rounds: number }
  /** 幾回合內技法冷卻減少，至少留一回合 */
  | { type: 'hasteBuff'; value: number; rounds: number }
  /** 免疫下一次控制 */
  | { type: 'immuneControlOnce' }
  /** 清除一個負面狀態 */
  | { type: 'cleanseOne' }
  /** 氣血回到幾回合前，並把這段時間承受的傷害還給對方一部分 */
  | { type: 'rewindHp'; roundsBack: number; reflectDamageTakenRatio: number; ignoreDefense: number }
  /** 不耗靈力施展一次對方最強的技法 */
  | { type: 'copyEnemyStrongestSkill'; freeCast: boolean }
  /** 奪走對方一項功法或天賦的效果 */
  | { type: 'stealEnemyBuffAura'; chance: number }
  /** 天劫落雷：對手不弱於自己時劈對手，否則先劈自己 */
  | {
    type: 'tribulationStrike'; ignoreDefense: number;
    vsHigherOrEqual: { enemyPower: number; bonusPowerPerStageGap: number; stunChance: number; stunRounds: number };
    vsLower: { selfMaxHpRatio: number; enemyPower: number };
  };

/** 體質才有的戰鬥被動 */
export interface PhysiquePassive {
  /** 每回合回復的最大靈力比例 */
  qiRegen?: number;
  /** 完全閃過一擊的機率 */
  dodge?: number;
  freezeImmune?: boolean;
  slowImmune?: boolean;
  burnImmune?: boolean;
  /** 受到攻擊後，令攻擊者減速的機率 */
  retaliateSlow?: { chance: number; value: number; rounds: number };
  minionStats?: { hp?: number; attack?: number };
  minionPower?: number;
  formationPower?: number;
  /** 所有攻擊無視防禦的比例 */
  ignoreDefense?: number;
  /** 技法冷卻減少的回合數，至少留一回合 */
  swift?: number;
  /** 每損失一成氣血，傷害提高的比例與上限 */
  rage?: number;
  rageCap?: number;
  /** 切換屬性施放技法時回復的靈力比例 */
  alternateQiRestore?: number;
  /** 五行受制時不減傷，也不多受剋制的傷害 */
  ignoreElementDisadvantage?: boolean;
  /** 受到這些屬性或狀態的傷害增加的比例 */
  elementVulnerability?: Record<string, number>;
  /** 每回合結束自損的最大氣血比例，不會致命 */
  selfBleedPerRound?: number;
  healingReceivedFactor?: number;
  leechFactor?: number;
  /** 護盾與護身靈光都附不上身 */
  noShield?: boolean;
  /** 木屬性的回復無效 */
  noWoodHeal?: boolean;
  qiCostFactor?: number;
  noNaturalQiRegen?: boolean;
  /** 靈力不足時以氣血補上 */
  castWithHpWhenOom?: boolean;
  /** 對手的小階段比自己高時，每高一階的增傷與減傷，也不受境界壓制 */
  reverseSuppression?: { damagePerStage: number; guardPerStage: number; maxStages: number };
  /** 重生時震暈對手的回合數，與 undying 一起使用 */
  quake?: number;
}

