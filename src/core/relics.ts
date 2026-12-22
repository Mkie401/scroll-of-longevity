import { relics, type Relic } from './data';
import { addChronicle, clampAttribute } from './life';
import type { Rng } from './rng';
import type { AttributeId, LivingSave, Meta } from './types';

/** 還沒得到過的飾品；每一件只會出現一次，下一世也不會重複 */
export const unclaimed = (meta: Meta): Relic[] => relics.filter(({ id }) => !meta.relics.includes(id));

/** 從還沒得到過的飾品中隨機得到一件，當下就生效，之後每一世都帶著；全都有了則回傳 null */
export function claimRelic({ life, meta }: LivingSave, rng: Rng): Relic | null {
  const pool = unclaimed(meta);
  if (pool.length === 0) return null;
  const relic = rng.pick(pool);
  meta.relics.push(relic.id);
  life.relics.push(relic.id);
  // 壽元與屬性在投胎時算入，中途得到的在這裡補上
  life.lifespanMonths += (relic.effects.lifespanYears ?? 0) * 12;
  for (const [id, value] of Object.entries(relic.effects.attributes ?? {}) as [AttributeId, number][]) {
    life.attributes[id] = clampAttribute(life.attributes[id] + value);
  }
  addChronicle(life, `得到${relic.name}，此後生生世世隨身。`, 'milestone');
  return relic;
}
