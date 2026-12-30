import { boonSum } from './boons';
import { expeditions, type MazeContent } from './data';
import { meetEnemy } from './foes';
import { offerTreasure } from './treasure-offer';
import { leaveWith, lootFavor, pack } from './haul';
import { addLog } from './life';
import { inflict } from './rewards';
import type { Rng } from './rng';
import type { Life, LivingSave, MazeCell, MazeDelve } from './types';

const rules = expeditions.maze;
const SIZE = rules.columns * rules.rows;

const beside = (cell: number): number[] => {
  const column = cell % rules.columns;
  return [
    ...(column > 0 ? [cell - 1] : []), ...(column < rules.columns - 1 ? [cell + 1] : []),
    cell - rules.columns, cell + rules.columns,
  ].filter((next) => next >= 0 && next < SIZE);
};

export const linkedTo = ({ links }: Pick<MazeDelve, 'links'>, cell: number): number[] =>
  links.flatMap(([a, b]) => (a === cell ? [b] : b === cell ? [a] : []));

/** 先走出一棵連通所有地方的樹，再多開幾條路，才不會只有一種走法 */
function carve(start: number, rng: Rng): [number, number][] {
  const links: [number, number][] = [];
  const reached = new Set([start]);
  const trail = [start];
  while (trail.length) {
    const here = trail.at(-1)!;
    const fresh = beside(here).filter((next) => !reached.has(next));
    if (fresh.length === 0) {
      trail.pop();
      continue;
    }
    const next = rng.pick(fresh);
    links.push([here, next]);
    reached.add(next);
    trail.push(next);
  }
  const walls = Array.from({ length: SIZE }, (_, cell) => beside(cell).filter((next) => next > cell).map((next): [number, number] => [cell, next]))
    .flat().filter(([a, b]) => !links.some(([c, d]) => (a === c && b === d) || (a === d && b === c)));
  return [...links, ...rng.sample(walls, rules.extraLinks)];
}

/** 從目前位置走到各處的上一步；只能穿過走過的地方 */
function routes(delve: Pick<MazeDelve, 'links' | 'at'>, through: (cell: number) => boolean): Map<number, { steps: number; from: number }> {
  const found = new Map([[delve.at, { steps: 0, from: delve.at }]]);
  for (const [here, { steps }] of found) {
    if (here !== delve.at && !through(here)) continue;
    for (const next of linkedTo(delve, here)) {
      if (!found.has(next)) found.set(next, { steps: steps + 1, from: here });
    }
  }
  return found;
}

/** 還沒走過、現在走得到的地方，以及要走幾步 */
export function reachable(delve: MazeDelve): Map<number, { steps: number; from: number }> {
  const { cells } = delve;
  return new Map([...routes(delve, (cell) => cells[cell]!.visited)].filter(([cell]) => !cells[cell]!.visited));
}

/** 悟性愈高，愈看得出遠處的景象是假的 */
export const seeThroughChance = (life: Life): number =>
  Math.min(0.95, rules.seeThrough.base + (life.attributes.insight - 5) * rules.seeThrough.perInsight);

/** 走到一處後，相通的地方映入眼簾，是虛是實未必看得出來 */
function lookAround(life: Life, rng: Rng, { cells, links, at }: Pick<MazeDelve, 'cells' | 'links' | 'at'>): void {
  for (const next of linkedTo({ links }, at)) {
    const cell = cells[next]!;
    if (cell.near) continue;
    cell.near = true;
    if (!cell.real && rng.chance(seeThroughChance(life))) cell.exposed = true;
  }
}

export const fullWater = (life: Life): number => rules.water + boonSum(life, 'realmSupply');

export function enterMaze(life: Life, rng: Rng): MazeDelve {
  const start = SIZE - Math.ceil(rules.columns / 2);
  const links = carve(start, rng);
  const cells = Array.from({ length: SIZE }, (): MazeCell => ({ kind: 'sand', real: true, near: false, exposed: false, visited: false }));
  const distances = routes({ links, at: start }, () => true);
  const place = (cell: number, kind: MazeContent, real: boolean) => Object.assign(cells[cell]!, { kind, real });
  const far = [...distances].filter(([, { steps }]) => steps >= rules.palaceDistance).map(([cell]) => cell);
  const palaces = rng.sample(far, rules.palaces);
  palaces.forEach((cell, i) => place(cell, 'palace', i === 0));
  const contents = rules.contents.flatMap(({ kind, real, false: fake }) =>
    Array.from({ length: real + fake }, (_, i) => ({ kind, real: i < real })));
  const free = cells.flatMap((_, cell) => (cell === start || palaces.includes(cell) ? [] : [cell]));
  rng.sample(free, contents.length).forEach((cell, i) => place(cell, contents[i]!.kind, contents[i]!.real));
  cells[start]!.visited = true;
  const delve: MazeDelve = { kind: 'maze', cells, links, at: start, water: fullWater(life), fight: null, haul: [] };
  lookAround(life, rng, delve);
  return delve;
}

/** 水用盡便昏倒在沙裡，被商隊救回，行囊遺落一半 */
function thirst(save: LivingSave, rng: Rng, delve: MazeDelve, told: boolean): string[] {
  if (delve.water > 0) return [];
  save.life.encounter = null;
  const injury = inflict(save, rng, 'meridian');
  return [...(injury ? [injury] : []), ...leaveWith(save, rng, { text: rules.texts.thirst, half: true, told })];
}

function drink(delve: MazeDelve, change: number): string {
  delve.water = Math.max(0, delve.water + change);
  return `水 ${change > 0 ? '+' : '-'}${Math.abs(change)}`;
}

export function crossMaze(save: LivingSave, rng: Rng, delve: MazeDelve, target: number): void {
  const { life } = save;
  const route = reachable(delve).get(target);
  if (!route) throw new Error('走不到那裡');
  if (route.steps > delve.water) throw new Error('水不夠走到那裡');
  const { texts } = rules;
  const cell = delve.cells[target]!;
  const { kind, exposed } = cell;
  // 看破的幻象只是一片沙
  const real = cell.real;
  const notes: string[] = [];
  let text = texts.sand;
  delve.at = target;
  delve.water -= route.steps;
  cell.visited = true;
  const battle = (foe: { offset: number; strength: number; enemyId?: string }, fight: Omit<NonNullable<MazeDelve['fight']>, 'from'>) => {
    delve.fight = { ...fight, from: route.from };
    meetEnemy(life, rng, foe.offset, foe.strength, false, foe.enemyId);
  };

  if (real && kind === 'palace') {
    text = texts.palace;
    battle(rules.boss, { loot: rules.boss.loot, boss: true });
  } else if (real && kind === 'camp') {
    text = texts.camp;
    battle(rules.camp, { loot: [rng.weighted(rules.campLoot, (l) => l.weight * lootFavor(life, [l.id])).id], boss: false });
  } else if (real && kind === 'oasis') {
    text = texts.oasis;
    notes.push(drink(delve, rules.oasis));
    cell.kind = 'sand';
  } else if (real && kind === 'chest') {
    text = texts.chest;
    notes.push(...pack(delve.haul, [rng.weighted(rules.chestLoot, (l) => l.weight * lootFavor(life, [l.id])).id]));
    cell.kind = 'sand';
  } else if (real && kind === 'stele') {
    text = texts.stele;
    const fakes = delve.cells.filter((c) => c.kind === 'palace' && !c.real && !c.exposed);
    if (fakes.length) {
      rng.pick(fakes).exposed = true;
      notes.push('一座沒有影子的宮殿淡了下去');
    }
    notes.push(...pack(delve.haul, [rng.weighted(rules.steleLoot, (l) => l.weight * lootFavor(life, [l.id])).id]));
    cell.kind = 'sand';
  } else if (!real && !exposed) {
    cell.exposed = true;
    if (kind === 'chest') {
      text = texts.falseChest;
      battle(rules.ambush, { loot: [], boss: false });
    } else {
      text = kind === 'palace' ? texts.falsePalace : texts.falseOasis;
      notes.push(drink(delve, -rules.falseCost));
    }
  }
  lookAround(life, rng, delve);
  addLog(life, `${text}${notes.length ? `${notes.join('，')}。` : ''}`, notes.length && real ? 'good' : 'normal');
  // 剛好走到真正的宮殿或水源，就不算渴倒
  if (!(real && kind === 'palace')) thirst(save, rng, delve, false);
}

export function winInMaze(save: LivingSave, rng: Rng, delve: MazeDelve): string[] {
  const { loot, boss } = delve.fight!;
  const notes = pack(delve.haul, loot);
  delve.fight = null;
  delve.cells[delve.at]!.kind = 'sand';
  return boss ? [...notes, ...leaveWith(save, rng, { text: rules.texts.triumph, triumph: true, told: true }), ...offerTreasure(save, rng)] : notes;
}

/** 敗退或避開都退回上一處，守著的東西還在那裡 */
export function retreatInMaze(save: LivingSave, rng: Rng, delve: MazeDelve, fled: boolean): string[] {
  const { from } = delve.fight!;
  const cell = delve.cells[delve.at]!;
  if (cell.real) {
    cell.visited = false;
    delve.at = from;
  }
  delve.fight = null;
  return [drink(delve, -(fled ? rules.fleeCost : rules.defeatCost)), ...thirst(save, rng, delve, true)];
}
