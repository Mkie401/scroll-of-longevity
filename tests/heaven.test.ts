import { describe, expect, it } from 'vitest';
import { whyCannotVisit } from '../src/core/circle-story';
import { abodeRules, adventures, byId, enemies, heaven, legends } from '../src/core/data';
import { playerFighter } from '../src/core/fighter';
import { act } from '../src/core/game';
import { addTrace, meetThunder, passMonth } from '../src/core/heaven';
import { drainOf, hasForgotten, traceLevel } from '../src/core/heaven-rules';
import { auraOf, sittingGain } from '../src/core/life';
import { priceOf } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { rollSectEnemy } from '../src/core/sect-hall';
import { freshStanding } from '../src/core/sect';
import { requiredCultivation } from '../src/core/stages';
import { allied } from '../src/core/heaven-rules';
import { tribulationEncounter } from '../src/core/tribulation';
import type { Heaven, Life, TribulationDelve } from '../src/core/types';
import { born, living, run, search } from './helpers';

const at = (stage: number, change: Partial<Life> = {}, state: Partial<Heaven> = {}, seed = 1) => {
  const save = born(seed, {
    stage, maxStage: stage, roots: ['fire'], attributes: { insight: 5, mood: 5, luck: 5 }, birthMood: 5, stones: 1_000_000,
    ageMonths: 60_000, lifespanMonths: 200_000, lifespanWarned: false, location: 'voidPost', ...change,
  });
  Object.assign(save.life.heaven, state);
  return save;
};
const months = (life: Life, count: number, sitting = false) => {
  for (let i = 0; i < count; i++) {
    life.ageMonths += 1;
    passMonth(life, new Rng(i), sitting);
  }
};

describe('天痕', () => {
  it('合體起才有，每突破一階加深，跨過門檻寫進日誌', () => {
    const { life } = at(17);
    addTrace(life, 50);
    expect(life.heaven.trace).toBe(0);
    const ready = at(17, { cultivation: requiredCultivation(17) });
    const risen = search((seed) => {
      const { save, outcome } = act({ ...ready, rng: seed * 7919 }, { type: 'breakthrough' });
      return outcome?.type === 'success' ? living(save) : undefined;
    });
    expect(risen.life.heaven.trace).toBe(heaven.deepen.advance);
    addTrace(risen.life, 5);
    expect(traceLevel(risen.life)).toBe(1);
    expect(risen.life.log.at(-1)!.text).toBe(heaven.levels[0]!.text);
    expect(heaven.levels.map(({ at: mark }) => traceLevel(at(20, {}, { trace: mark }).life))).toEqual([1, 2, 3, 4]);
  });

  it('同處坐久靈氣枯竭，離開慢慢恢復；洞府引了靈脈就不會', () => {
    const { life } = at(20, {}, { trace: 20 });
    const full = auraOf(life);
    months(life, heaven.drain.from, true);
    expect(drainOf(life)).toBe(0);
    months(life, heaven.drain.span, true);
    expect(drainOf(life)).toBeCloseTo(heaven.drain.most);
    expect(auraOf(life)).toBeCloseTo(full * (1 - heaven.drain.most));
    expect(drainOf({ ...life, location: 'starRift' })).toBe(0);
    months(life, 400);
    expect(drainOf(life)).toBe(0);
    const home = living(run(at(20, { location: abodeRules.site, abode: { array: 1, furnace: 0, chamber: 0 } }, { trace: 20 }), { type: 'openVein' })).life;
    months(home, heaven.drain.from + heaven.drain.span, true);
    expect(drainOf(home)).toBe(0);
    expect(home.stones).toBeLessThan(1_000_000);
  });

  it('斂息不再加深、不能展開領域、修練變慢；改換後要隔一段日子', () => {
    const before = at(20, {}, { trace: 40 });
    expect(playerFighter(before.life).domain).toBeDefined();
    const save = living(run(before, { type: 'setStance', stance: 'veil' }));
    expect(playerFighter(save.life).domain).toBeUndefined();
    expect(sittingGain(save.life) / sittingGain(before.life)).toBeCloseTo(heaven.veil.cultivation, 1);
    addTrace(save.life, 30);
    expect(save.life.heaven.trace).toBe(40);
    expect(() => act(save, { type: 'setStance', stance: 'flaunt' })).toThrow();
    save.life.ageMonths += heaven.stanceWait;
    expect(living(run(save, { type: 'setStance', stance: 'flaunt' })).life.heaven.stance).toBe('flaunt');
    expect(() => act(at(17), { type: 'setStance', stance: 'veil' })).toThrow();
  });

  it('舊識忘記你就不再相助，折壽留名後想得起來', () => {
    const { life } = at(20, { flags: ['ally'] }, { trace: 40, lastForgot: 0 });
    expect(allied(life)).toBe(true);
    months(life, 1);
    expect(hasForgotten(life, 'ally')).toBe(true);
    expect(allied(life)).toBe(false);
    const save = { ...at(20), life };
    const kept = living(run(save, { type: 'keepName', who: 'ally' }));
    expect(allied(kept.life)).toBe(true);
    expect(kept.life.lifespanMonths).toBe(life.lifespanMonths - heaven.forget.years * 12);
    kept.life.ageMonths += 10_000;
    months(kept.life, 2);
    expect(kept.life.heaven.forgotten).toEqual([]);
    expect(parseSave(JSON.stringify(kept))).toEqual(kept);
    // 天痕淡回去，忘記的人都會想起來
    addTrace(life, -20);
    expect(life.heaven.forgotten).toEqual([]);
  });

  it('師父忘了你就不能探望', () => {
    const save = at(20, {
      location: 'lieyang', flags: ['mentor:strict'],
      sect: { id: 'lieyang', rank: 2, merit: 0, totalMerit: 0, joinedAge: 200, ...freshStanding(), circle: { names: { rival: '沈甲', elder: '沈乙', hermit: '沈丙', magnate: '沈丁' }, bond: { mentor: 1, rival: 1, elder: 1 }, lastMet: 0, visited: {}, guarded: [] } },
    }, { trace: 40, forgotten: ['rival'] });
    expect(whyCannotVisit(save, 'rival')).not.toBeNull();
    expect(whyCannotVisit({ ...save, life: { ...save.life, heaven: { ...save.life.heaven, forgotten: [] } } }, 'rival')).toBeNull();
  });

  it('無名之人：坊市加價，追兵也找不到', () => {
    const known = at(20, { pursuit: { sect: 'lieyang', left: 3 } as never }).life;
    const nameless = { ...known, heaven: { ...known.heaven, trace: 60 } };
    expect(priceOf(nameless, 10)).toBeCloseTo(priceOf(known, 10) * heaven.stranger.price, -1);
    const found = (life: Life) => Array.from({ length: 60 }, (_, seed) => rollSectEnemy(structuredClone(life), new Rng(seed))).filter(Boolean).length;
    expect(found(known)).toBeGreaterThan(0);
    expect(found(nameless)).toBe(0);
  });
});

describe('試雷與破綻', () => {
  const marked = (state: Partial<Heaven> = {}) => at(22, {}, { trace: 90, ...state });

  it('第四道天痕後才會落下，隔一段日子才有下一次，看滿三處就不再來', () => {
    const struck = (state: Partial<Heaven>) => Array.from({ length: 40 }, (_, seed) => meetThunder(marked(state), new Rng(seed), 60)).some(Boolean);
    expect(struck({})).toBe(true);
    expect(struck({ trace: 60 })).toBe(false);
    expect(struck({ lastThunder: 60_000 - 10 })).toBe(false);
    expect(struck({ breaches: heaven.breaches.most })).toBe(false);
  });

  it('看出路數得到破綻，不論怎麼選都不會死', () => {
    const story = byId(adventures, 'clearThunder');
    expect(story.choices).toHaveLength(3);
    const base = marked();
    base.life.adventure = 'clearThunder';
    for (const index of [0, 1, 2]) for (let seed = 0; seed < 30; seed++) expect(act({ ...base, rng: seed * 7919 }, { type: 'choose', index }).save.phase).toBe('life');
    const seen = search((seed) => {
      const { life } = living(act({ ...base, rng: seed * 7919 }, { type: 'choose', index: 0 }).save);
      return life.heaven.breaches ? life : undefined;
    });
    expect(seen.flags).toContain('breach:1');
  });

  it('破綻在每一劫開始前用一個，只管眼前這一劫', () => {
    const facing = (step: 1 | 2 | 3, breaches = 2) => at(23, { cultivation: requiredCultivation(23), delve: { kind: 'tribulation', step, health: 1, qi: 1 } }, { breaches });
    const lawsOf = (life: Life) => tribulationEncounter(life as Life & { delve: TribulationDelve }).laws!;
    const cycled = ([1, 2, 3] as const).find((step) => { const e = tribulationEncounter(facing(step).life as Life & { delve: TribulationDelve }); return e.lawCycle && e.laws!.length > 1; })!;
    const save = facing(cycled);
    const [first, second] = lawsOf(save.life);
    const used = living(run(save, { type: 'useBreach', way: 'order', first: second! }));
    expect(lawsOf(used.life)[0]).toBe(second);
    expect(new Set(lawsOf(used.life))).toEqual(new Set(lawsOf(save.life)));
    expect(first).not.toBe(second);
    expect(used.life.heaven.breaches).toBe(1);
    expect(parseSave(JSON.stringify(used))).toEqual(used);
    expect(() => act(used, { type: 'useBreach', way: 'sight' })).toThrow();
    expect(() => act(facing(1, 0), { type: 'useBreach', way: 'sight' })).toThrow();
    const eased = living(run(facing(1), { type: 'useBreach', way: 'sight' }));
    expect(playerFighter(eased.life).passives).toContainEqual({ lawWard: heaven.breaches.lawWard });
  });
});

describe('第 36 版存檔', () => {
  const old = (save: ReturnType<typeof at>) => {
    const { legends: _l, heaven: _h, ...life } = save.life;
    const { past: _p, ...meta } = save.meta;
    return JSON.stringify({ ...save, version: 36, life, meta });
  };

  it('補上強敵與天痕，合體以上依階段算起', () => {
    const young = at(9);
    expect(parseSave(old(young))).toEqual(young);
    const late = living(parseSave(old(at(20))));
    expect(late.life.heaven.trace).toBe(3 * heaven.deepen.advance);
    expect(late.meta.past).toBeNull();
    expect(() => act(late, { type: 'sit', months: 60 })).not.toThrow();
  });

  it('亂填的讀不進來', () => {
    const save = at(20);
    for (const change of [{ legends: { ...save.life.legends, met: ['nobody'] } }, { heaven: { ...save.life.heaven, stance: 'angry' } }, { heaven: { ...save.life.heaven, forgotten: ['cat'] } }]) {
      expect(() => parseSave(JSON.stringify({ ...save, life: { ...save.life, ...change } }))).toThrow();
    }
    expect(enemies.filter(({ id }) => legends.some((legend) => legend.enemy.id === id))).toHaveLength(legends.length);
  });
});
