import { byId, raidRules, sects } from './data';
import type { Encounter, Life, Raids } from './types';

/** 不引用其他規則模組，投胎、存檔與奇遇效果都會用到 */
export const freshRaids = (): Raids => ({ listedAt: -1, marks: [], chasing: null, siege: null, lastSiege: -1, grudge: null });

/** 別院裡的下一個對手，帶著先前的傷上場 */
export function gatekeeper(life: Life, siege = life.raids.siege!): Encounter {
  const { name, strength } = raidRules.siege.bouts[siege.wins]!;
  return {
    enemyId: byId(sects, siege.sect).disciple, stage: life.stage, strength, deadly: false, kind: 'siege', name,
    ...(siege.health < 1 && { ownHealth: siege.health }),
  };
}

/** 再往裡打一場 */
export function pressOn(life: Life): void {
  if (life.raids.siege) life.encounter = gatekeeper(life);
}
