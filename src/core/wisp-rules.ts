import { balance, type Passive } from './data';
import { clampAttribute } from './life';
import type { BattleReport } from './battle';
import type { Life } from './types';
import { whole } from './numbers';

/** 負傷魔修（characters.json 的 woundedCultivator）留在這一世的後果，全都從旗標讀出來 */
const HALF = 'wmHalf';
/** 那縷魔有一半在自己身上 */
const holdsHalf = ({ flags }: Pick<Life, 'flags'>): boolean => flags.includes(HALF);

const { wisp: rules, texts } = balance.wounded;

/** 神通「半縷」：瀕死時由它接手 */
const halfWisp: Passive = { wisp: { below: rules.below, rounds: rules.rounds } };
export const wispPassives = (life: Life): Passive[] => (holdsHalf(life) ? [halfWisp] : []);
export const wispProfile = (life: Life): { name: string; description: string }[] =>
  (holdsHalf(life) ? [{ name: '神通．半縷', description: rules.description }] : []);

/** 分走一半之後，心境再也養不回來 */
export function wearMood(life: Life): void {
  if (holdsHalf(life)) life.attributes.mood = clampAttribute(Math.min(life.attributes.mood, balance.wounded.moodCap));
}

/** 它替你打過一場，戰後吃掉一截修為 */
export function feedWisp(life: Life, { possessed }: BattleReport): string[] {
  if (!possessed) return [];
  const eaten = life.cultivation * rules.toll;
  life.cultivation -= eaten;
  return [whole(eaten) ? `它吃去修為 ${whole(eaten)}` : '它想吃你的修為，卻什麼也沒有吃到'];
}

/** 突破之後，它偶爾也開口 */
export const wispWhisper = (life: Life): string => (holdsHalf(life) ? texts.breakthrough : '');
