import type { Effect } from './data';

/** 野外失傳的技法、功法與殘頁 */
export const isLore = (effects: Effect[]): boolean =>
  effects.some((effect) => effect.type === 'fragment' || (effect.type === 'skill' && effect.rank === 'inner') || (effect.type === 'art' && effect.id !== undefined));
