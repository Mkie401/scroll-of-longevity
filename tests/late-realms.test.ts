import { describe, expect, it } from 'vitest';
import { boostedStats } from '../src/core/battle';
import { balance, byId, enemies, facilities, gearItems, gearRules, locations, map, pills, realms, texts } from '../src/core/data';
import { probe } from '../src/core/divine-sense';
import { playerFighter } from '../src/core/fighter';
import { act } from '../src/core/game';
import { travelMonths } from '../src/core/map';
import { paceOf } from '../src/core/pace';
import { gainCultivation } from '../src/core/rewards';
import { parseSave } from '../src/core/save';
import { LAST_STAGE, realmIndex, requiredCultivation, stageName } from '../src/core/stages';
import { canIntimidate, enemyFighter } from '../src/core/travel';
import type { Encounter, Life } from '../src/core/types';
import { born, living, run, search } from './helpers';

const at = (stage: number, change: Partial<Life> = {}, seed = 1) => born(seed, {
  stage, maxStage: stage, roots: ['fire'], attributes: { insight: 5, mood: 5, luck: 5 }, birthMood: 5,
  ageMonths: 6000, lifespanMonths: 60_000, lifespanWarned: false, location: 'voidPost', ...change,
});
const foe = (change: Partial<Encounter> = {}): Encounter => ({ enemyId: 'gatePuppet', stage: 11, strength: 1, deadly: false, ...change });

describe('化神與煉虛', () => {
  it('八境二十四階，依境界索引的數值都補齊了', () => {
    expect(LAST_STAGE).toBe(23);
    expect([12, 15].map(stageName)).toEqual(['化神前期', '煉虛前期']);
    const herb = facilities.flatMap(({ options }) => options).map(({ effect }) => effect).find((effect) => effect.type === 'herb')!;
    if (herb.type !== 'herb') throw new Error('沒有延壽草');
    for (const values of [balance.travel.gainByRealm, balance.travel.strengthByRealm, balance.sitting.eventChance, balance.stones.realmScale, balance.mastery.enemyLevels, balance.rootless.winGain, balance.relearn.floor, herb.years]) {
      expect(values).toHaveLength(realms.length);
    }
    expect(Object.keys(balance.points.firstRealmByRoot)).toEqual(realms.slice(1).map(({ id }) => id));
    for (const tier of [4, 5]) for (const { id } of gearRules.slots) expect(gearItems.filter((item) => item.tier === tier && item.slot === id && !item.unique && !item.signature)).toHaveLength(3);
  });

  it('服下對症的丹藥，衝得過化神與煉虛，壽元隨之增長', () => {
    for (const [stage, pill] of [[11, 'soulPill'], [14, 'voidPill']] as const) {
      const before = at(stage, { cultivation: requiredCultivation(stage), pills: [pill] });
      const after = search((seed) => {
        const { save, outcome } = act({ ...before, rng: seed * 7919 }, { type: 'breakthrough', pill });
        return outcome?.type === 'success' ? living(save) : undefined;
      });
      expect(after.life.stage).toBe(stage + 1);
      expect(byId(pills, pill).target).toBe(realms[realmIndex(stage + 1)]!.id);
      expect(after.life.lifespanMonths).toBeGreaterThan(before.life.lifespanMonths + 900 * 12);
      expect(parseSave(JSON.stringify(after))).toEqual(after);
    }
  });
});

describe('時間尺度', () => {
  it('元嬰以前一次三個月，化神與煉虛一次一年', () => {
    expect([0, 11, 12, 15].map((stage) => paceOf({ stage }).travel.months)).toEqual([3, 3, 12, 12]);
    expect([11, 12, 17].map((stage) => paceOf({ stage }).sit.map(({ months }) => months))).toEqual([[1, 12], [12, 60], [60, 120]]);
    for (const [stage, location, months] of [[11, 'sea', 3], [12, 'voidPost', 12], [16, 'starRift', 12]] as const) {
      const before = at(stage, { location });
      const after = living(run(before, { type: 'travel' }));
      expect(after.life.ageMonths - before.life.ageMonths).toBe(months);
      expect(after.worldMonths - before.worldMonths).toBe(months);
    }
  });

  it('平靜遊歷的修為按月數放大', () => {
    const grown = search((seed) => {
      const before = at(12, { cultivation: 0 }, seed + 1);
      const { life } = living(run(before, { type: 'travel' }));
      return life.log.some(({ text }) => texts.travelCalmLate.some((line) => text.startsWith(line))) ? { before, life } : undefined;
    });
    // 十二個月裡另有自動增長的修為，先扣掉
    const passive = living(run(grown.before, { type: 'rest' })).life.cultivation * 2;
    const reference = structuredClone(grown.before.life);
    gainCultivation(reference, balance.travel.calmGainMonths * 4);
    expect(grown.life.cultivation / (reference.cultivation + passive)).toBeCloseTo(1, 1);
  });

  it('閉關滿五年且沒被打斷，出關時記一則人間變遷', () => {
    const news = (life: Life) => life.log.filter(({ text }) => texts.worldlyChanges.includes(text)).length;
    let quiet = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const long = act(at(12, {}, seed), { type: 'sit', months: 60 }).save;
      if (long.phase !== 'life') continue;
      const broken = Boolean(long.life.adventure || long.life.encounter);
      if (!broken) quiet += 1;
      expect(news(long.life)).toBe(broken ? 0 : 1);
      expect(news(living(act(at(12, {}, seed), { type: 'sit', months: 12 }).save).life)).toBe(0);
    }
    expect(quiet).toBeGreaterThan(0);
  });
});

describe('威壓懾服', () => {
  it('化神以上才行，而且對手要低一個大境界，死鬥與另有緣由的對手嚇不走', () => {
    const { life } = at(12);
    expect(canIntimidate(life, foe())).toBe(true);
    expect(canIntimidate(at(11).life, foe({ stage: 8 }))).toBe(false);
    for (const change of [{ stage: 12 }, { deadly: true }, { kind: 'tournament' }, { kind: 'heirloom' }, { kind: 'feud' }, { spoils: 'robber' }, { merit: 20 }] as Partial<Encounter>[]) {
      expect(canIntimidate(life, foe(change)), JSON.stringify(change)).toBe(false);
    }
    expect(canIntimidate({ ...life, delve: { kind: 'cave', floor: 0, cleared: false } }, foe())).toBe(false);
  });

  it('不花時間也不受傷，對方有時丟下靈石', () => {
    const dropped = new Set<boolean>();
    for (let seed = 1; seed <= 30; seed++) {
      const before = at(13, { encounter: foe({ stage: 9 }), stones: 0 }, seed);
      const { save, battle } = act(before, { type: 'intimidate' });
      const { life } = living(save);
      expect(battle).toBeUndefined();
      expect(life).toMatchObject({ encounter: null, ageMonths: before.life.ageMonths, cultivation: before.life.cultivation, afflictions: before.life.afflictions });
      expect(life.stones).toBeLessThanOrEqual(3 * balance.stones.realmScale[3]!);
      expect(life.log.at(-1)!.text).toContain(byId(enemies, 'gatePuppet').name);
      dropped.add(life.stones > 0);
    }
    expect(dropped).toEqual(new Set([true, false]));
    expect(() => act(at(13, { encounter: foe({ stage: 13 }) }), { type: 'intimidate' })).toThrow('威壓嚇不退');
    expect(() => act(at(13), { type: 'intimidate' })).toThrow('眼前沒有敵人');
  });
});

describe('神識探查', () => {
  it('神識不輸對方時，看得見技法順序、重數與施放條件', () => {
    const { life } = at(14);
    const encounter = foe({ stage: 12, strength: 0.5 });
    const seen = probe(life, encounter);
    expect(boostedStats(playerFighter(life)).spirit).toBeGreaterThanOrEqual(boostedStats(enemyFighter(encounter)).spirit);
    expect(seen.clear).toBe(true);
    expect(seen.skills.map(({ skill, level, condition }) => [skill.id, level, condition])).toEqual([
      ['mountainCrush', '五重', '就緒即放'], ['petrify', '五重', '就緒即放'], ['earthSpike', '五重', '就緒即放'],
    ]);
    expect(seen.passives.length).toBeGreaterThan(0);
  });

  it('神識不及對方時，只認得元素與最強的一招', () => {
    const seen = probe(at(12).life, foe({ enemyId: 'hollowSage', stage: 14, strength: 1.2 }));
    expect(seen).toMatchObject({ clear: false, element: 'ice', strongest: { id: 'thoughtStorm' } });
  });
});

describe('天外古域', () => {
  it('與東海、朔北相通，化神前去不了', () => {
    const places = locations.filter(({ region }) => region === 'outerVoid');
    expect(places).toHaveLength(8);
    const roads = map.roads.filter(([a, b]) => (byId(locations, a).region === 'outerVoid') !== (byId(locations, b).region === 'outerVoid'));
    expect(new Set(roads.flatMap(([a, b]) => [a, b].map((id) => byId(locations, id).region)))).toEqual(new Set(['outerVoid', 'east', 'north']));
    for (const { id, minStage } of places) {
      expect(travelMonths(at(minStage, { location: 'harbor' }).life, id), id).toBeGreaterThan(0);
      expect(travelMonths(at(11, { location: 'harbor' }).life, id), id).toBeNull();
    }
  });

  it('突破化神時可能想起《高空餘響》，無聲殘殿也聽得見', () => {
    const ready = at(11, { cultivation: requiredCultivation(11) });
    const found = search((seed) => {
      const { save, outcome } = act({ ...ready, rng: seed * 7919 }, { type: 'breakthrough' });
      return outcome?.type === 'success' && save.meta.clues.includes('skyEcho') ? save : undefined;
    });
    expect(living(found).life.clues).toContain('skyEcho');
    const heard = living(run(at(13, { location: 'silentHall', adventure: 'hallHum' }), { type: 'choose', index: 0 }));
    expect(heard.meta.clues).toEqual(['skyEcho']);
  });
});

describe('第 22 版存檔', () => {
  it('第 21 版原樣保留，停在元嬰圓滿的人多一則提示，之後能衝擊化神', () => {
    const save = at(9, { location: 'sea' });
    expect(parseSave(JSON.stringify({ ...save, version: 21 }))).toEqual(save);
    const capped = at(11, { location: 'sea', cultivation: requiredCultivation(11) });
    const upgraded = living(parseSave(JSON.stringify({ ...capped, version: 21 })));
    expect(upgraded.version).toBe(42);
    expect(upgraded.life.log.at(-1)!.text).toContain('化神');
    expect(() => act(upgraded, { type: 'breakthrough' })).not.toThrow();
  });
});
