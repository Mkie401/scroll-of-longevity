import { byId, laws, treasureRules, type Treasure } from '../core/data';
import { describePassive } from '../core/gear';
import type { Life } from '../core/types';

export const describeTreasure = ({ description, passive }: Treasure): string => (passive ? `${description}。${describePassive(passive)}` : description);

/** 已經收下的異寶；法印另寫刻了哪一條 */
export function treasureFact(life: Life, treasure: Treasure): string {
  if (treasure.imprint && life.imprint) {
    return `刻著「${byId(laws, life.imprint).name}」：${treasureRules.imprints[life.imprint]}`;
  }
  if (life.embodied.includes(treasure.id)) return `煉入肉身，化作「${treasure.body!.name}」：${treasure.body!.description}`;
  return describeTreasure(treasure);
}
