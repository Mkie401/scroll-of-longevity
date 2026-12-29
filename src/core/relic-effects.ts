import { byId, relicPairs, relics, type Passive, type Relic, type RelicPair } from './data';
import type { RelicRules } from './relic-rules';
import { realmIndex } from './stages';
import type { Life, RelicState } from './types';

type Wearer = Pick<Life, 'relics' | 'relicState'>;

/** 投胎時的樣子；past 為上一世的死因，還沒有前世則為 null */
export const freshRelicState = (past: string | null = null): RelicState => ({
  past, satMonths: 0, pearl: 0, wick: 'unlit', demonRetried: false, warded: false, bells: { realm: 0, used: 0 }, coins: { realm: 0, used: 0 }, compass: null, copied: null, seen: [],
});

type Source = Pick<Relic, 'description' | 'passive' | 'rules'>;

/** 一件飾品此刻的效果；含靈玉蟬看上一世怎麼結束 */
export function memoryOf({ past: memories }: Relic, past: string | null) {
  return memories?.find(({ causes }) => !causes || (past !== null && causes.includes(past)));
}

/** 兩件都帶著的成對效果 */
export const activePairs = ({ relics: worn }: Pick<Life, 'relics'>): RelicPair[] => relicPairs.filter((pair) => pair.relics.every((id) => worn.includes(id)));

const sourcesOf = (life: Wearer): Source[] => [
  ...life.relics.map((id): Source => {
    const relic = byId(relics, id);
    return memoryOf(relic, life.relicState.past) ?? relic;
  }),
  ...activePairs(life),
];

/** 飾品在戰鬥外的規則；沒有則為 0 */
export const relicSum = (life: Wearer, key: keyof RelicRules): number =>
  life.relics.length ? sourcesOf(life).reduce((sum, { rules }) => sum + (rules?.[key] ?? 0), 0) : 0;

export const relicPassives = (life: Wearer): Passive[] => sourcesOf(life).flatMap(({ passive }) => passive ?? []);

/** 戰鬥畫面上列出的飾品 */
export const battleRelics = (life: Wearer): { name: string; description: string }[] => [
  ...life.relics.map((id) => byId(relics, id)).filter((relic) => (memoryOf(relic, life.relicState.past) ?? relic).passive)
    .map((relic) => ({ name: relic.name, description: describeRelic(relic, life.relicState.past) })),
  ...activePairs(life).filter(({ passive }) => passive).map(({ name, description }) => ({ name: `成對．${name}`, description })),
];

/** 打坐時聚靈環此刻的加成 */
export const streakBonus = (life: Wearer, unit: number): number =>
  Math.min(relicSum(life, 'streakMax'), relicSum(life, 'streakBonus') * Math.floor(life.relicState.satMonths / unit));

/** 每個大境界重新計次的飾品，這個境界還剩幾次 */
export function chargesLeft(life: Wearer & Pick<Life, 'stage'>, key: 'bells' | 'coins'): number {
  const { realm, used } = life.relicState[key];
  return Math.max(0, relicSum(life, key) - (realm === realmIndex(life.stage) ? used : 0));
}

export function spendCharge(life: Wearer & Pick<Life, 'stage'>, key: 'bells' | 'coins'): void {
  const realm = realmIndex(life.stage);
  const state = life.relicState[key];
  life.relicState[key] = { realm, used: state.realm === realm ? state.used + 1 : 1 };
}

/** 給玩家看的效果；含靈玉蟬在這一世附上實際得到的能力 */
export function describeRelic(relic: Relic, past?: string | null): string {
  if (!relic.past) return relic.description;
  if (past === undefined) return `${relic.description}：${relic.past.map(({ when, description }) => `${when}，${description}`).join('；')}`;
  const { when, description } = memoryOf(relic, past)!;
  return `${when}，${description}`;
}

/** 由正途學會了玉簡裡的技法，從此不隨玉簡改寫而消失 */
export function masterCopied(life: Life, id: string): void {
  if (life.relicState.copied === id) life.relicState.copied = null;
}
