export type AttributeId = 'insight' | 'mood' | 'luck';
export type CombatId = 'hp' | 'qi' | 'attack' | 'defense' | 'speed' | 'spirit';
export type Tier = 'light' | 'medium' | 'severe';
export type UpgradeId = 'rootQuality' | 'luck' | 'insight' | 'mood';
export type DeathCause = 'lifespan' | 'daoDeath' | 'retire';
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
  afflictions: Affliction[];
  lifespanWarned: boolean;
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
}

interface SaveBase {
  version: 1;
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
