import { boonSum } from './boons';
import { byId, expeditions, townRules, type TowerRoom } from './data';
import { meetEnemy } from './foes';
import { offerTreasure } from './treasure-offer';
import { leaveWith, lootFavor, pack } from './haul';
import { addLog } from './life';
import { inflict } from './rewards';
import type { Rng } from './rng';
import type { Life, LivingSave, TowerDelve } from './types';

const rules = expeditions.tower;

export const towerRoom = (id: string): TowerRoom => byId([...rules.rooms, ...rules.answers], id);

/** 正要登上的樓層，1 起算 */
const nextFloor = (delve: TowerDelve): number => delve.floor + 1;
export const isSummit = (delve: TowerDelve): boolean => nextFloor(delve) === rules.floors;

/** 站在平臺上才能帶著整個行囊離開 */
export const isLanding = (delve: TowerDelve): boolean => delve.floor % rules.landing === 0;

/** 考驗愈往上愈難；沒有考驗的路一定能過 */
export function trialChance(life: Life, delve: TowerDelve, { trial }: TowerRoom): number {
  if (!trial) return 1;
  const chance = trial.base + (life.attributes[trial.attribute] - 5) * rules.attributePerPoint - delve.floor * rules.trialHarder + (delve.informed ? townRules.intel.realms.tower!.trial! : 0);
  return Math.min(0.95, Math.max(0.05, chance));
}

function rollOptions(life: Life, floor: number, rng: Rng): string[] {
  if (floor === rules.floors) return rules.answers.map(({ id }) => id);
  const pool = rules.rooms.filter(({ floors: [low, high] = [1, rules.floors] }) => floor >= low && floor <= high);
  return Array.from({ length: 3 }, () => {
    const room = rng.weighted(pool, (r) => (r.weight ?? 1) * lootFavor(life, r.loot));
    pool.splice(pool.indexOf(room), 1);
    return room.id;
  });
}

/** 上塔時的氣力，也是回復的上限 */
export const fullVigor = (life: Life): number => rules.vigor + boonSum(life, 'realmSupply');

export const enterTower = (life: Life, rng: Rng): TowerDelve =>
  ({ kind: 'tower', floor: 0, vigor: fullVigor(life), options: rollOptions(life, 1, rng), chosen: null, haul: [] });

function climb(life: Life, delve: TowerDelve, rng: Rng, floors = 1): void {
  delve.floor += floors;
  delve.options = rollOptions(life, nextFloor(delve), rng);
}

/** 扣去氣力；力竭便從塔上跌落，行囊遺落一半 */
function tire(save: LivingSave, rng: Rng, delve: TowerDelve, cost: number): string[] {
  delve.vigor = Math.max(0, delve.vigor - cost);
  if (delve.vigor > 0) return [`氣力 -${cost}`];
  const injury = inflict(save, rng, 'meridian');
  return [...(injury ? [injury] : []), ...leaveWith(save, rng, { text: rules.texts.fall, half: true, told: true })];
}

export function climbTower(save: LivingSave, rng: Rng, delve: TowerDelve, index: number): void {
  const { life } = save;
  const id = delve.options[index];
  if (!id) throw new Error('沒有這條路');
  const room = towerRoom(id);
  if (room.fight) {
    delve.chosen = id;
    const { offset, strength, enemyId } = room.fight;
    const { name, intro } = meetEnemy(life, rng, offset, strength, false, enemyId);
    addLog(life, `第${nextFloor(delve)}層，${room.name}。${room.text}${enemyId ? intro : `化作${name}模樣，攔住去路。`}`);
    return;
  }
  const passed = !room.trial || rng.chance(trialChance(life, delve, room));
  const floor = nextFloor(delve);
  climb(save.life, delve, rng, passed ? room.climb : 1);
  const notes = passed ? pack(delve.haul, room.loot) : [];
  if (passed && room.climb) notes.push('一躍過了兩層');
  if (room.vigor && delve.vigor < fullVigor(life)) {
    delve.vigor += room.vigor;
    notes.push(`氣力 +${room.vigor}`);
  }
  if (!passed) notes.push('沒能通過', ...tire(save, rng, delve, rules.trialCost));
  addLog(life, `第${floor}層，${room.name}。${room.text}${notes.length ? `${notes.join('，')}。` : ''}`, passed ? 'good' : 'bad');
}

export function winInTower(save: LivingSave, rng: Rng, delve: TowerDelve): string[] {
  const notes = pack(delve.haul, towerRoom(delve.chosen!).loot);
  delve.chosen = null;
  if (isSummit(delve)) return [...notes, ...leaveWith(save, rng, { text: rules.texts.triumph, triumph: true, told: true }), ...offerTreasure(save, rng)];
  climb(save.life, delve, rng);
  return notes;
}

/** 敗退或避開都留在原來的樓層，另外換三條路 */
export function retreatInTower(save: LivingSave, rng: Rng, delve: TowerDelve, fled: boolean): string[] {
  delve.chosen = null;
  delve.options = rollOptions(save.life, nextFloor(delve), rng);
  return tire(save, rng, delve, fled ? rules.fleeCost : rules.fightCost);
}
