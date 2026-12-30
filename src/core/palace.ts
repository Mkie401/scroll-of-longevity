import { boonBest } from './boons';
import { byId, enemies, expeditions, type PalaceFloor } from './data';
import { offerTreasure } from './treasure-offer';
import { leaveWith, pack } from './haul';
import { addLog, conqueredFlag, remainingMonths } from './life';
import { unclaimed } from './relics';
import { applyEffects, inflict } from './rewards';
import type { Rng } from './rng';
import { LAST_STAGE } from './stages';
import type { Life, LivingSave, PalaceDelve } from './types';

const rules = expeditions.palace;

/** 每推進一層燃去幾年壽元 */
export const burnYears = (life: Life): number => boonBest(life, 'palaceBurnYears') || rules.burnYears;

/** 問到了背風的臺階，第一層不必燃壽 */
export const isSheltered = ({ informed }: PalaceDelve, floor: number): boolean => Boolean(informed) && floor === 0;

/** 正要闖的那一層 */
export const palaceFloor = ({ floor }: PalaceDelve): PalaceFloor => rules.floors[floor]!;

export const enterPalace = (): PalaceDelve => ({ kind: 'palace', floor: 0, haul: [] });

/** 燃去之後至少還要活著，才上得了下一級臺階 */
export const canBurn = (life: Life): boolean =>
  (life.delve?.kind === 'palace' && isSheltered(life.delve, life.delve.floor)) || remainingMonths(life) > burnYears(life) * 12;

/** 守關者跟著闖入的人走，境界不會超出盡頭 */
export const wardenStage = (life: Life, { offset }: PalaceFloor): number => Math.min(LAST_STAGE, life.stage + offset);

/** 燃壽破禁：付出壽元往上一層，守關的殘骸隨即現身 */
export function ascend({ life }: LivingSave, delve: PalaceDelve): void {
  const years = isSheltered(delve, delve.floor) ? 0 : burnYears(life);
  if (!canBurn(life)) throw new Error(`壽元不足${years}年，抵不住倒懸之壓`);
  const floor = palaceFloor(delve);
  life.lifespanMonths -= years * 12;
  const { strength, enemyId, title, laws, domain } = floor;
  life.encounter = { enemyId, stage: wardenStage(life, floor), strength, deadly: false, name: title, laws, ...(domain && { domain }) };
  addLog(life, `${years ? `你燃去${years}年壽元，抵住倒懸之壓，` : '你沿著背風的臺階，不費壽元便'}踏入${floor.name}。${byId(enemies, enemyId).intro}`, 'bad');
}

export function winInPalace(save: LivingSave, rng: Rng, delve: PalaceDelve): string[] {
  const notes = pack(delve.haul, palaceFloor(delve).loot);
  if (delve.floor < rules.floors.length - 1) {
    delve.floor += 1;
    return notes;
  }
  // 先看有沒有飾品可拿，leaveWith 會把它交到手上
  const spent = unclaimed(save.meta).length === 0;
  notes.push(...applyEffects(save, rng, [{ type: 'clue', id: rules.clue }]).notes);
  notes.push(...leaveWith(save, rng, { text: rules.texts.triumph, triumph: !spent, told: true, record: { text: '走到倒懸古宮的盡頭，全身而退。', kind: 'milestone' } }));
  if (spent) save.life.flags.push(conqueredFlag(save.life.location));
  if (spent) notes.push(...applyEffects(save, rng, rules.exhausted).notes);
  notes.push(...offerTreasure(save, rng));
  return notes;
}

/** 敗退或避戰都會從宮中墜落，行囊遺落一半；戰敗另受傷 */
export function retreatInPalace(save: LivingSave, rng: Rng, fled: boolean): string[] {
  const injury = fled ? undefined : inflict(save, rng, 'meridian');
  return [...(injury ? [injury] : []), ...leaveWith(save, rng, { text: rules.texts.expelled, half: true, told: true })];
}
