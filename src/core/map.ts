import { byId, locations, map, type Location } from './data';
import type { Life } from './types';

export const locationOf = (life: Life): Location => byId(locations, life.location);

export const isOpenTo = (life: Life, location: Location): boolean => life.stage >= location.minStage;

/** 只走境界允許的地點，回傳到達目的地最少要花的月數；走不到則為 null。 */
export function travelMonths(life: Life, to: string): number | null {
  const distance = new Map([[life.location, 0]]);
  const queue = [life.location];
  // 找到更短的路就重新排入，直到沒有路程可以再縮短
  for (const current of queue) {
    for (const [a, b, months = 1] of map.roads) {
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
