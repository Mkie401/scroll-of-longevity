export type AttributeId = 'insight' | 'mood' | 'luck';
export type CombatId = 'hp' | 'qi' | 'attack' | 'defense' | 'speed' | 'spirit';
export type Tier = 'light' | 'medium' | 'severe';
export type EnemyKind = 'beast' | 'human';
export type DeathCause = 'lifespan' | 'daoDeath' | 'retire' | 'secretRealm' | EnemyKind;
export type EntryKind = 'normal' | 'good' | 'bad' | 'milestone';

export interface Entry {
  /** 事件發生時的年齡（月） */
  age: number;
  text: string;
  kind: EntryKind;
}

export interface Affliction {
  id: string;
  /** 隨時間消退的剩餘月數 */
  monthsLeft?: number;
  /** 只有靜養才會減少的剩餘月數 */
  restMonthsLeft?: number;
  /** 回到此階段時解除（修為盡廢） */
  untilStage?: number;
}

/** 遊歷遇上、尚未決定迎戰或避開的敵人 */
export interface Encounter {
  enemyId: string;
  stage: number;
  /** 個體強弱，乘在全屬性上 */
  strength: number;
  /** 死鬥：落敗則這一世直接結束 */
  deadly: boolean;
  /** 奇遇引發的戰鬥，得勝後額外給予的戰利品 */
  spoils?: string;
}

/** 秘境探險的進度 */
export interface Delve {
  /** 0 起算的樓層 */
  floor: number;
  /** 這一層的守關者已被擊敗 */
  cleared: boolean;
}

export interface Loadout {
  art: string | null;
  /** 依施放優先順序排列 */
  skills: string[];
}

export interface Life {
  name: string;
  originId: string;
  roots: string[];
  attributes: Record<AttributeId, number>;
  birthMood: number;
  ageMonths: number;
  lifespanMonths: number;
  /** 0 起算的小階段：0 練氣前期、3 築基前期 */
  stage: number;
  maxStage: number;
  cultivation: number;
  /** 修為圓滿後繼續打坐的月數，提高下一次突破的成功率，突破後不論成敗都歸零 */
  settledMonths: number;
  afflictions: Affliction[];
  lifespanWarned: boolean;
  knownArts: string[];
  knownSkills: string[];
  loadout: Loadout;
  encounter: Encounter | null;
  /** 目前所在地點 */
  location: string;
  stones: number;
  /** 等待玩家選擇的奇遇 */
  adventure: string | null;
  /** 這一世遇過的奇遇 */
  adventures: string[];
  /** 奇遇連鎖留下的線頭 */
  flags: string[];
  /** 丹藥等外物提供的下次突破成功率，突破後歸零 */
  breakthroughAid: number;
  delve: Delve | null;
  /** 最近一次進入的是秘境第幾次開啟，沒進過為 -1 */
  lastOpening: number;
  /** 這一世曾擊敗高一個大境界的敵人 */
  overcameRealm: boolean;
  /** 這一世生效的輪迴樹節點，投胎時定下，之後開關只影響下一世 */
  perks: string[];
  chronicle: Entry[];
  log: Entry[];
}

export interface PointLine {
  label: string;
  points: number;
}

export interface Settlement {
  name: string;
  originId: string;
  roots: string[];
  ageMonths: number;
  maxStage: number;
  endingId: string;
  lines: PointLine[];
  total: number;
  chronicle: Entry[];
}

export interface Meta {
  points: number;
  lives: number;
  achievements: string[];
  /** 已領過的「靈根首次達境界」獎勵，格式為 靈根id:境界id */
  rootRealms: string[];
  originCounts: Record<string, number>;
  endingsSeen: string[];
  severeSeen: string[];
  /** 累計死於死鬥的次數 */
  timesSlain: number;
  /** 輪迴樹上已點亮的節點 */
  perks: string[];
  /** 奇遇圖鑑 */
  adventuresSeen: string[];
  /** 已點亮但被玩家關閉的節點 */
  perksOff: string[];
}

interface SaveBase {
  version: 4;
  /** 亂數狀態一併存檔，重新整理也無法改變結果 */
  rng: number;
  worldMonths: number;
  meta: Meta;
}

export type Save =
  | (SaveBase & { phase: 'birth' })
  | (SaveBase & { phase: 'life'; life: Life })
  | (SaveBase & { phase: 'settlement'; settlement: Settlement });

export type LivingSave = Extract<Save, { phase: 'life' }>;
