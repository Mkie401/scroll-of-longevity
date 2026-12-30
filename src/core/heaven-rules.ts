import { heaven, type HeavenLevel } from './data';
import type { Acquaintance, Heaven, LegendState, Life } from './types';

/** 只讀不改的判斷。life.ts 等基礎模組會用到，所以這裡不能引用其他規則模組，否則會循環載入 */
type Watched = Pick<Life, 'stage' | 'heaven'>;

export const freshHeaven = (): Heaven => ({
  trace: 0, stance: null, stanceAge: -1, drained: {}, vein: false, forgotten: [], kept: [], lastForgot: -1, lastThunder: -1, breaches: 0,
});

export const freshLegends = (): LegendState => ({ met: [], beaten: [], hunts: [], craft: null, spare: [], cores: {} });

/** 天痕現在有幾道，合體之前沒有 */
export const traceLevel = ({ stage, heaven: { trace } }: Watched): number =>
  (stage < heaven.minStage ? 0 : heaven.levels.filter(({ at }) => trace >= at).length);

export const levelsOf = (life: Watched): HeavenLevel[] => heaven.levels.slice(0, traceLevel(life));

const has = (life: Watched, id: HeavenLevel['id']): boolean => levelsOf(life).some((level) => level.id === id);

export const isVeiled = (life: Watched): boolean => life.stage >= heaven.minStage && life.heaven.stance === 'veil';
export const isFlaunting = (life: Watched): boolean => life.stage >= heaven.minStage && life.heaven.stance === 'flaunt';

/** 此人已經不認得你；天痕淡回去就會想起來 */
export const hasForgotten = (life: Watched, who: Acquaintance): boolean => has(life, 'forgotten') && life.heaven.forgotten.includes(who);

/** 救下柳青禾後得到的信符 */
export const ALLY = 'ally';
/** 信符還在，她也還記得你 */
export const allied = (life: Watched & Pick<Life, 'flags'>): boolean => life.flags.includes(ALLY) && !hasForgotten(life, 'ally');

export function spendAlly(life: Life): void {
  life.flags = life.flags.filter((flag) => flag !== ALLY);
}

/** 宗門與坊市都當你是生人，仇家與追兵也一樣 */
export const isNameless = (life: Watched): boolean => has(life, 'nameless');

export const drawsThunder = (life: Watched): boolean => has(life, 'thunder');

/** 所在地被坐空了幾成靈氣 */
export function drainOf(life: Watched & Pick<Life, 'location'>): number {
  if (!has(life, 'drained')) return 0;
  const { from, span, most } = heaven.drain;
  return most * Math.min(1, Math.max(0, ((life.heaven.drained[life.location] ?? 0) - from) / span));
}
