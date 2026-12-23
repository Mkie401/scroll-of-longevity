import { boonSum } from './boons';
import { byId, relicRules, relics, type Relic } from './data';
import { addChronicle, clampAttribute } from './life';
import type { Rng } from './rng';
import type { AttributeId, Life, LivingSave, Meta } from './types';

/** 還沒得到過的飾品；每一件只會出現一次，下一世也不會重複 */
export const unclaimed = (meta: Meta): Relic[] => relics.filter(({ id }) => !meta.relics.includes(id));

/** 能帶幾件飾品 */
export const relicSlots = (levels: Pick<Life, 'upgrades'>): number => relicRules.slots + boonSum({ upgrades: levels.upgrades }, 'relicSlots');

/** 選擇下一世要不要帶上這件飾品 */
export function toggleRelic(meta: Meta, id: string): void {
  if (!meta.relics.includes(id)) throw new Error(`還沒有${byId(relics, id).name}`);
  if (meta.equipped.includes(id)) {
    meta.equipped = meta.equipped.filter((other) => other !== id);
    return;
  }
  if (meta.equipped.length >= relicSlots(meta)) throw new Error('飾品欄位已滿');
  meta.equipped.push(id);
}

/**
 * 從還沒得到過的飾品中隨機得到一件；全都有了則回傳 null。
 * 這一世還有空位就當場戴上，否則先收著，下一世再選。
 */
export function claimRelic({ life, meta }: LivingSave, rng: Rng): Relic | null {
  const pool = unclaimed(meta);
  if (pool.length === 0) return null;
  const relic = rng.pick(pool);
  meta.relics.push(relic.id);
  if (meta.equipped.length < relicSlots(meta)) meta.equipped.push(relic.id);
  if (life.relics.length < relicSlots(life)) wear(life, relic);
  addChronicle(life, `得到${relic.name}，此後歸你所有。`, 'milestone');
  return relic;
}

function wear(life: Life, { id, effects }: Relic): void {
  life.relics.push(id);
  // 壽元與屬性在投胎時算入，中途得到的在這裡補上
  life.lifespanMonths += (effects.lifespanYears ?? 0) * 12;
  for (const [attribute, value] of Object.entries(effects.attributes ?? {}) as [AttributeId, number][]) {
    life.attributes[attribute] = clampAttribute(life.attributes[attribute] + value);
  }
}
