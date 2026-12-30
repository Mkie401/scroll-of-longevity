import { describe, expect, it } from 'vitest';
import { previewBreakthrough } from '../src/core/breakthrough';
import { estimateWinRate } from '../src/core/travel';
import { arts, bosses, byId, enemies, expeditions, gearItems, locations, relics } from '../src/core/data';
import { domainOf } from '../src/core/domains';
import { act } from '../src/core/game';
import { reachable } from '../src/core/maze';
import { parseSave } from '../src/core/save';
import { realmIndex, requiredCultivation } from '../src/core/stages';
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
    for (const [place, stage] of [['tower', 3], ['mazeSands', 6], ['lamplessSea', 9], ['invertedPalace', 14]] as const) {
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
      ...[...tower.rooms, ...tower.answers].flatMap((room) => room.loot), ...[...maze.steleLoot, ...maze.chestLoot, ...maze.campLoot].map(({ id }) => id),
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

  it('頂層不論怎麼答都是問天人，第八層的三位守關者也各是本人', () => {
    for (const [index, { id, fight }] of expeditions.tower.answers.entries()) {
      const save = enter('tower', 3);
      Object.assign(tower(save), { floor: 8, options: expeditions.tower.answers.map((room) => room.id) });
      const met = living(explore(save, index)).life;
      expect(tower(living(explore(save, index))).chosen).toBe(id);
      expect(met.encounter!.enemyId).toBe(fight!.enemyId);
      expect(byId(enemies, met.encounter!.enemyId).name).toBe('問天人');
      const facing = living(explore(save, index));
      expect(parseSave(JSON.stringify(facing))).toEqual(facing);
    }
    for (const id of ['strongest', 'eldest', 'quietest']) {
      const save = enter('tower', 3);
      Object.assign(tower(save), { floor: 7, options: [id] });
      expect(byId(enemies, living(explore(save, 0)).life.encounter!.enemyId).name).toBe(towerRoom(id).name);
    }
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
    expect(boss.life.encounter).toMatchObject({ enemyId: 'shadowlessLord', deadly: false });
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

describe('雲夢古洞', () => {
  it('最深處一定是夢主，是死鬥，勝後走出古洞', () => {
    for (let seed = 1; seed <= 5; seed++) {
      let save = enter('secretRealm', 2, seed);
      for (let floor = 0; floor < 2; floor++) save = living(explore(win(save), 0));
      expect(save.life.encounter).toMatchObject({ enemyId: 'dreamLord', deadly: true });
      expect(parseSave(JSON.stringify(save))).toEqual(save);
      if (seed === 1) expect(win(save).life.delve).toBeNull();
    }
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
    expect(boss.life.encounter).toMatchObject({ enemyId: 'lampQuencher', deadly: true });
    expect(lose(structuredClone(boss)).phase).toBe('settlement');
    // 燈火見底時，滅燈人比滿燈時難對付
    const odds = (lamp: number) => { const at = structuredClone(boss); voyage(at).lamp = lamp; return [0.5, 0.6, 0.7, 0.8].reduce((sum, strength) => sum + estimateWinRate(at.life, { ...at.life.encounter!, strength }, 200), 0); };
    expect(odds(10)).toBeGreaterThan(odds(1));
    expect(win(boss).meta.relics).toHaveLength(1);
    expect(heading('storm').leagues).toBe(3);
  });
});

describe('倒懸古宮', () => {
  const palace = (change: Partial<Life> = {}) => enter('invertedPalace', 15, 1, change);

  it('每上一層燃去十五年壽元，三層的法則依序登場', () => {
    let save = palace();
    const field = [];
    for (let floor = 0; floor < 3; floor++) {
      const before = save.life.lifespanMonths;
      save = living(explore(save, 0));
      expect(before - save.life.lifespanMonths).toBe(180);
      field.push([save.life.encounter!.laws, save.life.encounter!.domain]);
      expect(parseSave(JSON.stringify(save))).toEqual(save);
      save = win(save);
    }
    expect(field).toEqual([[['karmaMirror'], undefined], [['thunderCountdown'], undefined], [['qiDrought'], 'soulDomain']]);
    expect(save.life.delve).toBeNull();
    expect(save.meta.clues).toContain('fallenBones');
    expect(save.life.clues).toContain('fallenBones');
    expect(save.meta.relics).toHaveLength(1);
    expect(() => act(save, { type: 'delve' })).toThrow('這一世已經進去過');
  });

  it('壽元不足十五年不能強行深入，仍可帶著行囊離開', () => {
    let save = win(living(explore(palace(), 0)));
    expect((save.life.delve as { haul: string[] }).haul.length).toBeGreaterThan(0);
    save.life.lifespanMonths = save.life.ageMonths + 180;
    expect(() => explore(save, 0)).toThrow('壽元不足15年');
    const { cultivation } = save.life;
    save = living(run(save, { type: 'leaveRealm' }));
    expect(save.life.delve).toBeNull();
    expect(save.life.cultivation).toBeGreaterThanOrEqual(cultivation);
  });

  it('落敗受傷墜出，不會身死，也拿不到線索', () => {
    const save = living(lose(living(explore(palace(), 0))));
    expect(save.life.delve).toBeNull();
    expect(save.life.afflictions.some(({ id }) => id === 'meridian')).toBe(true);
    expect(save.meta.clues).not.toContain('fallenBones');
  });

  it('飾品集齊後改給古寶與修為', () => {
    const save = palace();
    save.meta.relics = relics.map(({ id }) => id);
    (save.life.delve as { floor: number }).floor = 2;
    const owned = save.life.gear.owned.length;
    const after = win(living(explore(save, 0)));
    const gained = after.life.gear.owned.slice(owned).map((id) => byId(gearItems, id).tier);
    expect(gained).toContain(5);
    expect(after.life.cultivation).toBeGreaterThan(save.life.cultivation);
  });
});

describe('道標強敵', () => {
  const facing = (id: string, change: Partial<Life> = {}) => {
    const { location } = byId(bosses, id);
    return born(1, { location, stage: 14, maxStage: 14, lifespanMonths: 20000, cultivation: requiredCultivation(14), ...change });
  };

  it('四名強敵都是死鬥，不能威壓，動手前可以暫退', () => {
    for (const { id, laws, domain, stage } of bosses) {
      const save = living(run(facing(id, { stage: 17, maxStage: 17 }), { type: 'challengeBoss', id }));
      expect(save.life.encounter).toMatchObject({ kind: 'boss', deadly: true, laws, stage });
      expect(save.life.encounter!.domain).toBe(domain);
      expect(() => act(save, { type: 'intimidate' })).toThrow();
      expect(parseSave(JSON.stringify(save))).toEqual(save);
      const { cultivation, ageMonths } = save.life;
      const away = living(run(save, { type: 'avoid' }));
      expect(away.life).toMatchObject({ encounter: null, cultivation, ageMonths, defeatedBosses: [] });
      expect(living(run(away, { type: 'challengeBoss', id })).life.encounter).not.toBeNull();
    }
  });

  it('擊敗後得到道韻與獎勵，這一世不能再挑戰', () => {
    const tiers: Record<string, number> = { brokenPuppet: 4, wingedRemains: 5, boundaryKeeper: 5 };
    for (const { id } of bosses) {
      const save = win(living(run(facing(id), { type: 'challengeBoss', id })));
      expect(save.life).toMatchObject({ defeatedBosses: [id], rhymes: [id] });
      if (tiers[id]) expect(save.life.gear.owned.map((item) => byId(gearItems, item).tier)).toContain(tiers[id]);
      else expect(save.life.pills.some((pill) => pill === 'soulPill' || pill === 'voidPill')).toBe(true);
      expect(() => act(save, { type: 'challengeBoss', id })).toThrow('已經勝過');
    }
  });

  it('不在當地或境界不足不能挑戰', () => {
    expect(() => act(facing('qiEater', { location: 'village' }), { type: 'challengeBoss', id: 'qiEater' })).toThrow('親自前往');
    expect(() => act(facing('wingedRemains', { stage: 13 }), { type: 'challengeBoss', id: 'wingedRemains' })).toThrow('才能挑戰');
  });

  it('道韻列入大境界突破的預覽，衝擊後歸零；小階段不受影響', () => {
    const bearer = facing('qiEater', { defeatedBosses: ['qiEater', 'wingedRemains'], rhymes: ['qiEater', 'wingedRemains'] });
    const factor = previewBreakthrough(bearer.life).factors.find(({ label }) => label === '道韻');
    expect(factor!.value).toBeCloseTo(0.11);
    expect(living(run(bearer, { type: 'breakthrough' })).life.rhymes).toEqual([]);
    const minor = facing('qiEater', { stage: 12, maxStage: 12, cultivation: requiredCultivation(12), defeatedBosses: ['qiEater'], rhymes: ['qiEater'] });
    expect(previewBreakthrough(minor.life).factors.some(({ label }) => label === '道韻')).toBe(false);
    expect(living(run(minor, { type: 'breakthrough' })).life.rhymes).toEqual(['qiEater']);
  });
});

describe('個人領域', () => {
  it('煉虛才能展開，預設跟著主修；點亮萬法隨心才能自選', () => {
    const { life } = born(1, { stage: 14, maxStage: 14 });
    expect(domainOf(life)).toBeNull();
    life.stage = 15;
    expect(domainOf(life)!.id).toBe('formlessDomain');
    const plain = born(1, { stage: 15, maxStage: 15 });
    expect(() => act(plain, { type: 'equip', loadout: { ...plain.life.loadout, domain: 'soulDomain' } })).toThrow('主修功法');
    // 以前選過、現在已不合用的，跟著主修走，也不擋住其他調整
    plain.life.loadout.domain = 'soulDomain';
    expect(domainOf(plain.life)!.id).toBe('formlessDomain');
    expect(() => act(plain, { type: 'equip', loadout: { ...plain.life.loadout, skills: [] } })).not.toThrow();
    const save = born(1, { stage: 15, maxStage: 15, upgrades: { freeDomain: 1 } });
    const chosen = living(run(save, { type: 'equip', loadout: { ...save.life.loadout, domain: 'soulDomain' } }));
    expect(domainOf(chosen.life)!.id).toBe('soulDomain');
    const young = born(1, { stage: 14, maxStage: 14 });
    expect(() => act(young, { type: 'equip', loadout: { ...young.life.loadout, domain: 'soulDomain' } })).toThrow();
  });

  it('修為盡廢後，留在欄位裡的輔修與領域不擋住其他調整', () => {
    const save = born(1, { stage: 15, maxStage: 15 });
    save.life.knownArts = [arts[0]!.id, arts[1]!.id];
    save.life.loadout = { ...save.life.loadout, art: null, second: arts[1]!.id, domain: 'soulDomain' };
    save.life.stage = 0;
    expect(domainOf(save.life)).toBeNull();
    const after = living(run(save, { type: 'equip', loadout: { ...save.life.loadout, skills: [] } }));
    expect(after.life.loadout.skills).toEqual([]);
    expect(() => act(living(run(save, { type: 'equip', loadout: { ...save.life.loadout, second: null } })), { type: 'equip', loadout: save.life.loadout })).toThrow('元嬰後才能輔修');
  });
});
