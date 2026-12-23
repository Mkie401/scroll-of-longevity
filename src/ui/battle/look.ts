import { byId, gearItems, type Look } from '../../core/data';

const PLAYER_LOOK: Look = {
  robe: '#f0e8d4', trim: '#1f5474', skin: '#e3c7a0', feature: 'human', scale: 1, bulk: 1,
};
/** 劍、衣服與靈寶都會反映在小人身上 */
export function playerLook(gear: string[]): Look {
  const look = { ...PLAYER_LOOK };
  for (const { slot, look: { color, shape } } of gear.map((id) => byId(gearItems, id))) {
    if (slot === 'sword') Object.assign(look, { weapon: 'sword', blade: color });
    else if (slot === 'robe') look.robe = color;
    else if (shape) look.treasure = { shape, color };
  }
  return look;
}

/** 心魔與玩家同一副打扮，只是顏色都沉了下去 */
export const demonLook = (gear: string[]): Look => ({ ...playerLook(gear), robe: '#3a2f45', trim: '#a5321f', skin: '#8d8296' });
