import type { Passive } from './data';

/** 次數與回合必須是整數，不隨倍率縮放 */
const COUNTS = ['rounds', 'attackPoison', 'hitPoison', 'openingPoison', 'cap', 'mindful', 'start', 'max', 'swift', 'under', 'healPoison', 'again', 'rageCap', 'freeSwords', 'floor', 'split', 'grown', 'tiers'];

/** 等比放大或縮小被動的效果；放大時不加重副作用 */
export function scalePassive(passive: Passive, factor: number): Passive {
  const walk = (value: unknown): unknown => {
    if (typeof value === 'number') return factor > 1 && value < 0 ? value : value * factor;
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, k === 'signature' || k === 'array' || COUNTS.includes(k) ? v : walk(v)]));
    return value;
  };
  return walk(passive) as Passive;
}
