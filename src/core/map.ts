import { byId, locations, map, type Location } from './data';
import type { Life } from './types';

export const locationOf = (life: Life): Location => byId(locations, life.location);

export const isOpenTo = (life: Life, location: Location): boolean => life.stage >= location.minStage;

/** 只走境界允許的地點，回傳到達目的地要花的月數；走不到則為 null。每段路一個月。 */
export function travelMonths(life: Life, to: string): number | null {
  const distance = new Map([[life.location, 0]]);
  const queue = [life.location];
  for (const current of queue) {
    for (const road of map.roads) {
      if (!road.includes(current)) continue;
      const next = road.find((id) => id !== current)!;
      if (distance.has(next) || !isOpenTo(life, byId(locations, next))) continue;
      distance.set(next, distance.get(current)! + 1);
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
