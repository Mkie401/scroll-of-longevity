import achievementsJson from '../data/achievements.json';
import artsJson from '../data/arts.json';
import balance from '../data/balance.json';
import consequencesJson from '../data/consequences.json';
import enemiesJson from '../data/enemies.json';
import endingsJson from '../data/endings.json';
import names from '../data/names.json';
import originsJson from '../data/origins.json';
import perksJson from '../data/perks.json';
import realmsJson from '../data/realms.json';
import rootsJson from '../data/roots.json';
import skillsJson from '../data/skills.json';
import talentsJson from '../data/talents.json';
import texts from '../data/texts.json';
import type { AttributeId, CombatId, DeathCause, EnemyKind, Tier } from './types';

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
  /** 五行相剋：此靈根所剋的靈根 */
  overcomes?: string;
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
  | { type: 'sameOrigin'; count: number }
  | { type: 'overcomeRealm' }
  | { type: 'slain'; count: number };

export interface Achievement {
  id: string;
  name: string;
  description: string;
  points: number;
  condition: AchievementCondition;
}

export interface PerkEffects {
  attributes?: Partial<Record<AttributeId, number>>;
  /** 加成比例，0.1 為 +10% */
  combat?: Partial<Record<CombatId, number>>;
  lifespanYears?: number;
  rootQuality?: number;
  specialRootFactor?: number;
  breakthroughBonus?: number;
  /** 突破失敗時，中度後果增加的機率 */
  mediumSeverity?: number;
  startingArts?: number;
  startingSkills?: number;
  deadlyFactor?: number;
  winGainFactor?: number;
  lootFactor?: number;
}

/** 輪迴樹的節點。與戰鬥中的 Talent（靈根天賦）是兩回事 */
export interface Perk {
  id: string;
  name: string;
  description: string;
  cost: number;
  /** 前置節點，點亮任一個即可 */
  requires: string[];
  /** 畫面位置：第幾欄、由下往上第幾層 */
  at: [number, number];
  /** 點亮後可由玩家開啟或關閉 */
  toggle?: boolean;
  effects: PerkEffects;
}

export interface PerkBranch {
  id: string;
  name: string;
  column: number;
}

export type SkillEffect =
  | { type: 'damage'; power: number; hits: number }
  | { type: 'heal'; ratio: number }
  | { type: 'dot'; status: 'burn' | 'chill'; power: number; rounds: number }
  | { type: 'poison'; stacks: number }
  | { type: 'modifier'; target: 'self' | 'enemy'; stat: CombatId; value: number; rounds: number }
  | { type: 'control'; status: 'stun' | 'petrify' | 'freeze'; chance: number; rounds: number }
  | { type: 'seal'; rounds: number }
  | { type: 'initiative' };

export interface Skill {
  id: string;
  name: string;
  element: string;
  /** 對應宗門的外門、內門技法，宗門開放後沿用 */
  rank: 'outer' | 'inner';
  /** 投胎時可能自帶的入門技法 */
  starter?: boolean;
  cooldown: number;
  /** 佔最大靈力的比例 */
  qiCost: number;
  effects: SkillEffect[];
}

export interface Passive {
  stats?: Partial<Record<CombatId, number>>;
  /** 每回合回復的最大氣血比例 */
  regen?: number;
  attackPoison?: number;
  attackSlow?: { value: number; rounds: number };
  poisonImmune?: boolean;
  elementDamage?: Record<string, number>;
}

export interface Art {
  id: string;
  name: string;
  description: string;
  passive: Passive;
}

export interface Talent extends Art {
  root: string;
}

/** 戰鬥小人的造型 */
export interface Look {
  robe: string;
  trim: string;
  skin: string;
  feature: 'human' | 'masked' | 'fox' | 'bear' | 'python' | 'ape' | 'eagle' | 'spider';
  scale: number;
  bulk: number;
  weapon?: 'sword' | 'blade';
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
}

export { balance, names, texts };
export const realms: Realm[] = realmsJson;
export const origins: Origin[] = originsJson;
export const elements: RootElement[] = rootsJson.elements;
export const rootGrades: RootGrade[] = rootsJson.grades;
export const consequences = consequencesJson as Consequence[];
export const endings = endingsJson as Ending[];
export const achievements = achievementsJson as Achievement[];
export const skills = skillsJson as Skill[];
export const arts: Art[] = artsJson;
export const talents = talentsJson as Talent[];
export const enemies = enemiesJson as Enemy[];
export const perks = perksJson.nodes as Perk[];
export const perkBranches: PerkBranch[] = perksJson.branches;

export function byId<T extends { id: string }>(items: readonly T[], id: string): T {
  const item = items.find((candidate) => candidate.id === id);
  if (!item) throw new Error(`找不到資料：${id}`);
  return item;
}
