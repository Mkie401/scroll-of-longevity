import { balance, byId, locations, map, sects, type Location } from './data';
import { LAST_STAGE } from './stages';
import type { Life } from './types';

export const locationOf = (life: Life): Location => byId(locations, life.location);

/** 修為還到不了自家山門的弟子（例如生在宗門的練氣修士），由宗門飛舟接送；其餘情形為 null */
export function ferryHome(life: Life): Location | null {
  if (!life.sect) return null;
  const home = byId(locations, byId(sects, life.sect.id).location);
  return life.stage < home.minStage ? home : null;
}

export const isOpenTo = (life: Life, location: Location): boolean =>
  life.stage >= location.minStage || ferryHome(life)?.id === location.id;

/** 只走境界允許的地點，回傳到達目的地最少要花的月數；走不到則為 null。 */
export function travelMonths(life: Life, to: string): number | null {
  const distance = new Map([[life.location, 0]]);
  const queue = [life.location];
  const home = ferryHome(life);
  const roads: typeof map.roads = home ? [...map.roads, [map.ferry.from, home.id, map.ferry.months]] : map.roads;
  // 找到更短的路就重新排入，直到沒有路程可以再縮短
  for (const current of queue) {
    for (const [a, b, months = 1] of roads) {
      if (a !== current && b !== current) continue;
      const next = a === current ? b : a;
      const total = distance.get(current)! + months;
      if (total >= (distance.get(next) ?? Infinity) || !isOpenTo(life, byId(locations, next))) continue;
      distance.set(next, total);
      queue.push(next);
    }
  }
  return distance.get(to) ?? null;
}

export interface RealmSchedule {
  /** 第幾次開啟，每次只能進去一回 */
  opening: number;
  open: boolean;
  /** 開啟中為距關閉的月數，關閉中為距下次開啟的月數 */
  months: number;
}

export function realmSchedule(worldMonths: number): RealmSchedule {
  const { periodMonths, openMonths } = map.secretRealm;
  const phase = worldMonths % periodMonths;
  const open = phase < openMonths;
  return {
    opening: Math.floor(worldMonths / periodMonths),
    open,
    months: (open ? openMonths : periodMonths) - phase,
  };
}

const clamp = (value: number, [low, high]: [number, number]) => Math.min(high, Math.max(low, value));

/** 敵人的境界以自己的修為為準，但不會超出當地的範圍 */
export const foeStage = (life: Life, location: Location, offset: number): number =>
  clamp(clamp(life.stage + offset, location.foes ?? [0, LAST_STAGE]), [0, LAST_STAGE]);

/** 以目前的修為，在這裡實際會遇到的最低與最高境界；宗門內不遊歷，為 null */
export function foesMet(life: Life, location: Location): [number, number] | null {
  if (location.kind === 'sect') return null;
  const offsets = location.kind === 'secretRealm'
    ? map.secretRealm.floors.map(({ offset }) => offset)
    : [...balance.travel.stageOffsets.normal, ...(location.dangerFactor ? balance.travel.stageOffsets.deadly : [])];
  const stages = offsets.map((offset) => foeStage(life, location, offset));
  return [Math.min(...stages), Math.max(...stages)];
}

export type Threat = 'trivial' | 'easy' | 'even' | 'hard' | 'deadly';

/** 與自己同階的對手換到這裡會高或低幾階，據此分出難易 */
export function threatOf(life: Life, location: Location): Threat | null {
  if (location.kind === 'sect') return null;
  const gap = foeStage(life, location, 0) - life.stage;
  if (gap <= -2) return 'trivial';
  if (gap < 0) return 'easy';
  if (gap === 0) return 'even';
  return gap === 1 ? 'hard' : 'deadly';
}
