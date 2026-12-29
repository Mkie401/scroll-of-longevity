import { names } from './data';
import type { Rng } from './rng';
import type { Life } from './types';

/** 記住多少個用過的名字，其中最近幾個連姓氏、名字都不重複 */
const REMEMBERED = 200;
const RECENT_GIVEN = 60;
const RECENT_SURNAMES = 12;

const everyGiven = [...names.given, ...names.singles];

/** 沒有合適的可挑時，退回原本的清單 */
const preferred = <T>(items: readonly T[], test: (item: T) => boolean): readonly T[] => {
  const kept = items.filter(test);
  return kept.length ? kept : items;
};

/** 取一個沒用過的名字：used 由舊到新，避開其中的全名，也避開最近的姓與名 */
export function pickName(rng: Rng, used: readonly string[], surnames: readonly string[] = names.surnames): string {
  const recent = used.slice(-RECENT_GIVEN);
  const lately = used.slice(-RECENT_SURNAMES);
  const given = rng.pick(preferred(everyGiven, (id) => !recent.some((name) => name.endsWith(id))));
  const fresh = preferred(surnames, (id) => !given.includes(id) && !used.includes(id + given));
  return rng.pick(preferred(fresh, (id) => !lately.some((name) => name.startsWith(id)))) + given;
}

/** 記下用過的名字，太久以前的就忘了 */
export const rememberNames = (used: readonly string[], ...more: string[]): string[] =>
  [...new Set([...used, ...more])].slice(-REMEMBERED);

/** 這一世新登場的人；前幾世見過的名字也會避開 */
export function newcomer(life: Life, rng: Rng): string {
  const name = pickName(rng, life.metNames);
  life.metNames = rememberNames(life.metNames, name);
  return name;
}
