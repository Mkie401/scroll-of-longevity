import { byId, treasures, type Treasure } from './data';
import type { Life } from './types';

/** 這一世留在身上的秘境異寶 */
export const heldTreasures = ({ treasures: held }: Pick<Life, 'treasures'>): Treasure[] => held.map((id) => byId(treasures, id));

/** 還沒碎的黃粱枕 */
export const lifesaverOf = (life: Pick<Life, 'treasures'>): Treasure | undefined => heldTreasures(life).find(({ lifesaver }) => lifesaver);

/** 用掉一件異寶；圖鑑裡仍留著 */
export function spendTreasure(life: Life, { id }: Treasure): void {
  life.treasures = life.treasures.filter((held) => held !== id);
}
