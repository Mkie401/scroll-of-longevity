import { byId, enemies, type Enemy } from './data';
import { foeStage, locationOf } from './map';
import type { Rng } from './rng';
import { realmIndex } from './stages';
import type { Life } from './types';

/** 從所在地的敵人中挑一個擋在面前；only 指定是誰 */
export function meetEnemy(life: Life, rng: Rng, offset: number, strength: number, deadly: boolean, only?: string): Enemy {
  const location = locationOf(life);
  const stage = foeStage(life, location, offset);
  const pool = location.enemies.map((id) => byId(enemies, id));
  const enemy = only ? byId(enemies, only) : rng.weighted(pool.filter((e) => e.minRealm <= realmIndex(stage)), (e) => e.weight);
  life.encounter = { enemyId: enemy.id, stage, strength, deadly };
  return enemy;
}
