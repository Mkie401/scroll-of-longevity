import { balance, byId, expeditions, locations, map, sects, type Location, type RealmKind } from './data';
import { abodeRules } from './data';
import { relicSum } from './relic-effects';
import { traitsOf } from './life';
import { isShrouded } from './storm-rules';
import { LAST_STAGE } from './stages';
import type { Life } from './types';

export const locationOf = (life: Life): Location => byId(locations, life.location);

/** 修為還到不了自家山門的弟子（例如生在宗門的練氣修士），由宗門飛舟接送；其餘情形為 null */
export function ferryHome(life: Life): Location | null {
  if (!life.sect) return null;
  const home = byId(locations, byId(sects, life.sect.id).location);
  return life.stage < home.minStage ? home : null;
}

/** 修為未到，憑體質與頭上三層以上的雲闖得進去的地點。秘境的對手跟著來者走，放寬只會變成提早拿寶物，所以仍照門檻 */
export const isTrespassing = (life: Life, location: Location): boolean =>
  isShrouded(life) && withinTrespass(life, location);

/** 只看境界，雲夠厚時闖得進去的地點 */
export const withinTrespass = (life: Life, location: Location): boolean =>
  life.stage < location.minStage && location.kind !== 'secretRealm' && life.stage + (traitsOf(life).trespassStages ?? 0) >= location.minStage;

export const isOpenTo = (life: Life, location: Location): boolean =>
  life.stage >= location.minStage || isTrespassing(life, location) || ferryHome(life)?.id === location.id;

/** 只走境界允許的地點；身在修為不足之處（例如地圖改版前就在那裡）時可以一路退出來。回傳到得了的每個地方與最少要花的月數。 */
export function reachable(life: Life): Map<string, number> {
  const distance = new Map([[life.location, 0]]);
  const queue = [life.location];
  const home = ferryHome(life);
  const roads: typeof map.roads = home ? [...map.roads, [map.ferry.from, home.id, map.ferry.months]] : map.roads;
  const stranded = !isOpenTo(life, locationOf(life));
  // 找到更短的路就重新排入，直到沒有路程可以再縮短
  for (const current of queue) {
    for (const [a, b, months = 1] of roads) {
      if (a !== current && b !== current) continue;
      const next = a === current ? b : a;
      const total = distance.get(current)! + months;
      if (total >= (distance.get(next) ?? Infinity) || !(stranded || isOpenTo(life, byId(locations, next)))) continue;
      distance.set(next, total);
      queue.push(next);
    }
  }
  for (const id of distance.keys()) if (!isOpenTo(life, byId(locations, id))) distance.delete(id);
  return distance;
}

/** 到一個地方最少要花的月數；走不到則為 null */
export const travelMonths = (life: Life, to: string): number | null => reachable(life).get(to) ?? null;

/** 帶著歸舟燈時，一步就能回去的地方 */
export const isHaven = (life: Life, to: string): boolean =>
  relicSum(life, 'homeward') > 0 && isOpenTo(life, byId(locations, to)) &&
  ((life.sect !== null && byId(sects, life.sect.id).location === to) || (life.abode !== null && abodeRules.site === to));

/** 動身前往一個地方實際要花的月數；歸舟燈照得見的地方為 0 */
export const journeyMonths = (life: Life, to: string): number | null => (isHaven(life, to) ? 0 : travelMonths(life, to));

const clamp = (value: number, [low, high]: [number, number]) => Math.min(high, Math.max(low, value));

/** 敵人的境界以自己的修為為準，但不會超出當地的範圍 */
export const foeStage = (life: Life, location: Location, offset: number): number =>
  clamp(clamp(life.stage + offset, location.foes ?? [0, LAST_STAGE]), [0, LAST_STAGE]);

const { tower, maze, voyage, palace } = expeditions;
/** 各秘境的對手比玩家高或低幾階 */
const REALM_OFFSETS: Record<RealmKind, number[]> = {
  cave: map.secretRealm.floors.map(({ offset }) => offset),
  tower: [...tower.rooms, ...tower.answers].flatMap(({ fight }) => fight?.offset ?? []),
  maze: [maze.camp, maze.ambush, maze.boss].map(({ offset }) => offset),
  palace: palace.floors.map(({ offset }) => offset),
  voyage: [...voyage.headings.flatMap(({ events }) => events.flatMap(({ fight }) => fight?.offset ?? [])), voyage.boss.offset],
};

/** 以目前的修為，在這裡實際會遇到的最低與最高境界；宗門內不遊歷，為 null */
export function foesMet(life: Life, location: Location): [number, number] | null {
  if (location.kind === 'sect') return null;
  const offsets = location.realm
    ? REALM_OFFSETS[location.realm]
    : [...balance.travel.stageOffsets.normal, ...(location.dangerFactor ? balance.travel.stageOffsets.deadly : [])];
  // 秘境的對手跟著玩家走，還進不去時以門檻的境界估算
  const visitor = location.realm ? { ...life, stage: Math.max(life.stage, location.minStage) } : life;
  const stages = offsets.map((offset) => foeStage(visitor, location, offset));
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
