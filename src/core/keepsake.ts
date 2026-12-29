import { boonSum } from './boons';
import { byId, elements, gearItems, skills, type Skill } from './data';
import type { Keepsake, Life, Meta, Settlement } from './types';

/** 取回前塵遺物的奇遇 */
export const KEEPSAKE = 'keepsake';

const FOUNDATION = 3;
const GOLDEN = 6;

/** 不靠宗門傳授、流傳在外的技法 */
export const isWorldly = ({ rank, element }: Skill): boolean =>
  rank === 'wander' || (rank === 'outer' && elements.some(({ id }) => id === element));

/** 結算時能刻上印記的東西 */
export const keepsakesOf = (life: Life): Keepsake[] => (boonSum(life, 'keepsakes')
  ? [
    ...life.gear.owned.map((id): Keepsake => ({ kind: 'gear', id })),
    ...life.knownSkills.filter((id) => id !== life.relicState.copied && isWorldly(byId(skills, id))).map((id): Keepsake => ({ kind: 'skill', id })),
  ]
  : []);

export const keepsakeName = ({ kind, id }: Keepsake): string => byId<{ id: string; name: string }>(kind === 'gear' ? gearItems : skills, id).name;

/** 尋常的東西築基就能取回，貴重的要等到金丹 */
export function keepsakeStage({ kind, id }: Keepsake): number {
  const precious = kind === 'gear' ? byId(gearItems, id).tier > 1 : byId(skills, id).rank === 'wander';
  return precious ? GOLDEN : FOUNDATION;
}

/** 刻上印記；再選一次同一件則抹去 */
export function mark(meta: Meta, { keepsakes }: Settlement, chosen: Keepsake): void {
  const same = (a: Keepsake | null) => a?.kind === chosen.kind && a.id === chosen.id;
  if (!keepsakes.some(same)) throw new Error('不能在這件東西上刻印記');
  meta.marked = same(meta.marked) ? null : { ...chosen };
}
