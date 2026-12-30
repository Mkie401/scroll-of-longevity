import { describe, expect, it } from 'vitest';
import { isEligible, meetReturn, openChoices, whyCannotAfford } from '../src/core/adventure';
import { abodeRules, adventures, balance, byId, gearItems, locations } from '../src/core/data';
import { act } from '../src/core/game';
import { passMonth } from '../src/core/heaven';
import { leaveMark, ruinedMonths } from '../src/core/late-rules';
import { auraOf } from '../src/core/life';
import { priceOf, applyEffects } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { freshStanding } from '../src/core/sect';
import { wardsFor, tribulationEncounter } from '../src/core/tribulation';
import { estimateWinRate } from '../src/core/travel';
import type { Life, LivingSave } from '../src/core/types';
import { born, living, search } from './helpers';

const { late } = balance;
const at = (stage: number, change: Partial<Life> = {}, seed = 1): LivingSave => born(seed, {
  stage, maxStage: stage, ageMonths: 9000, lifespanMonths: 90000, stones: 90000, cultivation: 100, location: 'ridge', roots: ['fire'], flags: [], ...change,
});
const sect = (id: string): Life['sect'] => ({ id, rank: 0, merit: 0, totalMerit: 0, joinedAge: 0, ...freshStanding() });
const face = (id: string, stage: number, index: number, change: Partial<Life> = {}, seed = 1): LivingSave =>
  living(act(at(stage, { adventure: id, ...change }, seed), { type: 'choose', index }).save);
const can = (save: LivingSave, id: string) => isEligible(save, byId(adventures, id));
const indexOf = (id: string, label: string) => byId(adventures, id).choices!.findIndex((choice) => choice.label === label);

describe('後期的奇遇池', () => {
  it('化神之後不再遇到燒香、求藥與勸人拜師這類事', () => {
    for (const id of ['villageHerb', 'swordMaster', 'plague', 'inspiration', 'roadside', 'teahouse', 'gift', 'sectRecruit']) {
      expect(byId(adventures, id).maxStage, id).toBe(11);
    }
    expect(can(at(11, { location: 'village', sect: sect('taibai') }), 'villageHerb')).toBe(true);
    expect(can(at(12, { location: 'village', sect: sect('taibai') }), 'villageHerb')).toBe(false);
  });

  it('九州與天外古域的每個地方，一次性的事遇完了也還有事可遇', () => {
    for (const { id, kind, minStage } of locations.filter((place) => ['village', 'market', 'wild'].includes(place.kind))) {
      for (const stage of [12, 15, 18, 21]) {
        if (stage < minStage) continue;
        const left = adventures.filter((a) => a.repeat && isEligible(at(stage, { location: id }), a));
        expect(left.length, `${id} ${kind} ${stage}`).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('化神至大乘各有渡劫的人，一世遇得到三位，練氣到元嬰遇不到', () => {
    const met = (stage: number) => ['tribulationElder', 'tribulationSister', 'tribulationPeer'].filter((id) => can(at(stage), id));
    expect([11, 12, 17, 18, 20, 21, 23].map((stage) => met(stage))).toEqual([[], ['tribulationElder'], ['tribulationElder'], ['tribulationSister'], ['tribulationSister'], ['tribulationPeer'], ['tribulationPeer']]);
  });

  it('魔道才看得到的選項，正派與散修看不到', () => {
    const labels = (change: Partial<Life>) => openChoices(at(12, change), byId(adventures, 'tribulationElder')).map(({ choice }) => choice.label);
    expect(labels({ sect: sect('wuxiang') })).toContain('等雷停了去撿');
    expect(labels({ sect: sect('taibai') })).not.toContain('等雷停了去撿');
    expect(labels({})).toHaveLength(3);
  });
});

describe('有人在渡劫', () => {
  it('替他擋雷輸贏都有下文，不會喪命', () => {
    for (const [strength, next] of [[.01, 'tribulationElderWon'], [30, 'tribulationElderLost']] as const) {
      const save = face('tribulationElder', 12, 0);
      expect(save.life.encounter).toMatchObject({ enemyId: 'tribulationSweeper', deadly: false });
      save.life.encounter!.strength = strength;
      expect(living(act(save, { type: 'fight' }).save).life.adventure).toBe(next);
    }
  });

  it('看完全程看出一處破綻，存檔讀得回來', () => {
    const save = face('tribulationElder', 12, indexOf('tribulationElder', '遠遠看完'));
    expect(save.life.heaven.breaches).toBe(1);
    expect(() => parseSave(JSON.stringify(save))).not.toThrow();
  });

  it('勸下山的人在第二劫還情，用過就沒有了；澄雲同行時留到第三劫', () => {
    const facing = (flags: string[], step: 1 | 2 | 3) => {
      const { life } = at(23, { flags, delve: { kind: 'tribulation', step, health: 1, qi: 1 } });
      return life as Parameters<typeof tribulationEncounter>[0];
    };
    expect(tribulationEncounter(facing(['lateDebt'], 2)).laws).toEqual(['karmaMirror']);
    expect(tribulationEncounter(facing(['lateDebt', 'cyFinalCompanion'], 2)).prologue).not.toContain('人情');
    const last = tribulationEncounter(facing(['lateDebt', 'lateWitness'], 3));
    expect(last.laws).toEqual(['thunderCountdown']);
    const after = living(act({ ...at(23), life: facing(['lateDebt'], 2) }, { type: 'advanceTribulation' }).save.phase === 'life' ? act({ ...at(23), life: facing(['lateDebt'], 2) }, { type: 'advanceTribulation' }).save : at(23));
    expect(after.life.flags).not.toContain('lateDebt');
    expect(wardsFor(facing(['sectGuard', 'arrayGuard'], 1), { name: '', enemy: '', strength: 1, laws: ['qiDrought'], text: '', wards: [{ flag: 'sectGuard', laws: ['qiDrought'], text: '甲' }, { flag: 'arrayGuard', laws: ['qiDrought'], text: '乙' }] })).toHaveLength(1);
  });
});

describe('留下的後果', () => {
  it('護過的城從此便宜；看著它塌的，坊市十年不開', () => {
    const saved = face('mountainsClash', 12, indexOf('mountainsClash', '替這座城撐一夜'), { location: 'city' });
    expect(priceOf(saved.life, 100) / priceOf(at(12, { location: 'city' }).life, 100)).toBeCloseTo(late.gratefulPrice);
    expect(priceOf({ ...saved.life, location: 'harbor' }, 100)).toBe(priceOf(at(12).life, 100));
    const ruined = face('mountainsClash', 12, indexOf('mountainsClash', '等他們兩敗俱傷'), { location: 'city' });
    expect(ruinedMonths(ruined.life, 'city')).toBe(late.ruinedYears * 12);
    expect(() => act(ruined, { type: 'buy', id: 'gather' })).toThrow('坊市還沒重開');
    expect(() => act(ruined, { type: 'gossip' })).toThrow();
    const reopened = { ...ruined, life: { ...ruined.life, ageMonths: ruined.life.ageMonths + late.ruinedYears * 12 } };
    expect(() => act(reopened, { type: 'buy', id: 'gather' })).not.toThrow();
  });

  it('喝止要神識高過同階，壓不住就得打', () => {
    const weak = face('mountainsClash', 12, 0, { location: 'city', loadout: { ...at(12).life.loadout, art: null } });
    expect(weak.life.encounter).toMatchObject({ enemyId: 'swordsman', deadly: false });
  });

  it('冒名的小修替你引開一名仇家，只有一次', () => {
    const save = search((seed) => {
      const before = at(12, { flags: ['lateDecoy'], feuds: [{ sect: 'taibai', name: '沈長風' }] }, seed);
      const { life } = living(act(before, { type: 'travel' }).save);
      return life.flags.includes('lateDecoy') ? undefined : life;
    });
    expect(save.feuds).toEqual([]);
    expect(save.encounter?.kind).not.toBe('feud');
  });

  it('分出去的壽元三十年後有人來還，帶走的徒弟五十年後找來', () => {
    for (const [label, deed, years, id] of [['分他一百年', 'lateGift', 30, 'lateGiftReturn'], ['替他收下徒弟', 'latePupil', 50, 'latePupilReturn']] as const) {
      const save = face('lastLesson', 12, indexOf('lastLesson', label));
      expect(save.life.deeds[deed]).toBe(save.life.ageMonths);
      const later = (after: number) => ({ ...save, life: { ...save.life, ageMonths: save.life.ageMonths + after * 12 } });
      expect(isEligible(later(years - 1), byId(adventures, id), { during: 'return' })).toBe(false);
      const met = search((seed) => { const copy = structuredClone(later(years)); return meetReturn(copy, new Rng(seed)) ? copy : undefined; });
      expect(met.life.adventure).toBe(id);
    }
  });

  it('應過的願替你擋下第一次舊識相忘', () => {
    const save = at(18, { flags: ['ally', 'lateIncense'] });
    save.life.heaven.trace = 40;
    save.life.heaven.lastForgot = 0;
    passMonth(save.life, new Rng(1), false);
    expect(save.life.heaven.forgotten).toEqual([]);
    expect(save.life.flags).toEqual(['ally']);
    save.life.heaven.lastForgot = 0;
    passMonth(save.life, new Rng(1), false);
    expect(save.life.heaven.forgotten).toEqual(['ally']);
  });

  it('遇過幼獸的人才遇得到獸王；牠替你擋下一次死鬥，或讓一州的妖獸讓路', () => {
    expect(can(at(12, { location: 'beasts' }), 'grownCub')).toBe(false);
    expect(can(at(12, { location: 'beasts', adventures: ['cub'] }), 'grownCub')).toBe(true);
    const lost = { enemyId: 'fox', stage: 12, strength: 30, deadly: true };
    const { save, battle } = act(at(12, { flags: ['lateBeast'], encounter: lost }), { type: 'fight' });
    expect(battle?.rescue).toBe(late.texts.beastDies);
    expect(living(save).life.flags).not.toContain('lateBeast');
    const tame = at(12, { location: 'beasts' });
    leaveMark(tame.life, 'tame');
    for (let seed = 0; seed < 60; seed++) {
      const { life } = living(act({ ...tame, rng: seed * 7919 }, { type: 'travel' }).save);
      expect(life.encounter?.enemyId ?? 'none').not.toMatch(/phoenix|mammoth|python/);
    }
  });

  it('壓低境界的比試：境界差得再遠也不是必勝，輸了沒有損失', () => {
    const save = face('humbleDuel', 12, 0);
    expect(save.life.encounter).toMatchObject({ stage: 11, kind: 'lesson', deadly: false });
    const higher = face('humbleDuel', 21, 0);
    expect(Math.abs(estimateWinRate(save.life, save.life.encounter!) - estimateWinRate(higher.life, higher.life.encounter!))).toBeLessThan(0.35);
    save.life.encounter!.strength = 30;
    const { life } = living(act(save, { type: 'fight' }).save);
    expect(life.cultivation).toBe(save.life.cultivation);
    expect(life.adventure).toBe('humbleDuelLost');
  });

  it('指點過的後輩替你分去下一場宗門戰事', () => {
    const save = at(12, { flags: ['lateJunior'], sect: sect('taibai') });
    const war = { type: 'fight', enemyId: '@rival', offset: 0, strength: 1, deadly: true, kind: 'war' } as const;
    applyEffects(save, new Rng(1), [war]);
    expect(save.life.encounter!.strength).toBeCloseTo(late.juniorFactor);
    applyEffects(save, new Rng(1), [war]);
    expect(save.life.encounter!.strength).toBe(1);
  });
});

describe('煉虛以上', () => {
  it('裂隙換來同部位、高一階的裝備；沒有東西可換時看不到這個選項', () => {
    const given = gearItems.find((item) => item.slot === 'sword' && item.tier === 2 && !item.sect && !item.unique)!;
    const { life } = face('riftHand', 15, 0, { location: 'starRift', gear: { owned: [given.id], worn: { sword: given.id, robe: null, treasure: null } } });
    const got = byId(gearItems, life.gear.worn.sword!);
    expect(life.gear.owned).toEqual([got.id]);
    expect([got.slot, got.tier]).toEqual(['sword', 3]);
    expect(openChoices(at(15), byId(adventures, 'riftHand')).map(({ choice }) => choice.label)).not.toContain('與他交換');
  });

  it('跨過裂隙，世上過了三十年而自己一日未老', () => {
    const before = at(15, { location: 'starRift', adventure: 'riftHand', feuds: [{ sect: 'taibai', name: '沈長風' }] });
    const after = living(act(before, { type: 'choose', index: 1 }).save);
    expect(after.worldMonths - before.worldMonths).toBe(360);
    expect(after.life.ageMonths).toBe(before.life.ageMonths);
    expect(after.life.feuds).toEqual([]);
    expect(byId(locations, after.life.location).region).not.toBe('outerVoid');
  });

  it('洞天一進一進往裡走，每進折一段壽元，最深處得一門失傳功法', () => {
    const start = at(15, { adventure: 'fallingHeaven' });
    let save = living(act(start, { type: 'choose', index: 1 }).save);
    expect(save.life.adventure).toBe('fallingHeavenSecond');
    save = living(act(save, { type: 'choose', index: 1 }).save);
    expect(save.life.adventure).toBe('fallingHeavenThird');
    expect(save.life.lifespanMonths).toBe(start.life.lifespanMonths - 200 * 12);
    const known = save.life.knownArts.length;
    save = living(act(save, { type: 'choose', index: 0 }).save);
    expect(save.life.knownArts).toHaveLength(known + 1);
    const poor = { ...start, life: { ...start.life, lifespanMonths: start.life.ageMonths + 12 } };
    expect(whyCannotAfford(poor, byId(adventures, 'fallingHeaven').choices![1]!)).toBe('壽元不足');
  });

  it('收走靈脈要有洞府，只在洞府裡有用，還結下兩家仇', () => {
    const labels = (life: Partial<Life>) => openChoices(at(15, life), byId(adventures, 'lastVein')).map(({ choice }) => choice.label);
    const abode = { chamber: 1, array: 1, furnace: 1, garden: 1 } as unknown as Life['abode'];
    expect(labels({})).not.toContain('把靈脈收走');
    const { life } = face('lastVein', 15, indexOf('lastVein', '把靈脈收走'), { abode });
    expect(life.feuds).toHaveLength(2);
    const home = { ...life, location: abodeRules.site };
    expect(auraOf(home) - auraOf({ ...home, flags: [] })).toBeCloseTo(late.veinAura);
    expect(auraOf(life)).toBe(auraOf({ ...life, flags: [] }));
  });

  it('讓他先走看出兩處破綻，至多三處', () => {
    const { life } = face('whoGoesFirst', 21, 0);
    expect(life.heaven.breaches).toBe(2);
    life.heaven.breaches = 3;
    applyEffects({ ...at(21), life }, new Rng(1), [{ type: 'breach' }]);
    expect(life.heaven.breaches).toBe(3);
  });
});
