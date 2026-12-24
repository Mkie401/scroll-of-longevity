import { boonFactor, boonSum, type Boons } from './boons';
import { balance, byId, origins, type Origin } from './data';
import type { Rng } from './rng';
import type { Meta } from './types';

export const specialOrigins: Origin[] = origins.filter(({ special }) => special);
const ordinaryOrigins = origins.filter(({ special }) => !special);

/** 沒有指定時，生為特殊出身的機率 */
export const specialChance = (boons: Boons): number => balance.specialOriginChance * boonFactor(boons, 'specialOriginFactor');

/** 指定某種特殊出身的花費，看輪迴樹的折扣 */
export const originPrice = (meta: Meta, { special }: Origin): number => Math.round(special!.cost * boonFactor({ upgrades: meta.upgrades }, 'originPriceFactor'));

/** 決定這一世的出身：指定過的必定如願，用掉後下一世重新聽天由命 */
export function rollOrigin(rng: Rng, meta: Meta, boons: Boons): Origin {
  const { destined } = meta;
  if (destined) {
    meta.destined = null;
    return byId(origins, destined.id);
  }
  if (rng.chance(specialChance(boons))) return rng.pick(specialOrigins);
  const recluse = boonSum(boons, 'hermit') > 0;
  return rng.pick(ordinaryOrigins.filter(({ bornInSect }) => !(recluse && bornInSect)));
}

/** 以輪迴點指定下一世的出身。改選或再選一次同一種，先前付的點數全數退回 */
export function destineOrigin(meta: Meta, id: string): void {
  const origin = byId(origins, id);
  if (!origin.special) throw new Error('只有特殊出身能指定');
  const { destined } = meta;
  const cost = destined?.id === id ? 0 : originPrice(meta, origin);
  const points = meta.points + (destined?.paid ?? 0);
  if (cost > points) throw new Error('輪迴點數不足');
  meta.points = points - cost;
  meta.destined = destined?.id === id ? null : { id, paid: cost };
}
