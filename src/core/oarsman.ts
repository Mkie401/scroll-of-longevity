import type { Fighter } from './battle';
import { balance } from './data';
import type { Encounter, Life } from './types';

/** 負傷魔修與皇族之女的決戰相遇：他在玄溟沉淵幫得上什麼忙，或者站到了哪一邊 */
const { oarsman } = balance.wounded;
const { enemy: LAIR } = balance.abyss;

/** 這一戰裡，他的處境帶來的各種影響 */
export const tiesOf = (life: Life, { enemyId }: Encounter): (typeof oarsman)[number][] =>
  enemyId !== LAIR ? [] : oarsman.filter(({ flags = [], anyFlags, without = [] }) =>
    flags.every((id) => life.flags.includes(id)) && (!anyFlags || anyFlags.some((id) => life.flags.includes(id))) && !without.some((id) => life.flags.includes(id)));

/** 預估與實戰共用，所以不動存檔 */
export function stirAbyss(life: Life, encounter: Encounter, player: Fighter, enemy: Fighter): void {
  for (const { lull, wound, first, voice, prologue } of tiesOf(life, encounter)) {
    if (lull) player.lull = lull;
    if (wound) enemy.health = (enemy.health ?? 1) * (1 - wound);
    if (first) enemy.forestalls = true;
    if (voice) enemy.passives.push({ companion: voice });
    player.prologue = `${player.prologue ?? ''}${prologue}`;
  }
}
