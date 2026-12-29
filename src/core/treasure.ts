import { byId, treasures, type Passive, type Treasure } from './data';
import type { Life } from './types';

/** 這一世留在身上的秘境異寶 */
export const heldTreasures = ({ treasures: held }: Pick<Life, 'treasures'>): Treasure[] => held.map((id) => byId(treasures, id));

/** 異寶在戰鬥中的能力：本身就有的，或煉入肉身得來的 */
export const treasurePassive = ({ embodied }: Pick<Life, 'embodied'>, { id, passive, body }: Treasure): Passive | undefined =>
  (embodied.includes(id) ? body!.passive : passive);

/** 還沒碎的黃粱枕 */
export const lifesaverOf = (life: Pick<Life, 'treasures'>): Treasure | undefined => heldTreasures(life).find(({ lifesaver }) => lifesaver);

/** 用掉一件異寶；圖鑑裡仍留著 */
export function spendTreasure(life: Life, { id }: Treasure): void {
  life.treasures = life.treasures.filter((held) => held !== id);
}
