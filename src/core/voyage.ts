import { boonSum } from './boons';
import { byId, expeditions, type Heading } from './data';
import { meetEnemy } from './foes';
import { offerTreasure } from './treasure-offer';
import { leaveWith, lootFavor, pack } from './haul';
import { addLog, requirementOf } from './life';
import { priceOf } from './rewards';
import type { Rng } from './rng';
import type { Life, LivingSave, VoyageDelve } from './types';

const rules = expeditions.voyage;

/** 燈火耗盡而死，用來決定結局 */
export const LAMP_OUT = 'lampOut';

export const heading = (id: string): Heading => byId(rules.headings, id);
export const hasArrived = (delve: VoyageDelve): boolean => delve.leagues >= rules.distance;

/** 返航要耗去的燈火，離岸愈遠愈多 */
export const returnCost = (delve: VoyageDelve): number => Math.ceil(delve.leagues * rules.returnPerLeague);

/** 選這個方向，燈火最少與最多會少去多少；戰敗的損失也算在最壞的情形裡 */
export function lampRisk({ lamp, events }: Heading): { best: number; worst: number } {
  const losses = events.map((event) => lamp - (event.lamp ?? 0) + (event.fight ? rules.defeatCost : 0));
  return { best: Math.min(...losses), worst: Math.max(...losses) };
}

const chart = (rng: Rng): string[] => {
  const pool = [...rules.headings];
  return Array.from({ length: 3 }, () => {
    const next = rng.weighted(pool, (h) => h.weight);
    pool.splice(pool.indexOf(next), 1);
    return next.id;
  });
};

export const oilPrice = (life: Life): number => priceOf(life, rules.oil.price);

/** 不另外帶油時的燈火 */
export const fullLamp = (life: Life): number => rules.lamp + boonSum(life, 'realmSupply');

/** 剩餘燈火佔滿燈的比例；不在海上就沒有燈 */
export const lamplight = (life: Life): number => (life.delve?.kind === 'voyage' ? Math.min(1, life.delve.lamp / fullLamp(life)) : 0);

export function embark(life: Life, rng: Rng, oil: number): VoyageDelve {
  const price = oilPrice(life) * oil;
  if (!Number.isInteger(oil) || oil < 0 || oil > rules.oil.max) throw new Error('帶不了這麼多燈油');
  if (price > life.stones) throw new Error('靈石不足');
  life.stones -= price;
  return { kind: 'voyage', leagues: 0, lamp: fullLamp(life) + oil * rules.oil.lamp, kindled: 0, options: chart(rng), fight: null, haul: [] };
}

function burn(delve: VoyageDelve, change: number): string {
  delve.lamp = Math.max(0, delve.lamp + change);
  return `燈火 ${change > 0 ? '+' : '-'}${Math.abs(change)}`;
}

/** 燈火耗盡，人就再也回不來 */
function isLost({ life }: LivingSave, delve: VoyageDelve): boolean {
  if (delve.lamp > 0) return false;
  life.encounter = null;
  life.flags.push(LAMP_OUT);
  return true;
}

/** 選定航向；回傳是否燈滅身死 */
export function sail(save: LivingSave, rng: Rng, delve: VoyageDelve, index: number): boolean {
  const { life } = save;
  if (hasArrived(delve)) {
    delve.fight = { loot: rules.boss.loot, boss: true };
    const { name } = meetEnemy(life, rng, rules.boss.offset, rules.boss.strength, true, rules.boss.enemyId);
    addLog(life, `${rules.texts.arrive}${name}守在臺階上。`, 'bad');
    return false;
  }
  const id = delve.options[index];
  if (!id) throw new Error('沒有這個方向');
  const way = heading(id);
  const event = rng.weighted(way.events, (e) => e.weight * lootFavor(life, e.loot));
  delve.leagues = Math.min(rules.distance, Math.max(0, delve.leagues + way.leagues + (event.leagues ?? 0)));
  const notes = [burn(delve, (event.lamp ?? 0) - way.lamp)];
  delve.options = hasArrived(delve) ? [] : chart(rng);
  if (event.fight) {
    delve.fight = { loot: event.loot ?? [], boss: false };
    meetEnemy(life, rng, event.fight.offset, event.fight.strength, false);
  } else if (event.loot) notes.push(...pack(delve.haul, event.loot));
  addLog(life, `${way.name}。${event.text}${notes.join('，')}。`, event.loot && !event.fight ? 'good' : 'normal');
  return isLost(save, delve);
}

/** 以修為續燈還要付出多少；已經不能再續則為 null */
export function kindleCost(life: Life, delve: VoyageDelve): number | null {
  const cost = requirementOf(life) * rules.kindle.ratio;
  return delve.kindled < rules.kindle.max && life.cultivation >= cost ? cost : null;
}

export function kindle(life: Life, delve: VoyageDelve): void {
  const cost = kindleCost(life, delve);
  if (cost === null) throw new Error('不能再以修為續燈');
  life.cultivation -= cost;
  delve.kindled += 1;
  addLog(life, `${rules.texts.kindle}${burn(delve, rules.kindle.lamp)}，修為損失 ${cost.toFixed(0)}。`);
}

export function sailHome(save: LivingSave, rng: Rng, delve: VoyageDelve): void {
  if (returnCost(delve) > delve.lamp) throw new Error('燈火不夠返航');
  leaveWith(save, rng, { text: rules.texts.leave });
}

export function winAtSea(save: LivingSave, rng: Rng, delve: VoyageDelve): string[] {
  const { loot, boss } = delve.fight!;
  const notes = pack(delve.haul, loot);
  delve.fight = null;
  return boss ? [...notes, ...leaveWith(save, rng, { text: rules.texts.triumph, triumph: true, told: true }), ...offerTreasure(save, rng)] : notes;
}

export function retreatAtSea(save: LivingSave, delve: VoyageDelve, fled: boolean): { notes: string[]; died: boolean } {
  delve.fight = null;
  const notes = [burn(delve, -(fled ? rules.fleeCost : rules.defeatCost))];
  return { notes, died: isLost(save, delve) };
}
