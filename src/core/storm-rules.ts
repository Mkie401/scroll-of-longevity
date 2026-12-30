import stormJson from '../data/storm.json';
import type { EncounterKind, Life } from './types';

/** 只讀不改的判斷。life.ts 與 map.ts 會用到，所以這裡不能引用其他規則模組，否則會循環載入 */
export type BoltKind = 'white' | 'blue' | 'red';

/** 天忌劫體頭上的劫雲；別的體質沒有 */
export interface Storm {
  /** 壓了幾層 */
  cloud: number;
  /** 天青還剩幾個月，這段時間不聚雲 */
  clear: number;
  /** 往下一步累積了幾個月 */
  drift: number;
  /** 在同一處待了幾步 */
  stayed: number;
  /** 雲裡是哪一種雷 */
  kind: BoltKind;
  /** 身上的焦痕 */
  scars: number;
  /** 雷已成形，等著收場 */
  falling: boolean;
  /** 把雷引進過的城，與幾歲（月）以前不讓你進 */
  shunned: Record<string, number>;
}

export interface BoltRule { id: BoltKind; name: string; minRealm: number; rule: string; landing: string }

export const storms = stormJson as unknown as Omit<typeof stormJson, 'kinds' | 'battle' | 'texts'> & {
  kinds: BoltRule[];
  battle: { from: number; base: number; foe: number; strong: number; self: number; stun: number; strongKinds: EncounterKind[] };
  texts: Omit<typeof stormJson.texts, 'omens'> & { omens: Record<string, string> };
};

type Clouded = Pick<Life, 'storm'>;

export const boltOf = ({ kind }: Pick<Storm, 'kind'>): BoltRule => storms.kinds.find(({ id }) => id === kind)!;

/** 剛落過雷，頭上還沒有雲 */
export const isClear = ({ storm }: Clouded): boolean => storm !== null && storm.clear > 0;

/** 焦痕留下的最大氣血比例 */
export const scarred = ({ storm }: Clouded): number => 1 - (storm?.scars ?? 0) * storms.scars.hp;

/** 再中一道雷就沒命 */
export const isDoomed = ({ storm }: Clouded): boolean => storm !== null && storm.scars >= storms.scars.most;

/** 雲夠厚，高境界的地方才認不出你的修為 */
export const isShrouded = ({ storm }: Clouded): boolean => storm !== null && storm.cloud >= storms.trespass;

/** 這座城還要幾個月才肯讓你進 */
export const shunnedMonths = ({ storm, ageMonths }: Pick<Life, 'storm' | 'ageMonths'>, town: string): number => Math.max(0, (storm?.shunned[town] ?? 0) - ageMonths);

/** 帶進這一戰的雷：第幾回合落、劈中各扣多少 */
export type StormFront = { kind: BoltKind; round: number; foe: number; self: number; /** 劈中自己就沒命 */ fatal: boolean; holds: string[] };
