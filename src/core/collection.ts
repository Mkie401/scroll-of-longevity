import { arts, byId, elixirs, formations, gearItems, heirlooms, pills, plates, skills, treasures } from './data';
import { isComplete } from './formation';
import type { Collection, Life, Meta } from './types';

/** 飾品本來就跨世保留，記在 meta.relics，不重複收 */
const shelves: Record<keyof Collection, readonly { id: string }[]> = {
  arts, skills, gear: gearItems, heirlooms, plates, formations, pills: [...pills, ...elixirs], treasures,
};
export const collectionKinds = Object.keys(shelves) as (keyof Collection)[];

export const emptyCollection = (): Collection => ({ arts: [], skills: [], gear: [], heirlooms: [], plates: [], formations: [], pills: [], treasures: [] });

/** 收進圖鑑，已經有的不重複 */
export function addToCollection({ collection }: Pick<Meta, 'collection'>, kind: keyof Collection, ids: readonly string[]): void {
  for (const id of ids) if (!collection[kind].includes(id)) collection[kind].push(id);
}

/** 把這一世手上的東西都記進圖鑑 */
export function recordCollection(meta: Pick<Meta, 'collection'>, life: Pick<Life, 'knownArts' | 'knownSkills' | 'gear' | 'heirlooms' | 'plates' | 'formations' | 'pills' | 'medicines' | 'treasures'>): void {
  addToCollection(meta, 'arts', life.knownArts);
  addToCollection(meta, 'skills', life.knownSkills);
  addToCollection(meta, 'gear', life.gear.owned);
  addToCollection(meta, 'heirlooms', life.heirlooms);
  addToCollection(meta, 'plates', life.plates);
  addToCollection(meta, 'formations', Object.keys(life.formations).filter((id) => isComplete(life, id)));
  addToCollection(meta, 'pills', life.pills);
  addToCollection(meta, 'pills', life.medicines);
  addToCollection(meta, 'treasures', life.treasures);
}

export const isCollected = ({ collection, relics: held }: Meta, kind: keyof Collection | 'relics', id: string): boolean =>
  (kind === 'relics' ? held : collection[kind]).includes(id);

/** 驗證存檔裡的圖鑑；查不到的 id 由 byId 丟出錯誤 */
export function checkCollection(collection: Record<string, unknown>): void {
  for (const kind of collectionKinds) {
    const ids = collection[kind];
    if (!Array.isArray(ids) || new Set(ids).size !== ids.length) throw new Error('存檔欄位有誤：collection');
    ids.forEach((id) => byId(shelves[kind], String(id)));
  }
}
