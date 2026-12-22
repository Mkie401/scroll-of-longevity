import achievementsJson from '../data/achievements.json';
import balance from '../data/balance.json';
import consequencesJson from '../data/consequences.json';
import endingsJson from '../data/endings.json';
import names from '../data/names.json';
import originsJson from '../data/origins.json';
import realmsJson from '../data/realms.json';
import rootsJson from '../data/roots.json';
import texts from '../data/texts.json';
import upgradesJson from '../data/upgrades.json';
import type { AttributeId, CombatId, DeathCause, Tier, UpgradeId } from './types';

export interface Realm {
  id: string;
  name: string;
  lifespanYears: number;
  cultivationBase: number;
  sitGain: number;
  passiveGain: number;
  /** 突破「進入」該小階段的基礎成功率，起始階段為 null */
  breakthroughRates: (number | null)[];
  location: string;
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
}

export interface RootElement {
  id: string;
  name: string;
  special: boolean;
}

export interface RootGrade {
  id: string;
  name: string;
  count: number;
  special: boolean;
  weight: number;
  multiplier: number;
  breakthroughBonus: number;
  /** 每級「根骨」強化對權重的倍率 */
  qualityFactor: number;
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
}

export interface Ending {
  id: string;
  name: string;
  cause: DeathCause;
  minLifeRatio?: number;
  points: number;
  hint: string;
  text: string;
}

export type AchievementCondition =
  | { type: 'realm'; realm: string }
  | { type: 'lives'; count: number }
  | { type: 'sameOrigin'; count: number };

export interface Achievement {
  id: string;
  name: string;
  description: string;
  points: number;
  condition: AchievementCondition;
}

export interface Upgrade {
  id: UpgradeId;
  name: string;
  description: string;
  cost: number;
  max: number;
}

export { balance, names, texts };
export const realms: Realm[] = realmsJson;
export const origins: Origin[] = originsJson;
export const elements: RootElement[] = rootsJson.elements;
export const rootGrades: RootGrade[] = rootsJson.grades;
export const consequences = consequencesJson as Consequence[];
export const endings = endingsJson as Ending[];
export const achievements = achievementsJson as Achievement[];
export const upgrades = upgradesJson as Upgrade[];

export function byId<T extends { id: string }>(items: readonly T[], id: string): T {
  const item = items.find((candidate) => candidate.id === id);
  if (!item) throw new Error(`找不到資料：${id}`);
  return item;
}
