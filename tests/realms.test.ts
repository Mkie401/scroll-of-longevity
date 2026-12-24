import { describe, expect, it } from 'vitest';
import { byId, enemies, expeditions, locations, relics } from '../src/core/data';
import { act } from '../src/core/game';
import { reachable } from '../src/core/maze';
import { parseSave } from '../src/core/save';
import { realmIndex } from '../src/core/stages';
import { towerRoom } from '../src/core/tower';
import type { Life, LivingSave, MazeDelve, TowerDelve, VoyageDelve } from '../src/core/types';
import { heading, lampRisk, returnCost } from '../src/core/voyage';
import { born, living, run, search } from './helpers';

const enter = (location: string, stage: number, seed = 1, change: Partial<Life> = {}) =>
  living(run(born(seed, { location, stage, maxStage: stage, lifespanMonths: 9000, stones: 5000, ...change }), { type: 'delve' }));

const win = (save: LivingSave) => {
  save.life.encounter!.strength = 0.02;
  return living(run(save, { type: 'fight' }));
};
const lose = (save: LivingSave) => {
  save.life.encounter!.strength = 50;
  return act(save, { type: 'fight' }).save;
};
const explore = (save: LivingSave, index: number) => run(save, { type: 'explore', index });

describe('秘境', () => {
  it('每一處在門檻境界都有敵人出得來', () => {
    for (const place of locations.filter(({ realm }) => realm)) {
      const lowest = realmIndex(Math.max(0, place.minStage - 1));
      expect(place.enemies.some((id) => byId(enemies, id).minRealm <= lowest)).toBe(true);
    }
  });

  it('探索途中的存檔讀得回來，也不能去做別的事', () => {
    for (const [place, stage] of [['tower', 3], ['mazeSands', 6], ['lamplessSea', 9]] as const) {
      const save = enter(place, stage);
      expect(parseSave(JSON.stringify(save))).toEqual(save);
      expect(save.life.realmsVisited).toEqual([place]);
      expect(() => act(save, { type: 'travel' })).toThrow('身在秘境');
      const left = living(run(save, { type: 'leaveRealm' }));
      expect(left.life.delve).toBeNull();
      expect(() => act(left, { type: 'delve' })).toThrow('這一世已經進去過');
    }
  });

  it('行囊與飾品引用存在的資料，每張海圖線索都說得出最壞的情形', () => {
    const { tower, maze, voyage, loot } = expeditions;
    const ids = [
      ...[...tower.rooms, ...tower.guardians].flatMap((room) => room.loot), ...[...maze.steleLoot, ...maze.chestLoot, ...maze.campLoot].map(({ id }) => id),
      ...maze.boss.loot, ...voyage.boss.loot, ...voyage.headings.flatMap(({ events }) => events.flatMap((event) => event.loot ?? [])),
    ];
    ids.forEach((id) => byId(loot, id));
    for (const way of voyage.headings) expect(lampRisk(way).worst).toBeGreaterThanOrEqual(way.lamp);
  });
});

describe('問天塔', () => {
  const tower = (save: LivingSave) => save.life.delve as TowerDelve;

  it('一路登頂可得飾品與整個行囊', () => {
    let save = enter('tower', 3);
    for (let i = 0; i < 40 && save.life.delve; i++) {
      tower(save).vigor = 4;
      save = save.life.encounter ? win(save) : living(explore(save, 0));
    }
    expect(save.meta.relics).toHaveLength(1);
    expect(save.life.relics).toEqual(save.meta.relics);
    expect(relics.some(({ id }) => id === save.meta.relics[0])).toBe(true);
  });

  it('戰敗留在原來的樓層，氣力用盡則跌落並遺落一半行囊', () => {
    const facing = search((seed) => {
      const save = enter('tower', 3, seed);
      const index = tower(save).options.findIndex((id) => towerRoom(id).fight);
      return index < 0 ? undefined : living(explore(save, index));
    });
    const beaten = living(lose(facing));
    expect(tower(beaten)).toMatchObject({ floor: 0, vigor: 2, chosen: null });
    tower(facing).vigor = 1;
    tower(facing).haul = ['stones', 'stones', 'stones', 'stones'];
    const fallen = living(lose(facing));
    expect(fallen.life.delve).toBeNull();
    expect(fallen.life.log.at(-1)?.text).toContain('2 樣東西遺落');
    expect(fallen.life.afflictions.map(({ id }) => id)).toContain('meridian');
  });

  it('只有在平臺上離開才保得住整個行囊', () => {
    const kept = (floor: number) => {
      const save = enter('tower', 3);
      Object.assign(tower(save), { floor, haul: ['stones', 'stones', 'stones', 'stones'] });
      const before = save.life.stones;
      return living(run(save, { type: 'leaveRealm' })).life.stones - before;
    };
    expect(kept(3)).toBe(kept(4) * 2);
  });
});

describe('幻沙迷城', () => {
  const maze = (save: LivingSave) => save.life.delve as MazeDelve;

  it('每一處都走得到，宮殿三座只有一座是真的', () => {
    for (let seed = 0; seed < 60; seed++) {
      const delve = maze(enter('mazeSands', 6, seed));
      const palaces = delve.cells.filter(({ kind }) => kind === 'palace');
      expect(palaces.map(({ real }) => real).sort()).toEqual([false, false, true]);
      delve.cells.forEach((cell) => { cell.visited = false; });
      const seen = new Set([delve.at]);
      for (const cell of seen) delve.links.forEach(([a, b]) => { if (a === cell) seen.add(b); if (b === cell) seen.add(a); });
      expect(seen.size).toBe(delve.cells.length);
    }
  });

  /** 朝指定的地方走，途中的戰鬥都打贏 */
  const walkTo = (start: LivingSave, target: number): LivingSave => {
    let save = start;
    for (let i = 0; i < 60; i++) {
      if (save.life.encounter) {
        if (maze(save).at === target) return save;
        save = win(save);
        continue;
      }
      maze(save).water = 30;
      const next = reachable(maze(save));
      if (maze(save).cells[target]!.visited) return save;
      save = living(explore(save, next.has(target) ? target : next.keys().next().value!));
    }
    throw new Error('走不到');
  };

  it('在真正的宮殿得勝可得飾品，戰敗則退回上一處，可以再試', () => {
    const start = enter('mazeSands', 6);
    const target = maze(start).cells.findIndex(({ kind, real }) => kind === 'palace' && real);
    const boss = walkTo(start, target);
    expect(maze(boss).fight?.boss).toBe(true);
    const beaten = living(lose(structuredClone(boss)));
    expect(maze(beaten).cells[target]!.visited).toBe(false);
    expect(reachable(maze(beaten)).has(target)).toBe(true);
    const won = win(boss);
    expect(won.life.delve).toBeNull();
    expect(won.meta.relics).toHaveLength(1);
  });

  it('水用盡會昏倒退出，不會死', () => {
    const save = enter('mazeSands', 6);
    const target = search((index) => {
      const cell = maze(save).cells[index];
      return cell && !cell.visited && reachable(maze(save)).has(index) ? index : undefined;
    }, 30);
    Object.assign(maze(save).cells[target]!, { kind: 'sand', real: true });
    maze(save).water = 1;
    expect(living(explore(save, target)).life.delve).toBeNull();
  });
});

describe('無燈海', () => {
  const voyage = (save: LivingSave) => save.life.delve as VoyageDelve;

  it('可多帶燈油出海，靈石不足則不行', () => {
    const save = born(1, { location: 'lamplessSea', stage: 9, stones: 750, lifespanMonths: 9000 });
    const sailing = living(run(save, { type: 'delve', oil: 2 }));
    expect(voyage(sailing).lamp).toBe(14);
    expect(sailing.life.stones).toBe(0);
    expect(() => act(save, { type: 'delve', oil: 3 })).toThrow('靈石不足');
  });

  it('燈火耗盡即身死', () => {
    const dead = search((seed) => {
      const save = enter('lamplessSea', 9, seed);
      voyage(save).lamp = 1;
      const after = explore(save, 0);
      return after.phase === 'settlement' ? after : undefined;
    });
    expect(dead.settlement.endingId).toBe('lampSlain');
    const facing = search((seed) => {
      const save = enter('lamplessSea', 9, seed);
      const after = explore(save, 0);
      return after.phase === 'life' && after.life.encounter ? after : undefined;
    });
    voyage(facing).lamp = 1;
    expect(run(facing, { type: 'avoid' }).phase).toBe('settlement');
    expect(lose(facing).phase).toBe('settlement');
  });

  it('返航的燈火隨航程增加，不夠就回不了頭；可用修為續燈，每趟三次', () => {
    let save = enter('lamplessSea', 9, 1, { cultivation: 2000 });
    Object.assign(voyage(save), { leagues: 8, lamp: 3 });
    expect(returnCost(voyage(save))).toBe(4);
    expect(() => act(save, { type: 'leaveRealm' })).toThrow('燈火不夠返航');
    for (let i = 0; i < 3; i++) save = living(run(save, { type: 'kindle' }));
    expect(voyage(save).lamp).toBe(9);
    expect(save.life.cultivation).toBeLessThan(2000);
    expect(() => act(save, { type: 'kindle' })).toThrow('不能再以修為續燈');
    expect(living(run(save, { type: 'leaveRealm' })).life.delve).toBeNull();
  });

  it('盡頭是死鬥，得勝可得飾品，落敗即身死', () => {
    const save = enter('lamplessSea', 9);
    Object.assign(voyage(save), { leagues: 12, options: [] });
    const boss = living(explore(save, 0));
    expect(boss.life.encounter?.deadly).toBe(true);
    expect(lose(structuredClone(boss)).phase).toBe('settlement');
    expect(win(boss).meta.relics).toHaveLength(1);
    expect(heading('storm').leagues).toBe(3);
  });
});
