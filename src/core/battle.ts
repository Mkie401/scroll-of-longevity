import { STATUS_NAMES, ascendBonus, defianceOf, statusesOf, type BattleStatus } from './battle-status';
import { asInnate, balance, byId, domainRules, domains, elementName, elements, laws as allLaws, minions, skillConditions, type Asking, type ControlStatus, type Domain, type DomainId, type DomainRules, type Formation, type Innate, type LawId, type LawRules, type Minion, type Passive, type Plight, type RootGrade, type Skill, type SkillConditionId, type SkillEffect, type WanderEffect } from './data';
import { STEADY_TIER, TEARING_TIER } from './body-rules';
import { STAT_NAMES } from './gear';
import { LEGEND_KEYS, type LegendPassive } from './legend-rules';
import { dimness, type Warden } from './warden-rules';
import type { Rng } from './rng';
import { freshArray, type ArrayRule, type ArrayState } from './formation-rules';
import { freshSignature, type SignatureRule, type SignatureState, type Soul } from './signature-rules';
import type { CombatId } from './types';

export type Side = 'player' | 'enemy';

export interface Fighter {
  name: string;
  stats: Record<CombatId, number>;
  /** 開戰時剩餘的氣血比例，省略為全滿 */
  health?: number;
  /** 開戰時剩餘的靈力比例，省略為全滿 */
  energy?: number;
  /** 被攻擊時用來判定五行相剋的屬性 */
  elements: string[];
  /** 單靈根施展本命屬性時的相剋數值 */
  purity?: RootGrade['purity'];
  /** 依施放優先順序排列 */
  skills: Skill[];
  passives: Passive[];
  /** 大境界序，用於境界壓制 */
  realm: number;
  /** 小階段序，用於越階與引劫；省略時視為該大境界的初期 */
  stage?: number;
  luck: number;
  /** 身上的靈石，供灑靈石的技法使用；省略為沒有 */
  stones?: number;
  /** 空著的技法欄位；省略為沒有 */
  emptySlots?: number;
  attackName: string;
  /** 體質的神通與出身的異變 */
  innates?: ({ skill: Skill } & Pick<Innate, 'when' | 'below' | 'interval' | 'stacks'>)[];
  /** 開場展開的領域；還不到煉虛的人沒有 */
  domain?: DomainId;
  /** 雙域：與第一座同時展開 */
  secondDomain?: DomainId;
  /** 這個人守著的殘界法則，對雙方都生效 */
  laws?: LawId[];
  /** 法則不同時生效，每滿幾回合輪到下一條 */
  lawCycle?: number;
  /** 刻在身上的殘界法則，只落在對手身上 */
  imprint?: LawId;
  /** 開場的第一條戰報 */
  prologue?: string;
  /** 主修的功法，無面面具借的就是它 */
  mainArt?: { name: string; passive: Passive };
  /** 收魂甕裡的魂 */
  soul?: Soul;
  /** 問天人的打法 */
  asking?: Asking;
  /** 秘境守關者的打法 */
  warden?: Warden;
  /** 手上燈火剩下的比例，對上滅燈人才有用 */
  light?: number;
  /** 替自己擋去幾成蝕靈煞氣 */
  shelter?: number;
  /** 蝕靈煞氣晚幾回合才漫到身邊 */
  lull?: number;
  /** 早已得了消息，第一回合搶先出手 */
  forestalls?: boolean;
  /** 打滿幾回合就各自退開；省略為尋常的回合上限 */
  bout?: number;
  /** 論道會先讓三招：修為較高時，前幾回合不能施展技法 */
  handicap?: number;
  /** 這一世勝過幾個宗門的人 */
  houses?: number;
  /** 立下的是第幾種誓 */
  vow?: number;
}

/** 這一行發生的事，供畫面決定動作與特效 */
export type BattleAction =
  | { type: 'attack'; critical: boolean }
  | { type: 'skill'; skillId: string; hits: number; critical: boolean }
  /** 召喚物出手 */
  | { type: 'minion'; minion: string }
  /** 劍陣出手 */
  | { type: 'formation'; blades: number }
  /** 宗門專屬陣法發動，依屬性演出 */
  | { type: 'array'; element: string }
  | { type: 'disabled' }
  /** 停手仰頭問天 */
  | { type: 'ask' }
  /** 伏著、睡著或低頭磨劍，總之這回合沒有出手 */
  | { type: 'still' }
  /** 守關者變了樣子：化作幻影、現出真身、醒來、吹滅對手的燈 */
  | { type: 'guise'; side: Side; change: 'phantom' | 'bared' | 'woke' | 'snuffed' }
  /** 身形又長高一重；torn 為因此撐破的領域 */
  | { type: 'grow'; side: Side; tier: number; torn: DomainId[] }
  /** 燃盡之後，三息已過 */
  | { type: 'spent'; side: Side }
  | { type: 'ailment'; status: 'burn' | 'chill' | 'poison' | 'sha' | 'blood' | 'tribulation' | 'drought' | 'decay' }
  /** 開場展開領域；兩座並立時是兩座，神識壓碎對方時只剩一座 */
  | { type: 'domain'; ids: DomainId[]; crushed: boolean }
  /** 戰場規則在開場或回合之初改變了 */
  | { type: 'shift' }
  /** 雷罰倒數落下的劫雷 */
  | { type: 'thunder' }
  | { type: 'recover'; side: Side }
  /** 開場擲出的卦象 */
  | { type: 'omen'; side: Side; lucky: boolean };

export interface BattleLine {
  /** 行動者；null 為回合結算 */
  side: Side | null;
  action: BattleAction;
  text: string;
  /** 本行造成的傷害，供畫面顯示 */
  hit?: { target: Side; amount: number };
  hp: Record<Side, number>;
  qi: Record<Side, number>;
  minions: Roster;
  /** 雙方劍陣的劍數，沒有劍陣為 0 */
  blades: Record<Side, number>;
  /** 這一行結束時雙方身上的增益與減益 */
  statuses: Record<Side, BattleStatus[]>;
}

/** 雙方場上的召喚物與剩餘氣血比例 */
export type Roster = Record<Side, { id: string; ratio: number }[]>;

export interface BattleRound {
  number: number;
  lines: BattleLine[];
}

export interface BattleReport {
  /** 開戰前就在場上的召喚物與狀態 */
  opening: Pick<BattleLine, 'minions' | 'blades' | 'statuses'>;
  /** 整場生效的領域與殘界法則 */
  field: { domains: DomainId[]; laws: LawId[]; /** 法則每幾回合輪替一次；省略為同時生效 */ lawCycle?: number; /** 我方法印，只對敵人生效 */ imprint?: LawId };
  rounds: BattleRound[];
  maxHp: Record<Side, number>;
  maxQi: Record<Side, number>;
  winner: Side;
  /** 玩家以付出代價的方式重生過一次 */
  fated: boolean;
  /** 體內那半縷魔替玩家出過手 */
  possessed?: true;
  /** 玩家在這一戰灑出去的靈石，由呼叫的一方結算 */
  stonesSpent: number;
  /** 到達回合上限，以剩餘氣血比例判定 */
  timeout: boolean;
}

interface Strike { amount: number; critical: boolean; /** 由召喚物承受的傷害 */ absorbed: number; dodged?: boolean }
interface Summoned {
  kind: Minion; hp: number; maxHp: number; power: number; roundsLeft: number;
  /** 倒下時自爆的比例，與額外替主人擋招的機率 */
  deathBlast: number; cover: number;
  /** 陣法喚來的，不佔上限 */
  beyond?: boolean;
}
interface Timed { value: number; roundsLeft: number }
interface Modifier { source: string; stat: CombatId; value: number; roundsLeft: number }
interface Dot { source: string; status: 'burn' | 'chill'; amount: number; roundsLeft: number }

export interface Unit extends Fighter {
  side: Side;
  hp: number;
  qi: number;
  cooldowns: Map<string, number>;
  seals: Map<string, number>;
  modifiers: Modifier[];
  dots: Dot[];
  poison: { stacks: number; amount: number };
  control: { name: string; turns: number } | null;
  goesFirst: boolean;
  /** 尚能擋下幾次攻擊 */
  wards: number;
  freeCasts: number;
  /** 還有幾次劍屬性技法不耗靈力 */
  freeSwords: number;
  /** 靈力見底時還能回復的比例，用過為 0 */
  wellspring: number;
  /** 已經發動過的神通 */
  awakened: Set<string>;
  minions: Summoned[];
  empowered: { value: number; roundsLeft: number };
  guarding: { value: number; roundsLeft: number };
  /** 免疫控制的剩餘回合 */
  steady: number;
  /** 下一次攻擊打向自己的機率 */
  confused: number;
  /** 佈下的劍陣與目前的劍數 */
  formation: { rule: Formation; blades: number } | null;
  /** 還能重生幾次與各自回復的比例；要付出代價的排在最後 */
  rebirths: { ratio: number; fated: boolean }[];
  fated: boolean;
  /** 護盾剩餘的量，與被擊破時反擊的威力 */
  shield: { amount: number; reflect: number };
  /** 這一行被護盾擋下的傷害，等著寫進戰報 */
  shielded: number;
  /** 護盾剛被擊破，等著反擊 */
  shattered: boolean;
  /** 免疫一切負面狀態的剩餘回合 */
  sanctity: number;
  /** 萬法不侵：還要幾回合才能再化去一次 */
  nullify: { every: number; wait: number } | null;
  /** 飾品：存下的劍意、護心鱗還能擋幾次、鎮魂小印用過沒有 */
  edge: number;
  scales: number;
  rebuked: boolean;
  /** 不朽道軀的層數 */
  ascension: number;
  /** 每回合開始時的氣血與靈力 */
  history: { hp: number; qi: number; taken: number }[];
  /** 開戰至今承受的傷害 */
  taken: number;
  /** 這一行剛剛重生，等著寫進戰報 */
  reborn: boolean;
  /** 常伴的召喚物倒下後，還要幾回合重新凝聚 */
  reforming: Map<string, number>;
  /** 這回合先出手 */
  leading: boolean;
  /** 上一門造成傷害的技法屬性 */
  lastElement: string | null;
  /** 技法省下的靈力比例，與減少的冷卻 */
  thrifty: { value: number; roundsLeft: number };
  hasty: { value: number; roundsLeft: number };
  /** 能免去下一次控制 */
  composed: boolean;
  /** 對手比自己高幾個小階段，只有逆壓之體才算 */
  uphill: number;
  /** 倒下的召喚物、中過的負面狀態各有幾次，供噬陰一類的神通判斷 */
  losses: number;
  afflictions: number;
  /** 上次施展噬陰時的次數，與已經施展幾次 */
  fed: { seen: number; times: number };
  /** 臨場發揮，整場固定的傷害倍率 */
  form: number;
  /** 受擊時反彈自身防禦的比例 */
  thorns: Timed;
  /** 露出破綻，承受的攻擊傷害提高 */
  exposed: Timed;
  /** 每回合結束回復的氣血比例 */
  renewing: Timed;
  /** 護身擋下攻擊時反擊的威力 */
  reprisal: number;
  /** 仙瞳已經看破過一招 */
  eluded: boolean;
  /** 打中過自己的技法 */
  familiar: Set<string>;
  /** 上次吐還時累計承受的傷害 */
  repaid: number;
  /** 蓄好的勢，下一門造成傷害的技法用掉 */
  momentum: Extract<WanderEffect, { type: 'gatherMomentum' }> | null;
  /** 這幾個回合不能施展技法 */
  forbidden: { from: number; until: number } | null;
  /** 最近一次施展的技法，供對手照搬 */
  lastCast: Skill | null;
  /** 最近一次因受控而無法行動的回合 */
  dazedAt: number;
  /** 灑出的靈石，與取勝後能撿回的數量 */
  scattered: { spent: number; refund: number };
  /** 還沒結算的光陰債，與這一行剛記下的量 */
  debts: { amount: number; due: number }[];
  deferred: number;
  /** 這回合的卦象，以及上回合的大凶換來的必定暴擊 */
  hexagram: 'lucky' | 'ill' | null;
  foreseen: boolean;
  /** 從對方身上照見的屬性 */
  mirrored: CombatId | null;
  /** 問過天、還沒等到回答：下一次出手是重擊 */
  asked: boolean;
  /** 無影城主此刻是幻影還是真身 */
  guise: 'phantom' | 'bared' | null;
  /** 夢主睡著，或剛醒、第一招還沒出 */
  dream: 'asleep' | 'waking' | null;
  /** 燈被吹滅的這回合，攻擊落空的機率 */
  dimmed: number;
  /** 不再問天之後疊了幾層急促 */
  haste: number;
  /** 後期強敵的規則：悔過幾次、記下的帳、斷了幾首、倒下後還剩一擊沒出、錯開過劫雷 */
  undone: number;
  ledger: number[];
  severed: number;
  standing: 'ready' | 'risen' | 'spent';
  sidestepped: boolean;
  /** 沸血的層數；燃盡此身撐到第幾回合、攻擊提高多少 */
  boil: number;
  burnout: { until: number; attack: number } | null;
  /** 巨靈真身此刻長到第幾重，與往下一重積了幾分 */
  tier: number;
  growth: number;
  /** 半縷接手到第幾回合；沒接手過為 null */
  possessed: number | null;
  /** 這一場被餵掉的技法名稱 */
  eaten: string[];
  /** 宗門獨特寶物的進展 */
  trove: SignatureState;
  /** 宗門專屬陣法的進展 */
  array: ArrayState;
  /** 戰場規則此刻落在身上的樣子，只供顯示：還有幾回合輪到自己挨劫雷、靈氣已斷、五行正反轉 */
  field: { thunderIn: number | null; parched: boolean; inverted: boolean };
}

/** 五行相剋倍率。守方有多種靈根時取平均，特殊靈根不參與相剋。 */
export function elementMultiplier(attack: string | null, defender: string[], { advantage, disadvantage }: NonNullable<RootGrade['purity']> = balance.battle): number {
  const attacker = elements.find(({ id }) => id === attack);
  // 不屬五行的技法不受相剋影響
  if (!attacker || defender.length === 0) return 1;
  const bonuses = defender.map((id) => {
    if (attacker.overcomes === id) return advantage;
    if (byId(elements, id).overcomes === attack) return disadvantage;
    return 0;
  });
  return 1 + bonuses.reduce((sum, bonus) => sum + bonus, 0) / bonuses.length;
}

/** 領域對撞時算數的神識 */
export const clashSpirit = (spirit: number, passives: Passive[]): number => spirit * (1 + passives.reduce((sum, { clashSense = 0 }) => sum + clashSense, 0));

/** 第幾回合有哪幾條法則生效 */
export const lawsAt = (laws: LawId[], cycle: number | undefined, round: number): LawId[] =>
  cycle ? [laws[Math.floor((Math.max(1, round) - 1) / cycle) % laws.length]!] : laws;

/** 雙方神識相較，開場時哪些領域留得下來。單方持有就只有那一座，相同的領域只算一座 */
export function clashDomains(player: { domain?: DomainId; spirit: number }, enemy: { domain?: DomainId; spirit: number }): { active: DomainId[]; crushedBy: Side | null } {
  const active = [...new Set([player.domain, enemy.domain].filter((id) => id !== undefined))];
  if (!player.domain || !enemy.domain || active.length < 2) return { active, crushedBy: null };
  const margin = 1 + domainRules.crush;
  if (player.spirit >= enemy.spirit * margin) return { active: [player.domain], crushedBy: 'player' };
  if (enemy.spirit >= player.spirit * margin) return { active: [enemy.domain], crushedBy: 'enemy' };
  return { active, crushedBy: null };
}

/** 這名角色以某種屬性攻擊時的相剋倍率；inverted 為無相倒域正把五行顛倒 */
function relationOf({ elements: roots, purity, passives }: Fighter, attack: string | null, defender: Fighter, inverted: boolean): number {
  let relation = elementMultiplier(attack, defender.elements, attack && roots.includes(attack) ? purity : undefined);
  if (inverted) relation = 2 - relation;
  if (defender.passives.some((p) => p.ignoreElementDisadvantage)) relation = Math.min(1, relation);
  // 沒有靈根的人不在五行之中，無從受制
  return roots.length === 0 || passives.some((p) => p.reversed || p.ignoreElementDisadvantage) ? Math.max(1, relation) : relation;
}

function luckBias(fighter: Fighter): number {
  return (fighter.luck - 5) * balance.cultivation.luckPerPoint;
}

/** 計入功法、天賦與裝備加成後的屬性；suppression 為境界壓制 */
export function boostedStats({ stats, passives }: Pick<Fighter, 'stats' | 'passives'>, suppression = 1): Record<CombatId, number> {
  const boosted = { ...stats };
  for (const id of Object.keys(boosted) as CombatId[]) {
    const bonus = passives.reduce((sum, passive) => sum + (passive.stats?.[id] ?? 0), 0);
    boosted[id] = Math.max(1, Math.round(boosted[id] * (1 + bonus) * suppression));
  }
  return boosted;
}

const stageOf = ({ stage, realm }: Fighter): number => stage ?? realm * 3;

/** 對方穿著天外無拘袍，自己又沒有領域可拿出來：陣法轉不動 */
const isBarred = (fighter: Fighter, foe: Fighter): boolean => signatureRule(foe, 'free') !== undefined && !fighter.domain;

function createUnit(side: Side, own: Fighter, foe: Fighter, rng: Rng): Unit {
  const fighter = isBarred(own, foe) ? { ...own, passives: own.passives.map(({ formation: _, array: __, ...passive }): Passive => passive) } : own;
  const defiant = fighter.passives.flatMap(({ reverseSuppression }) => reverseSuppression ?? [])[0];
  const gap = defiant ? 0 : Math.max(0, foe.realm - fighter.realm);
  const eased = fighter.passives.reduce((sum, { realmGuard = 0 }) => sum + realmGuard, 0);
  const suppression = (1 - balance.battle.realmSuppression * Math.max(0, 1 - eased)) ** gap;
  const stats = boostedStats(fighter, suppression);
  const bodyAttack = fighter.passives.reduce((sum, passive) => sum + (passive.bodyAttack ?? 0), 0);
  const { attack, defense, spirit } = stats;
  const share = (key: 'defenseAttack' | 'spiritDefense') => fighter.passives.reduce((sum, passive) => sum + (passive[key] ?? 0), 0);
  stats.attack = Math.round(attack + stats.hp * bodyAttack + defense * share('defenseAttack'));
  stats.defense = Math.round(defense + spirit * share('spiritDefense'));
  const rule = fighter.passives.flatMap((passive) => passive.formation ?? [])[0];
  const total = (key: 'freeSwords' | 'wellspring') => fighter.passives.reduce((sum, passive) => sum + (passive[key] ?? 0), 0);
  return {
    ...fighter, side, stats, freeSwords: total('freeSwords'), wellspring: total('wellspring'), hp: Math.max(1, Math.round(stats.hp * (fighter.health ?? 1))), qi: Math.round(stats.qi * (fighter.energy ?? 1)),
    cooldowns: new Map(), seals: new Map(), modifiers: [], dots: [],
    poison: { stacks: 0, amount: 0 }, control: null, goesFirst: fighter.forestalls ?? false,
    wards: fighter.passives.some((passive) => passive.ward) && !fighter.passives.some((passive) => passive.noShield) ? 1 : 0, freeCasts: 0, awakened: new Set(), lastElement: null,
    minions: [], empowered: { value: 0, roundsLeft: 0 }, guarding: { value: 0, roundsLeft: 0 }, steady: 0, confused: 0, leading: false,
    formation: rule ? { rule, blades: rule.start } : null,
    rebirths: fighter.passives.flatMap(({ undying: ratio, fated = false }) => (ratio ? [{ ratio, fated }] : [])).sort((a, b) => Number(a.fated) - Number(b.fated)),
    fated: false, reborn: false, reforming: new Map(),
    shield: { amount: 0, reflect: 0 }, shielded: 0, shattered: false, sanctity: 0, ascension: 0, history: [],
    nullify: fighter.passives.flatMap(({ nullify: every }) => (every ? [{ every, wait: 0 }] : [])).sort((a, b) => a.every - b.every)[0] ?? null,
    taken: 0, thrifty: { value: 0, roundsLeft: 0 }, hasty: { value: 0, roundsLeft: 0 }, composed: false,
    uphill: defiant ? Math.min(defiant.maxStages, Math.max(0, stageOf(foe) - stageOf(fighter))) : 0,
    losses: 0, afflictions: 0, fed: { seen: 0, times: 0 },
    form: rng.vary(balance.battle.formVariance, luckBias(fighter)),
    thorns: { value: 0, roundsLeft: 0 }, exposed: { value: 0, roundsLeft: 0 }, renewing: { value: 0, roundsLeft: 0 }, reprisal: 0,
    momentum: null, forbidden: null, lastCast: null, dazedAt: -Infinity, scattered: { spent: 0, refund: 0 },
    eluded: false, familiar: new Set(), repaid: 0,
    edge: 0, scales: fighter.passives.find(({ scale }) => scale)?.scale?.times ?? 0, rebuked: false,
    debts: [], deferred: 0, hexagram: null, foreseen: false, mirrored: null, asked: false, haste: 0, guise: null, dream: fighter.warden?.slumber ? 'asleep' : null, dimmed: 0,
    undone: 0, ledger: [], severed: 0, standing: 'ready', sidestepped: false, boil: 0, burnout: null, possessed: null, eaten: [], tier: fighter.passives.find(({ colossus }) => colossus)?.colossus?.start ?? 0, growth: 0, trove: freshSignature(), array: freshArray(), field: { thunderIn: null, parched: false, inverted: false },
  };
}

type PassiveSum = 'damage' | 'heavySkill' | 'skillDamage' | 'alternate' | 'healing' | 'burn' | 'control' | 'extraHit' | 'haste' | 'pursuit' | 'critical' | 'guard' | 'thrift'
  | 'senseGuard' | 'steadfast' | 'firstStrike' | 'onset' | 'poisonDamage' | 'hitPoison' | 'corrode' | 'fury' | 'leech' | 'pursuitLeech' | 'soulDrain' | 'sha' | 'openingPoison'
  | 'heavyPierce' | 'overflow' | 'healStrike' | 'healPoison' | 'swell' | 'qiOnHit' | 'selfBurn' | 'burnGuard' | 'harvest' | 'counter' | 'singleSword' | 'pursuitChain' | 'focus' | 'paralyze' | 'comboParalyze'
  | 'minionLeech' | 'soulLeech' | 'leechFury' | 'poisonLeech' | 'bulwark' | 'linger' | 'frostfire' | 'bloodForge' | 'openingBleed'
  | 'qiRegen' | 'dodge' | 'swift' | 'rage' | 'minionPower' | 'alternateQiRestore' | 'selfBleedPerRound' | 'lawWard'
  | 'freeSwords' | 'openingPierce' | 'grit' | 'openingShield' | 'wellspring' | 'ailmentDamage' | 'exploit' | 'temperedBone' | 'hush' | 'counterflow';

const passiveSum = (unit: Unit, key: PassiveSum): number =>
  unit.passives.reduce((sum, passive) => sum + (passive[key] ?? 0), 0);

type PassiveFactor = 'healingReceivedFactor' | 'leechFactor' | 'qiCostFactor';
const passiveFactor = (unit: Unit, key: PassiveFactor): number => unit.passives.reduce((product, passive) => product * (passive[key] ?? 1), 1);

type PassiveFlag = 'freezeImmune' | 'slowImmune' | 'burnImmune' | 'noShield' | 'noWoodHeal' | 'noNaturalQiRegen' | 'castWithHpWhenOom' | 'burnStack' | 'pursuitCritical' | 'pursuitEach' | 'stubbornPoison' | 'swordReturn' | 'calmSea' | 'eludeFirst' | 'lawless';
const has = (unit: Unit, key: PassiveFlag): boolean => unit.passives.some((passive) => passive[key]);

/** 借光、竭澤、問卦這類一門功法一條規則的被動；主修與輔修不會是同一門，取第一個即可 */
const ruleOf = <K extends 'debt' | 'yielding' | 'drought' | 'augury' | 'mirror' | 'simplicity' | 'lastGuard' | 'minionBurn' | 'pursuitBurn' | 'edge' | 'hourglass' | 'scale' | 'rebuke' | 'calm' | 'swallow' | 'returned' | 'boil' | 'colossus' | 'wisp' | keyof LegendPassive>(unit: Unit, key: K): Passive[K] =>
  unit.passives.find((passive) => passive[key])?.[key];

/** 身上那一件獨特寶物的規則 */
export const signatureRule = <T extends SignatureRule['type']>({ passives }: Pick<Unit, 'passives'>, type: T): Extract<SignatureRule, { type: T }> | undefined => {
  for (const { signature } of passives) if (signature?.type === type) return signature as Extract<SignatureRule, { type: T }>;
  return undefined;
};

/** 佈下的宗門專屬陣法 */
export const arrayRule = <T extends ArrayRule['type']>({ passives }: Pick<Unit, 'passives'>, type: T): Extract<ArrayRule, { type: T }> | undefined => {
  for (const { array } of passives) if (array?.type === type) return array as Extract<ArrayRule, { type: T }>;
  return undefined;
};

/** 陣中映出的一招只有原本幾成威力，代價與借用他人之物的效果都不算 */
const dilute = (skill: Skill, share: number): Skill => ({
  ...skill,
  effects: skill.effects.filter(({ type }) => !['bloodCost', 'burst', 'mirrorArt', 'scatterStones', 'forbidArts', 'copyEnemyStrongestSkill', 'burnout', 'collapse'].includes(type)).map((effect) => ({
    ...effect,
    ...('power' in effect && typeof effect.power === 'number' && { power: effect.power * share }),
    ...('ratio' in effect && typeof effect.ratio === 'number' && { ratio: effect.ratio * share }),
    ...('chance' in effect && typeof effect.chance === 'number' && { chance: effect.chance * share }),
    ...('value' in effect && typeof effect.value === 'number' && effect.type !== 'shrinkStep' && { value: effect.value * share }),
    ...('stacks' in effect && typeof effect.stacks === 'number' && { stacks: Math.ceil(effect.stacks * share) }),
  }) as SkillEffect),
});

/** 無面面具：把對方主修功法的效果也穿上身；對方沒有功法時，改為不受五行剋制 */
function wearFace(own: Fighter, foe: Fighter): Fighter {
  if (!signatureRule(own, 'mask')) return own;
  return { ...own, passives: [...own.passives, foe.mainArt?.passive ?? { ignoreElementDisadvantage: true }] };
}

const burnsOn = ({ dots }: Unit): number => dots.filter(({ status }) => status === 'burn').length;
/** 靈力見底，竭澤而漁 */
const parched = (unit: Unit) => {
  const drought = ruleOf(unit, 'drought');
  return drought && unit.qi < unit.stats.qi * drought.under ? drought : undefined;
};
/** 一門主動技法都沒裝的歸樸之人 */
const unadorned = (unit: Unit): boolean => ruleOf(unit, 'simplicity') !== undefined && unit.skills.length === 0;
/** 血已燒滾：沸血疊滿，或正在燃盡此身 */
const seething = (unit: Unit): Passive['boil'] => {
  const boil = ruleOf(unit, 'boil');
  return boil && (unit.burnout || unit.boil >= boil.max) ? boil : undefined;
};
/** 沸血、身形與燃盡此身提高的攻擊 */
const bodyFervor = (unit: Unit): number =>
  unit.boil * (ruleOf(unit, 'boil')?.attack ?? 0) + unit.tier * (ruleOf(unit, 'colossus')?.attack ?? 0) + (unit.burnout?.attack ?? 0);
/** 兩份無視防禦的比例合在一起 */
const pierce = (one: number, other: number): number => 1 - (1 - one) * (1 - other);
/** 運氣換來的暴擊與閃避 */
const fortune = (unit: Unit): number => (ruleOf(unit, 'augury')?.perLuck ?? 0) * unit.luck;
const leechOf = (unit: Unit): number => passiveSum(unit, 'leech') + passiveSum(unit, 'leechFury') * Math.floor(missing(unit) * 10);

/** 對某種屬性或狀態額外承受的傷害 */
const weaknessTo = (unit: Unit, element: string | null): number =>
  element ? unit.passives.reduce((sum, { elementVulnerability }) => sum + (elementVulnerability?.[element] ?? 0), 0) : 0;

/** 越階而戰的增傷或減傷 */
const uphillBonus = (unit: Unit, key: 'damagePerStage' | 'guardPerStage'): number =>
  unit.uphill * unit.passives.reduce((sum, { reverseSuppression }) => sum + (reverseSuppression?.[key] ?? 0), 0);

/** 開戰時就算定的效果，奪不走 */
const SETTLED: (keyof Passive)[] = ['stats', 'bodyAttack', 'formation', 'realmGuard', 'undying', 'fated', 'nullify', 'companion', 'openingPoison', 'mindful', 'ward', 'minions', 'defenseAttack', 'spiritDefense', 'mirror', 'openingBleed', 'edge', 'hourglass', 'scale', 'rebuke', 'calm', 'swordReturn', 'calmSea', 'freeSwords', 'openingShield', 'wellspring', 'hush', 'returned', 'eludeFirst', 'signature', 'array', 'boil', 'colossus', ...LEGEND_KEYS];

function baseStatOf(unit: Unit, stat: CombatId): number {
  const bonus = unit.modifiers.reduce((sum, m) => sum + (m.stat === stat ? m.value : 0), stat === 'spirit' ? defianceOf(unit, 'spirit') : stat === 'defense' ? ascendBonus(unit) : stat === 'attack' ? bodyFervor(unit) : stat === 'speed' ? unit.severed * (ruleOf(unit, 'heads')?.speed ?? 0) : 0);
  return unit.stats[stat] * Math.max(0.1, 1 + bonus);
}

/** 肉身無法出手，一切攻擊都以神識施展 */
const mindful = (unit: Unit): boolean => unit.passives.some((passive) => passive.mindful);
/** 普通攻擊的威力 */
const attackPower = (unit: Unit): number => unit.passives.reduce((power, passive) => power * (passive.mindful ?? 1), 1);

const roster = (unit: Unit) => unit.minions.map(({ kind, hp, maxHp }) => ({ id: kind.id, ratio: hp / maxHp }));

/** 已損失的氣血比例 */
const missing = (unit: Unit): number => 1 - unit.hp / unit.stats.hp;

const minionBonus = (unit: Unit, id: string, key: 'cap' | 'inherit'): number =>
  unit.passives.reduce((sum, passive) => sum + (passive.minions?.[id]?.[key] ?? 0), 0);

const minionCap = (unit: Unit, kind: Minion): number => Math.max(1, kind.cap + minionBonus(unit, kind.id, 'cap'));
const countOf = (unit: Unit, id: string): number => unit.minions.filter(({ kind, beyond }) => kind.id === id && !beyond).length;
/** 能替主人擋下攻擊的召喚物 */
const covering = (unit: Unit): Summoned[] => unit.minions.filter(({ kind }) => !kind.ethereal);

const isInnate = ({ innates = [] }: Unit, skill: Skill): boolean => innates.some((innate) => innate.skill === skill);

const ATTACKS: SkillEffect['type'][] = ['damage', 'detonate', 'burst', 'mirrorArt', 'diceSword', 'collapse'];
const isAttack = ({ type }: SkillEffect): boolean => ATTACKS.includes(type);
const isOffensive = ({ effects }: Skill): boolean => effects.some(isAttack);
const effectOf = <T extends SkillEffect['type']>({ effects }: Skill, type: T) =>
  effects.find((effect): effect is Extract<SkillEffect, { type: T }> => effect.type === type);

/** 身上有幾種負面狀態 */
const ailing = (unit: Unit): number => [
  suffers(unit, 'burn'), suffers(unit, 'chill'), suffers(unit, 'poison'), suffers(unit, 'control'),
  unit.modifiers.some(({ value }) => value < 0), unit.exposed.value > 0 || unit.confused > 0 || unit.seals.size > 0,
].filter(Boolean).length;

/** 現在是第幾回合 */
const roundOf = ({ history }: Unit): number => history.length;

/** 護盾、護身、減傷或屬性提升 */
const isBuffed = ({ shield, wards, guarding, modifiers }: Unit): boolean =>
  shield.amount > 0 || wards > 0 || guarding.value > 0 || modifiers.some(({ value }) => value > 0);

/** 對方有沒有這種破綻可乘 */
function suffers(unit: Unit, against: Plight): boolean {
  switch (against) {
    case 'burn':
    case 'chill': return unit.dots.some(({ status }) => status === against);
    case 'poison': return unit.poison.stacks > 0;
    // 受控者輪到自己時才會消去，剛脫身也算
    case 'control': return unit.control !== null || unit.dazedAt >= roundOf(unit) - 1;
    case 'slow': return unit.modifiers.some(({ stat, value }) => stat === 'speed' && value < 0);
    case 'low': return unit.hp < unit.stats.hp * balance.battle.lowHp;
  }
}

/** 玩家替這門技法設下的施放條件是否成立 */
function meetsCondition(actor: Unit, target: Unit, skill: Skill, id: SkillConditionId): boolean {
  const { rounds = 0, below = 0 } = byId(skillConditions, id);
  switch (id) {
    case 'always': return true;
    case 'opening': return roundOf(actor) <= rounds;
    case 'selfHpLow': return actor.hp < actor.stats.hp * below;
    case 'enemyHpLow': return target.hp < target.stats.hp * below;
    case 'selfDebuffed': return actor.dots.length > 0 || actor.poison.stacks > 0 || actor.modifiers.some(({ value }) => value < 0);
    case 'enemyBuffed': return isBuffed(target) || target.asked || target.guise === 'bared' || target.momentum !== null;
    case 'otherOnCd': return actor.skills.some((other) => other.id !== skill.id && actor.cooldowns.has(other.id));
  }
}

/** 餵魔時先餵掉哪一門：排在最後的另一門 */
const preyOf = (actor: Unit, skill: Skill): Skill | undefined => actor.skills.filter(({ id }) => id !== skill.id).at(-1);

/** 照搬來的技法不受原主人的施放條件限制 */
const unconditioned = (skill: Skill): Skill => ({ ...skill, condition: undefined });

/** 灑一次靈石的數量，依大境界放大 */
const scatterCost = ({ realm }: Fighter, stones: number): number => Math.round(stones * (balance.stones.realmScale[realm] ?? 1));
const purseOf = ({ stones = 0, scattered }: Unit): number => stones - scattered.spent;

/** stuck 為體內的毒洗不掉 */
const cleansable = (unit: Unit, stuck: boolean): boolean =>
  unit.control !== null || unit.seals.size > 0 || unit.dots.length > 0 || (unit.poison.stacks > 0 && !stuck) || unit.confused > 0 || unit.exposed.value > 0 || unit.modifiers.some(({ value }) => value < 0);

/** 玩家另外設了時機，就照他的意思，不再自行斟酌 */
const hasCue = ({ condition }: Skill): boolean => condition !== undefined && condition !== 'always';

/** 此刻施展有沒有意義：召喚已滿、沒有召喚物可用、毒層不足或氣血不夠時跳過 */
function worthCasting(actor: Unit, target: Unit, skill: Skill): boolean {
  const rules = balance.battle;
  if (skill.condition && !meetsCondition(actor, target, skill, skill.condition)) return false;
  // 燃盡之後誰也傷不了，不必浪費出手去護身
  if (actor.burnout && !isOffensive(skill)) return false;
  return skill.effects.every((effect) => {
    switch (effect.type) {
      case 'summon': return countOf(actor, effect.minion) < minionCap(actor, byId(minions, effect.minion));
      case 'empower': return covering(actor).length > 0;
      // 威力看剩餘氣血的，等到快散了才引爆等於白費
      case 'burst': return covering(actor).some((m) => effect.basis === 'maxHp' || m.hp >= m.maxHp / 2);
      case 'detonate': return target.poison.stacks >= rules.detonateStacks;
      case 'burnout': return actor.burnout === null && (hasCue(skill) || actor.hp < actor.stats.hp * rules.burnout.own || target.hp < target.stats.hp * rules.burnout.foe);
      case 'collapse': return actor.tier > 0 && (hasCue(skill) || actor.tier >= (ruleOf(actor, 'colossus')?.tiers ?? 1) || target.hp < target.stats.hp * rules.collapseUnder);
      case 'bloodCost': {
        // 已經燒到底的人，沒有氣血可以再付
        if (actor.burnout) return true;
        const reserve = isOffensive(skill) ? rules.bloodReserve.attack : rules.bloodReserve.support;
        return actor.hp - actor.stats.hp * effect.ratio >= actor.stats.hp * reserve;
      }
      // 附帶的淨化不影響施放
      case 'cleanseOne': return skill.effects.length > 1 || cleansable(actor, has(target, 'stubbornPoison'));
      case 'shiftAilment': return cleansable(actor, has(target, 'stubbornPoison')) || isBuffed(target);
      // 下一回合要有能打出去的技法，蓄勢才有意義
      case 'gatherMomentum': return !actor.momentum && actor.skills.some((s) => isOffensive(s) && (actor.cooldowns.get(s.id) ?? 0) <= 1 && (actor.seals.get(s.id) ?? 0) <= 1);
      case 'devour': return target.sanctity === 0 && target.skills.some(({ id }) => id === target.lastCast?.id) && (effect.blood ? actor.hp > actor.stats.hp * (effect.blood + rules.bloodReserve.support) : preyOf(actor, skill) !== undefined);
      case 'shrinkStep': return actor.skills.some(({ id }) => id !== skill.id && actor.cooldowns.has(id));
      case 'equalizeLife': return target.hp / target.stats.hp - actor.hp / actor.stats.hp >= rules.equalizeGap;
      case 'scatterStones': return purseOf(actor) >= scatterCost(actor, effect.stones);
      default: return true;
    }
  });
}

/** 模擬整場戰鬥。純函式，只透過 rng 取得隨機性。 */
export function simulateBattle(playerInfo: Fighter, enemyInfo: Fighter, rng: Rng): BattleReport {
  const player = createUnit('player', wearFace(playerInfo, enemyInfo), enemyInfo, rng);
  const enemy = createUnit('enemy', wearFace(enemyInfo, playerInfo), playerInfo, rng);
  // 先照見再補足，兩面鏡子不會互相疊加
  const seen = [[player, enemy], [enemy, player]].map(([unit, foe]) => {
    const mirror = ruleOf(unit!, 'mirror');
    if (!mirror) return null;
    const stat = (['attack', 'defense', 'speed', 'spirit'] as const).reduce((best, id) => (foe!.stats[id] / unit!.stats[id] > foe!.stats[best] / unit!.stats[best] ? id : best));
    return { stat, value: Math.round(foe!.stats[stat] * mirror.ratio) };
  });
  [player, enemy].forEach((unit, i) => {
    const image = seen[i];
    if (!image) return;
    unit.stats[image.stat] += image.value;
    unit.mirrored = image.stat;
  });
  // 仙軀歸位：對手展不開領域
  const spread = ({ domain, secondDomain }: Fighter, foe: Unit) => (ruleOf(foe, 'returned') ? [] : [domain, secondDomain]);
  const [[playerDomain, playerSecond], [enemyDomain, enemySecond]] = [spread(playerInfo, enemy), spread(enemyInfo, player)] as const;
  const clash = clashDomains({ domain: playerDomain, spirit: clashSpirit(player.stats.spirit, player.passives) }, { domain: enemyDomain, spirit: clashSpirit(enemy.stats.spirit, enemy.passives) });
  /** 雙域：沒被壓碎的人，第二座領域跟著展開 */
  const seconds = ([[player, playerSecond], [enemy, enemySecond]] as const)
    .filter(([unit, id]) => id && (clash.crushedBy === null || clash.crushedBy === unit.side) && !clash.active.includes(id))
    .map(([unit, id]) => [unit, byId(domains, id!)] as const);
  for (const [, { id }] of seconds) if (!clash.active.includes(id)) clash.active.push(id);
  const field = clash.active.map((id): Domain => byId(domains, id));
  const laws = [...new Set([...playerInfo.laws ?? [], ...enemyInfo.laws ?? []])];
  const lawCycle = laws.length > 1 ? playerInfo.lawCycle ?? enemyInfo.lawCycle : undefined;
  /** 此刻生效的法則；輪替時一次只有一條 */
  let ruling = lawsAt(laws, lawCycle, 1);
  const lawOf = <Id extends LawId>(id: Id) => (ruling.includes(id) ? byId(allLaws, id).rules as LawRules[Id] : undefined);
  /** 落在這個人身上的法則：場上的，或對手法印刻著的 */
  const lawOn = <Id extends LawId>(unit: Unit, id: Id) => (has(unit, 'lawless') || unit.burnout && ruleOf(unit, 'boil')?.unbound ? undefined : lawOf(id) ?? (opponent(unit).imprint === id ? byId(allLaws, id).rules as LawRules[Id] : undefined));
  /** 兩座領域不會改動同一條規則，取第一個即可 */
  const domainRule = <K extends keyof DomainRules>(key: K): DomainRules[K] => field.find(({ rules }) => rules[key] !== undefined)?.rules[key];
  /** 穿著天外無拘袍的人，只受自己展開的領域約束 */
  const spreadBy = (unit: Unit): (DomainId | undefined)[] => [unit === player ? playerDomain : enemyDomain, seconds.find(([owner]) => owner === unit)?.[1].id];
  /** 落在這個人身上的領域規則 */
  const ruleOn = <K extends keyof DomainRules>(unit: Unit, key: K): DomainRules[K] =>
    field.length === 0 ? undefined : (signatureRule(unit, 'free') ? field.find(({ id, rules }) => rules[key] !== undefined && spreadBy(unit).includes(id))?.rules[key] : domainRule(key));
  const shieldFactor = (unit: Unit): number => ruleOn(unit, 'shieldFactor') ?? 1;
  const healFactor = (unit: Unit): number => ruleOn(unit, 'healFactor') ?? 1;
  /** 打滿時限之前攻擊提高，過了反而減弱；一回合回合地看，不算進增益 */
  const oathOf = (unit: Unit): number => {
    const oath = signatureRule(unit, 'oath');
    const vow = oath && (oath.vows[unit.vow ?? 1] ?? oath.vows[0]!);
    return !vow ? 1 : 1 + (rounds.length <= vow.rounds ? vow.attack : oath.after);
  };
  const statOf = (unit: Unit, stat: CombatId): number => (stat === 'defense' && ruleOn(unit, 'noDefense') ? 0 : baseStatOf(unit, stat) * (stat === 'attack' ? oathOf(unit) : 1));
  const rounds: BattleRound[] = [];
  const isInverted = (): boolean => Math.floor((rounds.length - 1) / (domainRule('invertEvery') ?? Infinity)) % 2 === 1;
  /** 出手時五行是否顛倒；倒過來對穿天外無拘袍的人不利時，就照原樣算 */
  const relationNow = (actor: Unit, element: string | null, target: Unit): number => {
    const flipped = relationOf(actor, element, target, isInverted());
    if (!isInverted()) return flipped;
    const plain = relationOf(actor, element, target, false);
    if (signatureRule(actor, 'free') && !spreadBy(actor).includes('formlessDomain')) return Math.max(flipped, plain);
    return signatureRule(target, 'free') && !spreadBy(target).includes('formlessDomain') ? Math.min(flipped, plain) : flipped;
  };
  const isParched = (unit: Unit): boolean => rounds.length >= (lawOn(unit, 'qiDrought')?.from ?? Infinity);
  /** 藏鋒石磨出來的那一擊，威力的倍數；平常為 0 */
  let keen = 0;
  /** 石門關著，誰也傷不到誰 */
  const isGated = (): boolean => [player, enemy].some(({ trove }) => trove.gate !== null && rounds.length <= trove.gate);
  /** 此刻是漲潮還是退潮 */
  const tideOf = (unit: Unit): { high: boolean; power: number } | null => {
    const tide = signatureRule(unit, 'tide');
    return tide ? { high: Math.floor((rounds.length - 1) / tide.every) % 2 === 0, power: tide.power } : null;
  };
  /** 巨靈出手時掃到召喚物的比例；平常為 0 */
  let sweeping = 0;
  /** 重生時的震懾，等著寫進戰報 */
  let aftershock = '';
  /** 劫骨認得眼前這一招，這次攻擊減去的比例 */
  let dampened = 0;
  /** 正在把負面狀態映回去，不再來回映照 */
  let mirroring = false;
  /** 畫下的牢籠，與期間雙方普通攻擊的總傷 */
  let cage: { owner: Unit; rule: Extract<WanderEffect, { type: 'forbidArts' }>; until: number; dealt: number } | null = null;
  let lines: BattleLine[] = [];

  const thunderRules = byId(allLaws, 'thunderCountdown').rules as LawRules['thunderCountdown'];
  /** 離下一道劫雷還有幾回合 */
  const countdown = (now: number): number => thunderRules.every - 1 - ((now - 1) % thunderRules.every);
  /** 殘界法則落在這個人身上的份量 */
  const lawBite = (unit: Unit): number => Math.max(0, 1 - passiveSum(unit, 'lawWard'));
  /** 雷罰倒數此刻認定的一方 */
  const condemned = (): Unit => {
    if (has(player, 'lawless') !== has(enemy, 'lawless')) return has(player, 'lawless') ? enemy : player;
    if (player.realm !== enemy.realm) return player.realm > enemy.realm ? player : enemy;
    return player.hp / player.stats.hp >= enemy.hp / enemy.stats.hp ? player : enemy;
  };
  const scene = (): BattleReport['opening'] => {
    watchField();
    return {
      minions: { player: roster(player), enemy: roster(enemy) },
      blades: { player: player.formation?.blades ?? 0, enemy: enemy.formation?.blades ?? 0 },
      statuses: { player: statusesOf(player, murkOn(player)), enemy: statusesOf(enemy, murkOn(enemy)) },
    };
  };
  const say = (side: Side | null, action: BattleAction, text: string, hit?: BattleLine['hit']) => {
    let note = '';
    for (const unit of [player, enemy]) {
      if (unit.reborn) note += `${unit.name}氣血已盡，卻有一縷生機不肯散去，回復${unit.hp}點氣血。`;
      unit.reborn = false;
      if (unit.shielded) note += `${unit.name}的護盾擋下${unit.shielded}點${unit.shattered ? '，應聲碎裂' : ''}。`;
      unit.shielded = 0;
      if (unit.deferred) note += `${unit.name}借來光陰，${unit.deferred}點傷害留待日後結算。`;
      unit.deferred = 0;
    }
    note += aftershock;
    aftershock = '';
    lines.push({
      side, action, text: text + note, hit,
      hp: { player: player.hp, enemy: enemy.hp },
      qi: { player: player.qi, enemy: enemy.qi },
      ...scene(),
    });
  };
  /** 每行戰報拍快照之前，更新戰場規則落在各人身上的樣子 */
  function watchField(): void {
    if (!ruling.length && !player.imprint && !enemy.imprint && !clash.active.includes('formlessDomain')) return;
    const now = Math.max(1, rounds.length);
    const thunder = lawOf('thunderCountdown');
    const marked = thunder && condemned();
    for (const unit of [player, enemy]) unit.field = { thunderIn: unit === marked || opponent(unit).imprint === 'thunderCountdown' ? countdown(now) : null, parched: isParched(unit), inverted: rounds.length > 0 && isInverted() };
  }
  const opponent = (unit: Unit) => (unit === player ? enemy : player);
  const over = () => player.hp <= 0 || enemy.hp <= 0;
  const vary = (unit: Unit) => rng.vary(balance.battle.variance, luckBias(unit));

  function hurt(target: Unit, amount: number, through = false): number {
    // 憑最後一口氣站起來的人，出完那一招才會倒
    if (target.standing === 'risen' || target.trove.doom !== null && target.trove.doom >= rounds.length || target.burnout || isGated()) return 0;
    const force = Math.max(1, Math.round(amount));
    const held = through ? 0 : Math.min(target.shield.amount, force);
    target.shield.amount -= held;
    target.shielded += held;
    if (held && target.shield.amount === 0) target.shattered = true;
    const dealt = Math.min(target.hp, force - held);
    target.hp -= dealt;
    target.taken += dealt;
    const graves = arrayRule(target, 'graves');
    const stand = target.hp <= 0 && graves?.full && target.array.times < graves.saves && target.minions.find(({ kind }) => kind.id === 'corpse');
    if (stand) {
      target.hp = 1;
      target.array.times += 1;
      target.minions = target.minions.filter((minion) => minion !== stand);
      bury(target);
      aftershock += `一具屍傀撲到${target.name}身前，替他倒了下去。`;
    }
    const rebirth = target.hp <= 0 && target.rebirths.shift();
    if (rebirth) {
      target.hp = Math.max(1, Math.round(target.stats.hp * rebirth.ratio));
      target.fated ||= rebirth.fated;
      target.reborn = true;
      const quake = Math.max(0, ...target.passives.map((passive) => passive.quake ?? 0));
      if (quake) aftershock += subdue(opponent(target), 'stun', quake);
    }
    const defiant = target.hp <= 0 && target.trove.doom === null && signatureRule(target, 'laststep');
    if (defiant) {
      target.hp = 1;
      target.trove.doom = rounds.length + defiant.rounds;
      target.modifiers.push({ source: 'laststep', stat: 'attack', value: defiant.attack, roundsLeft: defiant.rounds + 1 });
      aftershock += `${target.name}拄著斷刃，沒有倒下。`;
    }
    if (target.hp <= 0 && target.standing === 'ready' && ruleOf(target, 'lastStand')) {
      target.hp = 1;
      target.standing = 'risen';
      Object.assign(target, { control: null, confused: 0, dots: [], poison: { stacks: 0, amount: 0 } });
      aftershock += `${target.name}倒了下去，又慢慢站了起來。`;
    }
    return dealt;
  }

  /** 損失氣血但留最後一口氣，護盾擋不住；傳回實際損失的量 */
  function wither(unit: Unit, amount: number): number {
    const lost = Math.max(0, Math.min(unit.hp - 1, Math.round(amount)));
    unit.hp -= lost;
    unit.taken += lost;
    return lost;
  }

  /** 一次直接攻擊落在對方身上；因果鏡面會把過重的部分照回去 */
  function smite(actor: Unit, target: Unit, force: number, through = false): number {
    const karma = lawOn(actor, 'karmaMirror');
    const most = karma && actor !== target ? target.stats.hp * karma.threshold : Infinity;
    if (force <= most) return bear(target, force, through);
    const dealt = bear(target, most, through);
    const returned = wither(actor, (force - most) * lawBite(actor));
    aftershock += `因果如鏡，${actor.name}承回${returned}點傷害。`;
    return dealt;
  }

  /** 護心鱗：過重的一擊只承受一部分 */
  function soften(target: Unit, amount: number): number {
    const rule = ruleOf(target, 'scale');
    const most = rule ? target.stats.hp * rule.above : Infinity;
    if (!rule || target.scales === 0 || amount <= most) return amount;
    target.scales -= 1;
    const spared = (amount - most) * rule.cut;
    aftershock += `${target.name}胸前的護心鱗一燙，卸去${Math.max(1, Math.round(spared))}點傷害。`;
    if (has(target, 'calmSea') && cleansable(target, has(opponent(target), 'stubbornPoison'))) aftershock += `風平浪靜，${cleanseOne(target)}`;
    return amount - spared;
  }

  /** 直接傷害：護盾之外的部分，可能有一些先記成光陰債 */
  function bear(target: Unit, blow: number, through = false): number {
    let amount = soften(target, blow);
    const alms = signatureRule(target, 'alms');
    if (alms && !isGated()) {
      // 護盾擋得下的不必化緣
      const later = Math.max(0, amount - (through ? 0 : target.shield.amount)) * alms.share;
      amount -= later;
      for (let i = 0; i < alms.rounds; i++) target.trove.dues[i] = (target.trove.dues[i] ?? 0) + later / alms.rounds;
    }
    const debt = ruleOf(target, 'debt');
    const deferred = debt ? Math.round(Math.max(0, amount - target.shield.amount) * debt.ratio) : 0;
    if (deferred > 0) {
      target.debts.push({ amount: deferred, due: rounds.length + debt!.rounds });
      target.deferred += deferred;
    }
    return hurt(target, amount - deferred, through);
  }

  /** 鑑心鏡法：剛落到身上的負面狀態，有機率原樣映回 */
  function reflect(victim: Unit, redo: (foe: Unit) => void): void {
    const knot = signatureRule(victim, 'knot');
    const chance = knot ? 1 : ruleOf(victim, 'mirror')?.chance;
    if (!chance || mirroring || !rng.chance(chance)) return;
    const foe = opponent(victim);
    mirroring = true;
    redo(foe);
    mirroring = false;
    const note = `${knot ? '相思結一緊' : '鏡光一轉'}，同樣的苦楚也落到${foe.name}身上。`;
    if (!aftershock.includes(note)) aftershock += note;
  }

  /** 燃起一道持續傷害；同一來源最多疊 stack 層，擠掉最舊的 */
  function kindle(target: Unit, dot: Dot, stack = 1): void {
    if (resistsDots(target, dot.status)) return;
    target.afflictions += 1;
    const layers = target.dots.filter(({ source }) => source === dot.source);
    const replaced = layers.slice(0, Math.max(0, layers.length + 1 - stack));
    target.dots = [...target.dots.filter((old) => !replaced.includes(old)), dot];
    reflect(target, (foe) => kindle(foe, { ...dot }, stack));
  }
  const burnPower = (actor: Unit, power: number): number => statOf(actor, 'attack') * power * (1 + passiveSum(actor, 'burn'));

  function strike(actor: Unit, target: Unit, power: number, element: string | null, extra = 0, ignoreDefense = 0, sense = mindful(actor), sharp = 0): Strike {
    const dodge = target === actor || target.tier > 0 || ruleOn(target, 'sureHit') ? 0 : passiveSum(target, 'dodge') + fortune(target);
    if (dodge > 0 && rng.chance(dodge)) return { amount: 0, critical: false, absorbed: 0, dodged: true };
    // 幻影與黑暗另外擲骰，沒有守關者的戰鬥不多用亂數；神識出手不靠眼睛
    const astray = target === actor || ruleOn(target, 'sureHit') ? 0 : Math.max(target.guise === 'phantom' ? target.warden!.phantom!.elude : 0, sense ? 0 : actor.dimmed);
    if (astray > 0 && rng.chance(astray)) return { amount: 0, critical: false, absorbed: 0, dodged: true };
    const braced = actor.shield.amount > 0 || actor.wards > 0 || actor.guarding.value + passiveSum(actor, 'guard') > 0;
    const attack = (sense ? statOf(actor, 'spirit') : statOf(actor, 'attack') * (1 + passiveSum(actor, 'fury') * Math.floor(missing(actor) * 10))) +
      (braced ? statOf(actor, 'defense') * passiveSum(actor, 'bulwark') : 0);
    // 神識壓過對方時，防禦形同虛設
    const pierced = keen || sense && statOf(actor, 'spirit') > statOf(target, 'spirit') ? 1 : 1 - actor.passives.reduce((left, passive) => left * (1 - (passive.ignoreDefense ?? 0)), 1 - ignoreDefense) * (rounds.length === 1 ? 1 - passiveSum(actor, 'openingPierce') : 1);
    const corroded = Math.min(balance.battle.maxCorrode, Math.floor(target.poison.stacks / 5) * passiveSum(actor, 'corrode'));
    const defense = statOf(target, 'defense') * (1 - pierced) * (1 - corroded);
    const bonus = extra + passiveSum(actor, 'damage') + defianceOf(actor, 'damage') + advantageOver(actor, target) + Math.min(balance.battle.maxExploit, passiveSum(actor, 'exploit') * ailing(target)) + (parched(actor)?.damage ?? 0) + (actor.leading ? passiveSum(actor, 'firstStrike') : 0) + (rounds.length === 1 ? passiveSum(actor, 'onset') : 0) + (element
      ? actor.passives.reduce((sum, p) => sum + (p.elementDamage?.[element] ?? 0), 0)
      : 0);
    const frenzy = Math.min(passiveSum(actor, 'rage') * Math.floor(missing(actor) * 10), ...actor.passives.map(({ rageCap = Infinity }) => rageCap));
    // 攻防相等時減傷一半；攻防同比成長時，各境界的戰鬥長度維持一致
    const critical = rng.chance(balance.battle.criticalChance + passiveSum(actor, 'critical') + fortune(actor) + sharp + (actor.foreseen || actor.array.sure ? 1 : 0));
    const guard = Math.min(balance.battle.maxGuard, passiveSum(target, 'guard') + target.guarding.value + target.tier * (ruleOf(target, 'colossus')?.guard ?? 0) + (sense ? passiveSum(target, 'senseGuard') : 0) + uphillBonus(target, 'guardPerStage') +
      passiveSum(target, 'burnGuard') * burnsOn(actor) + (parched(target)?.guard ?? 0) + lastGuard(target) + (target.hp < target.stats.hp * balance.battle.wounded ? passiveSum(target, 'grit') : 0));
    const force =
      attack * power * (attack / (attack + defense)) * (1 + bonus + frenzy + uphillBonus(actor, 'damagePerStage')) *
        relationNow(actor, element, target) * (1 + weaknessTo(target, element)) * (sense ? 1 + (ruleOn(target, 'senseDamage') ?? 0) : 1) * vary(actor) * actor.form * (1 - guard) * wardenFactor(target) * (1 + target.exposed.value) * (1 + (target.hexagram === 'ill' ? ruleOf(target, 'augury')?.harm ?? 0 : 0)) *
        (critical ? balance.battle.criticalMultiplier : 1) * (keen || 1);
    const shields = covering(target);
    if (shields.length && sweeping && actor !== target) trample(actor, target, shields, force * sweeping);
    else if (shields.length && !keen && rng.chance(balance.battle.minionCover + Math.max(...shields.map(({ cover }) => cover)))) {
      const shield = rng.pick(shields);
      const absorbed = Math.min(shield.hp, Math.max(1, Math.round(force)));
      shield.hp -= absorbed;
      if (shield.hp <= 0) {
        const blast = explode(target, shield);
        if (blast) aftershock += `${target.name}的${shield.kind.name}倒下時炸開，${actor.name}受到${blast}點傷害。`;
      }
      target.minions = target.minions.filter(({ hp }) => hp > 0);
      if (shield.hp <= 0) bury(target);
      return { amount: 0, critical, absorbed };
    }
    if (flowsBack(target, element)) {
      const healed = mend(target, force * passiveSum(target, 'counterflow'));
      aftershock += `五行逆流，${target.name}${healed ? `反而回復${healed}點氣血` : '毫髮無傷'}。`;
      return { amount: 0, critical: false, absorbed: 0 };
    }
    const amount = smite(actor, target, force * (1 - dampened), keen > 0);
    if (actor !== target && !isGated()) target.trove.blows += 1;
    return { amount, critical, absorbed: 0 };
  }

  /** 巨靈一掃，擋在前頭的召喚物各自挨一份，誰也攔不下 */
  function trample(actor: Unit, target: Unit, shields: Summoned[], force: number): void {
    for (const shield of shields) shield.hp -= Math.max(1, Math.round(force));
    const fallen = shields.filter(({ hp }) => hp <= 0);
    target.minions = target.minions.filter((minion) => !fallen.includes(minion));
    aftershock += `${target.name}身旁的召喚物也被掃中${fallen.length ? `，倒下${fallen.length}個` : ''}。`;
    for (const shield of fallen) {
      const blast = explode(target, shield);
      if (blast) aftershock += `${shield.kind.name}倒下時炸開，${actor.name}受到${blast}點傷害。`;
    }
    bury(target, fallen.length);
  }

  /** 為功法與技法燒掉的氣血，化成護身的血焰 */
  function enflame(unit: Unit, burnt: number): void {
    const { flame = 0, cap = 0 } = ruleOf(unit, 'boil') ?? {};
    if (!flame || burnt <= 0 || has(unit, 'noShield')) return;
    const gained = Math.min(Math.round(burnt * flame * shieldFactor(unit)), Math.round(unit.stats.hp * cap) - unit.shield.amount);
    if (gained <= 0) return;
    unit.shield.amount += gained;
    aftershock += `燒掉的血化作血焰，替${unit.name}擋下接下來的${unit.shield.amount}點傷害。`;
  }

  /** 沸血訣：回合之初燒一口血，燒滿便沸騰 */
  function stoke(unit: Unit): void {
    const boil = ruleOf(unit, 'boil');
    const cost = boil ? Math.round(unit.stats.hp * boil.burn) : 0;
    if (!boil || unit.burnout || unit.boil >= boil.max || unit.hp - cost < unit.stats.hp * boil.floor) return;
    unit.hp -= cost;
    unit.boil += 1;
    enflame(unit, cost);
    say(null, { type: 'ailment', status: 'blood' }, `${unit.name}以血為薪，燒去${cost}點氣血，${unit.boil >= boil.max ? '一身的血終於沸騰' : `沸血${unit.boil}層`}。`, { target: unit.side, amount: cost });
  }

  /** 巨靈真身：積滿了就再長高一重 */
  function stirColossus(unit: Unit): void {
    const rule = ruleOf(unit, 'colossus');
    while (rule && !over() && unit.tier < rule.tiers && unit.growth >= rule.grown) {
      unit.growth -= rule.grown;
      unit.tier += 1;
      const freed = unit.tier === STEADY_TIER && unit.control ? unit.control.name : '';
      if (freed) unit.control = null;
      const torn = unit.tier === TEARING_TIER && rule.tear ? tearDomain(unit) : [];
      const now = ['肩頭高過了屋簷', '雙腳陷進地裡，誰也推不動', '頭頂已經碰到雲'][unit.tier - 1] ?? '又高了一截';
      say(null, { type: 'grow', side: unit.side, tier: unit.tier, torn }, `${unit.name}的身形又長一重，${now}。${freed ? `${freed}再也困不住他。` : ''}${torn.length ? `「${torn.map((id) => byId(domains, id).name).join('」與「')}」裝不下這副身軀，從正中裂成兩半。` : ''}`);
    }
  }

  /** 撐破對方展開的領域；自己也展開著同一座時不算 */
  function tearDomain(unit: Unit): DomainId[] {
    const own = spreadBy(unit);
    const torn = spreadBy(opponent(unit)).filter((id): id is DomainId => id !== undefined && !own.includes(id) && field.some((domain) => domain.id === id));
    for (const id of torn) field.splice(field.findIndex((domain) => domain.id === id), 1);
    return torn;
  }

  /** 第三重的出手，先把對方的護持震碎 */
  function quell(actor: Unit, target: Unit): void {
    if (actor.tier < TEARING_TIER || !ruleOf(actor, 'colossus')?.crush || actor === target || isGated()) return;
    if (shatter(target)) aftershock += `掌風先到，${target.name}的護持盡數震碎。`;
  }

  /** 睡著的夢主打不太動，現出真身的無影城主格外脆弱 */
  function wardenFactor({ guise, dream, warden }: Unit): number {
    if (dream === 'asleep') return 1 - warden!.slumber!.guard;
    return guise === 'bared' ? 1 + warden!.phantom!.bare : 1;
  }

  /** 攻擊落空時的說法 */
  const missText = (actor: Unit, target: Unit): string => (target.guise === 'phantom' ? '穿過去的只是一道幻影' : actor.dimmed ? '黑暗裡什麼也沒有碰到' : `${target.name}側身避過`);

  /** 逆五行：剋制本命第一種靈根的屬性；特殊靈根沒有剋星，改認同屬性 */
  function flowsBack({ elements: [own], passives }: Unit, element: string | null): boolean {
    if (!element || !own || !passives.some(({ counterflow }) => counterflow)) return false;
    return byId(elements, own).special ? element === own : elements.some(({ id, overcomes }) => id === element && overcomes === own);
  }

  /** 對方身陷處境時的傷害加成 */
  const advantageOver = (actor: Unit, target: Unit): number =>
    actor.passives.reduce((sum, { preyOn }) => sum + (preyOn ? Object.entries(preyOn).reduce((all, [plight, value]) => all + (suffers(target, plight as Plight) ? value : 0), 0) : 0), 0);

  const lastGuard = (unit: Unit): number => {
    const rule = ruleOf(unit, 'lastGuard');
    return rule && unit.hp < unit.stats.hp * rule.under ? rule.guard : 0;
  };

  /** 召喚物倒下，計入次數並觸發血煉 */
  function bury(owner: Unit, count = 1): void {
    if (count === 0) return;
    owner.losses += count;
    forge(owner);
  }

  /** 血煉百骸：自身與場上的召喚物各回復一些氣血 */
  function forge(unit: Unit): void {
    const ratio = passiveSum(unit, 'bloodForge');
    if (!ratio || unit.hp <= 0) return;
    const healed = mend(unit, unit.stats.hp * ratio);
    for (const minion of covering(unit)) minion.hp = Math.min(minion.maxHp, minion.hp + Math.round(minion.maxHp * ratio));
    if (healed) aftershock += `血氣回流，${unit.name}回復${healed}點氣血。`;
  }

  /** 召喚物倒下時自爆，傳回造成的傷害 */
  function explode(owner: Unit, { maxHp, deathBlast }: Summoned): number {
    return deathBlast && !over() ? hurt(opponent(owner), maxHp * deathBlast) : 0;
  }

  function addPoison(actor: Unit, target: Unit, stacks: number, potency = 1): string {
    if (target.sanctity > 0 || target.passives.some((p) => p.poisonImmune || p.dotImmune)) return `${target.name}不受毒侵。`;
    envenom(target, stacks, statOf(actor, 'attack') * balance.battle.poisonPerStack * potency * (1 + passiveSum(actor, 'poisonDamage')));
    return `${target.name}身中${target.poison.stacks}層毒。`;
  }

  function envenom(target: Unit, stacks: number, fresh: number): void {
    if (target.sanctity > 0 || target.passives.some((p) => p.poisonImmune || p.dotImmune)) return;
    const { poison } = target;
    // 毒性不同時依層數平均，普通攻擊附帶的毒不會沖淡練熟的毒
    poison.amount = (poison.amount * poison.stacks + fresh * stacks) / (poison.stacks + stacks);
    poison.stacks += stacks;
    target.afflictions += 1;
    reflect(target, (foe) => envenom(foe, stacks, fresh));
  }

  /** 傳回有沒有生效；own 為自己付出的代價，不算對方施加的 */
  function setModifier(target: Unit, modifier: Modifier, own = false): boolean {
    if (modifier.value < 0 && (target.sanctity > 0 || (modifier.stat === 'speed' && has(target, 'slowImmune')))) return false;
    if (modifier.value < 0) target.afflictions += 1;
    target.modifiers = target.modifiers.filter(
      (m) => m.source !== modifier.source || m.stat !== modifier.stat,
    );
    target.modifiers.push(modifier);
    if (modifier.value < 0 && !own) reflect(target, (foe) => setModifier(foe, { ...modifier }));
    return true;
  }

  /** 免疫控制，或憑靈臺清明抵抗 */
  function resists(target: Unit): boolean {
    const chance = passiveSum(target, 'steadfast');
    if (target.passives.some(({ steadyBelow }) => steadyBelow && target.hp < target.stats.hp * steadyBelow.under)) return true;
    if (target.tier >= STEADY_TIER || target.steady > 0 || target.sanctity > 0 || target.passives.some(({ ascend }) => ascend && target.ascension >= ascend.layers) || (chance > 0 && rng.chance(chance))) return true;
    const composed = target.composed;
    target.composed = false;
    return composed;
  }

  /** 鎮魂小印：第一次將要受控或被封技時免去，反過來封住對手一門技法 */
  function rebuke(unit: Unit, plight: string): string {
    const rule = ruleOf(unit, 'rebuke');
    if (!rule || unit.rebuked) return '';
    unit.rebuked = true;
    const foe = opponent(unit);
    const sealed = foe.sanctity > 0 ? undefined : sealOne(foe, rule.rounds);
    if (sealed) {
      foe.afflictions += 1;
      reflect(foe, (other) => { if (other.sanctity === 0) sealOne(other, rule.rounds); });
    }
    return `鎮魂小印一沉，${unit.name}不${plight}${sealed ? `，反將${foe.name}的${sealed.name}封住` : ''}。`;
  }

  function subdue(target: Unit, status: ControlStatus, rounds: number): string {
    if ((status === 'freeze' && has(target, 'freezeImmune')) || resists(target)) return `${target.name}不為所動。`;
    const rebuked = rebuke(target, `受${STATUS_NAMES[status]}所制`);
    if (rebuked) return rebuked;
    target.afflictions += 1;
    target.control = { name: STATUS_NAMES[status], turns: rounds };
    const { array } = opponent(target);
    if (arrayRule(opponent(target), 'peaks')) array.falling += 1;
    if (array.ice && status === 'freeze' && arrayRule(opponent(target), 'delay')?.full) array.ice.cracked = true;
    reflect(target, (foe) => subdue(foe, status, rounds));
    return `${target.name}陷入${STATUS_NAMES[status]}。`;
  }

  function summon(actor: Unit, id: string, count: number, potency = 1, deathBlast = 0, cover = 0, beyond = false): string {
    const kind = byId(minions, id);
    const room = beyond ? count : Math.min(count, minionCap(actor, kind) - countOf(actor, id));
    const inherit = (kind.inherit + minionBonus(actor, id, 'inherit')) * potency;
    const bonus = (key: 'hp' | 'attack') => 1 + actor.passives.reduce((sum, { minionStats }) => sum + (minionStats?.[key] ?? 0), 0);
    const hp = Math.max(1, Math.round(actor.stats.hp * inherit * bonus('hp')));
    for (let i = 0; i < room; i++) actor.minions.push({ kind, hp, maxHp: hp, power: inherit * bonus('attack'), roundsLeft: kind.rounds ?? Infinity, deathBlast, cover, ...(beyond && { beyond }) });
    return `${room}${kind.unit}${kind.name}應聲而至。`;
  }

  const resistsDots = (target: Unit, status: 'burn' | 'chill'): boolean =>
    target.sanctity > 0 || target.passives.some(({ dotImmune }) => dotImmune) || has(target, status === 'burn' ? 'burnImmune' : 'freezeImmune');

  /** 異火附著在對方身上，每次命中都重新燃起 */
  function ignite(actor: Unit, target: Unit): string {
    const embers = actor.passives.flatMap(({ ember }) => ember ?? []);
    if (embers.length === 0 || resistsDots(target, 'burn')) return '';
    const burning = target.dots.some(({ source }) => source === 'ember');
    const power = embers.reduce((sum, ember) => sum + ember.power, 0);
    kindle(target, {
      source: 'ember', status: 'burn', amount: burnPower(actor, power),
      roundsLeft: Math.max(...embers.map(({ rounds }) => rounds)),
    });
    return burning ? '' : `異火附上${target.name}。`;
  }

  /** 半縷正替他出手 */
  const isPossessed = (unit: Unit): boolean => unit.possessed !== null && rounds.length <= unit.possessed;

  /** 回復氣血，計入受療的折扣，傳回實際回復的量 */
  function mend(unit: Unit, amount: number, factor = passiveFactor(unit, 'healingReceivedFactor')): number {
    if (isPossessed(unit)) return 0;
    const flow = Math.round(amount * factor * healFactor(unit));
    const decay = lawOn(unit, 'decayingLife');
    if (decay) {
      const lost = flow > 0 ? wither(unit, flow * decay.ratio) : 0;
      if (lost) aftershock += `生機一觸即朽，${unit.name}反而損失${lost}點氣血。`;
      return 0;
    }
    const healed = Math.max(0, Math.min(unit.stats.hp - unit.hp, flow));
    unit.hp += healed;
    let relief = Math.max(0, flow);
    unit.trove.dues = unit.trove.dues.map((due) => {
      const paid = Math.min(due, relief);
      relief -= paid;
      return due - paid;
    });
    if (healed > 0) unit.trove.growth += 1;
    const bound = signatureRule(opponent(unit), 'knot');
    if (bound && healed > 0 && !mirroring && opponent(unit).hp > 0) {
      mirroring = true;
      const shared = mend(opponent(unit), healed * bound.share, 1);
      mirroring = false;
      if (shared) aftershock += `相思結一緊，${opponent(unit).name}也回復${shared}點氣血。`;
    }
    const cap = has(unit, 'noShield') ? 0 : Math.round(unit.stats.hp * passiveSum(unit, 'overflow') * shieldFactor(unit));
    const stored = Math.min(Math.round((flow - healed) * shieldFactor(unit)), cap - unit.shield.amount);
    if (stored > 0) {
      unit.shield.amount += stored;
      aftershock += `餘下的生機化為${stored}點護盾。`;
    }
    const foe = opponent(unit);
    if (healed === 0 || foe.hp <= 0) return healed;
    const strikeBack = passiveSum(unit, 'healStrike');
    if (strikeBack) {
      const attack = statOf(unit, 'attack');
      const force = healed * strikeBack * relationNow(unit, 'wood', foe) * (attack / (attack + statOf(foe, 'defense')));
      aftershock += `生機化為死氣，${foe.name}受到${hurt(foe, force)}點反震。`;
    }
    const nourish = passiveSum(unit, 'healPoison');
    if (nourish && foe.poison.stacks > 0) {
      foe.poison.stacks += nourish;
      aftershock += `蠱毒隨之滋長，${foe.name}身中${foe.poison.stacks}層毒。`;
    }
    return healed;
  }
  const absorb = (unit: Unit, amount: number): number => mend(unit, amount, passiveFactor(unit, 'leechFactor'));

  /** 攻擊落定之後：吸血、附毒，以及對方的反制 */
  function aftermath(actor: Unit, target: Unit, dealt: number, leech = 0): string {
    let note = '';
    // 護盾擋下的也算受擊
    const barbs = target.thorns.value + passiveSum(target, 'counter');
    if (barbs && (dealt > 0 || target.shielded > 0) && target.hp > 0) note += `反震之力彈回，${actor.name}受到${hurt(actor, statOf(target, 'defense') * barbs)}點傷害。`;
    const drained = actor.hp <= 0 ? 0 : absorb(actor, dealt * (leech + leechOf(actor) + (suffers(target, 'control') ? passiveSum(actor, 'harvest') : 0)));
    if (drained > 0) {
      note += `${actor.name}吸取${drained}點氣血。`;
    }
    if (target.hp <= 0) return note;
    note += ignite(actor, target);
    const poison = passiveSum(actor, 'hitPoison');
    if (poison) note += addPoison(actor, target, poison);
    for (const { retaliate } of target.passives) {
      if (retaliate && !actor.control && rng.chance(retaliate.chance)) note += subdue(actor, retaliate.status, 1);
    }
    for (const { retaliateSlow } of target.passives) {
      if (!retaliateSlow || !rng.chance(retaliateSlow.chance)) continue;
      if (setModifier(actor, { source: 'retaliateSlow', stat: 'speed', value: retaliateSlow.value, roundsLeft: retaliateSlow.rounds })) note += `寒氣反侵，${actor.name}動作遲緩。`;
    }
    return note;
  }

  /** 神智迷亂時，這次攻擊可能打向自己；不論結果，迷亂都到此為止 */
  function strays(actor: Unit): boolean {
    const chance = actor.confused;
    actor.confused = 0;
    return chance > 0 && rng.chance(chance);
  }

  const shieldText = (absorbed: number) => (absorbed ? `召喚物擋下${absorbed}點。` : '');

  /** struck 為造成傷害的段數 */
  function applyEffect(actor: Unit, target: Unit, skill: Skill, effect: SkillEffect, struck = 1): string {
    const harmful = ['dot', 'poison', 'weaken', 'confuse', 'control', 'seal', 'expose', 'drainQi'].includes(effect.type) || (effect.type === 'modifier' && effect.target === 'enemy');
    if (harmful && target.sanctity > 0) return `${target.name}道心清明，不受影響。`;
    // 攝心：神識高過對方時，控制與削弱可能多留一回合
    const linger = passiveSum(actor, 'linger');
    const lingering = linger && ['weaken', 'modifier', 'control'].includes(effect.type) && harmful && statOf(actor, 'spirit') > statOf(target, 'spirit') && rng.chance(linger) ? 1 : 0;
    switch (effect.type) {
      case 'damage':
      case 'detonate':
      case 'burst':
      case 'bloodCost':
      case 'flare':
      case 'equalizeLife':
      case 'burnout':
      case 'collapse':
      case 'diceSword':
      case 'scatterStones':
      case 'shatterWard':
      case 'mirrorArt':
        return ''; // 傷害與代價在 useSkill 先行結算
      case 'summon':
        return summon(actor, effect.minion, effect.count, effect.potency, effect.deathBlast, effect.cover);
      case 'empower':
        actor.empowered = { value: effect.value, roundsLeft: effect.rounds };
        return '召喚物攻勢大盛。';
      case 'guard':
        actor.guarding = { value: effect.value, roundsLeft: effect.rounds };
        return `${actor.name}受到的傷害降低。`;
      case 'immune':
        actor.steady = effect.rounds;
        return `${actor.name}不受控制。`;
      case 'weaken':
        for (const stat of ['attack', 'defense', 'speed', 'spirit'] as const) {
          setModifier(target, { source: skill.id, stat, value: -effect.value, roundsLeft: effect.rounds + lingering });
        }
        return `${target.name}全屬性下降。`;
      case 'confuse':
        if (resists(target)) return `${target.name}不為所動。`;
        target.confused = effect.chance;
        target.afflictions += 1;
        reflect(target, (foe) => { if (foe.sanctity === 0) foe.confused = effect.chance; });
        return `${target.name}神智迷亂。`;
      case 'heal': {
        const amount = actor.stats.hp * effect.ratio * (1 + passiveSum(actor, 'healing') + ascendBonus(actor)) * vary(actor);
        if (skill.element === 'wood' && has(actor, 'noWoodHeal')) return '生機灌不進這副身子。';
        const healed = mend(actor, amount);
        if (lawOn(actor, 'decayingLife')) return '';
        const excess = effect.overflow && !has(actor, 'noShield') && !passiveSum(actor, 'overflow') ? Math.round((amount * passiveFactor(actor, 'healingReceivedFactor') * healFactor(actor) - healed) * shieldFactor(actor)) : 0;
        const before = actor.shield.amount;
        if (excess > 0) actor.shield.amount = Math.max(before, Math.min(Math.round(actor.stats.hp * balance.battle.overflowShield * shieldFactor(actor)), before + excess));
        return `回復${healed}點氣血。${actor.shield.amount > before ? `餘下的生機化為${actor.shield.amount - before}點護盾。` : ''}`;
      }
      case 'dot':
        if (resistsDots(target, effect.status)) return `${target.name}不受${STATUS_NAMES[effect.status]}侵蝕。`;
        if (effect.perHit && struck === 0) return '';
        for (let i = 0; i < (effect.perHit ? struck : 1); i++) {
          const burn = effect.status === 'burn';
          kindle(target, {
            source: skill.id, status: effect.status, amount: burn ? burnPower(actor, effect.power) : statOf(actor, 'attack') * effect.power, roundsLeft: effect.rounds,
          }, burn && has(actor, 'burnStack') ? Infinity : effect.stack);
        }
        return `${target.name}陷入${STATUS_NAMES[effect.status]}。`;
      case 'poison':
        if (effect.perHit && struck === 0) return '';
        return addPoison(actor, target, effect.stacks * (effect.perHit ? struck : 1), effect.potency);
      case 'modifier': {
        const receiver = effect.target === 'self' ? actor : target;
        // 噬陰一類的神通每施展一次就多疊一層
        const stacks = actor.innates?.some((innate) => innate.skill === skill && innate.when === 'feast') ? actor.fed.times : 1;
        if (!setModifier(receiver, { source: skill.id, stat: effect.stat, value: effect.value * stacks, roundsLeft: effect.rounds + lingering }, effect.target === 'self')) return `${receiver.name}行動如常。`;
        return `${receiver.name}${STAT_NAMES[effect.stat]}${effect.value > 0 ? '提升' : '下降'}。`;
      }
      case 'control': {
        // 神識低於對方時，控制較容易被抵抗
        const chance = effect.contest && statOf(actor, 'spirit') > statOf(target, 'spirit')
          ? 1
          : Math.min(1, Math.min(1, effect.chance + passiveSum(actor, 'control') + (ruleOn(target, 'controlChance') ?? 0)) * Math.min(1, statOf(actor, 'spirit') / statOf(target, 'spirit')) * (effect.grip ?? 1));
        const tries = effect.perHit ? struck : 1;
        if (tries === 0) return '';
        if (!rng.chance(1 - (1 - chance) ** tries)) return effect.chance === 1 ? `${target.name}以神識抵抗。` : '';
        return subdue(target, effect.status, effect.rounds + lingering);
      }
      case 'seal': {
        const rebuked = target.skills.length ? rebuke(target, '被封技') : '';
        if (rebuked) return rebuked;
        const sealed = sealOne(target, effect.rounds);
        if (!sealed) return '';
        target.afflictions += 1;
        reflect(target, (foe) => { if (foe.sanctity === 0) sealOne(foe, effect.rounds); });
        return `${target.name}的${sealed.name}被封住。`;
      }
      case 'initiative':
        actor.goesFirst = true;
        return `${actor.name}下回合必定先手。`;
      case 'cleanse':
        actor.dots = [];
        if (!has(target, 'stubbornPoison')) actor.poison = { stacks: 0, amount: 0 };
        actor.modifiers = actor.modifiers.filter((m) => m.value > 0);
        actor.seals.clear();
        actor.confused = 0;
        actor.exposed = { value: 0, roundsLeft: 0 };
        return actor.poison.stacks ? '負面狀態一掃而空，只有蝕骨之毒洗不去。' : '負面狀態一掃而空。';
      case 'ward':
        if (has(actor, 'noShield')) return '雷氣翻騰，護身靈光附不上身。';
        actor.wards = Math.min(balance.battle.maxWards, actor.wards + (effect.count ?? 1));
        actor.reprisal = Math.max(actor.reprisal, effect.reprisal ?? 0);
        return `${actor.wards > 1 ? `接下來${actor.wards}次` : '下一次'}攻擊將由替身承受。`;
      case 'freeCast':
        actor.freeCasts = effect.count;
        return `接下來${effect.count}門技法不耗靈力。`;
      case 'shield':
        if (has(actor, 'noShield')) return '雷氣翻騰，護盾附不上身。';
        actor.shield = { amount: Math.round((effect.basis === 'maxQi' ? actor.stats.qi : actor.stats.hp) * effect.ratio * shieldFactor(actor)), reflect: effect.reflect };
        return `${effect.reflect ? '劍氣' : '靈力'}化為護盾，可承受${actor.shield.amount}點傷害。`;
      case 'sanctity':
        actor.sanctity = effect.rounds;
        return '一切負面狀態都近不了身。';
      case 'rewind': {
        const past = actor.history[Math.max(0, actor.history.length - 1 - effect.rounds)]!;
        actor.hp = Math.max(actor.hp, past.hp);
        if (!isParched(actor) || past.qi < actor.qi) actor.qi = past.qi;
        return `光陰倒流，氣血回到${actor.hp}點。`;
      }
      case 'thriftBuff':
        actor.thrifty = { value: effect.value, roundsLeft: effect.rounds };
        return '技法所耗的靈力減少。';
      case 'hasteBuff':
        actor.hasty = { value: effect.value, roundsLeft: effect.rounds };
        return '技法冷卻加快。';
      case 'immuneControlOnce':
        actor.composed = true;
        return '心志如鐵，不受下一次控制。';
      case 'cleanseOne':
        return cleanseOne(actor);
      case 'rewindHp': {
        const { hp } = pastOf(actor, effect.roundsBack);
        const restored = Math.max(0, hp - actor.hp);
        actor.hp += restored;
        return restored ? `氣血回到${actor.hp}點。` : '';
      }
      case 'copyEnemyStrongestSkill':
        return strongestOf(actor, target) ? `看破了${target.name}最強的一門技法。` : `${target.name}沒有可以照搬的技法。`;
      case 'stealEnemyBuffAura':
        return stealAura(actor, target, effect.chance);
      case 'tribulationStrike': {
        const { stunChance, stunRounds } = effect.vsHigherOrEqual;
        return stageOf(target) >= stageOf(actor) && rng.chance(stunChance) ? subdue(target, 'stun', stunRounds) : '';
      }
      case 'pursue':
        return ''; // 追擊在 useSkill 最後結算
      case 'thorns':
        actor.thorns = { value: effect.value, roundsLeft: effect.rounds };
        return '周身勁力流轉，受擊時反震。';
      case 'expose':
        target.exposed = { value: Math.max(target.exposed.value, effect.value), roundsLeft: effect.rounds };
        target.afflictions += 1;
        reflect(target, (foe) => { if (foe.sanctity === 0) foe.exposed = { value: Math.max(foe.exposed.value, effect.value), roundsLeft: effect.rounds }; });
        return `${target.name}露出破綻。`;
      case 'renew':
        actor.renewing = { value: effect.ratio, roundsLeft: effect.rounds };
        return '生機綿綿不絕。';
      case 'drainQi': {
        if (unadorned(target)) return `${target.name}返樸歸真，靈力不動分毫。`;
        const drained = Math.min(target.qi, Math.round(target.stats.qi * effect.ratio));
        target.qi -= drained;
        return drained ? `${target.name}流失${drained}點靈力。` : '';
      }
      case 'restoreQi': {
        const gained = restoreQi(actor, effect.ratio);
        return gained ? `回復${gained}點靈力。` : '';
      }
      case 'mendMinions':
        for (const minion of covering(actor)) minion.hp = Math.min(minion.maxHp, minion.hp + Math.round(minion.maxHp * effect.ratio));
        return '召喚物傷勢好轉。';
      case 'forbidArts': {
        const from = rounds.length + 1;
        const until = rounds.length + effect.rounds;
        cage = { owner: actor, rule: effect, until, dealt: 0 };
        for (const unit of [actor, target]) unit.forbidden = { from, until };
        // 加速從這回合剩下的時間算起，要撐到牢籠消失
        if (effect.boost) setModifier(actor, { source: skill.id, stat: 'speed', value: effect.boost, roundsLeft: effect.rounds + 1 });
        return `接下來${effect.rounds}回合，牢中誰都施展不了技法。`;
      }
      case 'shiftAilment':
        return shiftAilments(actor, target, effect);
      case 'gatherMomentum':
        actor.momentum = effect;
        return '氣機凝而不發，只待下一擊。';
      case 'devour':
        return devour(actor, target, skill, effect);
      case 'shrinkStep':
        for (const [id, left] of actor.cooldowns) {
          if (id === skill.id) continue;
          if (left <= effect.value) actor.cooldowns.delete(id);
          else actor.cooldowns.set(id, left - effect.value);
        }
        return `其他技法的冷卻減少${effect.value}回合。`;
    }
  }

  /** 餵魔：自己與對方各有一門技法被吃掉，這一場不再回來 */
  function devour(actor: Unit, target: Unit, skill: Skill, { blood, keep }: Extract<WanderEffect, { type: 'devour' }>): string {
    const prey = target.skills.find(({ id }) => id === target.lastCast?.id);
    const fed = blood ? undefined : preyOf(actor, skill);
    if (!prey || target.hp <= 0 || !blood && !fed) return '';
    const eat = (unit: Unit, { id, name }: Skill) => {
      unit.skills = unit.skills.filter((other) => other.id !== id);
      unit.eaten.push(name);
    };
    const paid = blood ? `${actor.name}餵出${wither(actor, actor.stats.hp * blood)}點氣血` : `${actor.name}餵出了${fed!.name}`;
    if (fed) eat(actor, fed);
    if (target.sanctity > 0) return `${paid}，${target.name}道心清明，它咬不下去。`;
    eat(target, prey);
    const kept = keep && !actor.skills.some(({ id }) => id === prey.id);
    if (kept) actor.skills = [...actor.skills, prey];
    return `${paid}，它又咬走${target.name}的${prey.name}，這一場誰也要不回來${kept ? `，只有${actor.name}嘴裡還留著它的滋味` : ''}。`;
  }

  /** 封住第一門還沒被封的技法 */
  function sealOne(unit: Unit, lasting: number): Skill | undefined {
    const sealed = unit.skills.find((s) => !unit.seals.has(s.id));
    if (sealed) unit.seals.set(sealed.id, lasting);
    return sealed;
  }

  /** 此刻落在這個人身上的蝕靈煞氣，已扣去擋掉的部分 */
  function murkOn(unit: Unit): { drain: number; thin: number; feed: number } | undefined {
    const clouds = opponent(unit).passives.flatMap(({ murk }) => murk ?? []);
    if (!clouds.length || rounds.length <= (unit.lull ?? -1) || unit.sanctity > 0 || unadorned(unit)) return undefined;
    const open = 1 - (unit.shelter ?? 0);
    const sum = (key: 'drain' | 'thin' | 'feed') => clouds.reduce((total, cloud) => total + (cloud[key] ?? 0), 0);
    return { drain: sum('drain') * open, thin: Math.min(1, sum('thin') * open), feed: Math.min(1, sum('feed')) };
  }

  /** 煞氣每回合蝕去靈力；戰報只在開場說一次，之後看靈力條 */
  function erode(unit: Unit): void {
    const murk = murkOn(unit);
    if (!murk) return;
    const lost = Math.min(unit.qi, Math.round(unit.stats.qi * murk.drain));
    unit.qi -= lost;
    const foe = opponent(unit);
    foe.qi = Math.min(foe.stats.qi, foe.qi + Math.round(lost * murk.feed));
  }

  function restoreQi(unit: Unit, ratio: number): number {
    if (isParched(unit)) return 0;
    // 附在身上的怨魂會吃掉一半
    const eaten = arrayRule(opponent(unit), 'ghosts') && opponent(unit).array.count > 0 ? 0.5 : 1;
    const gained = Math.min(unit.stats.qi - unit.qi, Math.round(unit.stats.qi * ratio * eaten * (1 - (murkOn(unit)?.thin ?? 0))));
    unit.qi += gained;
    return gained;
  }

  /** 移花接木：屬性下降、封印、迷亂與破綻各算一項；持續傷害不佔項數，只轉一部分 */
  function shiftAilments(actor: Unit, target: Unit, { count, dotRatio, healEach = 0 }: Extract<WanderEffect, { type: 'shiftAilment' }>): string {
    let moved = 0;
    const immune = target.sanctity > 0;
    const take = (active: boolean, move: () => void) => {
      if (!active || moved >= count) return;
      moved += 1;
      move();
    };
    for (const source of new Set(actor.modifiers.filter(({ value }) => value < 0).map((m) => m.source))) {
      take(true, () => {
        const group = actor.modifiers.filter((m) => m.source === source && m.value < 0);
        actor.modifiers = actor.modifiers.filter((m) => !group.includes(m));
        for (const modifier of group) setModifier(target, modifier);
      });
    }
    for (const [id, left] of [...actor.seals]) {
      take(true, () => {
        actor.seals.delete(id);
        const victim = target.skills.find((s) => !target.seals.has(s.id));
        if (victim && !immune) target.seals.set(victim.id, left);
      });
    }
    take(actor.confused > 0, () => {
      if (!immune) target.confused = Math.max(target.confused, actor.confused);
      actor.confused = 0;
    });
    take(actor.exposed.value > 0, () => {
      if (!immune) target.exposed = actor.exposed;
      actor.exposed = { value: 0, roundsLeft: 0 };
    });
    for (const dot of actor.dots) {
      moved += 1;
      if (!resistsDots(target, dot.status)) target.dots = [...target.dots, { ...dot, source: `shift:${dot.source}`, amount: dot.amount * dotRatio }];
      dot.amount *= 1 - dotRatio;
    }
    actor.dots = actor.dots.filter(({ amount }) => amount > 0);
    const stacks = has(target, 'stubbornPoison') ? 0 : Math.ceil(actor.poison.stacks * dotRatio);
    if (stacks > 0) {
      moved += 1;
      const { amount } = actor.poison;
      actor.poison.stacks -= stacks;
      if (!immune && !target.passives.some((p) => p.poisonImmune || p.dotImmune)) {
        const { poison } = target;
        target.poison = { stacks: poison.stacks + stacks, amount: (poison.amount * poison.stacks + amount * stacks) / (poison.stacks + stacks) };
      }
    }
    if (moved === 0) return dispelOne(target);
    target.afflictions += immune ? 0 : 1;
    const healed = mend(actor, actor.stats.hp * healEach * moved);
    return `${moved}項負面狀態轉嫁到${target.name}身上。${healed ? `${actor.name}回復${healed}點氣血。` : ''}`;
  }

  /** 驅散一項增益，先挑最礙事的 */
  function dispelOne(unit: Unit): string {
    const best = unit.modifiers.filter(({ value }) => value > 0).sort((a, b) => b.value - a.value)[0];
    if (unit.shield.amount > 0) unit.shield = { amount: 0, reflect: 0 };
    else if (unit.wards > 0) unit.wards = unit.reprisal = 0;
    else if (unit.guarding.value > 0) unit.guarding = { value: 0, roundsLeft: 0 };
    else if (best) unit.modifiers = unit.modifiers.filter((modifier) => modifier !== best);
    else return '';
    return `${unit.name}的一項增益被驅散。`;
  }

  /** 擊碎護盾、護身與防禦增益，傳回有沒有破掉任何一項 */
  function shatter(unit: Unit): boolean {
    const hardened = unit.modifiers.filter(({ stat, value }) => stat === 'defense' && value > 0);
    const broken = unit.shield.amount > 0 || unit.wards > 0 || unit.guarding.value > 0 || hardened.length > 0;
    unit.shield = { amount: 0, reflect: 0 };
    unit.wards = 0;
    unit.reprisal = 0;
    unit.guarding = { value: 0, roundsLeft: 0 };
    unit.modifiers = unit.modifiers.filter((modifier) => !hardened.includes(modifier));
    return broken;
  }

  /** 擲骰定段數；運氣愈高，愈容易擲出高點 */
  function rollDice(unit: Unit, { max, least = 1, reroll }: Extract<WanderEffect, { type: 'diceSword' }>): number {
    const favor = Math.max(0.5, 1 + (unit.luck - 5) * balance.battle.diceLuck);
    const faces = Array.from({ length: max - least + 1 }, (_, i) => least + i);
    const roll = () => rng.weighted(faces, (face) => favor ** (face - 1));
    const first = roll();
    return first === max && reroll ? first + roll() : first;
  }

  /** 牢籠期滿：讓積下的拳腳一次還給對方 */
  function openCage(): void {
    if (!cage || rounds.length < cage.until) return;
    const { owner, rule, dealt } = cage;
    cage = null;
    player.forbidden = null;
    enemy.forbidden = null;
    if (!rule.finale || dealt === 0 || over()) return;
    const target = opponent(owner);
    const amount = hurt(target, dealt * rule.finale);
    say(owner.side, { type: 'attack', critical: false }, `牢籠崩散，積下的勁力一併湧向${target.name}，造成${amount}點傷害。`, { target: target.side, amount });
  }

  const pastOf = (unit: Unit, roundsBack: number) => unit.history[Math.max(0, unit.history.length - 1 - roundsBack)]!;

  /** 清除一個負面狀態，先挑最礙事的 */
  function cleanseOne(unit: Unit): string {
    const worst = unit.modifiers.filter(({ value }) => value < 0).sort((a, b) => a.value - b.value)[0];
    const sealed = [...unit.seals.keys()][0];
    if (unit.control) {
      const { name } = unit.control;
      unit.control = null;
      return `掙脫了${name}。`;
    }
    if (sealed) {
      unit.seals.delete(sealed);
      return '衝開了被封住的技法。';
    }
    if (unit.dots.length) return `化去${STATUS_NAMES[unit.dots.shift()!.status]}。`;
    if (unit.poison.stacks && !has(opponent(unit), 'stubbornPoison')) {
      unit.poison = { stacks: 0, amount: 0 };
      return '逼出體內的毒。';
    }
    if (unit.confused) {
      unit.confused = 0;
      return '神智復清。';
    }
    if (unit.exposed.value && !worst) {
      unit.exposed = { value: 0, roundsLeft: 0 };
      return '補上了破綻。';
    }
    if (!worst) return '';
    unit.modifiers = unit.modifiers.filter((modifier) => modifier !== worst);
    return `${STAT_NAMES[worst.stat]}恢復如常。`;
  }

  /** 對手最耗靈力的技法，此刻要用得出來；耗犧牲召喚物的不算 */
  const strongestOf = (actor: Unit, target: Unit): Skill | undefined =>
    target.skills.map(unconditioned).filter((skill) => !skill.effects.some(({ type }) => type === 'burst' || type === 'burnout') && worthCasting(actor, target, skill)).sort((a, b) => b.qiCost - a.qiCost)[0];

  /** 奪走對手一項功法或天賦在戰鬥中起作用的部分 */
  function stealAura(actor: Unit, target: Unit, chance: number): string {
    const movable = (passive: Passive) => Object.entries(passive).filter(([key]) => !SETTLED.includes(key as keyof Passive));
    const auras = target.passives.filter((passive) => movable(passive).length > 0);
    if (auras.length === 0 || !rng.chance(chance)) return '';
    const aura = rng.pick(auras);
    const moved = movable(aura);
    target.passives = target.passives.map((passive) =>
      (passive === aura ? Object.fromEntries(Object.entries(aura).filter(([key]) => !moved.some(([taken]) => taken === key))) : passive));
    actor.passives = [...actor.passives, Object.fromEntries(moved)];
    return `奪走了${target.name}一項功法的玄妙。`;
  }

  /** 無相魔宗的技法臨場決定屬性：隨機，或挑選剋制對方的一種 */
  function elementOf(skill: Skill, target: Unit): string {
    const mode = skill.effects.flatMap((e) => (e.type === 'damage' && e.element ? [e.element] : []))[0];
    if (!mode) return skill.element;
    const five = elements.filter((e) => !e.special);
    if (mode === 'random') return rng.pick(five).id;
    return five.reduce((best, e) => ((elementMultiplier(e.id, target.elements) - elementMultiplier(best.id, target.elements)) * (isInverted() ? -1 : 1) > 0 ? e : best)).id;
  }

  /** 替身擋下整次攻擊後碎裂 */
  function blocked(actor: Unit, target: Unit, name: string, action: BattleAction): boolean {
    if (isGated()) {
      say(actor.side, action, `${actor.name}以${name}攻來，門紋絲不動，沒有傷到${target.name}分毫。`);
      return true;
    }
    if (target.wards === 0 || keen) return false;
    target.wards -= 1;
    say(actor.side, action, `${actor.name}以${name}攻來，護身靈光為${target.name}擋下這一擊，應聲碎裂。`);
    if (target.reprisal && target.hp > 0) {
      const { amount, critical, absorbed } = strike(target, actor, target.reprisal, null);
      if (target.wards === 0) target.reprisal = 0;
      say(target.side, { type: 'attack', critical }, `碎裂的替身反撲${actor.name}${critical ? '，正中要害' : ''}，造成${amount}點傷害。${shieldText(absorbed)}`, { target: actor.side, amount });
    }
    return true;
  }

  /** 御劍追擊：攻擊之後再補一劍，追擊本身不會再觸發追擊 */
  function pursue(actor: Unit, target: Unit, certain = false, streak = 1): void {
    keen = 0;
    if (target.hp <= 0 || isGated()) return;
    const chance = passiveSum(actor, 'pursuit');
    if (!certain && (chance <= 0 || !rng.chance(chance))) return;
    const { amount, critical, absorbed } = strike(actor, target, balance.battle.pursuitPower, 'sword', 0, 0, undefined, has(actor, 'pursuitCritical') ? 1 : 0);
    const drained = absorb(actor, amount * (leechOf(actor) + passiveSum(actor, 'pursuitLeech')));
    const embers = ruleOf(actor, 'pursuitBurn');
    const lit = embers !== undefined && amount > 0 && target.hp > 0 && !resistsDots(target, 'burn');
    if (lit) kindle(target, { source: 'pursuit', status: 'burn', amount: burnPower(actor, embers.power), roundsLeft: embers.rounds });
    say(actor.side, { type: 'attack', critical }, `${actor.name}御劍追擊${critical ? '，正中要害' : ''}，造成${amount}點傷害。${shieldText(absorbed)}${drained ? `${actor.name}吸取${drained}點氣血。` : ''}${lit ? `${target.name}陷入灼燒。` : ''}`, { target: target.side, amount });
    if (amount > 0) landed(actor, target, 1);
    const tombs = arrayRule(actor, 'tombs');
    if (tombs && actor.array.count > 0 && streak === 1 && !over()) rally(actor, target, tombs.power, `${tombs.name}一動，${actor.array.count}柄斷劍跟著追了上去`);
    const chain = passiveSum(actor, 'pursuitChain');
    if (chain && streak < balance.battle.maxPursuitChain && !over() && rng.chance(chain)) pursue(actor, target, true, streak + 1);
  }

  /** 這一劍不耗靈力 */
  const onSword = (actor: Unit, skill: Skill): boolean => actor.freeSwords > 0 && skill.element === 'sword' && !isInnate(actor, skill);
  const priceOf = (actor: Unit, skill: Skill): number => (actor.freeCasts > 0 || onSword(actor, skill) || actor.hexagram === 'lucky' || (actor.momentum && isOffensive(skill) && !isInnate(actor, skill)) ? 0 : Math.round(actor.stats.qi * skill.qiCost * (1 - passiveSum(actor, 'thrift')) * (1 - actor.thrifty.value) * passiveFactor(actor, 'qiCostFactor') * (isInnate(actor, skill) ? 1 : ruleOn(actor, 'qiCostFactor') ?? 1)));

  /** 血海付得起這份靈力時要取多少血；沒有血海或不夠時為 0 */
  const seaFor = (actor: Unit, skill: Skill): number => {
    const blood = arrayRule(actor, 'sea') ? Math.round((priceOf(actor, skill) / actor.stats.qi) * actor.stats.hp * balance.battle.seaPrice) : 0;
    return blood <= actor.array.pool ? blood : 0;
  };
  const costOf = (actor: Unit, skill: Skill): number => (seaFor(actor, skill) ? 0 : priceOf(actor, skill));

  /** 靈力不足時要以多少氣血補上 */
  const bloodFor = (actor: Unit, skill: Skill): number => {
    const cost = costOf(actor, skill);
    // 竭澤之人傾盡餘力也能施放，只要還剩一半
    if (ruleOf(actor, 'drought') && actor.qi * 2 >= cost) return 0;
    return Math.round((Math.max(0, cost - actor.qi) / actor.stats.qi) * actor.stats.hp);
  };

  /** 靈力夠用，或能以氣血補上而不傷根本 */
  function affordable(actor: Unit, skill: Skill): boolean {
    const blood = bloodFor(actor, skill);
    if (blood === 0) return true;
    // 拿精血換回復或護身得不償失，只有攻勢值得
    const offensive = isOffensive(skill) || skill.effects.some(({ type }) => type === 'summon');
    return has(actor, 'castWithHpWhenOom') && offensive && actor.hp - blood >= actor.stats.hp * balance.battle.bloodReserve.qi;
  }

  /** 五行逆轉：受剋制的技法所傷時，反彈傷害並回復靈力 */
  function reverse(actor: Unit, target: Unit, dealt: number): string {
    const rule = target.passives.flatMap(({ reversed }) => reversed ?? [])[0];
    if (!rule || target.hp <= 0) return '';
    restoreQi(target, rule.qi);
    return `五行逆轉，${actor.name}反受${hurt(actor, dealt * rule.reflect)}點傷害。`;
  }

  /** gratis 為照搬對手的技法，不耗靈力也不佔冷卻 */
  function useSkill(actor: Unit, target: Unit, skill: Skill, gratis = false): void {
    const paid = gratis ? 0 : Math.min(actor.qi, costOf(actor, skill));
    if (!gratis) {
      const blood = bloodFor(actor, skill);
      actor.array.pool -= seaFor(actor, skill);
      actor.qi -= paid;
      actor.hp = Math.max(1, actor.hp - blood);
      if (blood > 0) forge(actor);
      if (actor.freeCasts === 0 && onSword(actor, skill)) actor.freeSwords -= 1;
      if (!isInnate(actor, skill)) actor.freeCasts = Math.max(0, actor.freeCasts - 1);
      const hastened = Math.max(0, skill.cooldown - Math.floor(passiveSum(actor, 'haste')));
      const cooldown = Math.max(Math.min(1, hastened), hastened - passiveSum(actor, 'swift') - actor.hasty.value - Math.floor(actor.severed / (ruleOf(actor, 'heads')?.every ?? Infinity)));
      if (!(actor.array.swift && arrayRule(actor, 'storm')?.full)) actor.cooldowns.set(skill.id, cooldown + 1 + (isInnate(actor, skill) ? 0 : ruleOn(actor, 'cooldown') ?? 0));
    }
    if (!gratis && !isInnate(actor, skill) && intercepted(actor, target, skill)) return;
    if (!gratis && !isInnate(actor, skill) && has(target, 'eludeFirst') && !target.eluded) {
      target.eluded = true;
      say(actor.side, { type: 'skill', skillId: skill.id, hits: 0, critical: false }, `${actor.name}施展${skill.name}，${target.name}早已看在眼裡，這一招落了空。`);
      return;
    }
    if (!gratis && !isInnate(actor, skill) && signatureRule(target, 'brush') && target.trove.rewrite === 0 && statOf(target, 'spirit') > statOf(actor, 'spirit')) {
      target.trove.rewrite = signatureRule(target, 'brush')!.every;
      say(null, { type: 'shift' }, `${target.name}提起無墨的筆，在半空添了一劃。${actor.name}的${skill.name}到了手邊，只剩尋常一擊。`);
      normalAttack(actor, target);
      return;
    }
    const mirror = effectOf(skill, 'mirrorArt');
    if (mirror) {
      const { lastCast } = target;
      if (lastCast && !effectOf(lastCast, 'mirrorArt') && !effectOf(lastCast, 'burnout') && worthCasting(actor, target, lastCast)) {
        const { boost = 0, seal } = mirror;
        if (seal && target.sanctity === 0) target.seals.set(lastCast.id, seal);
        say(actor.side, { type: 'skill', skillId: skill.id, hits: 0, critical: false }, `${actor.name}施展${skill.name}，照見了${target.name}的${lastCast.name}${seal ? '，並將它封住' : ''}。`);
        useSkill(actor, target, { ...lastCast, effects: lastCast.effects.map((effect) => (effect.type === 'damage' ? { ...effect, power: effect.power * (1 + boost) } : effect)) }, true);
        return;
      }
      skill = { ...skill, effects: [{ type: 'damage', power: mirror.power, hits: 1 }, ...skill.effects.filter((effect) => effect !== mirror)] };
    }
    if (!gratis && !isInnate(actor, skill)) actor.lastCast = unconditioned(skill);
    const offensive = isOffensive(skill);
    const surge = offensive && !isInnate(actor, skill) ? actor.momentum : null;
    if (surge) actor.momentum = null;
    // 斷鋒墜存滿的劍意，全數灌進這一擊
    const need = ruleOf(actor, 'edge')?.need;
    const honed = offensive && !gratis && !isInnate(actor, skill) && need !== undefined && actor.edge >= need;
    if (honed) actor.edge = 0;
    const scatter = effectOf(skill, 'scatterStones');
    if (scatter) {
      const cost = scatterCost(actor, scatter.stones);
      actor.scattered.spent += cost;
      actor.scattered.refund += Math.floor(cost * (scatter.refund ?? 0));
    }
    for (const effect of skill.effects) {
      if (effect.type === 'bloodCost') {
        const cost = actor.burnout ? 0 : Math.round(actor.stats.hp * effect.ratio);
        const drawn = Math.min(actor.array.pool, cost);
        actor.array.pool -= drawn;
        const before = actor.hp;
        actor.hp = Math.max(1, actor.hp - (cost - drawn));
        enflame(actor, before - actor.hp);
      }
      if (effect.type === 'burnout') {
        const share = (actor.hp - 1) / actor.stats.hp;
        actor.hp = 1;
        actor.burnout = { until: rounds.length + effect.rounds, attack: effect.attack + effect.blood * share };
        actor.boil = ruleOf(actor, 'boil')?.max ?? actor.boil;
        aftershock += `${actor.name}把剩下的血一次燒盡，接下來${effect.rounds}回合，誰也放不倒他。`;
      }
      if (effect.type === 'bloodCost') forge(actor);
    }
    const stray = offensive && strays(actor);
    if (stray) target = actor;
    const titan = offensive && skill.element === 'body' && !stray;
    if (titan) quell(actor, target);
    const breaker = stray ? undefined : effectOf(skill, 'shatterWard');
    const broken = breaker && target.hp > 0 ? shatter(target) : false;
    if (offensive && !stray && blocked(actor, target, skill.name, { type: 'skill', skillId: skill.id, hits: 0, critical: false })) return;
    const nullified = offensive && !stray && target.nullify?.wait === 0;
    if (nullified) target.nullify!.wait = target.nullify!.every;
    const element = elementOf(skill, target);
    const alternated = actor.lastElement && actor.lastElement !== element;
    const heavy = (skill.originalCooldown ?? skill.cooldown) >= balance.battle.heavyCooldown;
    const extra = (heavy ? passiveSum(actor, 'heavySkill') : 0) + (actor.lastElement === element ? passiveSum(actor, 'focus') : 0) + (actor.hexagram === 'lucky' ? ruleOf(actor, 'augury')?.power ?? 0 : 0) +
      (isInnate(actor, skill) ? 0 : passiveSum(actor, 'skillDamage')) +
      (alternated ? passiveSum(actor, 'alternate') : 0) + (surge?.power ?? 0);
    if (offensive) {
      if (alternated) restoreQi(actor, passiveSum(actor, 'alternateQiRestore'));
      actor.lastElement = element;
    }
    let total = 0;
    let hits = 0;
    let critical = false;
    let absorbed = 0;
    let leech = 0;
    let pursuits = 1;
    let dodges = 0;
    let struck = 0;
    /** 連擊技法的最後一段打中了 */
    let combo = false;
    let aside = '';
    const land = (result: Strike) => {
      total += result.amount;
      absorbed += result.absorbed;
      if (result.dodged) dodges += 1;
      if (result.amount > 0) struck += 1;
      critical ||= result.critical;
      hits += 1;
    };
    const cleaving = pierce(surge?.ignoreDefense ?? 0, heavy ? passiveSum(actor, 'heavyPierce') : 0);
    const hit = (power: number, bonus: number, ignoreDefense = 0, sense?: boolean, sharp = 0): Strike =>
      strike(actor, target, power, element, bonus, pierce(ignoreDefense, cleaving), sense, surge?.critical || honed ? 1 : sharp);
    const remembered = target.familiar.has(skill.id) ? passiveSum(target, 'temperedBone') : 0;
    const recited = target !== actor && (target.array.casts.get(skill.id) ?? 0) > 1 ? arrayRule(target, 'diamond')?.cut ?? 0 : 0;
    dampened = pierce(remembered, recited);
    sweeping = titan && actor.tier > 0 ? ruleOf(actor, 'colossus')?.sweep ?? 0 : 0;
    for (const effect of nullified ? [] : skill.effects) {
      if (effect.type === 'collapse') land(hit(effect.power * actor.tier, extra, effect.ignoreDefense));
      if (effect.type === 'detonate' && target.poison.stacks > 0) {
        land(hit(effect.power * target.poison.stacks, extra));
        target.poison.stacks = Math.ceil(target.poison.stacks * (effect.keep ?? 0.5));
      }
      if (effect.type === 'burst') {
        const victim = covering(actor).reduce((best, m) => ((effect.basis === 'hp' ? m.hp > best.hp : m.hp < best.hp) ? m : best));
        actor.minions = actor.minions.filter((m) => m !== victim);
        bury(actor);
        const force = (effect.basis === 'hp' ? victim.hp : victim.maxHp) * effect.ratio * (1 + passiveSum(actor, 'minionPower')) * vary(actor);
        land({ amount: smite(actor, target, force), critical: false, absorbed: 0 });
      }
      if (effect.type === 'rewindHp') {
        const suffered = actor.taken - pastOf(actor, effect.roundsBack).taken;
        if (suffered > 0) land({ amount: hurt(target, suffered * effect.reflectDamageTakenRatio), critical: false, absorbed: 0 });
      }
      if (effect.type === 'tribulationStrike') {
        const gap = stageOf(target) - stageOf(actor);
        const { enemyPower, bonusPowerPerStageGap } = effect.vsHigherOrEqual;
        land(strike(actor, target, gap >= 0 ? enemyPower + bonusPowerPerStageGap * gap : effect.vsLower.enemyPower, element, 0, effect.ignoreDefense));
      }
      if (effect.type === 'equalizeLife') {
        const [own, other] = [actor.hp / actor.stats.hp, target.hp / target.stats.hp];
        const mean = (own + other) / 2;
        const lost = Math.max(0, Math.round(Math.min(other - mean, effect.cap) * target.stats.hp));
        target.hp -= lost;
        target.taken += lost;
        const gained = mend(actor, (mean - own) * actor.stats.hp);
        if (gained) aside += `${actor.name}的氣血回升${gained}點。`;
        land({ amount: lost, critical: false, absorbed: 0 });
      }
      if (effect.type === 'diceSword') {
        const roll = rollDice(actor, effect);
        for (let i = 0; i < roll && target.hp > 0; i++) land(hit(effect.power, extra));
        if (roll === 1 && !gratis) {
          actor.qi += paid;
          actor.cooldowns.delete(skill.id);
          aside += '只擲出一點，這一劍不算，靈力與冷卻一併收回。';
        }
      }
      if (effect.type === 'flare' && target.hp > 0) {
        const { status, ratio } = effect;
        const pain = status === 'poison' ? target.poison.stacks * target.poison.amount : target.dots.filter((dot) => dot.status === status).reduce((sum, { amount }) => sum + amount, 0);
        if (pain > 0) {
          const amount = hurt(target, pain * ratio * (1 + weaknessTo(target, status)));
          if (status === 'burn') actor.trove.embers += amount * (signatureRule(actor, 'cauldron')?.share ?? 0);
          total += amount;
          hits = Math.max(hits, 1);
          aside += `${status === 'poison' ? '毒' : STATUS_NAMES[status]}性提前發作，損失${amount}點氣血。`;
        }
      }
      if (effect.type !== 'damage') continue;
      leech += (effect.leech ?? 0) + (effect.sense || mindful(actor) ? passiveSum(actor, 'soulLeech') : 0);
      // 血燒滾了，一拳拆成幾拳
      const split = titan && effect.hits === 1 ? seething(actor)?.split ?? 1 : 1;
      const power = ((effect.power + (effect.perTier ?? 0) * actor.tier) * (1 + (effect.lastStand ?? 0) * missing(actor)) + ((effect.bodyPower ?? 0) * actor.stats.hp + (effect.defensePower ?? 0) * statOf(actor, 'defense')) / actor.stats.attack) / split;
      const extraHit = effect.hits > 1 && rng.chance(passiveSum(actor, 'extraHit')) ? 1 : 0;
      const tide = tideOf(actor);
      const opening = effect.exploit && suffers(target, effect.exploit.against) ? effect.exploit.bonus : 0;
      const lone = element === 'sword' && effect.hits === 1;
      for (let i = 0; i < effect.hits * split + extraHit && target.hp > 0; i++) {
        const result = hit(power, extra + opening + passiveSum(actor, 'swell') * i, pierce(effect.ignoreDefense ?? 0, lone ? passiveSum(actor, 'singleSword') : 0), effect.sense || undefined, effect.critical);
        land(result);
        combo = effect.hits > 1 && result.amount > 0;
        if (result.amount === 0 || stray) continue;
        restoreQi(actor, passiveSum(actor, 'qiOnHit'));
        if (effect.qiPerHit) restoreQi(actor, effect.qiPerHit);
        if (effect.rend && target.hp > 0) {
          const { value, max, rounds: lasting } = effect.rend;
          const source = `rend:${skill.id}`;
          const before = target.modifiers.find((m) => m.source === source)?.value ?? 0;
          setModifier(target, { source, stat: 'defense', value: Math.max(-max, before - value), roundsLeft: lasting });
        }
      }
      if (tide?.high && target.hp > 0) {
        land(hit(power * tide.power, extra + opening, effect.ignoreDefense, effect.sense || undefined, effect.critical));
        aside += '潮頭又推來一浪。';
      }
      if (effect.pursueEach || (effect.hits > 1 && has(actor, 'pursuitEach'))) pursuits = effect.hits;
      const drain = effect.sense ? passiveSum(actor, 'soulDrain') : 0;
      if (drain && !stray) {
        const before = target.modifiers.find((m) => m.source === 'soulDrain')?.value ?? 0;
        setModifier(target, { source: 'soulDrain', stat: 'spirit', value: Math.max(-balance.battle.maxSoulDrain, before - drain), roundsLeft: 3 });
      }
    }
    if (recited && struck > 0) aside += `${target.name}已受過這一招，陣中金光化去一截。`;
    if (remembered && struck > 0) aside += `${target.name}的骨頭記得這一招，傷害減半。`;
    dampened = 0;
    sweeping = 0;
    if (effectOf(skill, 'collapse')) actor.tier = actor.growth = 0;
    if (struck > 0) target.familiar.add(skill.id);
    const multiplier = relationNow(actor, element, target);
    const evaded = offensive && hits > 0 && dodges === hits;
    const chosen = element === skill.element ? '' : `，化為${elementName(element)}行`;
    const parts = [`${actor.name}施展${skill.name}${chosen}${stray ? '，卻打向了自己' : ''}`];
    if (evaded) parts.push(`，${missText(actor, target)}`);
    else if (hits > 0) {
      const relation = multiplier > 1.05 ? '，五行相剋' : multiplier < 0.95 ? '，五行受制' : '';
      parts.push(`${hits > 1 ? `，連擊${hits}次` : ''}${relation}${critical ? '，正中要害' : ''}，造成${total}點傷害${dodges ? `，其中${dodges}擊落空` : ''}`);
    }
    const lasting = target.hp > 0 && !stray && !evaded
      ? [...new Set(skill.effects.map((effect) => applyEffect(actor, target, skill, effect, struck)))].join('')
      : '';
    const jolts = total > 0 && !stray && target.hp > 0 ? pierce(passiveSum(actor, 'paralyze'), combo ? passiveSum(actor, 'comboParalyze') : 0) : 0;
    const jolt = jolts && rng.chance(jolts) ? subdue(target, 'paralyze', 1) : '';
    const reversal = stray || multiplier <= 1 || total === 0 ? '' : reverse(actor, target, total);
    const opened = broken ? `${target.name}的護體之法應指而碎。${breaker!.stunRounds && target.hp > 0 ? subdue(target, 'stun', breaker!.stunRounds) : ''}` : '';
    if (hits > 0 && offensive && !stray && !gratis && !critical && !isInnate(actor, skill)) hone(actor);
    const notes = (honed ? '斷鋒墜上的劍意盡數出鞘。' : '') + (nullified ? `${target.name}萬法不侵，傷害盡數化去。` : '') + shieldText(absorbed) + aside + opened + lasting + jolt + (offensive && !stray && !evaded ? aftermath(actor, target, total, leech) : '') + reversal;
    say(actor.side, { type: 'skill', skillId: skill.id, hits, critical }, `${parts.join('')}。${notes}`, hits > 0 ? { target: target.side, amount: total } : undefined);
    if (struck > 0 && !stray) landed(actor, target, struck);
    if (!offensive || stray || over()) return;
    for (let i = 0; i < pursuits; i++) pursue(actor, target, skill.effects.some((effect) => effect.type === 'pursue'));
  }

  /** 斷鋒墜：沒有暴擊的攻擊，把不甘存成劍意 */
  function hone(unit: Unit): void {
    const need = ruleOf(unit, 'edge')?.need;
    if (need) unit.edge = Math.min(need, unit.edge + 1);
  }

  function normalAttack(actor: Unit, target: Unit): void {
    const stray = strays(actor);
    if (stray) {
      const { amount, critical } = strike(actor, actor, attackPower(actor), null);
      say(actor.side, { type: 'attack', critical }, `${actor.name}神智迷亂，${actor.attackName}打在自己身上，造成${amount}點傷害。`, { target: actor.side, amount });
      return;
    }
    quell(actor, target);
    if (blocked(actor, target, actor.attackName, { type: 'attack', critical: false })) return;
    const caged = cage && isForbidden(actor) ? cage : null;
    const fervor = caged?.owner === actor ? 1 + (caged.rule.boost ?? 0) : 1;
    const plain = ruleOf(actor, 'simplicity');
    const empty = plain ? actor.emptySlots ?? 0 : 0;
    const dry = actor.qi <= 0 ? ruleOf(actor, 'drought') : undefined;
    const force = attackPower(actor) * fervor * (1 + (plain?.power ?? 0) * empty) * (1 + (dry?.power ?? 0));
    const through = Math.min(balance.battle.maxPierce, pierce((plain?.ignoreDefense ?? 0) * empty, dry?.ignoreDefense ?? 0));
    sweeping = actor.tier > 0 ? ruleOf(actor, 'colossus')?.sweep ?? 0 : 0;
    const blows = [strike(actor, target, force, null, 0, through)];
    if (unadorned(actor) && target.hp > 0) blows.push(strike(actor, target, force * plain!.again, null, 0, through));
    const again = seething(actor)?.again;
    if (again && target.hp > 0) blows.push(strike(actor, target, force * again, null, 0, through));
    sweeping = 0;
    const damage = blows.reduce((sum, { amount }) => sum + amount, 0);
    const absorbed = blows.reduce((sum, blow) => sum + blow.absorbed, 0);
    const critical = blows.some((blow) => blow.critical);
    const dodged = blows.every((blow) => blow.dodged);
    if (!critical) hone(actor);
    if (caged) caged.dealt += damage;
    if (dodged) {
      say(actor.side, { type: 'attack', critical }, `${actor.name}以${actor.attackName}攻來，${missText(actor, target)}。`);
      return;
    }
    let note = shieldText(absorbed);
    if (target.hp > 0) {
      for (const { attackPoison } of actor.passives) if (attackPoison) note += addPoison(actor, target, attackPoison);
      const slows = actor.passives.flatMap(({ attackSlow }) => attackSlow ?? []);
      if (slows.length) {
        const value = slows.reduce((sum, slow) => sum + slow.value, 0);
        setModifier(target, { source: 'attackSlow', stat: 'speed', value, roundsLeft: Math.max(...slows.map(({ rounds }) => rounds)) });
        if (!has(target, 'slowImmune')) note += `${target.name}動作遲緩。`;
      }
    }
    note += aftermath(actor, target, damage, mindful(actor) ? passiveSum(actor, 'soulLeech') : 0);
    say(actor.side, { type: 'attack', critical }, `${actor.name}以${dry ? '乾涸氣勁' : actor.attackName}${blows.length > 1 ? `連擊${blows.length > 2 ? '三' : '兩'}次` : '攻擊'}${critical ? '，正中要害' : ''}，造成${damage}點傷害。${note}`, { target: target.side, amount: damage });
    landed(actor, target, blows.filter(({ amount }) => amount > 0).length);
    pursue(actor, target);
  }

  /** 劍陣隨主人出手，主人受制時也不會停；每回合多一柄劍 */
  function formationActs(actor: Unit): void {
    const { formation } = actor;
    if (!formation || isGated()) return;
    const target = opponent(actor);
    const { rule, blades } = formation;
    const { amount, critical, absorbed } = strike(actor, target, rule.power * blades, 'sword');
    formation.blades = Math.min(rule.max, blades + 1);
    say(actor.side, { type: 'formation', blades }, `${rule.name}轉動，${blades}道劍光齊落${critical ? '，正中要害' : ''}，造成${amount}點傷害。${shieldText(absorbed)}`, { target: target.side, amount });
  }

  /** 陣中幾道劍或幾柄戈一起落下，合成一行 */
  function rally(unit: Unit, foe: Unit, power: number, words: string, element = 'sword', leech = 0): void {
    const count = unit.array.count;
    let total = 0;
    let absorbed = 0;
    for (let i = 0; i < count && foe.hp > 0; i++) {
      const blow = strike(unit, foe, power, element);
      total += blow.amount;
      absorbed += blow.absorbed;
    }
    const drained = leech ? absorb(unit, total * leech) : 0;
    say(unit.side, { type: 'array', element }, `${words}，造成${total}點傷害。${shieldText(absorbed)}${drained ? `${unit.name}吸取${drained}點氣血。` : ''}`, { target: foe.side, amount: total });
  }

  /** 攻擊命中之後，水位、劍痕與情絲各自累積 */
  function landed(actor: Unit, target: Unit, times: number): void {
    if (actor === target || isGated()) return;
    for (const unit of [actor, target]) if (ruleOf(unit, 'colossus')) unit.growth += 1;
    if (arrayRule(actor, 'flood')) actor.array.count += times;
    const scars = arrayRule(actor, 'scars');
    if (scars) actor.array.count = Math.min(scars.max, actor.array.count + times);
    if (arrayRule(target, 'threads')) target.array.count += 1;
  }

  /** 對方的陣法攔下這一招；傳回 true 表示這門技法不必再結算。靈力與冷卻已經付過 */
  function intercepted(actor: Unit, target: Unit, skill: Skill): boolean {
    const { array } = target;
    const uses = (array.casts.get(skill.id) ?? 0) + 1;
    array.casts.set(skill.id, uses);
    const plain: BattleAction = { type: 'skill', skillId: skill.id, hits: 0, critical: false };
    const scars = arrayRule(target, 'scars');
    if (scars?.full && array.count >= scars.max) {
      say(actor.side, plain, `${actor.name}正要施展${skill.name}，四面的劍痕忽然都亮了。`);
      rally(target, actor, scars.power, `${scars.name}合攏，${array.count}道劍痕同時斬落，${skill.name}斷在半途`);
      array.count = 0;
      return true;
    }
    const delay = arrayRule(target, 'delay');
    if (delay && array.cue && !array.ice && actor.sanctity === 0) {
      array.cue = false;
      array.ice = { skillId: skill.id, due: rounds.length + delay.rounds, cracked: false };
      say(actor.side, plain, `${actor.name}施展${skill.name}，招式剛離手便凍在半空，一動也不動。`);
      return true;
    }
    const diamond = arrayRule(target, 'diamond');
    if (diamond?.full && uses > 2 && isOffensive(skill)) {
      array.sure = true;
      say(actor.side, plain, `${actor.name}第${uses}次施展${skill.name}，${target.name}合掌不動，招式碰到金光便散了。`);
      return true;
    }
    const taint = arrayRule(target, 'taint');
    if (taint && uses > 1 && actor.sanctity === 0) {
      const amount = hurt(actor, statOf(target, 'attack') * taint.power * (uses - 1) * vary(target));
      if (taint.full && uses > 2) array.held.push(skill.id);
      say(null, { type: 'array', element: 'poison' }, `${skill.name}早已染了毒，${actor.name}才一運氣，毒便順著經脈倒流，損失${amount}點氣血。${array.held.includes(skill.id) ? '這門技法從此爛在手裡。' : ''}`, { target: actor.side, amount });
      if (over()) return true;
    }
    if (arrayRule(target, 'shadow')) array.echo = { skillId: skill.id, round: rounds.length };
    return false;
  }

  /** 陣法自己出手的時候：虛影把學來的招式打回去 */
  function arrayActs(unit: Unit): void {
    const shadow = arrayRule(unit, 'shadow');
    if (!shadow || isGated()) return;
    const foe = opponent(unit);
    const { echo } = unit.array;
    const learnt = echo && echo.round < rounds.length ? foe.skills.find(({ id }) => id === echo.skillId) : undefined;
    const idle = !echo && shadow.full && rounds.length > 1 ? unit.lastCast ?? undefined : undefined;
    const copied = learnt ?? idle;
    if (learnt) unit.array.echo = null;
    if (!copied) return;
    const faint = dilute(copied, shadow.share);
    if (!faint.effects.length || !worthCasting(unit, foe, unconditioned(faint))) return;
    say(null, { type: 'shift' }, learnt ? `${unit.name}的虛影抬起手，姿勢與${foe.name}方才一模一樣。` : `${foe.name}沒有出招，虛影便照著${unit.name}的樣子又來了一次。`);
    const { lastElement } = unit;
    useSkill(unit, foe, faint, true);
    unit.lastElement = lastElement;
  }

  /** 回合開始時，陣法的節拍 */
  function openArray(unit: Unit): void {
    const { array } = unit;
    const foe = opponent(unit);
    const now = rounds.length;
    const halberds = arrayRule(unit, 'halberds');
    if (halberds) array.count = Math.min(halberds.max, array.count + 1);
    const vines = arrayRule(unit, 'vines');
    if (vines && now % vines.every === 0 && foe.sanctity === 0) {
      const caught = foe.skills.filter(({ id }) => !foe.seals.has(id) && !array.held.includes(id)).sort((a, b) => Number(foe.cooldowns.has(a.id)) - Number(foe.cooldowns.has(b.id)) || b.qiCost - a.qiCost).slice(0, vines.slots);
      for (const { id } of caught) {
        foe.seals.set(id, vines.rounds);
        array.held.push(id);
      }
      if (caught.length) {
        foe.afflictions += 1;
        say(null, { type: 'array', element: 'wood' }, `${vines.name}中藤蔓暴長，纏死了${foe.name}的${caught.map(({ name }) => name).join('與')}。`);
      }
    }
    const suns = arrayRule(unit, 'suns');
    if (suns && array.count < 3 && now % suns.every === 0) {
      array.count += 1;
      say(null, { type: 'array', element: 'fire' }, `天邊升起第${array.count}輪烈日，${foe.name}的影子又短了一截。`);
    }
    const delay = arrayRule(unit, 'delay');
    if (delay && array.ice && (array.ice.cracked || array.ice.due <= now)) {
      const { skillId, cracked } = array.ice;
      const skill = foe.skills.find(({ id }) => id === skillId);
      array.ice = null;
      if (skill && cracked) say(null, { type: 'array', element: 'ice' }, `凍在半空的${skill.name}裂了一道縫，碎成一地冰屑。`);
      else if (skill) {
        // 召喚物散了、條件變了，遲來的這一招可能已經無處可落
        const late = worthCasting(foe, unit, unconditioned(skill));
        say(null, { type: 'shift' }, late ? `半空的冰化開了，遲來的${skill.name}這才落下。` : `半空的冰化開了，遲來的${skill.name}已無處可落。`);
        if (late) useSkill(foe, unit, dilute(skill, delay.keep), true);
      }
      if (over()) return;
    }
    if (delay && now % delay.every === 0) array.cue = true;
    const crucible = arrayRule(unit, 'crucible');
    if (crucible) smelt(unit, crucible);
    const stars = arrayRule(unit, 'stars');
    if (stars && now % stars.every === 0 && foe.skills.length > 1 && foe.sanctity === 0 && statOf(unit, 'spirit') > statOf(foe, 'spirit')) {
      array.cue = true;
      const { amount, absorbed } = strike(unit, foe, stars.power, null, 0, 0, true);
      say(null, { type: 'array', element: 'mind' }, `${stars.name}挪動一格，星光落在${foe.name}身上，造成${amount}點傷害。他眼前的路只剩最窄的一條。${shieldText(absorbed)}`, { target: foe.side, amount });
      if (over()) return;
    }
    const ghosts = arrayRule(unit, 'ghosts');
    if (ghosts && now % ghosts.every === 0 && countOf(unit, 'wraith') === 0) {
      summon(unit, 'wraith', 1, ghosts.might);
      array.seen = countOf(unit, 'wraith');
      say(null, { type: 'recover', side: unit.side }, `陣旗一晃，又有一縷怨魂飄到${unit.name}身側。`);
    }
  }

  /** 八荒煉天：先煉自己的病，再煉對方的福，都沒有便抽他的靈力 */
  function smelt(unit: Unit, { need, drain, full, name }: Extract<ArrayRule, { type: 'crucible' }>): void {
    const { array } = unit;
    const foe = opponent(unit);
    let fuel = cleansable(unit, has(foe, 'stubbornPoison')) ? cleanseOne(unit) : '';
    if (!fuel && isBuffed(foe)) fuel = dispelOne(foe);
    if (!fuel) {
      const taken = unadorned(foe) ? 0 : Math.min(foe.qi, Math.round(foe.stats.qi * drain));
      foe.qi -= taken;
      if (taken) fuel = `${foe.name}流失${taken}點靈力。`;
    }
    if (!fuel) return;
    array.count += 1;
    if (array.count < need) {
      say(null, { type: 'array', element: 'alchemy' }, `${name}爐火一捲，${fuel}`);
      return;
    }
    array.count = 0;
    const turn = full ? array.times % 3 : 0;
    array.times += 1;
    if (turn === 1) unit.cooldowns.clear();
    if (turn === 2) summon(unit, 'pillSpirit', 1, 1, 0, 0, true);
    say(null, { type: 'recover', side: unit.side }, `${name}爐火一捲，${fuel}爐中成丹，${unit.name}仰頭服下，${turn === 0 ? `回復${restoreQi(unit, 1)}點靈力` : turn === 1 ? '所有技法的冷卻歸零' : '一個丹靈隨著藥香跳了出來'}。`);
  }

  /** 自己的一次出手結束之後 */
  function afterTurn(actor: Unit, target: Unit, skill: Skill | undefined): void {
    const { array } = actor;
    array.sure = false;
    const halberds = arrayRule(actor, 'halberds');
    if (halberds && skill && array.count > 0 && (skill.originalCooldown ?? skill.cooldown) >= balance.battle.heavyCooldown && !over()) {
      rally(actor, target, halberds.power, `${skill.name}一出，懸著的${array.count}柄金戈隨之砸下`, 'metal');
      array.count = 0;
      const left = actor.cooldowns.get(skill.id);
      if (halberds.full && left) actor.cooldowns.set(skill.id, Math.ceil(left / 2));
    }
    const storm = arrayRule(actor, 'storm');
    if (storm && array.count >= storm.need && !array.swift && !over()) {
      array.count = 0;
      extraTurn(actor, `雷雲積滿，${storm.name}轟然作響，${actor.name}搶在一息之間再度出手。`, 'thunder');
    }
  }

  function extraTurn(actor: Unit, words: string, element: string): void {
    say(null, { type: 'array', element }, words);
    actor.array.swift = true;
    takeTurn(actor);
    actor.array.swift = false;
  }

  /** 每次有人行動之後，看陣法該不該發動 */
  function stirArray(unit: Unit): void {
    if (!unit.passives.some(({ array }) => array) || over() || isGated()) return;
    const { array } = unit;
    const foe = opponent(unit);
    const now = rounds.length;
    const flood = arrayRule(unit, 'flood');
    if (flood && array.count >= flood.need && (array.seen === 0 || now - array.seen >= 3) && !array.swift) {
      array.seen = now;
      array.count = flood.full ? Math.floor(flood.need / 2) : 0;
      const swept = subdue(foe, 'stun', 1);
      say(null, { type: 'array', element: 'water' }, `水位漲滿，大潮當頭拍下。${swept}`);
      if (flood.full && !unit.control) extraTurn(unit, `${unit.name}踏著潮頭，趁勢再度出手。`, 'water');
      if (over()) return;
    }
    const peaks = arrayRule(unit, 'peaks');
    if (peaks) press(unit, foe, peaks);
    if (over()) return;
    const tombs = arrayRule(unit, 'tombs');
    if (tombs && array.times === 0) {
      const standing = Math.min(4, Math.floor(missing(unit) * 5 + 1e-9));
      if (standing > array.count) {
        array.count = standing;
        say(null, { type: 'array', element: 'sword' }, `${unit.name}的血滴進土裡，陣中立起第${standing}座劍塚。`);
      }
      if (tombs.full && unit.hp < unit.stats.hp * tombs.under && array.count > 0) {
        array.times = 1;
        rally(unit, foe, balance.battle.pursuitPower, `${array.count}座劍塚一起裂開，斷劍盡數拔出，一柄接一柄追到底`, 'sword', leechOf(unit) + passiveSum(unit, 'pursuitLeech'));
        if (over()) return;
      }
    }
    const ghosts = arrayRule(unit, 'ghosts');
    if (ghosts) {
      const present = countOf(unit, 'wraith');
      if (present < array.seen) {
        array.count += array.seen - present;
        say(null, { type: 'array', element: 'soul' }, `怨魂散了形，卻沒有走，悄悄附在${foe.name}背上。`);
      }
      array.seen = present;
      if (ghosts.full && array.count >= 3 && foe.sanctity === 0) {
        array.count -= 3;
        foe.confused = 1;
        say(null, { type: 'array', element: 'soul' }, `三縷怨魂同時睜眼，奪了${foe.name}的身子。他抬起手，對準的是自己。`);
      }
    }
    const sea = arrayRule(unit, 'sea');
    if (sea) {
      const cap = unit.stats.hp * sea.cap;
      array.pool += Math.max(0, foe.taken - array.seen) * sea.share;
      array.seen = foe.taken;
      const surplus = array.pool - cap;
      if (surplus > 0) array.pool = sea.full && surplus < cap * 0.1 ? array.pool : cap;
      if (sea.full && surplus >= cap * 0.1) {
        const amount = hurt(foe, surplus);
        // 血浪自己打出的傷害不再流回海中
        array.seen = foe.taken;
        say(null, { type: 'array', element: 'blood' }, `血海滿溢，掀起一道血浪，向${foe.name}當頭蓋下，造成${amount}點傷害。`, { target: foe.side, amount });
        if (over()) return;
      }
    }
    const graves = arrayRule(unit, 'graves');
    if (graves) {
      const due = Math.floor(missing(foe) / graves.step + 1e-9) - array.seen;
      if (due > 0) {
        array.seen += due;
        summon(unit, 'corpse', due, 1, 0, 0, true);
        say(null, { type: 'array', element: 'corpse' }, `${foe.name}的血滲進地底，${due}具屍傀循著味道爬了出來。`);
      }
    }
  }

  /** 五嶽鎮天：山落下來，壓碎護持；壓滿三座便鎮入地底 */
  function press(unit: Unit, foe: Unit, { power, rounds: lasting, full, name }: Extract<ArrayRule, { type: 'peaks' }>): void {
    const { array } = unit;
    while (array.falling > 0 && !over()) {
      array.falling -= 1;
      array.count = Math.min(3, array.count + 1);
      array.until = rounds.length + lasting;
      const { amount, absorbed } = strike(unit, foe, power, 'earth');
      say(null, { type: 'array', element: 'earth' }, `${name}落下一座山，壓在${foe.name}肩上，造成${amount}點傷害。${shieldText(absorbed)}`, { target: foe.side, amount });
    }
    if (over() || array.count === 0) return;
    if (isBuffed(foe)) {
      shatter(foe);
      foe.modifiers = foe.modifiers.filter(({ value }) => value < 0);
      say(null, { type: 'array', element: 'earth' }, `山勢一沉，${foe.name}的護持與增益盡數壓碎。`);
    }
    if (!full || array.count < 3 || array.times > 0) return;
    array.times = 1;
    const buried = subdue(foe, 'petrify', 2);
    array.falling = 0;
    say(null, { type: 'array', element: 'earth' }, `三座山合在一處，將${foe.name}鎮入地底。${buried}`);
  }

  /** 輪到對方行動，先過陣法這一關；傳回 true 表示他這一次出不了手 */
  function wade(actor: Unit, target: Unit): boolean {
    const { array } = target;
    if (isGated()) return false;
    const scars = arrayRule(target, 'scars');
    if (scars && array.count > 0 && !(scars.full && array.count >= scars.max)) {
      array.count -= 1;
      const { amount, critical, absorbed } = strike(target, actor, scars.power, 'sword');
      say(null, { type: 'array', element: 'sword' }, `${actor.name}才一動，便撞上空中一道舊劍痕${critical ? '，正中要害' : ''}，造成${amount}點傷害。${shieldText(absorbed)}`, { target: actor.side, amount });
      if (over()) return true;
    }
    const threads = arrayRule(target, 'threads');
    if (!threads || array.count < threads.need || actor.sanctity > 0) return false;
    array.count = 0;
    const healed = mend(target, target.stats.hp * threads.heal);
    const gift = threads.full ? actor.modifiers.filter(({ value }) => value > 0).sort((a, b) => b.value - a.value)[0] : undefined;
    let given = '';
    if (gift) {
      actor.modifiers = actor.modifiers.filter((modifier) => modifier !== gift);
      setModifier(target, { ...gift });
      given = `，還把一身${STAT_NAMES[gift.stat]}的加持解下來，披在他肩上`;
    } else if (threads.full && actor.shield.amount > 0) {
      target.shield.amount += actor.shield.amount;
      actor.shield = { amount: 0, reflect: 0 };
      given = '，還把護盾解下來，罩在他身上';
    }
    say(actor.side, { type: 'array', element: 'charm' }, `情絲纏滿，${actor.name}舉起的手怎麼也落不下去，反倒替${target.name}理了理傷口${healed ? `，回復${healed}點氣血` : ''}${given}。`);
    return true;
  }

  /** 回合落定：藤蔓鬆開、怨魂啃咬、山勢退去 */
  function closeArray(unit: Unit): void {
    const { array } = unit;
    const foe = opponent(unit);
    const vines = arrayRule(unit, 'vines');
    if (vines && array.held.length && !isGated()) {
      const healed = mend(unit, unit.stats.hp * vines.sap * array.held.length);
      if (healed) say(null, { type: 'recover', side: unit.side }, `藤蔓收緊，替${unit.name}吸回${healed}點氣血。`);
    }
    if (vines) {
      const freed = array.held.filter((id) => !foe.seals.has(id));
      array.held = array.held.filter((id) => foe.seals.has(id));
      if (vines.full) for (const id of freed) foe.cooldowns.set(id, foe.skills.find((skill) => skill.id === id)?.cooldown ?? 0);
    }
    if (arrayRule(unit, 'stars')) array.cue = false;
    if (arrayRule(unit, 'peaks') && array.until <= rounds.length) array.count = 0;
    const ghosts = arrayRule(unit, 'ghosts');
    if (ghosts && array.count > 0 && !isGated()) {
      const { amount } = strike(unit, foe, ghosts.gnaw * array.count, null, 0, 0, true);
      say(null, { type: 'array', element: 'soul' }, `${array.count}縷怨魂伏在${foe.name}背上啃咬，造成${amount}點傷害。`, { target: foe.side, amount });
    }
  }

  /** 召喚物跟在主人之後出手，同一種合成一行 */
  function minionsAct(actor: Unit): void {
    if (isGated()) return;
    const target = opponent(actor);
    for (const kind of new Set(actor.minions.map((m) => m.kind))) {
      if (over()) return;
      const group = actor.minions.filter((m) => m.kind === kind);
      const boost = (kind.ethereal ? 1 : 1 + actor.empowered.value) * (1 + passiveSum(actor, 'minionPower'));
      let total = 0;
      let absorbed = 0;
      let locked = '';
      for (const { power } of group) {
        if (over()) break;
        const result = strike(actor, target, power * boost, null, 0, 0, kind.sense || undefined);
        total += result.amount;
        absorbed += result.absorbed;
      }
      if (kind.dread && target.hp > 0) setModifier(target, { source: kind.id, stat: 'attack', value: -kind.dread, roundsLeft: 2 });
      if (kind.seal && rounds.length % kind.seal.every === 0 && target.hp > 0 && target.sanctity === 0) {
        locked = rebuke(target, '被封技');
        const sealed = locked ? undefined : sealOne(target, kind.seal.rounds);
        if (sealed) {
          target.afflictions += 1;
          reflect(target, (foe) => { if (foe.sanctity === 0) sealOne(foe, kind.seal!.rounds); });
          locked = `鎖淵印落下，${target.name}的${sealed.name}被封住。`;
        }
      }
      const embers = ruleOf(actor, 'minionBurn');
      if (embers && total > 0 && target.hp > 0) kindle(target, { source: 'minion', status: 'burn', amount: burnPower(actor, embers.power), roundsLeft: embers.rounds });
      const mended = mend(actor, actor.stats.hp * (kind.mend ?? 0) * group.length + total * passiveSum(actor, 'minionLeech'));
      say(actor.side, { type: 'minion', minion: kind.id }, `${actor.name}的${kind.name}${kind.attackText}，造成${total}點傷害。${shieldText(absorbed)}${locked}${mended ? `${actor.name}回復${mended}點氣血。` : ''}`, { target: target.side, amount: total });
    }
  }

  /** 這一刻該不該發動：開戰與瀕死的每場一次，其餘看回合或次數 */
  function ready(actor: Unit, { skill, when, below = 0, interval = 1, stacks = Infinity }: NonNullable<Fighter['innates']>[number]): boolean {
    switch (when) {
      case 'opening': return !actor.awakened.has(skill.id);
      case 'desperate': return !actor.awakened.has(skill.id) && actor.hp < actor.stats.hp * below;
      case 'cycle': return rounds.length % interval === 0 && worthCasting(actor, opponent(actor), skill);
      case 'feast': return actor.fed.times < stacks && actor.losses + opponent(actor).afflictions > actor.fed.seen;
    }
  }

  /** 神通不佔出手機會，也不受控制所限；瀕死的神通在氣血跌破的當下發動 */
  function awaken(actor: Unit, when: Innate['when']): void {
    for (const innate of actor.innates ?? []) {
      if (over() || innate.when !== when || !ready(actor, innate)) continue;
      const { skill } = innate;
      const target = opponent(actor);
      actor.awakened.add(skill.id);
      if (when === 'feast') actor.fed = { seen: actor.losses + target.afflictions, times: actor.fed.times + 1 };
      for (const effect of skill.effects) if (effect.type === 'tribulationStrike' && stageOf(target) < stageOf(actor)) scorch(actor, effect.vsLower.selfMaxHpRatio);
      const copied = skill.effects.some(({ type }) => type === 'copyEnemyStrongestSkill') && strongestOf(actor, target);
      useSkill(actor, target, skill);
      if (copied && !over()) useSkill(actor, target, copied, true);
    }
  }

  /** 對手不如自己時，劫雷先找上門；留最後一口氣 */
  function scorch(unit: Unit, ratio: number): void {
    const amount = Math.min(unit.hp - 1, Math.round(unit.stats.hp * ratio));
    if (amount <= 0) return;
    unit.hp -= amount;
    unit.taken += amount;
    say(null, { type: 'ailment', status: 'tribulation' }, `劫雲認得${unit.name}，頭一道雷先劈在自己身上，損失${amount}點氣血。`, { target: unit.side, amount });
  }

  /** 九首：氣血跌過一段就斷一首，之後回復也接不回來 */
  function sever(unit: Unit): void {
    const heads = ruleOf(unit, 'heads');
    if (!heads || unit.hp <= 0) return;
    const lost = Math.min(heads.count - 1, Math.floor(missing(unit) * heads.count));
    if (lost <= unit.severed) return;
    unit.severed = lost;
    if (heads.lose) unit.skills = unit.skills.slice(0, heads.count - lost);
    say(null, { type: 'shift' }, heads.lose ? `${unit.name}又斷一首，只剩${heads.count - lost}顆頭，出手更快了。` : `獸核一燙，${unit.name}的身法快了幾分。`);
  }

  /** 每次有人行動之後：碎裂的護盾反擊，跌破門檻的神通發動 */
  function react(): void {
    for (const unit of [player, enemy]) {
      sever(unit);
      const broken = unit.shattered;
      unit.shattered = false;
      if (broken && unit.shield.reflect > 0 && !over()) {
        const target = opponent(unit);
        const { amount, critical, absorbed } = strike(unit, target, unit.shield.reflect, 'sword');
        say(unit.side, { type: 'attack', critical }, `護盾碎成滿天劍氣，反向${target.name}激射${critical ? '，正中要害' : ''}，造成${amount}點傷害。${shieldText(absorbed)}`, { target: target.side, amount });
      }
      if (unit.wellspring && unit.hp > 0 && unit.qi < unit.stats.qi * balance.battle.lowQi && !isParched(unit)) {
        const gained = restoreQi(unit, unit.wellspring);
        unit.wellspring = 0;
        say(null, { type: 'recover', side: unit.side }, `${unit.name}靈力見底，枯泉忽又湧出，回復${gained}點靈力。`);
      }
      possess(unit);
      awaken(unit, 'desperate');
      awaken(unit, 'feast');
      stirSignature(unit);
      stirArray(unit);
      stirColossus(unit);
    }
  }

  /** 先讓三招：修為較高的一方，開頭幾回合不能用技法 */
  const yields = (unit: Unit): boolean => {
    const [own, foe] = unit.side === 'player' ? [playerInfo, enemyInfo] : [enemyInfo, playerInfo];
    return rounds.length <= (own.handicap ?? 0) && (own.stage ?? 0) > (foe.stage ?? 0);
  };
  const isForbidden = (unit: Unit): boolean => yields(unit) || (unit.forbidden !== null && rounds.length >= unit.forbidden.from);

  function takeTurn(actor: Unit): void {
    if (actor.standing === 'risen') {
      const last = asInnate(ruleOf(actor, 'lastStand')!);
      actor.goesFirst = false;
      useSkill(actor, opponent(actor), last, true);
      actor.standing = 'spent';
      actor.hp = 0;
      say(null, { type: 'shift' }, `${actor.name}出完這一招，再沒有力氣站著了。`);
      return;
    }
    if (ruleOf(actor, 'shell')) {
      say(actor.side, { type: 'still' }, `${actor.name}伏著不動，連眼睛也沒有睜開。`);
      return;
    }
    const ledger = ruleOf(actor, 'ledger');
    if (ledger?.idle && rounds.length <= ledger.rounds) {
      say(actor.side, { type: 'still' }, `${actor.name}不閃不避，低頭在帳上添了一筆。`);
      return;
    }
    if (actor.control) {
      actor.dazedAt = rounds.length;
      say(actor.side, { type: 'disabled' }, `${actor.name}因${actor.control.name}無法行動。`);
      actor.control.turns -= 1;
      if (actor.control.turns <= 0) actor.control = null;
      return;
    }
    const target = opponent(actor);
    if (rounds.length === 1 && !actor.trove.keen && !actor.trove.whetted && signatureRule(actor, 'whetstone')) {
      actor.trove.keen = true;
      actor.trove.whetted = true;
      say(actor.side, { type: 'still' }, `${actor.name}低頭磨劍，一下，又一下，沒有抬眼。`);
      return;
    }
    const gate = signatureRule(actor, 'gate');
    if (gate && isGated()) {
      const healed = mend(actor, actor.stats.hp * gate.rest);
      say(null, { type: 'recover', side: actor.side }, `${actor.name}在門後調息${healed ? `，回復${healed}點氣血` : ''}。`);
      return;
    }
    if (actor.dream === 'asleep') {
      say(actor.side, { type: 'still' }, actor.warden!.slumber!.breath);
      return;
    }
    if (actor.dream === 'waking' && !isForbidden(actor)) {
      actor.dream = null;
      useSkill(actor, target, asInnate(actor.warden!.slumber!.blow), true);
      return;
    }
    if (actor.asked && !isForbidden(actor)) {
      actor.asked = false;
      useSkill(actor, target, asInnate(actor.asking!.answer), true);
      return;
    }
    if (actor.asking && !actor.asked && !actor.haste && rounds.length % actor.asking.every === 0) {
      actor.asked = true;
      say(actor.side, { type: 'ask' }, actor.asking.question);
      return;
    }
    if (wade(actor, target)) return;
    // 後發者先聽清這回合受了多少力，再一併還回去
    const heard = actor.taken - actor.history.at(-1)!.taken;
    // 星位挪過之後，只剩最弱的一招可走
    const narrowed = target.array.cue && arrayRule(target, 'stars');
    const weakest = narrowed ? actor.skills.reduce<Skill | undefined>((least, s) => (!least || s.qiCost < least.qiCost ? s : least), undefined) : undefined;
    const rotten = arrayRule(target, 'taint') ? target.array.held : [];
    const skill = isForbidden(actor) ? undefined : actor.skills.find(
      (s) =>
        (isPossessed(actor) || !actor.cooldowns.has(s.id)) && !actor.seals.has(s.id) && !rotten.includes(s.id) && (!weakest || s === weakest) &&
        affordable(actor, s) && worthCasting(actor, target, s),
    );
    if (narrowed && narrowed.full && actor.skills.length > 1) {
      const best = actor.skills.reduce((most, s) => (s.qiCost > most.qiCost ? s : most));
      actor.cooldowns.set(best.id, Math.max(actor.cooldowns.get(best.id) ?? 0, best.cooldown + 1));
    }
    // 藏了一回合的鋒，全在這一擊
    if (actor.trove.keen && (!skill || isOffensive(skill))) {
      actor.trove.keen = false;
      keen = signatureRule(actor, 'whetstone')!.power;
      aftershock += '藏了許久的鋒芒，這一擊全出了鞘。';
    }
    if (skill) useSkill(actor, target, skill);
    else normalAttack(actor, target);
    keen = 0;
    afterTurn(actor, target, skill);
    if (over()) return;
    if (skill) pin(target, actor, skill);
    const needle = skill && signatureRule(target, 'needle');
    if (needle && !over()) {
      const { amount, critical, absorbed } = strike(target, actor, needle.power, 'thunder');
      say(null, { type: 'thunder' }, `${actor.name}身上的鐵針一顫，引下一道雷${critical ? '，正中要害' : ''}，劈去${amount}點氣血。${shieldText(absorbed)}`, { target: actor.side, amount });
    }
    const yielding = ruleOf(actor, 'yielding');
    if (!yielding || heard <= 0 || over()) return;
    const gained = restoreQi(actor, yielding.qi);
    const amount = hurt(target, heard * yielding.echo);
    say(actor.side, { type: 'attack', critical: false }, `${actor.name}聽風辨位，借來勢還擊，造成${amount}點傷害。${gained ? `回復${gained}點靈力。` : ''}`, { target: target.side, amount });
  }

  /** 船釘與七釘鎖：對方剛施放了一門技法 */
  function pin(unit: Unit, foe: Unit, { id, name }: Skill): void {
    const { trove } = unit;
    const rivet = signatureRule(unit, 'rivet');
    if (rivet && !trove.riveted && foe.sanctity === 0) {
      trove.riveted = true;
      foe.seals.set(id, rivet.rounds);
      foe.afflictions += 1;
      say(null, { type: 'shift' }, `一枚鏽釘無聲飛出，把${foe.name}的${name}釘在原處，${rivet.rounds}回合拔不下來。`);
      reflect(foe, (other) => { if (other.sanctity === 0) sealOne(other, rivet.rounds); });
    }
    const shackle = signatureRule(unit, 'shackle');
    if (!shackle) return;
    const used = [...trove.nailed.values()].reduce((sum, nails) => sum + nails, 0);
    const nails = (trove.nailed.get(id) ?? 0) + (used < shackle.nails ? 1 : 0);
    if (!nails) return;
    trove.nailed.set(id, nails);
    foe.cooldowns.set(id, (foe.cooldowns.get(id) ?? 1) + nails * shackle.slow);
    if (used < shackle.nails) say(null, { type: 'shift' }, `第${used + 1}枚釘子落在${foe.name}的${name}上，冷卻多了${nails * shackle.slow}回合。`);
  }

  /** 無聲之喉：吞下對方的一道護盾或增益 */
  function gulp(unit: Unit): void {
    const throat = signatureRule(unit, 'throat');
    const foe = opponent(unit);
    if (!throat || rounds.length < unit.trove.gulp) return;
    const gain = foe.modifiers.find(({ value }) => value > 0);
    const aura = (['guarding', 'thorns', 'renewing'] as const).find((key) => foe[key].value > 0 && foe[key].roundsLeft > 0);
    let prize = '';
    if (foe.shield.amount > 0) {
      const { amount, reflect: edge } = foe.shield;
      foe.shield = { amount: 0, reflect: 0 };
      if (!has(unit, 'noShield')) unit.shield = { amount: unit.shield.amount + amount, reflect: Math.max(unit.shield.reflect, edge) };
      prize = `${amount}點護盾`;
    } else if (foe.wards > 0) {
      if (!has(unit, 'noShield')) unit.wards = Math.min(balance.battle.maxWards, unit.wards + foe.wards);
      foe.wards = 0;
      prize = '護身';
    } else if (gain) {
      const group = foe.modifiers.filter(({ source, value }) => source === gain.source && value > 0);
      foe.modifiers = foe.modifiers.filter((modifier) => !group.includes(modifier));
      for (const modifier of group) setModifier(unit, { ...modifier, source: `throat:${modifier.source}` }, true);
      prize = `${group.map(({ stat }) => STAT_NAMES[stat]).join('、')}的增益`;
    } else if (aura) {
      if (foe[aura].value >= unit[aura].value) unit[aura] = foe[aura];
      foe[aura] = { value: 0, roundsLeft: 0 };
      prize = { guarding: '護體勁力', thorns: '反震之力', renewing: '綿綿生機' }[aura];
    }
    if (!prize) return;
    unit.trove.gulp = rounds.length + throat.every;
    say(null, { type: 'shift' }, `沒有聲音，也沒有光。${foe.name}的${prize}少了，${unit.name}身上多了。`);
  }

  /** 瀕死時，體內那半縷魔接手 */
  function possess(unit: Unit): void {
    const wisp = ruleOf(unit, 'wisp');
    if (!wisp || unit.possessed !== null || over() || unit.hp >= unit.stats.hp * wisp.below) return;
    unit.possessed = rounds.length + wisp.rounds;
    say(null, { type: 'shift' }, `${unit.name}閉上眼。再睜開時，裡頭換了一個：我來。`);
  }

  function tick(counter: Map<string, number>): void {
    for (const [id, left] of counter) {
      if (left <= 1) counter.delete(id);
      else counter.set(id, left - 1);
    }
  }

  /** 光陰債到期；擊敗對手之後就不必還了 */
  function settleDebts(unit: Unit): void {
    const due = unit.debts.filter((debt) => debt.due <= rounds.length);
    if (due.length === 0 || over()) return;
    unit.debts = unit.debts.filter((debt) => !due.includes(debt));
    const amount = hurt(unit, due.reduce((sum, debt) => sum + debt.amount, 0));
    say(null, { type: 'ailment', status: 'sha' }, `${unit.name}借來的光陰到期，${amount}點傷害一併落下。`, { target: unit.side, amount });
  }

  /** 問天的人死了心，從此一回合比一回合急 */
  function resign(unit: Unit): void {
    const { asking } = unit;
    if (!asking || (!unit.haste && unit.hp >= unit.stats.hp * asking.below)) return;
    if (!unit.haste) say(null, { type: 'shift' }, asking.resign);
    unit.haste = Math.min(asking.haste.max, unit.haste + 1);
    unit.hasty = { value: unit.haste, roundsLeft: 1 };
    setModifier(unit, { source: 'resign', stat: 'speed', value: asking.haste.speed * unit.haste, roundsLeft: 1 }, true);
  }

  /** 回合開始時，守關者換一副樣子 */
  function stirWarden(unit: Unit): void {
    const { phantom, slumber, snuff } = unit.warden ?? {};
    const now = rounds.length;
    if (phantom) {
      const guise = now % phantom.every === 0 ? 'bared' : 'phantom';
      if (guise !== unit.guise) {
        unit.guise = guise;
        say(null, { type: 'guise', side: unit.side, change: guise }, guise === 'bared' ? phantom.show : phantom.fade);
      }
    }
    if (slumber && unit.dream === 'asleep') {
      const startled = unit.hp <= unit.history[0]!.hp - unit.stats.hp * slumber.stir;
      if (startled || now > slumber.rounds) {
        unit.dream = 'waking';
        say(null, { type: 'guise', side: unit.side, change: 'woke' }, startled ? slumber.startle : slumber.wake);
      }
    }
    if (snuff) {
      const foe = opponent(unit);
      foe.dimmed = now % snuff.every === 0 ? dimness(snuff, foe.light) : 0;
      if (foe.dimmed) say(null, { type: 'guise', side: unit.side, change: 'snuffed' }, snuff.text);
    }
  }

  /** 每回合開場擲一卦；平卦什麼也不說 */
  function divine(unit: Unit): void {
    const augury = ruleOf(unit, 'augury');
    if (!augury) return;
    unit.foreseen = unit.hexagram === 'ill';
    const roll = rng.next();
    unit.hexagram = roll < augury.lucky ? 'lucky' : roll < augury.lucky + augury.ill ? 'ill' : null;
    if (unit.hexagram) say(null, { type: 'omen', side: unit.side, lucky: unit.hexagram === 'lucky' }, `${unit.name}擲出一卦，${unit.hexagram === 'lucky' ? '大吉。這回合技法信手拈來' : '大凶。這回合須得小心，下回合必有轉機'}。`);
  }

  /** 回合開始時發動的飾品：星砂漏倒轉，定海砂平浪 */
  function stirRelics(unit: Unit): void {
    if (ruleOf(unit, 'hourglass')?.round === rounds.length) {
      const waiting = unit.skills.filter(({ id }) => unit.cooldowns.delete(id));
      const need = has(unit, 'swordReturn') ? ruleOf(unit, 'edge')?.need ?? 0 : 0;
      unit.edge = Math.max(unit.edge, need);
      if (waiting.length || need) say(null, { type: 'recover', side: unit.side }, `${unit.name}的星砂漏倒轉，${[waiting.length && '所有技法的冷卻歸零', need && '劍意存滿'].filter(Boolean).join('，')}。`);
    }
    const maw = ruleOf(unit, 'engulf');
    if (maw && rounds.length % maw.every === 0) engulf(unit, maw.own ?? false);
    const calm = ruleOf(unit, 'calm');
    if (!calm || rounds.length % calm.every !== 0 || !cleansable(unit, has(opponent(unit), 'stubbornPoison'))) return;
    say(null, { type: 'recover', side: unit.side }, `${unit.name}握緊定海砂，心浪漸平，${cleanseOne(unit)}`);
  }

  /** 洗去一個人身上的好處或壞處，召喚物算好處；傳回有沒有洗掉什麼 */
  function strip(unit: Unit, { good, bad }: { good: boolean; bad: boolean }): boolean {
    const before = isBuffed(unit) || unit.minions.length > 0;
    const sick = cleansable(unit, false);
    if (good) {
      const none = () => ({ value: 0, roundsLeft: 0 });
      unit.losses += unit.minions.length;
      Object.assign(unit, { shield: { amount: 0, reflect: 0 }, wards: 0, reprisal: 0, minions: [], guarding: none(), thorns: none(), renewing: none(), empowered: none(), momentum: null, freeCasts: 0 });
      unit.modifiers = unit.modifiers.filter(({ value }) => value < 0);
    }
    if (bad) {
      Object.assign(unit, { dots: [], poison: { stacks: 0, amount: 0 }, control: null, confused: 0, exposed: { value: 0, roundsLeft: 0 }, seals: new Map() });
      unit.modifiers = unit.modifiers.filter(({ value }) => value > 0);
    }
    return (good && before) || (bad && sick);
  }

  /** 吞舟：大口一張，場上附著的東西都不見了 */
  function engulf(unit: Unit, own: boolean): void {
    const taken = [strip(unit, { good: !own, bad: true }), strip(opponent(unit), { good: true, bad: !own })];
    if (!taken.some(Boolean)) return;
    say(null, { type: 'shift' }, own ? `${unit.name}的獸核鳴了一聲，自己身上的晦氣與${opponent(unit).name}的護持都被吞了進去。` : `${unit.name}張開大口，雙方的護盾、增益、傷病與召喚物一併被吞了進去。`);
  }

  /** 借法：先把對手最強的一門拿來用一次 */
  function borrow(unit: Unit): void {
    const rule = ruleOf(unit, 'borrow');
    const foe = opponent(unit);
    const lent = rule && !over() && strongestOf(unit, foe);
    if (!lent) return;
    foe.seals.set(lent.id, rule.rounds);
    say(null, { type: 'shift' }, `${unit.name}攤開手掌，${foe.name}的${lent.name}落進了掌心。`);
    useSkill(unit, foe, lent, true);
  }

  /** 回合落定之後：記帳與還帳、數雷、山影壓頂，最後才輪到悔棋 */
  function settleLegends(): void {
    const now = rounds.length;
    for (const unit of [player, enemy]) {
      if (over()) return;
      const foe = opponent(unit);
      const ledger = ruleOf(unit, 'ledger');
      if (ledger && now <= ledger.rounds) unit.ledger.push(Math.max(0, unit.taken - unit.history.at(-1)!.taken));
      const owed = ledger && now > ledger.rounds ? unit.ledger[now - ledger.rounds - 1] : undefined;
      if (ledger && owed) {
        const amount = hurt(foe, owed * ledger.ratio);
        say(unit.side, { type: 'attack', critical: false }, `${unit.name}翻開帳簿第${now - ledger.rounds}筆，照數奉還，${foe.name}受到${amount}點傷害。`, { target: foe.side, amount });
      }
      const tally = ruleOf(unit, 'tally');
      if (tally && now % tally.every === 0 && !over()) {
        const suffered = (one: Unit) => one.taken - pastOf(one, tally.every - 1).taken;
        const slack = suffered(unit) >= suffered(foe) ? unit : foe;
        strikeDown(slack, slack.stats.hp * tally.power, `數到第${tally.every}下，劫雷劈向出手較輕的${slack.name}`);
      }
      const crush = ruleOf(unit, 'crush');
      if (crush && now === crush.at && !over() && !foe.burnout) {
        const before = foe.hp;
        if (crush.ratio) hurt(foe, foe.hp * crush.ratio);
        else foe.hp = 0;
        say(unit.side, { type: 'attack', critical: false }, crush.ratio ? `山影自${unit.name}身後立起，壓了下來，${foe.name}受到${before - foe.hp}點傷害。` : `${unit.name}翻過身來。${foe.name}抬起頭，看見整座山落了下來。`, { target: foe.side, amount: before - foe.hp });
      }
    }
    for (const unit of [player, enemy]) {
      const undo = ruleOf(unit, 'undo');
      if (!undo || over() || unit.undone >= undo.times || unit.hp >= unit.stats.hp * undo.under || now < undo.rounds) continue;
      const past = [player, enemy].map((one) => pastOf(one, undo.rounds - 1));
      if (past[unit === player ? 0 : 1]!.hp <= unit.hp) continue;
      unit.undone += 1;
      [player, enemy].forEach((one, i) => Object.assign(one, { hp: past[i]!.hp, qi: past[i]!.qi }));
      say(null, { type: 'shift' }, `${unit.name}說：「這幾手不算。」雙方的氣血與靈力退回${undo.rounds}回合前。`);
    }
  }

  function endRound(unit: Unit): void {
    settleDebts(unit);
    if (!isGated()) payDues(unit);
    if (over()) return;
    const foe = opponent(unit);
    const clashing = suffers(unit, 'burn') && (suffers(unit, 'chill') || suffers(unit, 'slow')) ? 1 + passiveSum(foe, 'frostfire') : 1;
    const suns = arrayRule(foe, 'suns');
    for (const dot of isGated() ? [] : unit.dots) {
      if (over()) return;
      const amount = hurt(unit, dot.amount * (dot.status === 'burn' ? 1 + (suns ? foe.array.count * suns.share : 0) : 1) * clashing * (1 + (ruleOn(unit, 'ailmentBonus') ?? 0)) * (1 + passiveSum(foe, 'ailmentDamage')) * (1 + weaknessTo(unit, dot.status)));
      say(null, { type: 'ailment', status: dot.status }, `${unit.name}受${STATUS_NAMES[dot.status]}侵蝕，損失${amount}點氣血。`, { target: unit.side, amount });
      if (dot.status === 'burn') foe.trove.embers += amount * (signatureRule(foe, 'cauldron')?.share ?? 0);
      if (!(suns?.full && dot.status === 'burn' && foe.array.count >= 3)) dot.roundsLeft -= 1;
    }
    if (over()) return;
    if (unit.poison.stacks > 0 && !isGated()) {
      const amount = hurt(unit, unit.poison.stacks * unit.poison.amount * (1 + (ruleOn(unit, 'ailmentBonus') ?? 0)) * (1 + passiveSum(foe, 'ailmentDamage')));
      const fed = mend(foe, amount * passiveSum(foe, 'poisonLeech'));
      say(null, { type: 'ailment', status: 'poison' }, `${unit.name}體內${unit.poison.stacks}層毒發作，損失${amount}點氣血。${fed ? `${foe.name}因此回復${fed}點氣血。` : ''}`, { target: unit.side, amount });
      if (over()) return;
    }
    // 藥煞蝕的是自己的精血，護盾擋不住，但會留下最後一口氣
    const bled = Math.min(unit.hp - 1, Math.round(unit.stats.hp * passiveSum(unit, 'sha')));
    if (bled > 0) {
      unit.hp -= bled;
      say(null, { type: 'ailment', status: 'sha' }, `${unit.name}體內藥煞翻湧，流失${bled}點氣血。`, { target: unit.side, amount: bled });
    }
    const burning = Math.min(unit.hp - 1, Math.round(unit.stats.hp * passiveSum(unit, 'selfBleedPerRound')));
    if (burning > 0) {
      unit.hp -= burning;
      say(null, { type: 'ailment', status: 'sha' }, `${unit.name}血煞沸騰，自損${burning}點氣血。`, { target: unit.side, amount: burning });
    }
    regurgitate(unit);
    if (over()) return;
    const seared = Math.min(unit.hp - 1, Math.round(unit.stats.hp * passiveSum(unit, 'selfBurn')));
    if (seared > 0) {
      unit.hp -= seared;
      say(null, { type: 'ailment', status: 'burn' }, `${unit.name}引火自焚，被灼去${seared}點氣血。`, { target: unit.side, amount: seared });
    }
    erode(unit);
    if (!has(unit, 'noNaturalQiRegen') && !ruleOn(unit, 'noNaturalQi')) restoreQi(unit, passiveSum(unit, 'qiRegen'));
    const regen = unit.passives.reduce((sum, passive) => sum + (passive.regen ?? 0), 0) + unit.renewing.value * (1 + passiveSum(unit, 'healing'));
    const before = unit.hp;
    const healed = mend(unit, unit.stats.hp * regen * (1 + ascendBonus(unit)));
    if (unit.hp < before) say(null, { type: 'ailment', status: 'decay' }, `${unit.name}正要調息。`, { target: unit.side, amount: before - unit.hp });
    else if (healed > 0 || aftershock) {
      say(null, { type: 'recover', side: unit.side }, `${unit.name}調勻氣息${healed ? `，回復${healed}點氣血` : ''}。`);
    }
    unit.dots = unit.dots.filter((dot) => dot.roundsLeft > 0);
    unit.modifiers = unit.modifiers.filter((modifier) => (modifier.roundsLeft -= 1) > 0);
    for (const timed of [unit.empowered, unit.guarding, unit.thrifty, unit.hasty, unit.thorns, unit.exposed, unit.renewing]) {
      timed.roundsLeft -= 1;
      if (timed.roundsLeft <= 0) timed.value = 0;
    }
    unit.steady = Math.max(0, unit.steady - 1);
    unit.sanctity = Math.max(0, unit.sanctity - 1);
    if (unit.nullify) unit.nullify.wait = Math.max(0, unit.nullify.wait - 1);
    const expired = unit.minions.filter((minion) => (minion.roundsLeft -= 1) <= 0);
    unit.minions = unit.minions.filter((minion) => !expired.includes(minion));
    bury(unit, expired.length);
    if (aftershock) say(null, { type: 'recover', side: unit.side }, `${unit.name}的召喚物散去。`);
    for (const minion of expired) {
      const amount = explode(unit, minion);
      const target = opponent(unit);
      if (amount) say(unit.side, { type: 'minion', minion: minion.kind.id }, `${unit.name}的${minion.kind.name}散去時炸開，${target.name}受到${amount}點傷害。`, { target: target.side, amount });
    }
    unit.trove.rewrite = Math.max(0, unit.trove.rewrite - 1);
    reform(unit);
    const ebb = tideOf(foe);
    if (!ebb || ebb.high) tick(unit.cooldowns);
    tick(unit.seals);
  }

  /** 金缽裡的傷，一回合一回合地還；護盾擋不住 */
  function payDues(unit: Unit): void {
    const due = Math.round(unit.trove.dues.shift() ?? 0);
    if (due <= 0 || over()) return;
    const amount = hurt(unit, due, true);
    say(null, { type: 'ailment', status: 'sha' }, `金缽微微一晃，先前化去的傷還回來一份，${unit.name}損失${amount}點氣血。`, { target: unit.side, amount });
  }

  /** 每次有人行動之後，看獨特寶物該不該發動 */
  function stirSignature(unit: Unit): void {
    if (!unit.passives.some(({ signature }) => signature) || over()) return;
    const { trove } = unit;
    const foe = opponent(unit);
    gulp(unit);
    const anvil = signatureRule(unit, 'anvil');
    if (anvil && trove.blows >= anvil.need) {
      trove.blows = 0;
      const broken = shatter(foe);
      const swollen = foe.modifiers.some(({ value }) => value > 0);
      foe.modifiers = foe.modifiers.filter(({ value }) => value < 0);
      const { amount, critical, absorbed } = strike(unit, foe, (baseStatOf(unit, 'defense') / statOf(unit, 'attack')) * anvil.power, null);
      say(unit.side, { type: 'attack', critical }, `鐵印錘滿${anvil.need}下，燒得通紅，朝${foe.name}當頭砸落${critical ? '，正中要害' : ''}，造成${amount}點傷害。${broken || swollen ? `${foe.name}的護持被一併砸碎。` : ''}${shieldText(absorbed)}`, { target: foe.side, amount });
    }
    const twig = signatureRule(unit, 'twig');
    if (twig && trove.growth >= twig.need && !over()) {
      const sick = strip(unit, { good: false, bad: true });
      const healed = mend(unit, unit.stats.hp * twig.heal);
      trove.growth = 0;
      say(null, { type: 'recover', side: unit.side }, `枯枝結出一顆青果，${unit.name}回復${healed}點氣血${sick ? '，一身傷病也隨之散去' : ''}。`);
    }
    if (trove.embers > 0 && foe.hp > 0 && !foe.burnout && foe.hp <= trove.embers && !isGated()) {
      trove.embers = 0;
      const amount = hurt(foe, foe.hp, true);
      say(unit.side, { type: 'attack', critical: false }, `鼎蓋轟然掀開，存了許久的火一湧而出，將${foe.name}燒了個乾淨，造成${amount}點傷害。`, { target: foe.side, amount });
      if (over()) return;
    }
    const gate = signatureRule(unit, 'gate');
    if (gate && trove.gate === null && unit.hp < unit.stats.hp * gate.below) {
      trove.gate = rounds.length + gate.rounds;
      say(null, { type: 'shift' }, `一道石門自${unit.name}身前升起，合攏時天色暗了一暗。接下來${gate.rounds}回合，誰也傷不到誰。`);
    }
    const frozen = foe.control?.name === STATUS_NAMES.freeze;
    if (signatureRule(unit, 'frost') && frozen && trove.ice === null) trove.ice = foe.taken;
    const brood = signatureRule(unit, 'brood');
    while (brood && trove.hatched < Math.min(brood.max, Math.floor(foe.poison.stacks / brood.per))) {
      trove.hatched += 1;
      summon(unit, 'guWorm', 1);
      say(null, { type: 'recover', side: unit.side }, `${foe.name}身上的毒養熟了，一隻蠱蟲爬了出來，落在${unit.name}肩上。`);
    }
    const bowl = signatureRule(unit, 'bowl');
    if (bowl) {
      trove.blood += Math.max(0, foe.taken - trove.counted) * bowl.share;
      trove.counted = foe.taken;
      if (trove.drunk < bowl.times && trove.blood >= 1 && unit.hp > 0 && unit.hp < unit.stats.hp * bowl.under) {
        const healed = mend(unit, trove.blood);
        trove.blood = 0;
        trove.drunk += 1;
        say(null, { type: 'recover', side: unit.side }, `${unit.name}端起血玉碗，一口飲盡，回復${healed}點氣血。`);
      }
    }
    const nail = signatureRule(unit, 'nail');
    if (nail) {
      const now = countOf(unit, 'corpse');
      for (let i = now; i < trove.corpses; i++) trove.rising.push(rounds.length + nail.rounds);
      trove.corpses = now;
    }
  }

  /** 回合開始時發動的獨特寶物 */
  function openSignature(unit: Unit): void {
    const { trove } = unit;
    const foe = opponent(unit);
    const now = rounds.length;
    if (now === 1 && signatureRule(unit, 'mask')) say(null, { type: 'shift' }, unit.side === 'player' ? faceText(unit, enemyInfo) : faceText(unit, playerInfo));
    const tide = signatureRule(unit, 'tide');
    if (tide && (now - 1) % tide.every === 0) say(null, { type: 'shift' }, tideOf(unit)!.high ? `螺中傳來潮聲，漲潮了，${unit.name}的攻勢一浪接著一浪。` : `潮水退去，${foe.name}的氣機被一併帶走，技法遲遲緩不過來。`);
    const frost = signatureRule(unit, 'frost');
    if (frost?.round === now) say(null, { type: 'shift' }, `${unit.name}打開手爐，霜氣漫了一地。${subdue(foe, 'freeze', frost.rounds)}`);
    const spoon = signatureRule(unit, 'spoon');
    if (spoon?.cleanse === now) {
      const sick = strip(unit, { good: false, bad: true });
      const healed = mend(unit, unit.stats.hp * spoon.heal);
      say(null, { type: 'recover', side: unit.side }, `${unit.name}服下第一匙藥，回復${healed}點氣血${sick ? '，負面狀態一掃而空' : ''}。`);
    }
    if (spoon?.qi === now) say(null, { type: 'recover', side: unit.side }, `${unit.name}服下第二匙藥，回復${restoreQi(unit, 1)}點靈力。`);
    if (spoon?.minions === now) {
      for (const minion of unit.minions) minion.hp = minion.maxHp;
      say(null, { type: 'recover', side: unit.side }, `${unit.name}把第三匙藥灑了出去${unit.minions.length ? '，身旁的召喚物精神大振，搶先撲了上去' : '，藥香散在風裡'}。`);
      minionsAct(unit);
    }
    if (now === 1 && signatureRule(unit, 'twice')) say(null, { type: 'shift' }, `${unit.name}舉起酒盞，與${foe.name}隔空對飲。酒一入喉，兩人的手腳都快了一倍。`);
    if (now === 1 && signatureRule(unit, 'free')) {
      const [own, theirs] = unit.side === 'player' ? [playerInfo, enemyInfo] : [enemyInfo, playerInfo];
      if (isBarred(theirs, own) && theirs.passives.some(({ formation, array }) => formation || array)) say(null, { type: 'shift' }, `${unit.name}衣袖一拂，${foe.name}的陣法到了三尺之外便轉不動了。`);
      else if (spreadBy(foe).some((id) => id && clash.active.includes(id))) say(null, { type: 'shift' }, `${foe.name}的領域漫到${unit.name}衣角便分了開來，像水繞過石頭。`);
    }
    const oath = signatureRule(unit, 'oath');
    const vow = oath && (oath.vows[unit.vow ?? 1] ?? oath.vows[0]!);
    if (vow && now === 1) say(null, { type: 'shift' }, `${unit.name}橫劍立誓：${vow.name}之內，分出勝負。`);
    if (vow && now === vow.rounds + 1) say(null, { type: 'shift' }, `${vow.name}已過，${unit.name}手中的劍沉了下去。`);
    const gong = signatureRule(unit, 'gong');
    if (gong?.round === now) {
      const [own, theirs] = [unit.hp / unit.stats.hp, foe.hp / foe.stats.hp];
      if (own < theirs) {
        unit.hp = Math.max(1, Math.round(unit.stats.hp * theirs));
        foe.hp = Math.max(1, Math.round(foe.stats.hp * own));
      }
      say(null, { type: 'shift' }, `銅鑼無人自鳴，一聲震得山搖。${own < theirs ? `${unit.name}與${foe.name}的氣血就此對調。` : `${unit.name}仍佔著上風，鑼聲便散了。`}`);
    }
    const myriad = signatureRule(unit, 'myriad');
    if (myriad && trove.slashes < Math.min(myriad.max, unit.houses ?? 0) && !isGated()) {
      trove.slashes += 1;
      const { amount, critical, absorbed } = strike(unit, foe, myriad.power, null);
      say(unit.side, { type: 'attack', critical }, `萬象絕劍上亮起第${trove.slashes}道劍勢，斬向${foe.name}${critical ? '，正中要害' : ''}，造成${amount}點傷害。${shieldText(absorbed)}`, { target: foe.side, amount });
      if (over()) return;
    }
    const nail = signatureRule(unit, 'nail');
    const due = trove.rising.filter((round) => round <= now).length;
    if (!nail || !due) return;
    const before = countOf(unit, 'corpse');
    summon(unit, 'corpse', due);
    trove.corpses = countOf(unit, 'corpse');
    // 位子滿了就留在地下，等有空位再起來
    const risen = trove.corpses - before;
    let left = risen;
    trove.rising = trove.rising.filter((round) => round > now || left-- <= 0);
    if (risen) say(null, { type: 'recover', side: unit.side }, `棺釘一震，${risen}具屍傀又從地上爬了起來。`);
  }

  const faceText = (unit: Unit, foe: Fighter): string => `${unit.name}戴上面具，抬起頭時，已是${foe.name}的臉${foe.mainArt ? `，連${foe.mainArt.name}也學了個十足` : ''}。`;

  /** 回合落定：碎冰、斷刃撐到了盡頭 */
  function closeSignature(unit: Unit): void {
    const { trove } = unit;
    const foe = opponent(unit);
    const tally = signatureRule(unit, 'tally');
    const suffered = unit.taken - unit.history.at(-1)!.taken;
    const dealt = foe.taken - foe.history.at(-1)!.taken;
    if (tally && suffered > 0 && dealt > suffered && !isGated()) {
      const amount = hurt(foe, suffered * tally.share);
      say(null, { type: 'attack', critical: false }, `這一回合${unit.name}佔了上風，袍上的塵土一震而落，把挨過的力道還回${amount}點。`, { target: foe.side, amount });
      if (over()) return;
    }
    const frost = signatureRule(unit, 'frost');
    if (frost && trove.ice !== null && foe.control?.name !== STATUS_NAMES.freeze && !isGated()) {
      const kept = (foe.taken - trove.ice) * frost.share;
      trove.ice = null;
      if (kept >= 1 && !over()) {
        const amount = hurt(foe, kept);
        say(null, { type: 'ailment', status: 'chill' }, `${foe.name}身上的冰應聲碎裂，凍在裡頭的傷一併發作，損失${amount}點氣血。`, { target: foe.side, amount });
      }
    }
    if (trove.doom !== null && trove.doom === rounds.length && !over()) {
      unit.hp = 0;
      say(null, { type: 'shift' }, `最後一步也走完了。斷刃落地，${unit.name}倒了下去。`);
    }
  }

  /** 吞雷：存滿的傷害一次打回去 */
  function regurgitate(unit: Unit): void {
    const rule = ruleOf(unit, 'swallow');
    const stored = unit.taken - unit.repaid;
    if (!rule || unit.hp <= 0 || stored < unit.stats.hp * rule.full) return;
    unit.repaid = unit.taken;
    const target = opponent(unit);
    const amount = hurt(target, stored * rule.share);
    say(unit.side, { type: 'attack', critical: false }, `${unit.name}張口一吐，吞下的雷一併還了回去，造成${amount}點傷害。`, { target: target.side, amount });
  }

  /** 言出法隨：開口便封住對手最強的技法 */
  function silence(unit: Unit): void {
    const lasting = passiveSum(unit, 'hush');
    const target = opponent(unit);
    const best = [...target.skills].sort((a, b) => b.qiCost - a.qiCost)[0];
    if (!lasting || !best || target.sanctity > 0) return;
    target.seals.set(best.id, lasting);
    target.afflictions += 1;
    say(null, { type: 'shift' }, `${unit.name}只說了一個字。${target.name}的${best.name}封住${lasting}回合。`);
    reflect(target, (foe) => { if (foe.sanctity === 0) sealOne(foe, lasting); });
  }

  /** 常伴的召喚物倒下後，隔幾回合重新凝聚 */
  function reform(unit: Unit): void {
    for (const { companion } of unit.passives) {
      if (!companion || countOf(unit, companion) > 0) continue;
      const kind = byId(minions, companion);
      const wait = (unit.reforming.get(companion) || (kind.reform ?? Infinity) + 1) - 1;
      unit.reforming.set(companion, wait);
      if (wait > 0) continue;
      summon(unit, companion, 1);
      say(null, { type: 'recover', side: unit.side }, `${unit.name}的${kind.name}重新凝聚。`);
    }
  }

  function turnOrder(): Unit[] {
    const host = [player, enemy].filter((unit) => signatureRule(unit, 'twice'));
    if (host.length === 1) player.goesFirst = enemy.goesFirst = false;
    if (host.length === 1) return [host[0]!, opponent(host[0]!)];
    const forced = [player, enemy].filter((unit) => unit.goesFirst);
    player.goesFirst = false;
    enemy.goesFirst = false;
    const only = forced.length === 1 ? forced[0] : undefined;
    const yielders = [player, enemy].filter((unit) => ruleOf(unit, 'yielding'));
    if (yielders.length === 1) return [opponent(yielders[0]!), yielders[0]!];
    if (only) return [only, opponent(only)];
    const difference = statOf(player, 'speed') - statOf(enemy, 'speed');
    const playerFirst = difference === 0 ? rng.chance(0.5) : difference > 0;
    return playerFirst ? [player, enemy] : [enemy, player];
  }

  /** 界律輪轉：回合到了，換下一條法則 */
  function turnLaws(): void {
    if (!lawCycle) return;
    const next = lawsAt(laws, lawCycle, rounds.length);
    if (rounds.length > 1 && next[0] === ruling[0]) return;
    ruling = next;
    const { name } = byId(allLaws, next[0]!);
    say(null, { type: 'shift' }, rounds.length === 1 ? `界壁陣紋亮起，「${name}」先行。` : `陣紋輪轉，「${name}」取代了上一條法則。`);
  }

  /** 開場領域的戰報：展開、對撞或並立 */
  function unfold(): void {
    if (field.length === 0) return;
    const { crushedBy } = clash;
    const text = crushedBy
      ? `雙域相撞，${(crushedBy === 'player' ? player : enemy).name}以神識壓碎對方法域，「${field[0]!.name}」籠罩全場。${field[0]!.opening}`
      : playerDomain && enemyDomain && playerDomain !== enemyDomain ? `${player.name}展開「${field[0]!.name}」，${enemy.name}展開「${field[1]!.name}」。神識相持不下，雙域並立。`
        : `${playerDomain && enemyDomain ? '雙方展開同一座' : `${(playerDomain ? player : enemy).name}展開`}「${field[0]!.name}」。${field[0]!.opening}`;
    say(null, { type: 'domain', ids: clash.active, crushed: crushedBy !== null }, text + seconds.map(([unit, { name }]) => `${unit.name}另展開「${name}」，兩座領域同臨。`).join(''));
  }

  /** 法印在開場亮起；與場上相同的法則不會再疊一次 */
  function showImprint(): void {
    for (const unit of [player, enemy]) {
      if (unit.imprint) say(null, { type: 'shift' }, `${unit.name}掌中法印亮起，「${byId(allLaws, unit.imprint).name}」只落在${opponent(unit).name}身上。`);
    }
  }

  /** 無相倒域：雙方各挑一項增益，換到對方身上 */
  function swapBuffs(): void {
    if (!domainRule('swapBuffs')) return;
    const taken = [player, enemy].map((unit) => {
      if (signatureRule(unit, 'free') && !spreadBy(unit).includes('formlessDomain')) return undefined;
      const gains = unit.modifiers.filter(({ value }) => value > 0);
      return gains.length ? rng.pick(gains) : undefined;
    });
    if (!taken.some(Boolean)) return;
    const notes = [player, enemy].map((unit, i) => {
      const modifier = taken[i];
      if (!modifier) return '';
      unit.modifiers = unit.modifiers.filter((other) => other !== modifier);
      return `${unit.name}的${STAT_NAMES[modifier.stat]}提升換到了${opponent(unit).name}身上。`;
    });
    // 先都取下再各自安上，同一門技法的增益才不會互相蓋掉
    [player, enemy].forEach((unit, i) => { if (taken[i]) setModifier(opponent(unit), taken[i]!); });
    say(null, { type: 'shift' }, `上下倒轉，${notes.join('')}`);
  }

  /** 劫雷落在這個人頭上；錯開過落點的人能躲掉第一道 */
  function strikeDown(target: Unit, force: number, words: string): void {
    if (ruleOf(target, 'sidestep') && !target.sidestepped) {
      target.sidestepped = true;
      say(null, { type: 'thunder' }, `${words}，${target.name}早一步錯開了落點，雷落在空處。`);
      return;
    }
    const amount = hurt(target, force * lawBite(target));
    say(null, { type: 'thunder' }, `${words}，劈去${amount}點氣血。`, { target: target.side, amount });
  }

  /** 雷罰倒數：回合數到了，劫雷落在該落的人身上 */
  function callThunder(): void {
    const thunder = lawOf('thunderCountdown');
    const due = rounds.length % thunderRules.every === 0;
    if (!due || over()) return;
    const struck = thunder && condemned();
    // 法印的劫雷只找對手；場上的已經劈了他就不再重複
    for (const unit of [player, enemy]) {
      const target = opponent(unit);
      if (unit.imprint !== 'thunderCountdown' || has(target, 'lawless') || target === struck || over()) continue;
      const amount = hurt(target, Math.max(statOf(unit, 'attack'), statOf(unit, 'spirit')) * thunderRules.power * lawBite(target));
      say(null, { type: 'thunder' }, `第${rounds.length}回合，${unit.name}掌中法印一亮，殘缺劫雷劈去${target.name}${amount}點氣血。`, { target: target.side, amount });
    }
    if (!thunder || !struck || over()) return;
    const target = struck;
    const might = Math.max(...[player, enemy].flatMap((unit) => [statOf(unit, 'attack'), statOf(unit, 'spirit')]));
    const reason = has(opponent(target), 'lawless') ? '才是外來之物' : player.realm === enemy.realm ? '生機最盛' : '修為越線';
    strikeDown(target, might * thunder.power, `第${rounds.length}回合，殘缺劫雷落下，認定${target.name}${reason}`);
  }

  /** 靈氣斷流：沒有靈氣可借，只好燒自己 */
  function parch(unit: Unit): void {
    const qiDrought = lawOn(unit, 'qiDrought');
    if (!qiDrought || !isParched(unit) || over()) return;
    const amount = wither(unit, unit.stats.hp * qiDrought.drain * lawBite(unit));
    if (amount) say(null, { type: 'ailment', status: 'drought' }, `四野無靈，${unit.name}以氣血支撐，損失${amount}點氣血。`, { target: unit.side, amount });
  }

  for (const unit of [player, enemy]) unit.sanctity = ruleOf(unit, 'returned')?.rounds ?? 0;
  for (const unit of [player, enemy]) {
    const stacks = passiveSum(unit, 'openingPoison');
    if (stacks) addPoison(unit, opponent(unit), stacks);
  }
  for (const unit of [player, enemy]) for (const { companion } of unit.passives) if (companion) summon(unit, companion, 1);
  for (const unit of [player, enemy]) {
    if (signatureRule(unit, 'nail')) {
      summon(unit, 'corpse', 1);
      unit.trove.corpses = countOf(unit, 'corpse');
    }
    const urn = signatureRule(unit, 'urn');
    if (!urn || !unit.soul) continue;
    // 魂以生前的力道出手，不看主人的修為
    const kind = { ...byId(minions, 'urnSoul'), name: `${unit.soul.name}之魂` };
    unit.minions.push({ kind, hp: 1, maxHp: 1, power: unit.soul.might * urn.share / statOf(unit, 'spirit'), roundsLeft: Infinity, deathBlast: 0, cover: 0 });
  }
  for (const unit of [player, enemy]) {
    const ghosts = arrayRule(unit, 'ghosts');
    if (ghosts) {
      summon(unit, 'wraith', 1, ghosts.might);
      unit.array.seen = countOf(unit, 'wraith');
    }
    const sea = arrayRule(unit, 'sea');
    if (sea) unit.array.pool = wither(unit, unit.stats.hp * sea.pay);
  }
  const opening = scene();

  while (!over() && rounds.length < (enemyInfo.bout ?? balance.battle.maxRounds)) {
    lines = [];
    rounds.push({ number: rounds.length + 1, lines });
    if (rounds.length === 1) {
      for (const { prologue } of [playerInfo, enemyInfo]) if (prologue) say(null, { type: 'shift' }, prologue);
      unfold();
      showImprint();
      for (const unit of [player, enemy]) silence(unit);
    }
    for (const unit of [player, enemy]) {
      if (rounds.length === (unit.lull ?? 0) + 1) {
        const murk = murkOn(unit);
        if (murk) say(null, { type: 'shift' }, `蝕靈煞氣漫了上來，${unit.name}每回合流失${Math.round(unit.stats.qi * murk.drain)}點靈力，回復的靈力也少了${Math.round(murk.thin * 100)}%。`);
      }
    }
    turnLaws();
    swapBuffs();
    for (const unit of [player, enemy]) {
      unit.history.push({ hp: unit.hp, qi: unit.qi, taken: unit.taken });
      for (const { ascend } of unit.passives) if (ascend && rounds.length >= ascend.from) unit.ascension = Math.min(ascend.layers, unit.ascension + 1);
      if (rounds.length === 1) {
        const paid = Math.min(unit.hp - 1, Math.round(unit.stats.hp * passiveSum(unit, 'openingBleed')));
        if (paid > 0) {
          unit.hp -= paid;
          say(null, { type: 'ailment', status: 'sha' }, `${unit.name}體內正魔二氣相沖，自損${paid}點氣血。`, { target: unit.side, amount: paid });
        }
      }
      divine(unit);
      resign(unit);
      stirWarden(unit);
      stirRelics(unit);
      if (!over()) openSignature(unit);
      if (!over()) openArray(unit);
      stoke(unit);
      if (rounds.length === 1) awaken(unit, 'opening');
      if (rounds.length === 1) borrow(unit);
      const ready = rounds.length === 1 && !has(unit, 'noShield') ? Math.round(unit.stats.hp * passiveSum(unit, 'openingShield') * shieldFactor(unit)) : 0;
      if (ready > 0) {
        unit.shield.amount += ready;
        say(null, { type: 'recover', side: unit.side }, `${unit.name}立定如山，一身氣勁化為護盾，可承受${ready}點傷害。`);
      }
      awaken(unit, 'cycle');
    }
    react();
    const order = turnOrder();
    order.forEach((unit, index) => { unit.leading = index === 0; });
    if (arrayRule(order[0]!, 'storm')) order[0]!.array.count += 1;
    for (const unit of order) {
      for (const step of [takeTurn, formationActs, arrayActs, minionsAct]) {
        if (!over()) step(unit);
        react();
      }
    }
    if ([player, enemy].some((unit) => signatureRule(unit, 'twice'))) {
      for (const unit of order) {
        if (!over()) takeTurn(unit);
        react();
      }
      for (const { cooldowns } of [player, enemy]) if (!over()) tick(cooldowns);
    }
    for (const unit of order) {
      if (!over()) endRound(unit);
      react();
    }
    order.forEach(parch);
    callThunder();
    react();
    openCage();
    react();
    settleLegends();
    react();
    for (const unit of [player, enemy]) if (!over()) closeSignature(unit);
    for (const unit of [player, enemy]) if (!over()) closeArray(unit);
    for (const unit of [player, enemy]) {
      if (over() || unit.burnout?.until !== rounds.length) continue;
      unit.hp = 0;
      say(null, { type: 'spent', side: unit.side }, `最後一點火也熄了。${unit.name}還站著，人卻已經燒空了。`);
    }
    react();
  }

  const timeout = !over();
  // 打滿回合時，還沒還的光陰債也要算進去
  const left = (unit: Unit) => (unit.hp - unit.debts.reduce((sum, { amount }) => sum + amount, 0) - unit.trove.dues.reduce((sum, due) => sum + due, 0)) / unit.stats.hp;
  const playerWins = timeout
    ? left(player) > left(enemy)
    : player.hp > 0;
  return {
    opening, field: { domains: clash.active, laws, ...(lawCycle && { lawCycle }), ...(player.imprint && { imprint: player.imprint }) }, rounds, timeout, fated: player.fated, ...(player.possessed !== null && { possessed: true as const }), stonesSpent: player.scattered.spent - (playerWins ? player.scattered.refund : 0), winner: playerWins ? 'player' : 'enemy',
    maxHp: { player: player.stats.hp, enemy: enemy.stats.hp },
    maxQi: { player: player.stats.qi, enemy: enemy.stats.qi },
  };
}
