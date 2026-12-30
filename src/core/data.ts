import abodeJson from '../data/abode.json';
import achievementsJson from '../data/achievements.json';
import adventuresJson from '../data/adventures.json';
import artsJson from '../data/arts.json';
import resonancesJson from '../data/resonances.json';
import balance from '../data/balance.json';
import charactersJson from '../data/characters.json';
import cluesJson from '../data/clues.json';
import consequencesJson from '../data/consequences.json';
import elixirsJson from '../data/elixirs.json';
import bossesJson from '../data/bosses.json';
import heavenJson from '../data/heaven.json';
import legendsJson from '../data/legends.json';
import domainsJson from '../data/domains.json';
import enemiesJson from '../data/enemies.json';
import endingsJson from '../data/endings.json';
import expeditionsJson from '../data/expeditions.json';
import gearJson from '../data/gear.json';
import heirloomsJson from '../data/heirlooms.json';
import mapJson from '../data/map.json';
import minionsJson from '../data/minions.json';
import names from '../data/names.json';
import originsJson from '../data/origins.json';
import platesJson from '../data/plates.json';
import formationsJson from '../data/formations.json';
import perksJson from '../data/perks.json';
import legacyPerksJson from '../data/perks-v13.json';
import immortalJson from '../data/immortal.json';
import physiquesJson from '../data/physiques.json';
import pillsJson from '../data/pills.json';
import realmsJson from '../data/realms.json';
import relicsJson from '../data/relics.json';
import treasuresJson from '../data/treasures.json';
import rootsJson from '../data/roots.json';
import assemblyJson from '../data/assembly.json';
import disguiseJson from '../data/disguise.json';
import trialsJson from '../data/sect-trials.json';
import groundsJson from '../data/sect-grounds.json';
import raidsJson from '../data/raids.json';
import sectsJson from '../data/sects.json';
import factionsJson from '../data/factions.json';
import vaultJson from '../data/vault.json';
import shopJson from '../data/shop.json';
import townsJson from '../data/towns.json';
import conditionsJson from '../data/conditions.json';
import skillsJson from '../data/skills.json';
import talentsJson from '../data/talents.json';
import texts from '../data/texts.json';
import hearsayJson from '../data/hearsay.json';
import tribulationJson from '../data/tribulation.json';
import type { ArtPassive } from './art-rules';
import type { BodyEffect, BodyPassive } from './body-rules';
import type { LegendPassive } from './legend-rules';
import type { Warden } from './warden-rules';
import type { SignaturePassive } from './signature-rules';
import type { ArrayPassive, ArrayRule } from './formation-rules';
import type { RelicPassive, RelicRules } from './relic-rules';
import type { ImmortalPassive } from './immortal-rules';
import type { WayPassive } from './way-rules';
import { readPhysique, type InnateEffect, type Physique, type PhysiquePassive, type PhysiqueTraits, type RawPhysique } from './physique-rules';
import type { AbodeFacilityId, Acquaintance, AttributeId, BountyKind, BreachWay, CircleRole, CombatId, DeathCause, EncounterKind, EnemyKind, FinalChoice, GearSlot, GuardWay, HallId, Mentor, Sequel, Stance, Tier, TrialKind } from './types';

export interface Realm {
  id: string;
  name: string;
  lifespanYears: number;
  cultivationBase: number;
  sitGain: number;
  passiveGain: number;
  skillSlots: number;
  /** 突破「進入」該小階段的基礎成功率，起始階段為 null */
  breakthroughRates: (number | null)[];
}

export interface Origin {
  id: string;
  name: string;
  intro: string;
  trait: string;
  combat?: Partial<Record<CombatId, number>>;
  attributes?: Partial<Record<AttributeId, number>>;
  lifespanYears?: number;
  sitMultiplier?: number;
  rootQuality?: number;
  specialRootFactor?: number;
  deviationFactor?: number;
  stones?: number;
  /** 坊市價格的倍率 */
  discount?: number;
  startingArts?: number;
  /** 煉丹成功率的加成 */
  brewing?: number;
  flags?: string[];
  bornInSect?: boolean;
  /** 特殊出身：機率較低，也能以輪迴點指定。各有代價 */
  special?: {
    /** 指定下一世生為此身要付的輪迴點 */
    cost: number;
    boon: string;
    price: string;
    /** 還沒有作用的部分 */
    pending?: string;
  };
  /** 與輪迴樹、飾品共用的加成 */
  effects?: BoonEffects;
  /** 壽元增減的年數，投胎時在兩者之間擲定 */
  lifespanRange?: [number, number];
  /** 開局自帶一門秘境才有的功法 */
  startingSecret?: boolean;
  /** 開局自帶一件練氣期的裝備 */
  startingGear?: GearSlot;
  /** 生來就握有的主線線索 */
  clue?: string;
  /** 不用尋常姓氏 */
  surnames?: string[];
  /** 每場戰鬥自動發動一次 */
  innate?: Innate;
}

export interface RootElement {
  id: string;
  name: string;
  special: boolean;
  /** 五行相剋：此靈根所剋的靈根 */
  overcomes?: string;
  /** 特殊靈根各自的代價 */
  drawback?: {
    /** 突破大境界的成功率 */
    majorBonus?: number;
    combat?: Partial<Record<CombatId, number>>;
    /** 在正派宗門得到貢獻的倍率；exceptSect 不受影響 */
    meritFactor?: number;
    exceptSect?: string;
  };
}

export interface RootGrade {
  id: string;
  name: string;
  count: number;
  special: boolean;
  weight: number;
  /** 無靈根不看這一項，改用 balance.tempering */
  multiplier: number;
  /** 主修功法與靈根相合時改用的修練倍率 */
  matchedMultiplier?: number;
  breakthroughBonus: number;
  /** 突破大境界時額外的成功率 */
  majorBonus?: number;
  /** 靈氣純粹，五行相剋與受制時改用這組數值 */
  purity?: { advantage: number; disadvantage: number };
  /** 施展本屬性技法時的傷害加成 */
  ownDamage?: number;
  /** 結丹評分中的靈根底蘊 */
  coreScore: number;
  /** 每級「根骨」強化對權重的倍率 */
  qualityFactor: number;
  /** 靈根天賦的強弱 */
  talentFactor: number;
}

export interface Consequence {
  id: string;
  name: string;
  tier: Tier;
  weight: number;
  effect: string;
  text: string;
  restMonths?: number;
  durationMonths?: number;
  cultivationMultiplier?: number;
  breakthroughBonus?: number;
  /** 廢去原本的修行之路，每一世只會遇上一種 */
  crippled?: Crippled;
}

/** 殘軀：哪些路走不通，以及換來什麼 */
export interface Crippled {
  /** 只能修習這些流派的功法與技法，省略為不限 */
  schools?: string[];
  /** 肉身無法出手，只剩神識攻擊、召喚與輔助技法 */
  bodiless?: boolean;
  /** 當下必定發生的破局奇遇 */
  relief: string;
  /** 殘軀獨有的被動 */
  boon: { name: string; passive: Passive };
}

export interface Ending {
  id: string;
  name: string;
  cause: DeathCause;
  minLifeRatio?: number;
  /** 這一世須留有這個線頭 */
  flag?: string;
  /** 結束時的修為至少到這個階段 */
  minStage?: number;
  points: number;
  hint: string;
  text: string;
  /** 這一世留有線頭時，接在後面的段落 */
  asides?: { flag: string; text: string }[];
}

export type AchievementCondition =
  /** 到過某個大境界；rootless 限無靈根的一世 */
  | { type: 'realm' | 'rootless'; realm: string }
  | { type: 'flag'; flag: string }
  /** 走完某座秘境（地點 id） */
  | { type: 'conquered'; place: string }
  | { type: 'ending'; ending: string }
  | { type: 'rank'; rank: string }
  | { type: 'mastery'; level: number }
  /** geared 為三個欄位都有裝備，superb 為手上有極品丹藥 */
  | { type: 'tribulation' | 'overcomeRealm' | 'geared' | 'abode' | 'abodeFull' | 'superb' }
  /** bosses 與 infamy 只看這一世，其餘跨世累計 */
  | { type: 'lives' | 'sameOrigin' | 'origins' | 'slain' | 'severe' | 'bosses' | 'sects' | 'heirlooms' | 'infamy' | 'relics' | 'clues' | 'adventures' | 'collection' | 'endings'; count: number };

export interface Achievement {
  id: string;
  group: string;
  name: string;
  description: string;
  condition: AchievementCondition;
}

/** 召喚物，跟隨施術者出手，並可能替他擋下攻擊 */
export interface Minion {
  id: string;
  name: string;
  /** 量詞 */
  unit: string;
  /** 同時存在的上限 */
  cap: number;
  /** 繼承施術者屬性的比例 */
  inherit: number;
  /** 存在的回合數，省略為直到倒下 */
  rounds?: number;
  /** 不會替施術者擋下攻擊，也不會被打倒 */
  ethereal?: boolean;
  sense?: boolean;
  /** 出手後對方攻擊降低的比例 */
  dread?: number;
  /** 出手後替主人回復的最大氣血比例 */
  mend?: number;
  /** 常伴的召喚物倒下後，隔幾回合重新凝聚 */
  reform?: number;
  /** 每 every 回合出手時，封住對方一門技法 */
  seal?: { every: number; rounds: number };
  attackText: string;
}

/** 不需要對應靈根的流派 */
export interface School {
  id: string;
  name: string;
}

/** 輪迴樹節點與飾品共用的跨世加成 */
/** 輪迴樹、情境與飾品共用的效果。沒寫明的，數值一律相加，Factor 結尾的一律相乘 */
export interface BoonEffects {
  attributes?: Partial<Record<AttributeId, number>>;
  /** 加成比例，0.1 為 +10% */
  combat?: Partial<Record<CombatId, number>>;
  /** 戰鬥中一直生效的被動 */
  passive?: Passive;
  lifespanYears?: number;
  /** 各大境界壽元的倍率 */
  lifespanFactor?: number;
  breakthroughBonus?: number;
  /** 只在突破大境界時生效 */
  majorBonus?: number;
  /** 衝擊大境界前多積累的修為比例 */
  majorRequirement?: number;
  /** 沉澱能提高的成功率上限 */
  settleCap?: number;
  /** 突破失敗時，中度後果增加的機率 */
  mediumSeverity?: number;
  /** 突破失敗時，輕、中度後果機率的倍率 */
  mildFactor?: number;
  /** 突破失敗必有重度後果 */
  onlySevere?: number;
  deviationFactor?: number;
  deadlyFactor?: number;
  winGainFactor?: number;
  lootFactor?: number;
  startingStones?: number;
  /** 坊市價格的倍率 */
  priceFactor?: number;
  adventureFactor?: number;
  /** 各類奇遇的權重倍率 */
  demonicFactor?: number;
  rogueFactor?: number;
  dangerFactor?: number;
  /** 所有修為獲得量的倍率 */
  cultivationFactor?: number;
  /** 只影響打坐 */
  sitFactor?: number;
  masteryFactor?: number;
  /** 心魔的強弱 */
  demonFactor?: number;
  /** 勝過心魔後竊得一項天賦，或讓金丹跳升一階 */
  demonGift?: number;
  /** 單、雙靈根的權重增加、四、五靈根減少的比例 */
  highRoot?: number;
  /** 靈體以外的體質權重增加的比例 */
  highPhysique?: number;
  /** 開局鎖定的靈根 */
  rootPool?: RootGrade['id'];
  freeRedraws?: number;
  extraChoices?: number;
  /** 練氣期可以一口氣坐至瓶頸 */
  batchSit?: number;
  /** 第幾個大境界起可以輔修，1 起算 */
  secondRealm?: number;
  /** 元嬰期輔修的效果 */
  secondRatio?: number;
  /** 上一世最熟練的技法保留幾重 */
  inheritSkill?: number;
  /** 結算時能在幾件東西刻上印記 */
  keepsakes?: number;
  /** 主輔共鳴時，元嬰起輔修的效果 */
  resonanceRatio?: number;
  /** 每一世能重參幾次化境或道統 */
  recasts?: number;
  /** 野外失傳的技法、功法與殘頁出現的權重倍率 */
  loreFactor?: number;
  /** 投胎時帶一門見過的野外功法、技法 */
  heirArt?: number;
  /** 拜入宗門時自帶的貢獻，與升內門時三人組的情誼 */
  joinMerit?: number;
  circleBond?: number;
  /** 進本宗秘境頭一次不花貢獻 */
  freeTrial?: number;
  /** 再入上一世終老的宗門時，差事貢獻的加成 */
  lineageMerit?: number;
  /** 洞府升級花費的倍率 */
  abodeCostFactor?: number;
  brewBonus?: number;
  superbFactor?: number;
  /** 帶一張上一世的丹方 */
  heirRecipe?: number;
  /** 遇到裝備的機率倍率；得到的裝備是否挑靈根；開局自帶幾階的裝備 */
  gearFactor?: number;
  gearFit?: number;
  startingGearTier?: number;
  /** 秘境裡多帶的氣力、水與燈火，失手時行囊多留下的比例，與交手時的傷害 */
  realmSupply?: number;
  haulKept?: number;
  realmDamage?: number;
  /** 佩劍時的暴擊機率 */
  swordCritical?: number;
  /** 血鬥、守位與魔令時的傷害，與在魔宗每一階的傷害 */
  duelDamage?: number;
  rankDamage?: number;
  /** 魔令節外生枝、門規與雙修被識破的機率倍率 */
  mishapFactor?: number;
  exposureFactor?: number;
  /** 每世能不看貢獻領幾次魔令 */
  writWaiver?: number;
  /** 惡名帶來的收穫加成提高的比例；惡名滿時的攻擊加成 */
  infamyFactor?: number;
  infamyAttack?: number;
  feudFactor?: number;
  /** 追殺時少幾批追兵 */
  fewerHunters?: number;
  /** 魔令得手時學會目標宗門技法的機率 */
  writSteal?: number;
  heirSkill?: number;
  /** 神識探查的門檻降低的比例 */
  probeEase?: number;
  /** 領域不受主修功法限制 */
  anyDomain?: number;
  /** 倒懸古宮每層改為燃去幾年 */
  palaceBurnYears?: number;
  /** 每一道道韻多加的成功率，以及突破失敗時留不留得住 */
  rhymePower?: number;
  rhymeKept?: number;
  /** 第一劫之後回復的氣血與靈力 */
  respite?: number;
  relicSlots?: number;
  /** 每一世能再進幾座去過的秘境 */
  extraRealms?: number;
  /** 無名當主的帳本記得上一世典當過什麼 */
  pawnLedger?: number;
  /** 帶著殘軀投胎 */
  startCrippled?: number;
  /** 技法欄位鎖死在幾格 */
  skillSlots?: number;
  /** 能偷學幾門敵對陣營的技法 */
  crossSkills?: number;
  /** 裝著敵對陣營的技法時，每次遭識破的機率 */
  exposure?: number;
  burnLifespan?: number;
  /** 不入宗門 */
  hermit?: number;
  noSectEnemies?: number;
  /** 丹毒消退的倍率 */
  toxicityDecayFactor?: number;
  /** 丹毒不減藥效，轉為戰鬥中的藥煞 */
  pillSha?: number;
  /** 奇遇與秘境所得的倍率 */
  bountyFactor?: number;
  /** 特殊出身的出現機率與指定時的花費 */
  specialOriginFactor?: number;
  originPriceFactor?: number;
  /** 投胎便帶著體修的基礎功法 */
  bodyManual?: number;
  /** 練氣期所有修為獲得量的倍率 */
  qiRealmFactor?: number;
  /** 正派晉升所需貢獻的倍率 */
  righteousMeritFactor?: number;
  /** 正派收人與晉升時，修為須比常人高幾個小階段 */
  righteousStages?: number;
  /** 遇敵時看得見對手的底細 */
  foresight?: number;
  /** 逃離死鬥不損修為 */
  safeEscape?: number;
  /** 奇遇中看屬性的好結果，出現的倍率 */
  fortuneFactor?: number;
  /** 同上，只在傳說時代的遺跡生效 */
  ruinFactor?: number;
  /** 遊歷時另外遇上劫修死鬥的機率 */
  robberChance?: number;
  /** 妖獸不與自己動手的機率 */
  beastKin?: number;
  /** 靈寶與陣法的效果 */
  treasureFactor?: number;
  formationFactor?: number;
}

/** 設定檔裡的一項效果；valuesByLevel 是升到該級時的總值 */
export interface PerkEffect {
  type: string;
  valuesByLevel?: number[];
  feature?: string;
  minLevel?: number;
}

/** 輪迴樹的強化節點。與戰鬥中的 Talent（靈根天賦）是兩回事 */
export interface Perk {
  id: string;
  name: string;
  branch: string;
  tier: number;
  prerequisites: string[];
  prereqMode: 'all' | 'any';
  maxLevel: number;
  /** 依序為點亮與每次升級的花費 */
  costs: number[];
  description: string;
  /** 補充的規則 */
  note?: string;
  /** 歷世到過這個小階段、引動過天劫，節點才會顯現 */
  minStageReached?: number;
  requireTribulationSeen?: boolean;
  /** 歷世得過至少一門野外功法、技法才能點亮 */
  requireUnlocked?: 'wildArts' | 'wildSkills';
  /** 依賴未開放的系統、目前沒有作用的部分 */
  pending?: string;
  /** 整個節點都還沒有作用的原因：不能點，也不擋住後面的節點 */
  unavailable?: string;
  effects: PerkEffect[];
}

/** 輪迴情境：解鎖後每一世投胎前選擇要不要開啟 */
export interface Scenario {
  id: string;
  name: string;
  category: string;
  unlockCost: number;
  /** 開啟的那一世，結算點數的加成 */
  pointBonusPct: number;
  mutuallyExclusiveWith: string[];
  description: string;
  note?: string;
  pending?: string;
  unavailable?: string;
  modifiers: { type: string; value: unknown }[];
}

/** 改版前的輪迴樹節點，供退還點數與進行中的一世沿用 */
export interface LegacyPerk {
  id: string;
  costs: number[];
  effects: BoonEffects;
  stepEffects?: BoonEffects;
}

export type ControlStatus = 'stun' | 'petrify' | 'freeze' | 'paralyze' | 'charm';

export type SkillEffect =
  | {
    type: 'damage'; power: number; hits: number; ignoreDefense?: number; element?: 'random' | 'counter';
    /** 神識傷害：以神識代替攻擊，神識高於對方時無視防禦 */
    sense?: boolean;
    /** 外加最大氣血的比例作為威力 */
    bodyPower?: number;
    /** 巨靈真身每長高一重增加的威力 */
    perTier?: number;
    /** 外加自身防禦的倍數作為威力 */
    defensePower?: number;
    /** 造成傷害後回復的比例 */
    leech?: number;
    /** 自身氣血愈低傷害愈高，這是見底時的加成 */
    lastStand?: number;
    /** 每一段都可能觸發御劍追擊 */
    pursueEach?: boolean;
    /** 額外的暴擊機率 */
    critical?: number;
    /** 每段命中讓對方防禦降低 value，最多累積到 max */
    rend?: { value: number; max: number; rounds: number };
    /** 每段命中回復最大靈力的比例 */
    qiPerHit?: number;
    /** 對方陷入這種處境時的傷害加成 */
    exploit?: { against: Plight; bonus: number };
  }
  /** 引爆毒層，每層造成 power 的傷害，之後保留 keep 比例的層數，省略為一半 */
  | { type: 'detonate'; power: number; keep?: number }
  /** 犧牲一個召喚物，傷害取自牠剩餘或最大的氣血 */
  | { type: 'burst'; ratio: number; basis: 'hp' | 'maxHp' }
  | { type: 'summon'; minion: string; count: number; /** 熟練度帶來的倍率 */ potency?: number;
    /** 倒下或消散時自爆，傷害為其最大氣血的比例；cover 為替主人擋招的機率加成 */
    deathBlast?: number; cover?: number;
  }
  /** 召喚物的攻擊提高 */
  | { type: 'empower'; value: number; rounds: number }
  /** 消耗最大氣血的比例 */
  | { type: 'bloodCost'; ratio: number }
  /** 受到的傷害降低 */
  | { type: 'guard'; value: number; rounds: number }
  /** 免疫控制 */
  | { type: 'immune'; rounds: number }
  /** 對方全屬性下降 */
  | { type: 'weaken'; value: number; rounds: number }
  /** 對方下一次攻擊可能打向自己 */
  | { type: 'confuse'; chance: number }
  /** overflow 為溢出的治療化為護盾 */
  | { type: 'heal'; ratio: number; overflow?: boolean }
  /** stack 為同一門技法最多能疊幾層，省略為重新計時；perHit 為每段命中各附加一次 */
  | { type: 'dot'; status: 'burn' | 'chill'; power: number; rounds: number; stack?: number; perHit?: boolean }
  | { type: 'poison'; stacks: number; /** 熟練度帶來的毒性倍率 */ potency?: number; perHit?: boolean }
  | { type: 'modifier'; target: 'self' | 'enemy'; stat: CombatId; value: number; rounds: number }
  | { type: 'control'; status: ControlStatus; chance: number; rounds: number; /** 神識高於對方時必中，否則以 chance 判定 */ contest?: boolean; perHit?: boolean; /** 熟練度帶來的倍率，抵銷對方神識的抗拒 */ grip?: number }
  | { type: 'seal'; rounds: number }
  | { type: 'initiative' }
  | { type: 'cleanse' }
  /** 抵擋接下來 count 次攻擊，省略為一次；擋下時以 reprisal 的威力反擊 */
  | { type: 'ward'; count?: number; reprisal?: number }
  /** 必定觸發御劍追擊 */
  | { type: 'pursue' }
  /** 最大氣血或靈力比例的護盾，被擊破時以 reflect 的威力反擊一次劍氣，0 為不反擊 */
  | { type: 'shield'; ratio: number; reflect: number; basis?: 'maxHp' | 'maxQi' }
  /** 免疫一切負面狀態 */
  | { type: 'sanctity'; rounds: number }
  /** 氣血與靈力回到幾回合前 */
  | { type: 'rewind'; rounds: number }
  /** 接下來幾門技法不耗靈力 */
  | { type: 'freeCast'; count: number }
  | InnateEffect
  | BranchEffect
  | WanderEffect
  | BodyEffect;

/** 對方的處境，供技法判斷有沒有破綻可乘；low 為殘血 */
export type Plight = 'burn' | 'chill' | 'poison' | 'control' | 'slow' | 'low';

/** 化境才有的效果 */
export type BranchEffect =
  /** 對方身上已有的灼燒、寒氣或毒立刻發作一次 */
  | { type: 'flare'; status: 'burn' | 'chill' | 'poison'; ratio: number }
  /** 受擊時，以自身防禦的比例反彈傷害 */
  | { type: 'thorns'; value: number; rounds: number }
  /** 對方承受的攻擊傷害提高 */
  | { type: 'expose'; value: number; rounds: number }
  /** 每回合結束時回復氣血 */
  | { type: 'renew'; ratio: number; rounds: number }
  /** 削去對方最大靈力的比例 */
  | { type: 'drainQi'; ratio: number }
  | { type: 'restoreQi'; ratio: number }
  /** 場上召喚物回復氣血 */
  | { type: 'mendMinions'; ratio: number };

/** 野外戰術技法的核心效果 */
export type WanderEffect =
  /** 接下來幾回合雙方都不能施展技法；boost 為自身普攻與速度的加成，finale 為結束時以期間普攻總傷的比例衝擊對方 */
  | { type: 'forbidArts'; rounds: number; boost?: number; finale?: number }
  /** 把負面狀態轉嫁給對方，持續傷害只轉 dotRatio；身上乾淨時改為驅散對方一項增益 */
  | { type: 'shiftAilment'; count: number; dotRatio: number; healEach?: number }
  /** 下一門造成傷害的技法威力提高、無視部分防禦且不耗靈力 */
  | { type: 'gatherMomentum'; power: number; ignoreDefense: number; critical?: boolean }
  /** 自身其他技法的冷卻減少 */
  | { type: 'shrinkStep'; value: number }
  /** 出手前擊碎對方的護盾、護身與防禦增益，成功時暈眩對方 */
  | { type: 'shatterWard'; stunRounds: number }
  /** 照樣施展對方最近用過的技法；對方沒用過時改為 power 的攻擊。boost 為照搬時的威力加成，seal 為封住原技法幾回合 */
  | { type: 'mirrorArt'; power: number; boost?: number; seal?: number }
  /** 雙方氣血比例拉向平均，對方單次最多失去 cap 的最大氣血 */
  | { type: 'equalizeLife'; cap: number }
  /** 隨機打出 1 到 max 段，運氣愈高段數愈多；只擲出一段時退還靈力與冷卻。reroll 為擲滿時再擲一次，least 為至少幾段 */
  | { type: 'diceSword'; power: number; max: number; reroll?: boolean; least?: number }
  /** 灑出靈石，數量依大境界放大；refund 為取勝後撿回的比例 */
  | { type: 'scatterStones'; stones: number; refund?: number }
  /** 把排在最後的另一門技法餵掉，對方最近用過的那門也一起被吃，這一場都不能再用。blood 為改用自己氣血的比例去餵，keep 為吃下的那門換自己用 */
  | { type: 'devour'; blood?: number; keep?: boolean };

export type SkillEffectType = SkillEffect['type'];

/** 練至五重後擇一參悟的化境 */
export interface MasteryBranch {
  id: string;
  name: string;
  description: string;
  /** 冷卻與靈力消耗改成多少，省略為不變 */
  cooldown?: number;
  qiCost?: number;
  /** 改寫原有效果的欄位，以效果種類為鍵 */
  change?: { [T in SkillEffectType]?: Partial<Omit<Extract<SkillEffect, { type: T }>, 'type'>> };
  /** 另外附加的效果 */
  add?: SkillEffect[];
}

export type SkillConditionId = 'always' | 'opening' | 'selfHpLow' | 'enemyHpLow' | 'selfDebuffed' | 'enemyBuffed' | 'otherOnCd';

/** 整備時替技法設下的施放條件 */
export interface SkillCondition {
  id: SkillConditionId;
  name: string;
  description: string;
  /** opening 的回合數 */
  rounds?: number;
  /** 氣血比例的門檻 */
  below?: number;
}

export interface Skill {
  id: string;
  name: string;
  /** 靈根或流派的 id；none 為不拘靈根，formless 須有無相心法 */
  element: string;
  /** 有屬性，但沒有相合的靈根也能施展 */
  anyRoot?: boolean;
  /** 宗門的外門、內門、真傳技法；wander 只由奇遇與秘境取得，secret 是宗門秘傳 */
  rank: 'outer' | 'inner' | 'true' | 'wander' | 'secret';
  /** 另有來歷，不會隨機得到 */
  unique?: boolean;
  /** 修為到這個小階段才學得到，投胎時帶不走 */
  minStage?: number;
  /** 投胎時可能自帶的入門技法 */
  starter?: boolean;
  cooldown: number;
  /** 因熟練而縮短冷卻時，記下原本的回合數 */
  originalCooldown?: number;
  /** 佔最大靈力的比例 */
  qiCost: number;
  effects: SkillEffect[];
  /** 五重時二選一的化境；神通沒有 */
  branches?: [MasteryBranch, MasteryBranch];
  /** 出戰時附上的施放條件，省略為就緒即放 */
  condition?: SkillConditionId;
}

/** 神通「半縷」：氣血低於 below 時由體內的魔接手 rounds 回合，技法不等冷卻，但不能回復氣血 */
export interface WispPassive {
  wisp?: { below: number; rounds: number };
}

/** 劍陣：每回合隨主人出手，劍數逐回合增加 */
export interface Formation {
  name: string;
  start: number;
  max: number;
  /** 每柄劍的威力 */
  power: number;
}

export interface Passive extends WispPassive, PhysiquePassive, ArtPassive, RelicPassive, WayPassive, LegendPassive, ImmortalPassive, SignaturePassive, ArrayPassive, BodyPassive {
  stats?: Partial<Record<CombatId, number>>;
  /** 每回合回復的最大氣血比例 */
  regen?: number;
  attackPoison?: number;
  attackSlow?: { value: number; rounds: number };
  poisonImmune?: boolean;
  elementDamage?: Record<string, number>;
  /** 所有傷害的加成 */
  damage?: number;
  /** 所有技法的傷害加成，普通攻擊不算 */
  skillDamage?: number;
  /** 殘界法則落在自己身上時減輕的比例 */
  lawWard?: number;
  /** 領域對撞時，神識多算的比例 */
  clashSense?: number;
  /** 五行逆轉：受制時不減傷；受剋制的技法所傷時，反彈傷害並回復靈力 */
  reversed?: { reflect: number; qi: number };
  /** 冷卻長的技法傷害加成 */
  heavySkill?: number;
  /** 連續使用不同屬性技法時的傷害加成 */
  alternate?: number;
  healing?: number;
  burn?: number;
  /** 控制命中加成 */
  control?: number;
  /** 連擊技法多打一段的機率 */
  extraHit?: number;
  /** 技法冷卻減少的回合數 */
  haste?: number;
  /** 攻擊後御劍追擊的機率 */
  pursuit?: number;
  /** 可使用任何屬性的技法 */
  anyElement?: boolean;
  /** 額外的暴擊機率 */
  critical?: number;
  /** 受到的攻擊傷害減少的比例 */
  guard?: number;
  /** 技法靈力消耗減少的比例 */
  thrift?: number;
  /** 開戰時抵擋對方第一次攻擊 */
  ward?: boolean;
  /** 該回合先出手時的傷害加成 */
  firstStrike?: number;
  /** 開戰第一回合的傷害加成 */
  onset?: number;
  /** 受到攻擊後，令攻擊者無法行動的機率 */
  retaliate?: { status: ControlStatus; chance: number };
  poisonDamage?: number;
  /** 每次攻擊（含技法）額外疊加的毒 */
  hitPoison?: number;
  /** 對方每五層毒，防禦降低的比例 */
  corrode?: number;
  /** 攻擊加上最大氣血的比例 */
  bodyAttack?: number;
  /** 氣血每低一成，攻擊提高的比例 */
  fury?: number;
  /** 攻擊造成傷害後回復的比例 */
  leech?: number;
  pursuitLeech?: number;
  /** 神識攻擊命中後，對方神識降低的比例，可累積 */
  soulDrain?: number;
  /** 召喚物的上限與繼承比例加成，以召喚物 id 為鍵 */
  minions?: Record<string, { cap?: number; inherit?: number }>;
  /** 破境丹藥的藥效加成 */
  pillPotency?: number;
  /** 煉丹成功率的加成 */
  brewing?: number;
  /** 藥煞：每回合流失的氣血比例，不會致命 */
  sha?: number;
  /** 開戰時讓對手身中幾層毒 */
  openingPoison?: number;
  formation?: Formation;
  /** 每次命中都讓對方灼燒 */
  ember?: { power: number; rounds: number };
  /** 每場一次，氣血耗盡時重生的比例 */
  undying?: number;
  /** 這次重生要付出代價，因此排在其他重生之後 */
  fated?: boolean;
  /** 免疫灼燒、寒氣與中毒 */
  dotImmune?: boolean;
  /** 境界壓制減輕的比例 */
  realmGuard?: number;
  /** 每隔幾回合化去一次敵方技法的傷害 */
  nullify?: number;
  /** 從某一回合起，每回合防禦與回復效果疊加；疊滿後免疫控制 */
  ascend?: { from: number; step: number; layers: number };
  /** 開戰就在場上的召喚物 */
  companion?: string;
  /** 蝕靈煞氣：對手每回合流失 drain 的靈力上限，回復的靈力少 thin；feed 是流失的靈力轉給自己的比例 */
  murk?: { drain: number; thin: number; feed?: number };
  /** 氣血低於 below 時，傷害或神識的加成 */
  defiance?: { below: number; damage?: number; spirit?: number };
  /** 所有攻擊改以神識施展，普通攻擊的威力乘上這個倍率 */
  mindful?: number;
  /** 受到的神識傷害減少的比例 */
  senseGuard?: number;
  /** 抵抗控制與迷亂的機率 */
  steadfast?: number;
}

export type TreasureShape =
  | 'ring' | 'gourd' | 'mirror' | 'bell' | 'orb' | 'banner' | 'paper' | 'seal' | 'lamp'
  | 'flame' | 'array' | 'hourglass' | 'scale' | 'tassel' | 'coin' | 'compass' | 'pouch' | 'slip' | 'cauldron' | 'gate' | 'bowl';

export interface GearItem {
  id: string;
  name: string;
  slot: GearSlot;
  /** 0 起算，對應大境界 */
  tier: number;
  /** 宗門專屬，不會隨機得到 */
  sect?: string;
  /** 另有來歷，不會隨機得到 */
  unique?: boolean;
  passive: Passive;
  look: { color: string; shape?: TreasureShape };
  lore: string;
  /** 宗門寶庫裡一宗一件的獨特寶物 */
  signature?: boolean;
}

/** 飾品：秘境最深處的獎勵，跨世保留，每一世選幾件帶上 */
export interface Relic {
  id: string;
  name: string;
  description: string;
  /** 戰鬥中與戰鬥外的機制 */
  passive?: Passive;
  rules?: RelicRules;
  /** 依上一世的死因給出的能力，沒寫死因的一項為其餘情形 */
  past?: { causes?: string[]; when: string; description: string; passive?: Passive; rules?: RelicRules }[];
  look: { color: string; shape: TreasureShape };
  lore: string;
}

/** 兩件一起帶才有的效果 */
export interface RelicPair {
  id: string;
  name: string;
  relics: [string, string];
  description: string;
  passive?: Passive;
  rules?: RelicRules;
}

/** 秘境最深處的異寶，只留這一世 */
export interface Treasure {
  id: string;
  name: string;
  /** 出自哪一座秘境 */
  realm: RealmKind;
  /** 附生這種特殊靈根，原有的靈根不變 */
  graft?: string;
  /** 附生不了的人改為煉入肉身，整世都有這份能力 */
  body?: { name: string; description: string; passive: Passive };
  /** 洗去一種靈根；只有一種時淬成天靈根 */
  wash?: boolean;
  /** 死鬥落敗時保命一次 */
  lifesaver?: boolean;
  /** 多幾格技法欄位 */
  skillSlots?: number;
  /** 選一條殘界法則，只對敵人生效 */
  imprint?: boolean;
  passive?: Passive;
  description: string;
  lore: string;
  gainText: string;
  look: { color: string; shape: TreasureShape };
}

/** 主線線索，跨世保留。text 留空表示劇情還沒寫 */
/** 一條可以單獨取得並記下的線索：完整的一條，或其中一片 */
export interface ClueEntry {
  id: string;
  name: string;
  /** 還沒取得時在圖鑑裡看到的提示 */
  hint: string;
  text: string;
}

export interface Clue extends ClueEntry {
  /** 突破到這個階段時有機會想通；faction 限該陣營的弟子 */
  breakthrough?: { stage: number; faction?: Sect['faction']; /** 只有無靈根的人會想通，而且必定想通 */ rootless?: boolean };
  /** 只有特定出身才走得到的旁證，不列入《破界》所需的八條主線 */
  side?: boolean;
  /** 拆成幾片分開取得，湊齊才看得到 text */
  fragments?: ClueEntry[];
}

/** 人物留下的文字，讀過就跨世保留在圖鑑 */
export interface Page {
  id: string;
  title: string;
  /** 紙張與筆跡的樣子 */
  preface: string;
  text: string;
}

/** 劇情人物的一段劇情。條件與選項沿用奇遇，但到了地方就必定發生，錯過境界就不再有 */
export interface Beat extends Adventure {
  locations: string[];
  /** 相識之後，圖鑑提示何時該去哪裡 */
  reminder: string;
}

export interface Character {
  id: string;
  name: string;
  /** 從沒遇過時的提示 */
  hint: string;
  /** 那些文字合稱什麼 */
  work: string;
  /** 會讓下一世台詞稍有不同的重大選擇（flags） */
  echoes: string[];
  pages: Page[];
  beats: Beat[];
  /** 劇情裡的戰鬥分出勝負之後接著發生的一段，由 fight 效果的 sequel 指定 */
  sequels?: Adventure[];
}

export type HeirloomRequirement =
  | { type: 'rank'; rank: number }
  | { type: 'skill'; skill: string }
  | { type: 'mastery'; skill: string; level: number }
  /** 在這個宗門的大比奪過魁 */
  | { type: 'champion' }
  /** 入門滿幾年 */
  | { type: 'years'; years: number };

/** 宗門秘傳：滿足條件的弟子才能求取，得到的同時會得到一條主線線索。只屬於這一世 */
export interface Heirloom {
  id: string;
  name: string;
  /** formation 佔陣法欄位；skill 與 art 學會後照一般技法、功法使用；flame 與 spirit 一直生效 */
  kind: 'formation' | 'flame' | 'spirit' | 'skill' | 'art';
  sect: string;
  clue: string;
  look: { color: string; shape: TreasureShape };
  lore: string;
  passive?: Passive;
  skill?: string;
  art?: string;
  requires: HeirloomRequirement[];
  /** pills 為獻出的破境丹藥數 */
  cost: { months: number; stones?: number; pills?: number };
  /** 省略試煉時必定成功 */
  trial:
    | ({ type: 'fight' } & Foe)
    | { type: 'attribute'; attribute: AttributeId; base: number; perPoint: number; failure: Effect[] }
    | null;
  trialText: string;
  startText: string;
  gainText: string;
  failText?: string;
}

/** 鎮派功法第三層的道統，二選一，一世不能更改 */
export interface ArtBranch {
  id: string;
  name: string;
  /** 選定後第三層的完整效果 */
  description: string;
  passive: Passive;
}

export interface ArtLayer {
  description: string;
  passive: Passive;
  branches?: [ArtBranch, ArtBranch];
}

export type ArtTag =
  | 'metal' | 'wood' | 'water' | 'fire' | 'earth' | 'sword' | 'thunder' | 'ice' | 'poison' | 'body' | 'alchemy' | 'mind' | 'soul' | 'blood' | 'charm' | 'corpse' | 'formless'
  | 'righteous' | 'demonic' | 'wild';

/** 主修與輔修各佔一邊標籤時產生的共鳴；sect 代表任何一門鎮派功法 */
export interface Resonance {
  id: string;
  name: string;
  description: string;
  tags: [(ArtTag | 'sect')[], (ArtTag | 'sect')[]];
  passive?: Passive;
  /** 輔修效果至少提高到這個比例 */
  secondFactor?: number;
  /** 合體之後輔修完整生效，改用這段說明 */
  whole?: string;
  /** 走火入魔的權重倍率 */
  deviationFactor?: number;
}

export interface Art {
  id: string;
  name: string;
  /** 鎮派功法沒有單一效果，改用 layers */
  description?: string;
  passive?: Passive;
  tags: ArtTag[];
  /** 只由秘境與奇遇取得 */
  secret?: boolean;
  /** 失傳功法，連帶著秘卷出生的人也不會有 */
  lost?: boolean;
  /** 鎮派功法所屬的宗門 */
  sect?: string;
  /** 不屬於宗門的流派功法 */
  school?: string;
  /** 練氣期就能修第一層，只由破局奇遇傳授 */
  basic?: boolean;
  /** 從第幾個大境界起每境一層；省略時基礎功法為練氣，其餘為築基 */
  from?: number;
  /** 鎮派功法築基、金丹、元嬰各一層，每層列出當時的完整效果 */
  layers?: ArtLayer[];
}

export interface Talent {
  id: string;
  name: string;
  root: string;
  passive: Passive;
}

/** 戰鬥小人的造型 */
export interface Look {
  robe: string;
  trim: string;
  skin: string;
  feature: 'human' | 'masked' | 'fox' | 'bear' | 'python' | 'ape' | 'eagle' | 'spider' | 'whale' | 'hydra' | 'turtle';
  scale: number;
  bulk: number;
  weapon?: 'sword' | 'blade';
  /** 兵刃的顏色 */
  blade?: string;
  /** 浮在身後的靈寶 */
  treasure?: { shape: TreasureShape; color: string };
}

export interface Enemy {
  id: string;
  name: string;
  kind: EnemyKind;
  element: string;
  weight: number;
  minRealm: number;
  attackName: string;
  skills: string[];
  stats: Partial<Record<CombatId, number>>;
  intro: string;
  look: Look;
  /** 宗門弟子：技法與功法依宗門與境界決定 */
  sect?: string;
  asking?: Asking;
  warden?: Warden;
}

/** 問天人的打法：每隔幾回合停手問天，下一次出手便是重擊；氣血跌破門檻後不再問，愈打愈快 */
export interface Asking {
  every: number;
  below: number;
  /** 不再問之後，每回合多一層：技法冷卻少一回合、速度提高，至多幾層 */
  haste: { max: number; speed: number };
  question: string;
  resign: string;
  answer: Pick<Skill, 'id' | 'name' | 'element' | 'effects'>;
}

export type Effect =
  | { type: 'cultivation'; months: number }
  | { type: 'loseCultivation'; ratio: number }
  | { type: 'stones'; value: number }
  | { type: 'attribute'; id: AttributeId; value: number }
  /** 指定 id 而已經學會時，改給同一等級的其他技法 */
  | { type: 'skill'; rank?: Skill['rank']; id?: string }
  | { type: 'art'; id?: string; /** 一門失傳功法 */ lost?: boolean }
  /** 殘軀另起爐灶：學會並裝上功法與技法，用不上的舊技法散去，熟練度按比例化入新技法 */
  | { type: 'relearn'; art: string; skill: string; text: string }
  | { type: 'affliction'; id: string }
  | { type: 'heal' }
  | { type: 'lifespan'; years: number }
  /** 破境丹藥；未指定 id 時給往後用得上的，major 限大境界用的 */
  | { type: 'pill'; id?: string; major?: boolean }
  /** 收著、想服用時再服的丹藥 */
  | { type: 'elixir'; id: string }
  /** 清毒散一份 */
  | { type: 'antidote' }
  /** 一張丹方，不必等丹房升級就能照著煉；未指定 id 時隨機一張還沒有的 */
  | { type: 'recipe'; id?: string }
  /** 靈材，開爐時加入可提高成功率與極品機會 */
  | { type: 'ingredient'; value: number }
  /** 加深沉澱，等於多坐幾個月 */
  | { type: 'settle'; months: number }
  /** 讀到人物留下的一頁文字 */
  | { type: 'page'; id: string }
  | { type: 'clue'; id: string }
  | { type: 'flag'; id: string }
  | { type: 'clearFlag'; id: string }
  /** 失去指定的裝備 */
  | { type: 'loseGear'; id: string }
  /** 做下日後會有餘波的事，記住當時的年紀 */
  | { type: 'deed'; id: string }
  | { type: 'wait'; months: number }
  | { type: 'merit'; value: number }
  /** 隨機一件合乎境界的裝備；better 較容易得到高一階的 */
  | { type: 'gear'; slot?: GearSlot; better?: boolean; /** 指定品階，0 起算；都有了便改給靈石 */ tier?: number; /** 指定某一件 */ id?: string }
  /** 一件從未得到過的飾品，跨世保留 */
  | { type: 'relic' }
  /** 取回上一世刻下印記的東西 */
  | { type: 'reclaim' }
  /** 託澄雲把一件東西保管到下一世，與取回上一世託付的那一件 */
  | { type: 'keepItem' }
  | { type: 'retrieveKeptItem' }
  /** match 為靈根相合的宗門 */
  | { type: 'joinSect'; sect: string }
  /** enemyId 可用 @own 或 @rival 指同門或敵宗弟子，@kindred 指修你同一路魔功的人，@local 指所在地的敵人；name 是對手的稱呼 */
  | { type: 'fight'; enemyId: string; offset: number; strength: number; deadly: boolean; /** 對手固定在這個小階段，不隨玩家 */ stage?: number; spoils?: string; kind?: EncounterKind; who?: CircleRole; name?: string; laws?: LawId[]; sequel?: Sequel }
  /** 與三人組某一位的情誼，負數為交惡 */
  | { type: 'bond'; who: CircleRole; value: number }
  /** 在門中的聲望 */
  | { type: 'renown'; value: number }
  /** 裝備中的每門技法增加熟練度 */
  | { type: 'mastery'; points: number }
  /** 祖師印記，求取秘傳時抵一項條件；用不上的宗門換成貢獻 */
  | { type: 'mark' }
  /** 一個還沒有的陣盤 */
  | { type: 'plate'; /** 指定某一件 */ id?: string }
  /** 功法殘頁，湊齊可拼成一部功法 */
  | { type: 'fragment' }
  /** 了結魔令並升階；infamy 是惡名的倍率，spared 為放過對方 */
  | { type: 'writ'; infamy: number; feud: boolean; spared?: boolean }
  /** 學得一門敵對陣營的技法 */
  | { type: 'steal' }
  /** 這一世的氣血與防禦提高的比例 */
  | { type: 'body'; hp: number; defense: number }
  /** 在思過崖受過罰，這筆帳就此了結 */
  | { type: 'atone' }
  /** 論道會上回復氣血的比例 */
  | { type: 'mend'; value: number }
  | { type: 'infamy'; value: number }
  /** 血洗山門時再往裡打一場 */
  | { type: 'siege' }
  /** 眼前任你處置的人可能記住了你，結下仇家 */
  | { type: 'feud'; chance: number }
  /** 在眼前的城或州留下痕跡：從此便宜、坊市關閉、妖獸相讓 */
  | { type: 'place'; mark: 'grateful' | 'ruined' | 'tame' }
  /** 把穿戴中的一件換成同部位、高一階的 */
  | { type: 'swapGear' }
  /** 跨過裂隙，世上過了幾年而自己未老 */
  | { type: 'rift'; years: number }
  /** 接著發生的另一段奇遇 */
  | { type: 'next'; id: string; /** 有其中一個旗標才接下去 */ anyFlags?: string[] }
  /** 易容潛入時旁人的疑心，與某一樁勾當的把握（沒寫 job 就三樁都算） */
  | { type: 'suspicion'; value: number }
  | { type: 'prep'; value: number; job?: string }
  /** 在論道會把一門還沒圓滿的技法押給當主：最熟或最生疏的 */
  | { type: 'stakeSkill'; pick: 'best' | 'worst' }
  /** 從論道會偷出來的那件獎品 */
  | { type: 'prize' }
  /** 叛出宗門 */
  | { type: 'leaveSect' }
  /** 天痕加深或變淡 */
  | { type: 'trace'; value: number }
  /** 看出天劫的一處破綻 */
  | { type: 'breach' }
  /** 學會這位老祖的看家本領 */
  | { type: 'craft'; id: string };

/** 依這一世的線頭與上一世的重大選擇，才會出現的選項或結果 */
export interface Condition {
  flags?: string[];
  /** 有其中一個就算符合 */
  anyFlags?: string[];
  without?: string[];
  echoes?: string[];
  withoutEchoes?: string[];
  /** 在宗門裡的階級；無門無派的人不符合 minRank */
  minRank?: number;
  maxRank?: number;
  /** 修為在這兩個小階段之間 */
  minStage?: number;
  maxStage?: number;
  /** 所在宗門是正派或魔道；other 為不在魔道的人，包括無門無派 */
  sect?: 'righteous' | 'demonic' | 'other';
  /** 身上還帶著這件裝備 */
  holds?: string;
  /** 神識是否高到喝得住同階的人 */
  spirit?: 'over' | 'under';
  /** 須已開闢洞府 */
  abode?: true;
  /** 身上須有能遞過裂隙的裝備 */
  gear?: 'swappable';
  /** 這一世須有的跨世加成 */
  boon?: 'pawnLedger';
  /** 這幾條主線線索都還沒得到過 */
  withoutClues?: string[];
}

/** 當鋪收的東西：壽元、運氣，或聲望達到 renown 後連同貢獻與情誼一併交出 */
export interface Price {
  years?: number;
  luck?: number;
  renown?: number;
}

export interface Outcome extends Condition {
  weight?: number;
  /** 此屬性越高，越容易得到這個結果 */
  favors?: AttributeId;
  text: string;
  effects: Effect[];
}

export interface Choice extends Condition {
  label: string;
  hint?: string;
  /** 選擇前須付的靈石，隨境界放大 */
  stones?: number;
  /** 改付手上靈石的這個比例，stones 是最低價 */
  stoneShare?: number;
  /** 靈石以外的代價 */
  price?: Price;
  outcomes: Outcome[];
}

/** 視先前的選擇補上的一段敘述；echoes 是上一世的選擇，lastCause 是上一世怎麼結束的（結局的 flag，沒有則為死因） */
export interface Aside extends Condition {
  lastCause?: string[];
  withoutLastCause?: string[];
  text: string;
}

/** sequel 為劇情戰鬥的後續，kin 為妖獸放行時，delve 為踏入秘境時，fate 為躲不掉的宿命，aftermath 為從前做下的事的餘波 */
export type Occasion =
  | 'travel' | 'sit' | 'settle' | 'story' | 'crisis' | 'keepsake' | 'kin' | 'delve' | 'fate'
  | 'circle' | 'court' | 'writ' | 'cliff' | 'sequel' | 'assembly' | 'aftermath'
  /** 從前幫過的人，多年後找來 */
  | 'return'
  /** 魔宗弟子打贏正派之後，決定怎麼處置 */
  | 'captive'
  /** 長老血洗山門，每打贏一場之後 */
  | 'siege'
  /** 勝過後期強敵之後，與無雲之日的試雷 */
  | 'legend' | 'thunder';

/** 奇遇。日常小奇遇只有 outcomes，其餘由玩家在 choices 中選擇 */
export interface Adventure {
  id: string;
  name: string;
  category: string;
  weight: number;
  /** 在什麼時候遇到：遊歷（預設）、打坐、修為滿後的沉澱、人物劇情，重度後果的當下，或在自家山門與三人組相處、在執法堂審案 */
  during?: Occasion;
  /** 暫時停用：不會遇到，也不列入圖鑑，拿掉就恢復 */
  paused?: boolean;
  /** 同一世可重複出現 */
  repeat?: boolean;
  locations?: string[];
  /** 地點的種類與所在的州；在洞府裡打坐一律算 abode */
  kinds?: (Location['kind'] | 'abode')[];
  regions?: string[];
  /** 這一次已經連續坐了幾個月 */
  minSitMonths?: number;
  minStage?: number;
  maxStage?: number;
  /** 宗門身份：none 無門無派，recruitable 另須有靈根相合的正派可入 */
  sect?: 'none' | 'recruitable' | 'member' | 'righteous' | 'demonic';
  /** 只有這些出身會遇到 */
  origins?: string[];
  /** 只發生在特定宗門的門下 */
  only?: string[];
  /** 這些宗門的門下不會發生 */
  except?: string[];
  minRank?: number;
  maxRank?: number;
  minInfamy?: number;
  /** 與三人組的情誼須落在範圍內 */
  bonds?: { who: CircleRole; min?: number; max?: number }[];
  minAge?: number;
  /** 做下某件事之後過了幾年，maxYears 之後就來不及了 */
  after?: { deed: string; years: number; maxYears?: number };
  /** 至少經歷過幾世 */
  minLives?: number;
  /** 連鎖條件：須全部具備、具備其一、不得具備 */
  flags?: string[];
  anyFlags?: string[];
  /** 這一世須先遇過那一則奇遇 */
  met?: string;
  /** 已經學會、還沒學會的功法或技法 */
  knows?: string;
  unlearned?: string;
  /** 主修功法帶著這個標籤的人比較容易遇上 */
  leans?: ArtTag;
  without?: string[];
  demonic?: boolean;
  /** 帶來的線索，得到過就不再出現 */
  clue?: string;
  speaker?: string;
  text?: string;
  /** 換一種說法：第一則條件相符的取代 text */
  retellings?: (Condition & { text: string })[];
  asides?: Aside[];
  choices?: Choice[];
  outcomes?: Outcome[];
}

export interface Location {
  id: string;
  name: string;
  kind: 'village' | 'market' | 'wild' | 'secretRealm' | 'sect';
  /** 秘境的探索方式 */
  realm?: RealmKind;
  /** 秘境尚未開放時，寫在入口的說明 */
  sealed?: string;
  region: string;
  minStage: number;
  /** 在地圖上的百分比位置 */
  at: [number, number];
  /** 打坐倍率 */
  aura: number;
  enemyChance: number;
  /** 死鬥機率的倍率 */
  dangerFactor: number;
  /** 傳說時代的遺跡 */
  ruin?: boolean;
  enemies: string[];
  /** 遊歷所遇敵人的境界上下限；宗門與秘境沒有固定範圍 */
  foes?: [number, number];
  description: string;
}

/** 古洞逐層戰鬥、高塔三選一、沙海迷宮、燈火有限的航程 */
export type DomainId = 'swordDomain' | 'silenceDomain' | 'witherDomain' | 'soulDomain' | 'formlessDomain';
export type LawId = 'thunderCountdown' | 'qiDrought' | 'karmaMirror' | 'decayingLife';

/** 領域改變的戰鬥規則，對雙方一視同仁 */
export interface DomainRules {
  /** 防禦力歸零 */
  noDefense?: boolean;
  shieldFactor?: number;
  sureHit?: boolean;
  qiCostFactor?: number;
  noNaturalQi?: boolean;
  healFactor?: number;
  /** 回合末灼燒、寒氣與毒多結算的比例 */
  ailmentBonus?: number;
  /** 主動技法多出的冷卻 */
  cooldown?: number;
  senseDamage?: number;
  controlChance?: number;
  /** 每幾回合反轉一次五行相剋 */
  invertEvery?: number;
  swapBuffs?: boolean;
}

/** 戰場規則在畫面上的樣子；seal 是印章裡的一個字，brief 是標籤上的短句 */
interface FieldRule<Id extends string> { id: Id; name: string; seal: string; description: string; brief: string }

export interface Domain extends FieldRule<DomainId> {
  /** 主修功法帶有其中一種標籤時，預設展開這座領域 */
  tags: ArtTag[];
  opening: string;
  rules: DomainRules;
}

/** 殘界法則各自的數值 */
export interface LawRules {
  /** power 以雙方攻擊與神識中最高的一項計算 */
  thunderCountdown: { every: number; power: number };
  qiDrought: { from: number; drain: number };
  karmaMirror: { threshold: number };
  decayingLife: { ratio: number };
}

/** 殘界法則：綁在強敵與倒懸古宮上，不受領域與神識影響 */
export interface Law extends FieldRule<LawId> { rules: LawRules[LawId] }

/** 道標強敵：守在固定的地方，每一世只能擊敗一次 */
/** 大乘期籌備的護道底蘊，記在 life.flags */
export interface Guard {
  id: GuardWay;
  flag: string;
  name: string;
  /** 宗門護道在大殿立陣，須有足夠的階級與貢獻 */
  minRank?: number;
  merit?: number;
  /** 避雷陣盤在指定的地點煉製，靈石隨境界放大 */
  location?: string;
  stones?: number;
  description: string;
  text: string;
  chronicle: string;
}

/** 某個線頭在這一劫開場替你化去的東西 */
export interface Ward {
  flag: string;
  /** 用過就沒有了 */
  spent?: boolean;
  /** 壓碎對手的領域 */
  domain?: boolean;
  laws: LawId[];
  /** 欠你人情的人：不佔護道的位置，還有得化去時才出手 */
  extra?: boolean;
  text: string;
}

export interface TribulationStep {
  name: string;
  enemy: string;
  strength: number;
  domain?: DomainId;
  laws: LawId[];
  lawCycle?: number;
  text: string;
  wards: Ward[];
}

export interface FinalOption {
  id: FinalChoice;
  name: string;
  label: string;
  note: string;
  chronicle: string;
  /** 須集齊主線線索 */
  clues?: boolean;
}

export interface Boss {
  id: string;
  /** 對應的敵人資料 */
  enemy: Enemy;
  location: string;
  stage: number;
  /** 達到這個階段才能挑戰 */
  minStage: number;
  strength: number;
  domain?: DomainId;
  laws: LawId[];
  /** 地點說明裡的一句話，與挑戰的按鈕 */
  text: string;
  challenge: string;
  /** 擊敗後留下的道韻，提高下一次大境界突破 */
  rhyme: { name: string; bonus: number };
  rewards: Effect[];
}

/** 看家本領與獸核：一條規則與它的說明 */
export interface Craft {
  name: string;
  passive: Passive;
  description: string;
}

/** 後期強敵。老祖有 sense、stake 與 craft，兇獸有 core，殘魂有 page */
export interface Legend {
  id: string;
  kind: 'elder' | 'beast' | 'remnant';
  enemy: Enemy;
  location: string;
  /** 至少是這個階段，玩家更高時跟著提高 */
  stage: number;
  minStage: number;
  strength: number;
  laws: LawId[];
  lawCycle?: number;
  text: string;
  challenge: string;
  /** 他的專屬規則，與給玩家看的說明 */
  rule: Passive;
  description: string;
  /** 神識要有他的幾成才看得出來 */
  sense?: number;
  stake?: string;
  /** 開戰前借走一門技法 */
  borrows?: boolean;
  craft?: Craft;
  /** 兇獸一次交手打幾回合，沒寫用共同的 */
  rounds?: number;
  core?: Craft;
  rewards?: Effect[];
  won?: string;
  /** 有前世敗在天劫下時，站在這裡的是他 */
  past?: boolean;
  pastText?: string;
  pastIntro?: string;
  page?: Page;
  story?: {
    name: string; category?: string; speaker: string; text: string;
    prize?: { label: string; text: string; effects: Effect[] };
    learn?: { label: string; text: string };
    free?: { label: string; text: string };
    refine?: { label: string; text: string };
  };
}

export interface HeavenLevel {
  id: 'drained' | 'forgotten' | 'nameless' | 'thunder';
  at: number;
  name: string;
  /** 一字的印記 */
  seal: string;
  text: string;
  description: string;
}

export type RealmKind = 'cave' | 'tower' | 'maze' | 'voyage' | 'palace';

export interface Foe {
  /** 比玩家高或低幾個小階段 */
  offset: number;
  strength: number;
  /** 固定由誰守著，省略則從當地的敵人裡挑 */
  enemyId?: string;
}

/** 高塔每層的一條路：交戰、考驗，或沒有風險的所得 */
export interface TowerRoom {
  id: string;
  name: string;
  text: string;
  floors?: [number, number];
  weight?: number;
  fight?: Foe;
  trial?: { attribute: AttributeId; base: number };
  /** 通過後登上的層數，省略為一層 */
  climb?: number;
  /** 恢復的氣力 */
  vigor?: number;
  loot: string[];
}

export type MazeContent = 'sand' | 'oasis' | 'chest' | 'stele' | 'camp' | 'palace';

export interface VoyageEvent {
  weight: number;
  text: string;
  /** 航程與燈火的增減 */
  leagues?: number;
  lamp?: number;
  /** 有 fight 時得勝才拿得到 */
  loot?: string[];
  fight?: Foe;
}

/** 海上的一個方向：只看得到線索，不知道會遇上哪一件事 */
export interface Heading {
  id: string;
  name: string;
  text: string;
  weight: number;
  leagues: number;
  lamp: number;
  events: VoyageEvent[];
}

interface WeightedLoot { id: string; weight: number }

export interface Expeditions {
  /** 每趟花去的月數，古洞除外 */
  months: number;
  /** 收進行囊的東西，離開秘境時才套用效果 */
  loot: { id: string; name: string; effects: Effect[] }[];
  tower: {
    texts: Record<'leave' | 'leap' | 'fall' | 'triumph', string>;
    floors: number;
    /** 每隔幾層有一處平臺 */
    landing: number;
    vigor: number;
    fightCost: number; fleeCost: number; trialCost: number;
    attributePerPoint: number;
    /** 每高一層，考驗通過的機率減少多少 */
    trialHarder: number;
    rooms: TowerRoom[];
    /** 塔頂的三種回答，守在那裡的都是問天人 */
    answers: TowerRoom[];
  };
  maze: {
    columns: number; rows: number;
    /** 除了必通的路，另外多開的條數 */
    extraLinks: number;
    water: number; oasis: number; falseCost: number; defeatCost: number; fleeCost: number;
    seeThrough: { base: number; perInsight: number };
    /** 宮殿的數量，只有一座是真的；距離起點至少幾步 */
    palaces: number; palaceDistance: number;
    contents: { kind: MazeContent; real: number; false: number }[];
    steleLoot: WeightedLoot[];
    chestLoot: WeightedLoot[];
    campLoot: WeightedLoot[];
    camp: Foe; ambush: Foe;
    boss: Foe & { loot: string[] };
    texts: Record<'sand' | 'oasis' | 'falseOasis' | 'chest' | 'falseChest' | 'camp' | 'stele' | 'falsePalace' | 'palace' | 'leave' | 'thirst' | 'triumph', string>;
  };
  voyage: {
    texts: Record<'arrive' | 'kindle' | 'leave' | 'triumph', string>;
    distance: number;
    lamp: number;
    /** 燈火低於此數時示警 */
    low: number;
    oil: { lamp: number; max: number; price: number };
    /** 以修為續燈：恢復的燈火、耗去一階修為的比例、每趟次數 */
    kindle: { lamp: number; ratio: number; max: number };
    defeatCost: number; fleeCost: number; returnPerLeague: number;
    boss: Foe & { loot: string[] };
    headings: Heading[];
  };
  palace: {
    /** 每推進一層燃去的壽元 */
    burnYears: number;
    floors: PalaceFloor[];
    texts: Record<'enter' | 'leave' | 'expelled' | 'triumph', string>;
    clue: string;
    /** 飾品都得到過之後，改給的東西 */
    exhausted: Effect[];
  };
}

export interface PalaceFloor extends Foe {
  name: string;
  text: string;
  /** 守在這一層的渡劫殘骸 */
  enemyId: string;
  title: string;
  laws: LawId[];
  domain?: DomainId;
  loot: string[];
}

export interface TrialWay { name: string; text: string }

/** 宗門秘境裡的一類選擇：交手、考驗，或沒有風險 */
export interface TrialTier {
  tag: string;
  fight?: Foe;
  /** best 為悟性與心境較高的一項 */
  check?: { attribute: AttributeId | 'best'; base: number };
  /** 與屬性無關的成功率 */
  chance?: number;
  /** 靈脈採掘花去的步數 */
  cost?: number;
  /** 殘碑失手扣去的心神 */
  fail?: number;
}
interface TrialPool extends TrialTier {
  /** 一次抽幾樣 */
  count: number;
  loot: WeightedLoot[];
  ways: TrialWay[];
}

export interface TrialTemplate {
  name: string;
  /** 收尾之前的場數或碑數；採掘則是總步數 */
  steps: number;
  /** 演武每場之間恢復的氣血比例，與第幾勝起給祖師印記 */
  recover?: number;
  markFrom?: number;
  /** 殘碑的心神 */
  mind?: number;
  tiers: Record<string, TrialPool>;
  final?: TrialTier & { loot: string[] };
  texts: Record<'defeat' | 'fled' | 'leave', string> & { silent?: string };
  /** 尚未生效的部分 */
  pending?: string;
}

/** 一宗的秘境：採哪一種試煉，與它自己的文案和掉落 */
export interface SectTrial {
  sect: string;
  kind: TrialKind;
  name: string;
  description: string;
  start: string;
  end: string;
  ways: Record<string, TrialWay>;
  /** 加進後兩類的掉落 */
  drops: string[];
  final?: TrialWay;
  /** 祖師留在碑上的話 */
  words?: string[];
}

/** 陣盤：佔陣法欄位，只屬於這一世 */
export interface Plate {
  id: string;
  name: string;
  /** 另有來歷，不會隨機得到 */
  unique?: boolean;
  /** 已由宗門專屬陣法取代，不再產出；先前得到的照樣能用 */
  retired?: boolean;
  look: { color: string; shape: TreasureShape };
  lore: string;
  passive: Passive;
}

/** 宗門專屬陣法：走完自家宗門秘境一次得一片殘陣，levels 依手上的片數取用 */
export interface SectFormation {
  id: string;
  name: string;
  sect: string;
  look: { color: string; shape: TreasureShape };
  lore: string;
  /** 得到殘陣那一刻的文字 */
  gain: string;
  levels: ArrayRule[];
}

export interface RealmFloor extends Foe {
  name: string;
  /** 遇上守關者時的說法，省略則說誰守在路中央 */
  text?: string;
  deadly: boolean;
  rewards: Effect[];
}

/** 修行路線，體質相合時加成放大：看主修功法的屬性或宗門 */
export interface Route {
  id: string;
  name: string;
  elements: string[];
  sects: string[];
}

/** 體質與出身的神通：自動施展，不佔出手機會 */
export interface Innate {
  id: string;
  name: string;
  /** opening 開戰時，desperate 氣血低於 below 的當下，cycle 每隔 interval 回合，feast 自己的召喚物倒下或對手陷入負面狀態時 */
  when: 'opening' | 'desperate' | 'cycle' | 'feast';
  below?: number;
  interval?: number;
  /** feast 每場最多施展幾次 */
  stacks?: number;
  /** 演出與相剋所用的屬性 */
  element?: string;
  effects: SkillEffect[];
}

export type { Physique } from './physique-rules';

/** 破境丹藥，得到後收著，突破時選一枚服用 */
export interface Pill {
  id: string;
  name: string;
  color: string;
  /** minor 為小階段，major 為任何大境界，其餘為要衝擊的大境界 */
  target: string;
  bonus: number;
  /** 服下後增加的丹毒 */
  toxicity: number;
  /** 服下後折去剩餘壽元的比例 */
  lifespanCost?: number;
  /** 宗門兌換所需的貢獻與階級；沒寫的宗門不給，也不會隨機得到 */
  merit?: number;
  minRank?: number;
  lore: string;
}

/** 隨時可以服用的丹藥 */
export interface Elixir {
  id: string;
  name: string;
  color: string;
  description: string;
  toxicity: number;
  lore: string;
  effects: Effect[];
}

/** 洞府的一項設施；costs 與 values 依等級排列，values 是該級的總值 */
export interface AbodeFacility {
  id: AbodeFacilityId;
  name: string;
  text: string;
  costs: number[];
  /** 聚靈陣為打坐倍率、丹房為煉丹成功率、靜室為突破成功率 */
  values: number[];
}

/** 丹方；id 是煉成的丹藥 */
export interface Recipe {
  id: string;
  /** 丹房須達到的等級 */
  level: number;
  kind: 'medicine' | 'pill';
  /** 一爐幾枚 */
  batch: number;
  stones: number;
  months: number;
  rate: number;
}

export interface Good {
  id: string;
  name: string;
  description: string;
  price: number;
  /** 丹藥，買下當場服用 */
  elixir?: Elixir;
  /** 每世限購一次 */
  once?: boolean;
  /** 只在這座城鎮賣；沒寫就是各地都有 */
  town?: string;
  /** 每一期只到貨一件 */
  perEdition?: boolean;
  effects: Effect[];
}

export type Faction = 'righteous' | 'demonic';

/** 宗主：弟子階級愈高，知道得愈多 */
export interface SectLeader {
  name: string;
  rumor: string;
  creed: string;
  motto: string;
  /** 以晉升後的階級為鍵 */
  promotionLines: Record<string, string>;
  /** 這一世經歷過 story 這則奇遇的人，晉升時改看這裡的句子；沒寫的階級沿用原句 */
  acquainted?: { story: string; promotionLines: Record<string, string> };
  leaveLine: string;
  guardLine: string;
}

export interface Sect {
  id: string;
  name: string;
  faction: Faction;
  /** 收徒要求的靈根；null 為不拘 */
  element: string | null;
  location: string;
  art: string;
  /** 依序為外門、內門、真傳技法 */
  skills: string[];
  disciple: string;
  style: string;
  joinText: string;
  /** 入門時發下的裝備 */
  joinGear?: string;
  /** 取代通用拜師的專屬奇遇 */
  mentorStory?: string;
  /** 師父固定是這個人，不用隨機的名字 */
  mentorName?: string;
  /** 不拜活人，以這本書為師 */
  mentorBook?: string;
  /** 師門頁對師父的說明，沒寫的類型沿用 circle.mentors */
  mentorAbout?: Partial<Record<Mentor, string>>;
  /** 探望師父時取代共用的 circle.visit，沒寫的類型或效果沿用共用 */
  circleVisit?: Partial<Record<Mentor, Pick<VisitResult, 'text'> & Partial<VisitResult>>>;
  /** 隱脈師父不能親自趕來時，替你擋災的說法：死鬥落敗的日誌與戰報、突破失敗（{consequence} 代後果） */
  mentorGuard?: { duel: string; ending: string; seclusion: string };
  leader?: SectLeader;
}

/** 宗門地圖上的一處：共用設施、住處，或該宗專屬的設施 */
export type PlaceKind = 'gate' | 'hall' | 'missions' | 'library' | 'vault' | 'pills' | 'arena' | 'ancestral' | 'lecture' | 'mentor' | 'vein' | 'room' | 'facility';

export type FacilityEffect =
  /** 暫時放大一件裝備的效果 */
  | { type: 'temper'; slot: 'sword' | 'robe'; factor: number; months: number }
  /** 依大境界增加壽元 */
  | { type: 'herb'; years: number[]; merit: number }
  /** 清毒散 */
  | { type: 'antidote'; max: number; merit: number }
  /** 裝備中的每門技法增加熟練度 */
  | { type: 'mastery'; points: number }
  | { type: 'fire'; gainMonths: number; burnChance: number }
  /** 打坐較慢，但氣血與防禦永久提高 */
  | { type: 'burden'; sitFactor: number; hp: number; defense: number }
  | { type: 'swordInsight'; base: number; perInsight: number; talentChance: number; pursuit: number; maxPursuit: number; talents: { id: string; name: string; passive: Passive }[] }
  | { type: 'prison'; strength: number }
  /** 旁聽講道，修為以同樣境界打坐的月數計 */
  | { type: 'lecture'; gainMonths: number }
  | { type: 'comprehend'; chance: number }
  /** 在核心靈脈打坐 */
  | { type: 'vein'; sitFactor: number }
  /** 長老在祖地閉關，並提高這個大境界的沉澱上限 */
  | { type: 'retreat'; sitFactor: number; settle: number }
  | { type: 'sacrifice'; hp?: number; years?: number; merit: number };

export interface FacilityOption {
  id: string;
  label: string;
  months: number;
  /** 隨大境界放大 */
  stones: number;
  text: string;
  failText?: string;
  limit?: { count: number; per: 'realm' | 'life' };
  /** 須付出的貢獻 */
  merit?: number;
  /** 費時與貢獻依大境界而定，取代上面的固定值 */
  byRealm?: { months: number[]; merit: number[] };
  minRank?: number;
  effect: FacilityEffect;
}

/** 十八宗都有的設施 */
export type CommonOption = FacilityOption & { place: PlaceKind };

/** 一宗一處的專屬設施 */
export interface Facility {
  sect: string;
  id: string;
  name: string;
  minRank: number;
  description: string;
  options: FacilityOption[];
}

/** 宗風：身為門下弟子時生效 */
export interface SectCustom {
  sect: string;
  text: string;
  /** 還沒有效果的原因 */
  pending?: string;
  /** 心魔戰首回合的傷害加成 */
  demonOnset?: number;
  boutMerit?: number;
  boutGrowth?: { hp: number; defense: number; max: number };
  /** 在宗門靜養時，經脈恢復的倍速 */
  meridianRest?: number;
  /** 算作水域的地點，與在那裡遊歷的奇遇倍率 */
  waters?: string[];
  waterFactor?: number;
  tradeChance?: number;
  escapeLoss?: number;
  /** 晉升到各階另須在大比勝過的場數 */
  promotionBouts?: number[];
  libraryDiscount?: number;
  sacrifices?: FacilityOption[];
}

/** 一座宗門的內部地圖 */
export interface SectGround {
  sect: string;
  room: { name: string; text: string };
  at: Partial<Record<PlaceKind, [number, number]>>;
  paths: [PlaceKind, PlaceKind][];
}

export interface Rank {
  id: string;
  name: string;
  minStage: number;
  /** 晉升所需的累計貢獻 */
  merit: number;
  /** 在山門打坐的額外靈氣 */
  aura: number;
}

export interface Mission {
  id: string;
  name: string;
  description: string;
  months: number;
  minRank: number;
  /** 高於此階就不必再做 */
  maxRank: number;
  merit: number;
  stones?: number;
  cultivation?: number;
  /** 途中改與同期的同門相爭的機率 */
  rivalChance?: number;
  /** 只有這個陣營的宗門才有的差事 */
  faction?: Faction;
  /** 得勝後增加的惡名，與結下仇家的機率 */
  infamy?: number;
  feudChance?: number;
  fight?: { enemy: 'local' | 'rival'; strength: number; deadly: boolean; spoils?: string };
  text: string;
}

export interface WritTask {
  id: string;
  name: string;
  /** 哪一階的弟子領得到 */
  rank: number;
  description: string;
  strength: number;
  deadly: boolean;
  spoils?: string;
  /** 得手後學會對方一門技法 */
  steals?: boolean;
  /** 失手的後果：遭追殺，或結下仇家 */
  onFail?: 'pursuit' | 'feud';
  text: string;
}

/** 完成魔令的手法 */
export interface Approach {
  id: string;
  name: string;
  description: string;
  text: string;
  renown?: number;
  stones?: number;
  strength?: number;
  /** 偷襲得手時對手剩餘的氣血；被察覺的機率與自己剩餘的氣血 */
  foeHealth?: number;
  spotted?: number;
  ownHealth?: number;
  spottedText?: string;
  /** 同門來搶功的機率 */
  claimed?: number;
}

/** 魔宗弟子在各地主動犯下的事 */
export interface Crime {
  id: string;
  name: string;
  locations: string[];
  months: number;
  /** 同一處要隔幾年才能再犯 */
  cooldownYears: number;
  infamy: number;
  /** 被正派弟子撞見的機率、對手的強弱與結仇的機率 */
  trouble: number;
  strength: number;
  deadly?: boolean;
  feudChance: number;
  spoils: string;
  description: string;
  gain: string;
  /** 無人攔阻時的經過；trouble 為 1 的不會用到 */
  texts: string[];
  guard: string;
}

/** 獵名榜上的一等；better 為身上的裝備較好，finer 再高一階 */
export interface MarkTier {
  id: string;
  name: string;
  strength: number;
  months: number;
  stones: number;
  infamy: number;
  better?: boolean;
  finer?: boolean;
  pill?: boolean;
}
export interface HuntWay {
  id: string;
  name: string;
  description: string;
  renown?: number;
  stones?: number;
  /** 得手時對手剩下的氣血，或實力的倍率 */
  foeHealth?: number;
  foeStrength?: number;
  /** 失手的機率，與那時自己剩下的氣血 */
  spotted?: number;
  ownHealth?: number;
  text: string;
  spottedText?: string;
}

/** 正派與魔道各自的規矩 */
export interface FactionRules {
  infamy: { max: number; tiers: { at: number; name: string }[]; huntPerPoint: number; strengthPerPoint: number; rewardPerPoint: number; /** 這幾種對手死在手上時多添的惡名 */ kills: Partial<Record<EncounterKind, number>> };
  /** 在各地主動作惡 */
  crimes: Crime[];
  feuds: { max: number; chance: number; strength: number; text: string; settledText: string };
  /** strengths 與 texts 依目前的階級 */
  bloodDuel: { cooldownMonths: number; strengths: number[]; renown: number; spoils: string; texts: string[]; winText: string };
  usurpers: { minRank: number; gapMonths: number; monthlyChance: number; offset: number; strength: number; merit: number; renown: number; text: string; yieldText: string; lostText: string };
  writs: {
    months: number;
    dropMerit: number;
    infamy: number[];
    tasks: WritTask[];
    approaches: Approach[];
    claim: { strength: number; merit: number; text: string; lostText: string };
    spare: { caught: number; merit: number; renown: number; text: string };
    takeText: string;
    dropText: string;
    failText: string;
  };
  stipend: { perMonth: number[]; capMonths: number; medicineEvery: number; medicineMonths: number; text: string };
  refuge: { merit: number[]; text: string };
  cliff: { monthlyChance: number; moodChance: number };
  /** 血擂：strengths 與 pot 依第幾場；share 為廢人時多拿這一場彩頭的比例 */
  arena: {
    strengths: number[];
    pot: { merit: number; stones: number; months: number }[];
    recover: number;
    spare: { recover: number; text: string };
    cripple: { share: number; infamy: number; feudChance: number; text: string };
    championEffects: Effect[];
    openText: string;
    leaveText: string;
    loseText: string;
  };
  /** 血稅：stones 與 captive.strengths 依階級；blood 與 lifespan 是一份的數目，階級每高一階多繳一份 */
  tithe: {
    periodMonths: number;
    graceMonths: number;
    stones: number[];
    blood: { hp: number; merit: number };
    lifespan: { years: number; merit: number };
    captive: { months: number; strengths: number[]; infamy: number; feudChance: number; text: string };
    enforcer: { name: string; strength: number; penalty: number; text: string };
    elderPerMonth: number;
    noticeText: string;
    elderText: string;
  };
}

/** 十年一度的賽事 */
export interface Contest {
  periodMonths: number;
  openMonths: number;
  offsetMonths: number;
  strengths: number[];
  /** 依勝場數給予的貢獻 */
  merit: number[];
}

interface VisitResult {
  text: string;
  effects: Effect[];
}

/** 丹堂份例可換的東西 */
export interface Share {
  id: string;
  label: string;
  cost: number;
  effects: Effect[];
}

export interface Dispatch {
  id: string;
  label: string;
  months: number;
  stones: number;
  gearChance: number;
  /** 弟子傷亡的機率 */
  lossChance: number;
}

/** 長老三選一的堂口 */
export interface Hall {
  id: HallId;
  name: string;
  description: string;
  /** 份例或案子最多積到多少，沒有的為 0 */
  cap: number;
  unit: string;
  shares?: Share[];
  judgeMonths?: number;
  dispatches?: Dispatch[];
  loss?: { stonesFactor: number; merit: number; renown: number };
  returnText?: string;
  lossText?: string;
}

export { balance, names, texts };
export const sectRules = sectsJson as unknown as {
  ranks: Rank[];
  /** 宗門中人到了這個大境界，稱呼由 junior 改為 senior */
  seniority: { realm: number; junior: string; senior: string };
  missions: Mission[];
  adventureChance: number;
  /** 練氣弟子領差事時，貢獻的倍率 */
  juniorMerit: number;
  donation: { stones: number; merit: number };
  prices: Record<'art' | 'inner' | 'true', number>;
  /** only 限這些宗門才有 */
  pills: { good: string; merit: number; minRank: number; only?: string[] }[];
  tournament: Contest & { championEffects: Effect[] };
  /** 正派內門升真傳的門路：師父舉薦所需的情誼，或單屆大比勝場 */
  promotion: { mentorBond: number; bouts: number };
  circle: {
    /** 在自家山門每過一個月，三人組有事發生的機率，與兩次之間至少相隔的月數 */
    monthlyChance: number;
    gapMonths: number;
    bondLimit: number;
    visit: { months: number; everyMonths: number; bond: number } & Record<Mentor | 'rival' | 'elder', VisitResult>;
    /** title 在沒有名字時代稱，about 是師門頁的說明 */
    mentors: Record<Mentor, { title: string; about: string }>;
    rivalStrength: number;
    rivalText: string;
    /** 聲望達到多少算是眾望所歸 */
    renowned: number;
  };
  /** 真傳代表宗門爭奪秘境名額 */
  quota: Contest & { minRank: number; winnerEffects: Effect[] };
  duties: {
    seasonMonths: number;
    /** 接掌一處堂口後，多久才能改換 */
    termMonths: number;
    /** 成為左右手或架空長老後，堂口所得的倍率 */
    influenceFactor: number;
    halls: Hall[];
  };
  leaving: { stones: number; duelStrength: number };
  pursuit: { chance: number; hunters: number; strength: number };
  enemyChance: Record<Faction, number>;
  noticedMerit: number;
  /** 原本各宗共用的劇情；retiredBy 的宗門已有自己的內容，不再遇到 */
  sharedStories: { id: string; stories: string[]; retiredBy: string[] }[];
  /** 宗門少主所屬宗門的權重 */
  heirWeights: { matched: number; other: number };
  sects: Sect[];
};
export const { sects, ranks, missions } = sectRules;
/** 魔宗長老親自動手的兩件事：獵名榜與血洗山門 */
export const raidRules = raidsJson as {
  list: { refreshYears: number; months: number; openText: string; marks: MarkTier[]; titles: string[]; ways: HuntWay[]; winText: string; goneText: string };
  siege: {
    cooldownYears: number; months: number; recover: number; openText: string; retreatText: string; raidedText: string;
    bouts: { name: string; strength: number; text: string }[];
    /** 打過之後，那一宗在幾年內更常找上門 */
    aftermathYears: number; extraChance: number;
  };
};
export const factionRules = factionsJson as unknown as FactionRules;
export const { places: sectPlaces, facilities, commons, customs, grounds } = groundsJson as unknown as {
  places: { id: PlaceKind; name: string; text: string }[];
  facilities: Facility[];
  commons: CommonOption[];
  customs: SectCustom[];
  grounds: SectGround[];
};
export interface VaultWare {
  id: string;
  name: string;
  merit: number;
  description: string;
  effects: Effect[];
}

/** 每批一件的珍品。沒有寫 merit 的，價格依裝備品階（forge 倍）或丹房的價格（pill 成）計算 */
export interface VaultRare extends Omit<VaultWare, 'merit' | 'effects'> {
  minRank: number;
  merit?: number;
  effects?: Effect[];
  /** 一世只能換一次 */
  once?: boolean;
  forge?: number;
  pass?: boolean;
  pill?: number;
}

export interface Regalia {
  id: string;
  name: string;
  description: string;
  text: string;
  passive: Passive;
  /** 到這個大境界才用得上 */
  minRealm?: number;
}

export const vaultRules = vaultJson as unknown as {
  names: Record<Sect['faction'], { name: string; text: string }>;
  periodMonths: number;
  gearSlots: number;
  wareSlots: number;
  reshuffle: { merit: number; text: string };
  gearMerit: number[];
  plateMerit: number;
  recipeMerit: number;
  demonic: { discount: number; feudChance: number };
  signature: { merit: number; minRank: number };
  wares: VaultWare[];
  rares: VaultRare[];
  elder: {
    dues: { perYear: number; capMonths: number; text: string };
    regalia: { merit: number[]; perRealm: number; kinds: string[]; items: Regalia[] };
    bequest: { steps: number[]; share: number; text: string; heirText: string };
  };
};
export const gearRules = gearJson as unknown as {
  slots: { id: GearSlot; name: string }[];
  tiers: string[];
  rules: {
    /** 與目前境界同階、低一階、更低階的權重 */
    tierWeights: { same: number; below: number; older: number };
    betterChance: number;
    /** 只加成其他靈根的裝備，出現權重的倍率 */
    mismatchFactor: number;
    /** 有「神兵擇主」時改用的權重 */
    fittedFactor: number;
    /** 沒有新裝備可得時改給的靈石 */
    spareStones: number;
    find: { calm: number; win: { normal: number; deadly: number } };
    mission: Record<string, number>;
  };
  items: GearItem[];
};
export const gearItems = gearRules.items;
export const expeditions = expeditionsJson as unknown as Expeditions;
export const relicRules = relicsJson as unknown as {
  /** 預設每一世能帶幾件 */
  slots: number;
  /** 引路羅盤指得出的奇遇類別 */
  compass: string[];
  /** 每一件都得到過之後改給的獎勵 */
  exhausted: Effect[];
  relics: Relic[];
  pairs: RelicPair[];
};
export const { relics, pairs: relicPairs } = relicRules;
export const clues = cluesJson as Clue[];
/** 能分別取得的線索，拆開的以碎片計 */
export const clueEntries: ClueEntry[] = clues.flatMap((clue) => clue.fragments ?? [clue]);
/** 《破界》要集齊的八條主線線索 */
export const mainClues = clues.filter(({ side }) => !side);
export const heirlooms = heirloomsJson as unknown as Heirloom[];
export const plates = platesJson as unknown as Plate[];
export const formations = (formationsJson as unknown as SectFormation[]).map((item) => ({ ...item, levels: item.levels.map((rule) => ({ ...rule, name: item.name })) }));
export const sectTrials = trialsJson as unknown as {
  schedule: { periodMonths: number; openMonths: number; offsetMonths: number };
  months: number;
  minRank: number;
  /** 各階換取名額所需的貢獻 */
  prices: number[];
  /** 走完全程卻沒有殘陣可拿時改給的貢獻 */
  sparePiece: number;
  /** 單屆大比勝幾場可保送 */
  passBouts: number;
  /** 抵一項秘傳條件所需的印記，與沒有秘傳可求時改給的貢獻 */
  marksNeeded: number;
  spareMark: number;
  /** 幾張殘頁拼成一部功法；拼成之後，多的殘頁算作主修功法的年月 */
  fragmentsNeeded: number;
  fragmentArt: string;
  spareFragmentMonths: number;
  templates: Record<TrialKind, TrialTemplate>;
  perPoint: number;
  dropWeight: number;
  dispute: Record<TrialKind, { loot: string[]; text: string }> & {
    chance: number;
    rivalChance: number;
    /** 滅口時奪得對方的幾樣東西 */
    stolen: number;
    strength: number;
    yield: { merit: number; bond: number; renown: number };
    duel: { bond: number };
    slay: { caught: number; trusted: number; merit: number; renown: number; bond: number };
  } & Record<'yieldText' | 'winText' | 'loseText' | 'slayText' | 'chargedText' | 'hatedText', string>;
  sects: SectTrial[];
};
export const pillRules: { minorId: string; pills: Pill[] } = pillsJson;
export const { pills } = pillRules;
export const realms: Realm[] = realmsJson;
export const origins = originsJson as unknown as Origin[];
export const elements: RootElement[] = rootsJson.elements;
export const schools: School[] = rootsJson.schools;
export const minions: Minion[] = minionsJson;
export const rootGrades: RootGrade[] = rootsJson.grades;
/** 海市靈泉淬成的天靈根：五行與特殊靈根各一種，投胎不會抽到 */
export const heavenlyGrades: RootGrade[] = rootsJson.heavenly;
export const treasureRules = treasuresJson as unknown as {
  /** 走到秘境最深處時出現的機率，每落空一次加 step，跨世累積 */
  chance: { base: number; step: number };
  /** 法則刻在法印上時的說明 */
  imprints: Record<LawId, string>;
  treasures: Treasure[];
};
export const { treasures } = treasureRules;
export const consequences = consequencesJson as Consequence[];
export const endings = endingsJson as Ending[];
export const achievementGroups: { id: string; name: string }[] = achievementsJson.groups;
export const achievements = achievementsJson.achievements as Achievement[];
export const skills = skillsJson as unknown as Skill[];
export const skillConditions = conditionsJson.conditions as SkillCondition[];
export const arts = artsJson as Art[];
export const resonances = resonancesJson as Resonance[];
export const talents = talentsJson as Talent[];
export const bosses = bossesJson as unknown as Boss[];
export const tribulation = tribulationJson as unknown as {
  /** 劫雷化身的階段 */
  stage: number;
  /** 兩劫之間回復的氣血與靈力 */
  recover: number;
  guards: { minStage: number; ways: Guard[] };
  steps: TribulationStep[];
  texts: {
    start: string; startChronicle: string; passed: string[]; chronicle: string; defeat: string; defeatChronicle: string;
    withdraw: string; withdrawChronicle: string; bridge: string[]; locked: string;
  };
  choices: FinalOption[];
};
export const legendRules = legendsJson as unknown as {
  wagers: { years: number; stones: number };
  hunt: { bouts: number; rounds: number; ownPerMonth: number; foePerMonth: number };
  kinds: Record<Legend['kind'], { name: string; rule: string }>;
  legends: Legend[];
  refine: { cultivation: number; trace: number };
  free: { trace: number };
  texts: { part: string; lost: string; faint: string };
};
export const { legends } = legendRules;
export const heaven = heavenJson as unknown as {
  minStage: number;
  max: number;
  levels: HeavenLevel[];
  deepen: { advance: number; domain: number; flauntPerYear: number };
  veil: { fadePerYear: number; cultivation: number };
  /** 改換姿態之間要隔幾個月 */
  stanceWait: number;
  stances: { id: Stance; name: string; text: string; description: string }[];
  /** 同一處坐滿 from 個月後開始枯竭，再坐 span 個月到底；離開後每月恢復 recover 個月 */
  drain: { from: number; span: number; most: number; recover: number };
  vein: { stones: number; text: string };
  forget: { every: number; years: number };
  stranger: { price: number; merit: number };
  thunder: { gap: number; monthly: number; flaunt: number };
  breaches: { most: number; lawWard: number };
  ways: { id: BreachWay; name: string; text: string; description: string }[];
  people: Record<Acquaintance, { forget: string }>;
  recall: string;
  kept: string;
  stories: Adventure[];
};
/** 仙人能力；不在戰鬥中生效的，數值寫在各自的欄位 */
export interface Power {
  id: string;
  name: string;
  description: string;
  passive?: Passive;
  /** 化毒：丹毒滿時的攻擊 */
  attack?: number;
  /** 奪歲：奪走對手境界壽元的比例，與每個大境界的次數 */
  years?: number;
  times?: number;
  /** 分身：一次閉關最多幾趟，每趟帶回所學與引來奇遇的機率 */
  trips?: number;
  loot?: number;
  tale?: number;
}
/** 仙體的一道封印：壓在身上的代價，與解開它要打贏的天罰 */
export interface Seal {
  name: string;
  burden: { traits?: PhysiqueTraits; passive?: Passive; lifespanFactor?: number };
  /** 解開之後拿回什麼 */
  release: string;
  /** 解開時二選一的仙人能力 */
  powers: Power[];
  trial: { strength: number; laws?: LawId[]; text: string; won: string; enemy: Enemy };
}
export const immortal = immortalJson as unknown as {
  /** 出現在待選體質裡的機率，與每落空一世增加多少 */
  appearance: { base: number; step: number };
  /** 每解一道封印，修練倍率與屬性提高多少 */
  growth: { cultivation: { base: number; step: number }; stats: { base: number; step: number; ids: CombatId[] } };
  body: RawPhysique;
  seals: Seal[];
  texts: { gather: string; retreat: string; awaken: string; shed: string; tread: string; avatar: string; defeat: string; defeatChronicle: string };
};
export const enemies: Enemy[] = [...enemiesJson as Enemy[], ...bosses.map(({ enemy }) => enemy), ...legends.map(({ enemy }) => enemy), ...immortal.seals.map(({ trial }) => trial.enemy)];
export const domainRules = domainsJson as unknown as {
  /** 從這個階段起能展開領域 */
  unlockStage: number;
  /** 神識高出對方這個比例，便壓碎對方的領域 */
  crush: number;
  /** 主修功法對應不到任何領域時展開哪一座 */
  fallback: DomainId;
  domains: Domain[];
  laws: Law[];
};
export const { domains, laws } = domainRules;
export const perks = perksJson.upgrades as Perk[];
export const scenarios = perksJson.scenarios as Scenario[];
export const scenarioCategories: { id: string; name: string }[] = perksJson.scenarioCategories;
export const legacyPerks = legacyPerksJson.nodes as unknown as LegacyPerk[];
export const characters: Character[] = (charactersJson as unknown as Character[]).map((person) => ({
  ...person, beats: person.beats.map((beat) => ({ ...beat, category: 'story', during: 'story', weight: 1 })),
  ...(person.sequels && { sequels: person.sequels.map((sequel) => ({ ...sequel, category: 'story', during: 'sequel', weight: 1 })) }),
}));
/** 各宗祖師留在碑上的話，讀過也跨世保留 */
export const ancestorPages: (Page & { sect: string })[] = sectTrials.sects.flatMap(({ sect, name, words = [] }) => words.map((text, i) => ({
  id: `${sect}Words${i + 1}`, sect, title: `${byId(sects, sect).name}祖師遺刻，其${['一', '二'][i]}`, preface: `刻在${name}最深處的一塊碑上。`, text,
})));
/** 論道會的場外事。when 為發生的時機，group、competing 限定組別與是否還在籤表上 */
export interface AssemblyScene extends Adventure {
  when: ('night' | 'break' | 'watch' | 'banquet' | 'guest' | 'escort')[];
  nights?: number[];
  group?: number;
  competing?: boolean;
  /** 只在高階組出現；沒寫的只在低階組出現 */
  high?: boolean;
  /** 昔日對手也在籤表上，與上回的勝負 */
  past?: 'won' | 'lost';
  /** 手上要有還沒圓滿的技法可押 */
  stakes?: boolean;
  /** 夜裡選擇時看到的一句話 */
  teaser: string;
}
/** 魔修易容潛入論道會時遇到的事；prowl 是夜裡走動，spoils 是帶著東西出城之後 */
export interface DisguiseScene extends Adventure {
  when: ('prowl' | 'spoils')[];
  /** 每晚都能再做一次 */
  nightly?: boolean;
  group?: number;
  job?: string;
  teaser: string;
}

export const disguise = {
  ...disguiseJson,
  scenes: disguiseJson.scenes.map((scene) => ({ ...scene, category: 'assembly', during: 'assembly', sect: 'demonic', weight: 1 })),
} as unknown as Omit<typeof disguiseJson, 'scenes'> & { scenes: DisguiseScene[] };

export const assembly = {
  ...assemblyJson,
  scenes: assemblyJson.scenes.map((scene) => ({ ...scene, category: 'assembly', during: 'assembly', weight: 1 })),
} as unknown as {
  name: string;
  location: string;
  schedule: { periodMonths: number; openMonths: number; offsetMonths: number };
  months: number;
  /** 開鑼的消息只告訴修為在這以下的人 */
  heraldUntil: number;
  groups: { id: string; name: string; stages: [number, number]; /** 哪一天上臺 */ day: number; /** 各輪的名稱，席次是 2 的幾次方也由此而來 */ rounds: string[]; strengths: number[]; /** 夜裡關上城門才比的高階組 */ high?: boolean; /** 高階組的散修席 */ rogues?: number; /** 魁首讀到的線索碎片 */ clue: string; prizes: string[] }[];
  days: string[];
  /** 高階組看到的五天 */
  highDays: string[];
  /** 以貢獻換本宗名額的價錢 */
  seatPrice: number;
  /** 高階組到了這個階級直接有席位 */
  seatRank: number;
  highMeditation: number;
  qualifier: { sect: number; rogue: number };
  spread: number;
  /** 兩場之間自然回復，與特地療傷再回復的比例 */
  recover: number;
  treat: number;
  nightActs: number;
  meditation: number;
  /** 摸清對手之後，開打時他剩餘氣血的比例 */
  opening: { scouted: number; steps: number };
  /** 皇族之女在第幾輪遇上，與她各種態度的強弱偏差 */
  heir: { round: number; stranger: number; friend: number; foe: number };
  rogues: string[];
  rules: { id: string; name: string; text: string; energy?: number; /** 只有高階組會抽到，與至少要有的修為 */ high?: boolean; minStage?: number; bout?: number; handicap?: number }[];
  /** 依勝場數 */
  rewards: { merit: number[]; stones: number[]; renown: number };
  wagers: { flag: string; win: Effect[]; text: string }[];
  wagerWins: number;
  /** 押給當主的技法，奪魁與沒奪魁時熟練度各乘多少 */
  skillStake: { win: number; lose: number };
  /** 散會時清掉的旗標 */
  passing: string[];
  texts: Record<'herald' | 'opening' | 'drawer' | 'ruleText' | 'champion' | 'beaten' | 'yielded' | 'seatWon' | 'seatLost' | 'seatBought' | 'seatFree' | 'watch' | 'scout' | 'treat' | 'meditate' | 'dawn' | 'leave' | 'award' | 'awardSeat' | 'stele' | 'steleAgain' | 'steleQuiet' | 'closing' | 'closingChampion' | 'closingRest'
    | 'openingHigh' | 'seatFreeHigh' | 'seatWonHigh' | 'dawnFirst' | 'dusk' | 'dawnHigh' | 'meditateHigh' | 'awardHigh' | 'championHigh' | 'bell' | 'bellAgain' | 'bellQuiet' | 'closingHigh' | 'taught' | 'stakeWon' | 'stakeLost' | 'cupDrunk' | 'cupLeft', string>;
  pages: Page[];
  scenes: AssemblyScene[];
};
/** 送走渡劫殘魂時留下的遺言，同樣跨世保留 */
export const remnantPages: Page[] = legends.flatMap(({ page }) => page ?? []);
export const pages: Page[] = [...characters.flatMap((person) => person.pages), ...ancestorPages, ...assembly.pages, ...remnantPages];
/** 勝過老祖與殘魂之後的抉擇，由強敵的資料組成 */
const legendStories: Adventure[] = legends.flatMap(({ id, story, page }) => {
  if (!story) return [];
  const { name, category = 'legacy', speaker, text, prize, learn, free, refine } = story;
  const choices: Choice[] = [
    ...(prize ? [{ label: prize.label, outcomes: [{ text: prize.text, effects: prize.effects }] }] : []),
    ...(learn ? [{ label: learn.label, hint: '一世只能學一家', without: ['craft'], outcomes: [{ text: learn.text, effects: [{ type: 'craft' as const, id }] }] }] : []),
    ...(free ? [{ label: free.label, hint: '得其遺言，天痕變淡', outcomes: [{ text: free.text, effects: [...(page ? [{ type: 'page' as const, id: page.id }] : []), { type: 'trace' as const, value: legendRules.free.trace }] }] }] : []),
    ...(refine ? [{ label: refine.label, hint: '修為大進，天痕加深', outcomes: [{ text: refine.text, effects: [{ type: 'cultivation' as const, months: legendRules.refine.cultivation }, { type: 'trace' as const, value: legendRules.refine.trace }] }] }] : []),
  ];
  return [{ id: `legend_${id}`, name, category, weight: 1, during: 'legend' as const, speaker, text, choices }];
});
/** 人物劇情也是奇遇，共用選項、存檔與圖鑑的規則 */
export const adventures = [...adventuresJson.adventures as Adventure[], ...characters.flatMap(({ beats, sequels = [] }) => [...beats, ...sequels]), ...assembly.scenes, ...disguise.scenes, ...legendStories, ...heaven.stories.map((story): Adventure => ({ ...story, weight: 1, during: 'thunder' }))];
export const adventureCategories: { id: string; name: string }[] = adventuresJson.categories;
export const spoils = adventuresJson.spoils as { id: string; effects: Effect[] }[];
/** 見聞書架：線索、人物與祖師遺刻三冊的說明，以及奇遇文案裡人名的通用稱呼 */
export const hearsay = hearsayJson as {
  books: { id: 'clues' | 'characters' | 'ancestors' | 'remnants'; name: string; note: string }[];
  names: Record<string, string>;
  /** 通用稱呼放進去不通順的奇遇，另外指定 */
  fits: Record<string, Record<string, string>>;
};
export const map = mapJson as unknown as {
  start: string;
  /** realm 是這一州對應的大境界（realms 的次序），州內敵人都落在其中 */
  regions: { id: string; name: string; realm: number }[];
  locations: Location[];
  /** 第三項為路程月數，省略為一個月 */
  roads: [string, string, number?][];
  /** 宗門飛舟：接送修為還到不了山門的弟子 */
  ferry: { from: string; months: number };
  secretRealm: { floors: RealmFloor[] };
};
export const { locations } = map;
/** 仙體解開幾道封印時的樣子，以解開的數目為索引 */
export const immortalForms: Physique[] = Array.from({ length: immortal.seals.length + 1 }, (_, unsealed) => {
  const { growth: { cultivation, stats }, body, seals } = immortal;
  const burdens = seals.slice(unsealed).map(({ burden }) => burden);
  const value = Math.round((stats.base + stats.step * unsealed) * 100) / 100;
  const change: Passive = { stats: Object.fromEntries(stats.ids.map((id) => [id, value])) };
  const form = readPhysique({
    ...body,
    passive: value > 0 ? change : {},
    lifespanFactor: burdens.reduce((product, { lifespanFactor = 1 }) => product * lifespanFactor, 1),
    traits: Object.assign({}, body.traits, ...burdens.map(({ traits }) => traits), { lockRootMultiplier: Math.round((cultivation.base + cultivation.step * unsealed) * 100) / 100 }),
  }, physiquesJson.rules.desperateRatio);
  return { ...form, fixed: [...form.fixed, ...(value < 0 ? [change] : []), ...burdens.flatMap(({ passive }) => passive ?? [])] };
});
/** 分品階、能抽得到的體質 */
export const gradedPhysiques: Physique[] = (physiquesJson.physiques as unknown as RawPhysique[]).map((raw) => readPhysique(raw, physiquesJson.rules.desperateRatio));
export const physiques: Physique[] = [...gradedPhysiques, immortalForms[0]!];
/** 第 12 版以前的體質對應到第 19 版的哪一種，再由 renamedPhysiques 換成現在的 */
export const legacyPhysiques: Record<string, string> = physiquesJson.legacy;
/** 第 19 版的 12 種體質對應到現在的哪一種 */
export const renamedPhysiques: Record<string, string> = physiquesJson.renamed;
/** 會傷及肉身的突破後果 */
export const { bodyConsequences } = physiquesJson;
export const physiqueGrades: { id: string; name: string; weight: number }[] = physiquesJson.grades;
export const routes = physiquesJson.routes as Route[];
export const physiqueRules = physiquesJson.rules;
/** 補成技法的形式：不佔冷卻，也不耗靈力 */
export const asInnate = ({ id, name, element, effects }: Asking['answer']): Skill => ({ id, name, element, effects, rank: 'wander', cooldown: 0, qiCost: 0 });
/** 體質的神通與出身的異變，以技法的形式進入戰鬥 */
export const innateSkills: Skill[] = [...physiques.flatMap(({ innate, vow }) => innate ?? vow?.innate ?? []), ...origins.flatMap(({ innate }) => innate ?? [])].map((innate) =>
  asInnate({ ...innate, element: innate.element ?? 'none' }));
/** 特定敵人獨有的招式，玩家學不到 */
const signatureSkills: Skill[] = enemies.flatMap(({ asking, warden }) => [asking?.answer, warden?.slumber?.blow].flatMap((skill) => (skill ? [asInnate(skill)] : [])));
const lastSkills: Skill[] = legends.flatMap(({ rule }) => (rule.lastStand ? [asInnate(rule.lastStand)] : []));
export const elixirRules = elixirsJson as unknown as {
  toxicity: {
    max: number;
    /** 濁氣積鬱與丹毒攻心，從多少丹毒開始 */
    turbid: { from: number; efficacy: number; deviationFactor: number };
    critical: { from: number; majorPenalty: number };
    /** 打坐或靜養一個月化去多少 */
    decayPerMonth: number;
    /** 一份清毒散化去多少，與再服一份要隔幾個月 */
    antidote: number;
    antidoteWait: number;
  };
  /** 自己煉的丹藥，丹毒是市售的幾成 */
  homemade: number;
  /** 極品丹藥的藥效倍率 */
  superb: number;
  /** 丹毒全滿時，藥煞每回合流失的氣血比例與傷害加成 */
  sha: { bleed: number; damage: number };
  /** 善毒的體質每多少丹毒化為一層毒 */
  venom: { perStack: number; physiques: string[] };
  /** 丹毒累積較慢，丹毒攻心時仍能服修為丹藥的體質 */
  tolerant: { physiques: string[]; factor: number };
  elixirs: Elixir[];
};
export const { elixirs } = elixirRules;
export const abodeRules = abodeJson as {
  site: string;
  name: string;
  openStage: number;
  openCost: number;
  facilities: AbodeFacility[];
  recipes: Recipe[];
  /** 宗門丹房依階級相當於洞府丹房的幾級，但沒有成功率加成 */
  sectFurnace: number[];
  brewing: {
    insightPerPoint: number;
    /** 適合煉丹的體質，與多出的成功率 */
    gifted: string[];
    physique: number;
    minRate: number;
    maxRate: number;
    /** 煉成時有多少比例是極品 */
    superbShare: number;
    ingredient: { rate: number; superbFactor: number };
    /** 高階丹方煉出極品時，另外得到這枚丹藥的機率 */
    rare: { id: string; fromLevel: number; chance: number };
    /** 炸爐：失手最重的那一段受傷，其餘染上丹毒 */
    mishap: { toxicity: number; injury: string; injuryShare: number };
  };
};
/** 坊市的丹藥沿用丹藥資料，只另訂價錢 */
export const goods: Good[] = (shopJson as unknown as (Omit<Good, 'elixir'> & { elixir?: boolean })[]).map(({ elixir, ...good }) => {
  if (!elixir) return good;
  const pill = byId(elixirs, good.id);
  return { ...good, name: pill.name, description: `${pill.description}，丹毒 +${pill.toxicity}`, effects: pill.effects, elixir: pill };
});
export interface TownWare { id: string; name: string; weight: number; effects: Effect[] }
export interface BountyRule {
  id: BountyKind;
  name: string;
  /** 到了地方，行動按鈕上的字 */
  act: string;
  weight: number;
  stones: number;
  /** 對手的強弱，與比自己高幾階 */
  strength: number;
  offset: number;
  text: string;
  /** 護送時遇劫的機率 */
  ambush?: number;
  /** 尋人：一趟找到的機率、每點運氣的加成、人還活著的機率、只找到遺物時的酬勞比例 */
  found?: number;
  perLuck?: number;
  alive?: number;
  token?: number;
}
export interface TownRule {
  id: string;
  feature?: 'stall' | 'intel' | 'barter';
  notice?: string;
  /** 偏好的懸賞，與酬勞倍率 */
  favors?: { kind: BountyKind; weight: number; pay: number };
  /** 收購裝備的價格倍率，與收不收宗門的東西 */
  saleRate?: number;
  fence?: boolean;
}
export const townRules = townsJson as unknown as {
  edition: { years: number };
  gossip: {
    price: number; most: number; skip: string[]; open: string; none: string; full: string; stale: string;
    weights: { story: number; placed: number; open: number; nearRealm: number };
    lines: Record<string, string>; stories: Record<string, string>;
  };
  board: {
    posts: number; held: number; deadlineYears: number[]; reach: number; vary: number; kinds: BountyRule[]; fugitives: string[]; robber: string;
    extraChance: number; extras: TownWare[];
    texts: Record<'take' | 'won' | 'ambush' | 'robbed' | 'delivered' | 'alive' | 'token' | 'missing' | 'paid' | 'expired', string>;
  };
  sale: { byTier: number[]; rate: number; text: string };
  towns: TownRule[];
  stall: { name: string; items: number; price: number; depth: [number, number]; spiritCap: number; spiritStep: number; text: string; looks: { id: string; name: string; text: string }[]; wares: TownWare[]; junkText: string };
  intel: { name: string; price: number; text: string; realms: Partial<Record<RealmKind, { text: string; trial?: number; leagues?: number }>> };
  barter: { name: string; offers: number; text: string; asks: { id: 'gear' | 'medicine'; name: string; weight: number; tiersBelow?: number }[]; gives: (TownWare & { for: string[] })[]; done: string };
};
/** 輪迴樹分成兩頁，沒寫的分支在第一頁 */
export const perkPages: { id: string; name: string; note?: string }[] = perksJson.pages;
export const perkBranches: { id: string; name: string; page?: string; /** 本命道途的分支，只有投胎時選了這條路才有作用 */ route?: string }[] = perksJson.branches;

export function byId<T extends { id: string }>(items: readonly T[], id: string): T {
  const item = items.find((candidate) => candidate.id === id);
  if (!item) throw new Error(`找不到資料：${id}`);
  return item;
}

/** 靈根或流派的名稱 */
export const elementName = (id: string): string => byId([...elements, ...schools], id).name;

/** 包含體質神通在內的技法 */
export const anySkill = (id: string): Skill => byId([...skills, ...innateSkills, ...signatureSkills, ...lastSkills], id);
