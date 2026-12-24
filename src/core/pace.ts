import { balance } from './data';
import { realmIndex } from './stages';
import type { Life } from './types';

export type Pace = (typeof balance.pace)[number];

/** 練氣到元嬰的步調，平靜遊歷的所得以它為準 */
export const BASE_PACE: Pace = balance.pace[0]!;

/** 目前境界的時間尺度：一次打坐、沉澱與遊歷各花多久 */
export const paceOf = (life: Pick<Life, 'stage'>): Pace =>
  balance.pace.filter(({ realm }) => realm <= realmIndex(life.stage)).at(-1)!;
