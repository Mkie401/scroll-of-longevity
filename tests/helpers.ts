import { act, newSave, type Action } from '../src/core/game';
import type { Life, LivingSave, Save } from '../src/core/types';

export function born(seed = 1, change: Partial<Life> = {}): LivingSave {
  const { save } = act(newSave(seed), { type: 'reincarnate', levels: {} });
  if (save.phase !== 'life') throw new Error('投胎失敗');
  Object.assign(save.life, change);
  return save;
}

export function run(save: Save, ...actions: Action[]): Save {
  return actions.reduce((current, action) => act(current, action).save, save);
}

export function living(save: Save): LivingSave {
  if (save.phase !== 'life') throw new Error('這一世已經結束');
  return save;
}

/** 依序用不同種子嘗試，直到結果符合條件 */
export function search<T>(attempt: (seed: number) => T | undefined, tries = 5000): T {
  for (let seed = 0; seed < tries; seed++) {
    const result = attempt(seed);
    if (result !== undefined) return result;
  }
  throw new Error('找不到符合條件的種子');
}
