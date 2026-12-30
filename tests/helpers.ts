import { emptyCollection, recordCollection } from '../src/core/collection';
import { byId, origins } from '../src/core/data';
import { act, newSave, type Action } from '../src/core/game';
import type { Life, LivingSave, Save } from '../src/core/types';

export function born(seed = 1, change: Partial<Life> = {}): LivingSave {
  const { save } = act(newSave(seed), { type: 'reincarnate' });
  if (save.phase !== 'life') throw new Error('投胎失敗');
  // 自帶宗門、靈石、功法或仇家的出身會干擾其他測試，換一個種子重抽
  const { bornInSect, startingArts, stones, flags, special } = byId(origins, save.life.originId);
  if (bornInSect || startingArts || stones || flags || special || save.life.roots.length === 0) return born(seed + 100_003, change);
  // 體質的加成也會干擾，需要時由測試自己指定
  save.life.physiqueDraw = null;
  save.life.birth = null;
  save.meta.immortalMisses = 0;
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

/** 第 17 版以後才有的欄位 */
const ABODE_KEYS = ['bodyState', 'medicines', 'toxicity', 'antidoteAge', 'superb', 'recipes', 'ingredients', 'abode'];

/** 改寫成宗門試玩檔的第 17 版：沒有洞府與丹毒，另可去掉當時還沒有的欄位 */
export function sectTrialFile(save: LivingSave, lifeKeys: string[] = [], sectKeys: string[] = []): string {
  const old = JSON.parse(JSON.stringify(save));
  old.version = 17;
  delete old.meta.abode;
  delete old.meta.destined;
  for (const key of [...ABODE_KEYS, ...lifeKeys]) delete old.life[key];
  for (const key of sectKeys) delete old.life.sect[key];
  return JSON.stringify(old);
}

/** 第 27 版以後才有的跨世欄位 */
export const LEGACY_KEYS = ['highestStageReached', 'unlockedWildArts', 'unlockedWildSkills', 'tribulationSeen', 'heirArt', 'collection', 'treasureMisses', 'route', 'lineage', 'lastRecipes', 'purse', 'slip', 'immortalMisses'];

/** 改寫成第 13 版以前的內容：沒有新輪迴樹、飾品選帶與功法熟練度 */
export function outdated(save: Save, version: number): any {
  const old = JSON.parse(JSON.stringify(save));
  old.version = version;
  for (const key of ['upgrades', 'scenarios', 'scenariosOn', 'equipped', 'marked', 'destined', 'lastSkill', 'abode', 'lastCause', 'keptByPainter', ...LEGACY_KEYS]) delete old.meta[key];
  Object.assign(old.meta, { perks: [], perksOff: [] });
  if (old.life) {
    for (const key of ['upgrades', 'scenarios', 'carried', 'remembered', 'crossSkill', 'artMonths', 'stolenTalents', ...ABODE_KEYS, 'plates', 'fragments', 'infamy', 'feuds', 'graft', 'heavenly', 'treasures', 'embodied', 'treasureOffer', 'imprint', 'relicState']) delete old.life[key];
    old.life.perks = [];
  }
  return old;
}

/** 只從這一世的持有物補起的圖鑑 */
export const collectionOf = (life: Life) => {
  const collection = emptyCollection();
  recordCollection({ collection }, life);
  return collection;
};
