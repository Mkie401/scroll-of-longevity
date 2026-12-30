import { boonFactor, lossRate } from './boons';
import { byId, expeditions } from './data';
import { addChronicle, addLog, conqueredFlag } from './life';
import { locationOf } from './map';
import { applyEffects, enrich } from './rewards';
import { isLore } from './lore';
import type { Rng } from './rng';
import type { EntryKind, Life, LivingSave } from './types';

/** 離開秘境時怎麼收場。told 表示收穫另有人記述（例如戰報），這裡只留下 text */
interface Exit { text: string; half?: boolean; triumph?: boolean; told?: boolean; /** 改寫大事紀的那一筆 */ record?: { text: string; kind: EntryKind } }

export const lootName = (id: string): string => byId(expeditions.loot, id).name;

/** 裝著野外失傳之物的，眼力好的人更容易遇上 */
export const lootFavor = (life: Life, loot: string[] = []): number =>
  (loot.some((id) => isLore(byId(expeditions.loot, id).effects)) ? boonFactor(life, 'loreFactor') : 1);

/** 收進行囊，離開秘境時才真正到手 */
export function pack(haul: string[], loot: string[]): string[] {
  haul.push(...loot);
  return loot.map((id) => `${lootName(id)}收入行囊`);
}

/** 離開秘境並清點行囊；half 時遺落一部分，原本是一半，triumph 時另得一件飾品 */
export function leaveWith(save: LivingSave, rng: Rng, { text, half = false, triumph = false, told = false, record }: Exit): string[] {
  const { life } = save;
  const { delve } = life;
  if (!delve || delve.kind === 'cave' || delve.kind === 'tribulation' || delve.kind === 'assembly' || delve.kind === 'disguise') throw new Error('不在秘境之中');
  const kept = half ? rng.sample(delve.haul, Math.ceil(delve.haul.length * (1 - lossRate(life)) - 1e-9)) : delve.haul;
  life.delve = null;
  const notes = kept.flatMap((id) => applyEffects(save, rng, enrich(life, byId(expeditions.loot, id).effects)).notes);
  if (triumph) life.flags.push(conqueredFlag(life.location));
  if (triumph) notes.push(...applyEffects(save, rng, [{ type: 'relic' }]).notes);
  const lost = delve.haul.length - kept.length;
  if (lost) notes.push(`${lost} 樣東西遺落在途中`);
  const summary = notes.length ? `${notes.join('，')}。` : '兩手空空。';
  addLog(life, `${text}${told ? '' : summary}`, half ? 'bad' : 'good');
  if (record) addChronicle(life, record.text, record.kind);
  else addChronicle(life, triumph ? `走完${locationOf(life).name}，全身而退。` : `探過${locationOf(life).name}，${half ? '狼狽而歸' : '半途折返'}。`, triumph ? 'milestone' : 'normal');
  return notes;
}
