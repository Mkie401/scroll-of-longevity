import { describe, expect, it } from 'vitest';
import { byId, customs, enemies, facilities, gearItems, grounds, heirlooms, locations, pills, ranks, sectRules, sects, skills, type PlaceKind } from '../src/core/data';
import { insightChance, usesLeft, whyCannotUse } from '../src/core/facility';
import { wornGear } from '../src/core/gear';
import { act, type Action } from '../src/core/game';
import { boostedStats } from '../src/core/battle';
import { parseSave } from '../src/core/save';
import { canPromote, freshStanding } from '../src/core/sect';
import { offersFor } from '../src/core/sect-hall';
import { playerFighter } from '../src/core/fighter';
import { demonFighter, demonWinRate } from '../src/core/inner-demon';

import type { Life, LivingSave } from '../src/core/types';
import { born, living, search } from './helpers';

const at = (sect: string, change: Partial<Life> = {}, rank = 1, seed = 1): LivingSave => {
  const { element, location } = byId(sects, sect);
  return born(seed, {
    attributes: { insight: 5, mood: 5, luck: 5 }, birthMood: 5, originId: 'martial', flags: [], lifespanMonths: 60000, stage: 4, maxStage: 4, stones: 1000,
    roots: [element ?? 'fire'], location, sect: { id: sect, rank, merit: 0, totalMerit: 0, joinedAge: 200, ...freshStanding() }, ...change,
  });
};
const option = (id: string) => [...facilities.flatMap((f) => f.options), ...customs.flatMap((c) => c.sacrifices ?? [])].find((o) => o.id === id)!;
const use = (save: LivingSave, id: string) => living(act(save, { type: 'useFacility', option: id }).save);
const once = (action: Action, make: (seed: number) => LivingSave, ok: (save: LivingSave) => boolean) =>
  search((seed) => {
    const after = act(make(seed), action).save;
    return after.phase === 'life' && ok(after) ? after : undefined;
  });

describe('宗門地圖', () => {
  it('十八宗各有一張地圖，共用設施齊全，只有七宗有專屬設施與宗風', () => {
    const shared: PlaceKind[] = ['gate', 'hall', 'missions', 'library', 'pills', 'arena', 'room'];
    expect(grounds.map(({ sect }) => sect).sort()).toEqual(sects.map(({ id }) => id).sort());
    for (const { sect, at: places, paths } of grounds) {
      for (const kind of shared) expect(places[kind], `${sect} ${kind}`).toBeDefined();
      expect('facility' in places).toBe(facilities.some((f) => f.sect === sect));
      expect('ancestral' in places).toBe(heirlooms.some((item) => item.sect === sect));
      // 每一處都有路可到
      const reached = new Set<PlaceKind>(['gate']);
      for (let i = 0; i < paths.length; i++) for (const [a, b] of paths) if (reached.has(a) || reached.has(b)) reached.add(a).add(b);
      expect([...reached].sort()).toEqual(Object.keys(places).sort());
      const spots = Object.values(places);
      spots.forEach(([x, y], i) => spots.slice(i + 1).forEach(([u, v]) => expect(Math.abs(x - u) > 9 || Math.abs(y - v) > 13, sect).toBe(true)));
    }
    const seven = ['gengjin', 'changqing', 'canglan', 'lieyang', 'zhenyue', 'taibai', 'wuxiang'];
    expect(facilities.map(({ sect }) => sect)).toEqual(seven);
    expect(customs.map(({ sect }) => sect)).toEqual(seven);
    customs.flatMap(({ waters = [] }) => waters).forEach((id) => byId(locations, id));
  });

  it('專屬設施須回山門、內門以上才能用', () => {
    expect(() => use(at('canglan', {}, 0), 'tideListening')).toThrow(`須為${ranks[1]!.name}`);
    expect(() => use(at('canglan', { location: 'city' }), 'tideListening')).toThrow('山門');
    expect(() => use(at('canglan'), 'fireBath')).toThrow('沒有這件事');
    expect(() => use(at('canglan', { stones: 0 }), 'tideListening')).toThrow('靈石不足');
  });
});

describe('專屬設施', () => {
  it('淬鋒台讓裝備效果加倍，三年後消退', () => {
    const gear = { owned: ['greenSteel'], worn: { sword: 'greenSteel', robe: null, treasure: null } };
    const save = use(at('gengjin', { gear }), 'temperSword');
    const base = byId(gearItems, 'greenSteel').passive.stats!.attack!;
    expect(wornGear(save.life)[0]!.passive.stats!.attack).toBeCloseTo(base * 2);
    expect(wornGear(living(act(save, { type: 'sit', months: 35 }).save).life)[0]!.passive.stats!.attack).toBeCloseTo(base * 2);
    let later = save;
    for (let i = 0; i < 6; i++) later = living(act(later, { type: 'rest' }).save);
    expect(wornGear(later.life)[0]!.passive.stats!.attack).toBeCloseTo(base);
    expect(whyCannotUse(at('gengjin', { gear }).life, option('temperRobe'))).toBe('身上沒有衣甲');
  });

  it('百草園的延壽草每個大境界限三次，清毒散只收著', () => {
    let save = at('changqing');
    const { lifespanMonths } = save.life;
    for (let i = 0; i < 3; i++) save = use(save, 'longevityHerb');
    expect(save.life.lifespanMonths).toBe(lifespanMonths + 3 * 2 * 12);
    expect(() => use(save, 'longevityHerb')).toThrow('此境界');
    save.life.stage = 6;
    expect(usesLeft(save.life, option('longevityHerb'))).toBe(3);
    const before = boostedStats(playerFighter(save.life));
    const after = use(save, 'antidote');
    expect(after.life.training.antidotes).toBe(1);
    expect(boostedStats(playerFighter(after.life))).toEqual(before);
  });

  it('聽濤崖只增加裝備中技法的熟練度', () => {
    const save = use(at('canglan', { knownSkills: ['waterArrows', 'tideSurge'], loadout: { art: null, second: null, formation: null, domain: null, skills: ['waterArrows'], conditions: {} } }), 'tideListening');
    expect(save.life.mastery).toEqual({ waterArrows: 30 });
  });

  it('地火池增長修為，灼傷後須先養好', () => {
    const burnt = once({ type: 'useFacility', option: 'fireBath' }, (seed) => at('lieyang', {}, 1, seed), ({ life }) => life.afflictions.length > 0);
    expect(burnt.life.cultivation).toBeGreaterThan(0);
    expect(() => use(burnt, 'fireBath')).toThrow('經脈未癒');
  });

  it('千鈞石陣永久提高氣血與防禦，有上限，修為比平常慢', () => {
    const start = at('zhenyue');
    let save = use(start, 'stoneSitting');
    expect(save.life.training.body).toEqual({ hp: 0.01, defense: 0.01 });
    expect(save.life.cultivation).toBeLessThan(living(act(start, { type: 'sit', months: 12 }).save).life.cultivation);
    for (let i = 1; i < 15; i++) {
      save.life.cultivation = 0;
      save = use(save, 'stoneSitting');
    }
    expect(boostedStats(playerFighter(save.life)).hp).toBeCloseTo(boostedStats(playerFighter(start.life)).hp * 1.15, -1);
    save.life.cultivation = 0;
    expect(() => use(save, 'stoneSitting')).toThrow('極限');
  });

  it('古劍塚可悟得天賦或強化追擊，全部悟透後不能再用', () => {
    expect(insightChance(at('taibai', { attributes: { insight: 9, mood: 5, luck: 5 } }).life, option('brokenSwords'))).toBeCloseTo(0.37);
    let save = at('taibai');
    for (let i = 0; i < 400 && whyCannotUse(save.life, option('brokenSwords')) === null; i++) save = use(save, 'brokenSwords');
    expect(save.life.training).toMatchObject({ pursuit: 5 });
    expect(save.life.training.insights).toHaveLength(3);
    expect(playerFighter(save.life).passives.some(({ critical }) => critical === 0.06)).toBe(true);
    // 修練成果與三人組無關，存成外門再讀
    save.life.sect!.rank = 0;
    expect(parseSave(JSON.stringify(save))).toEqual(save);
  });

  it('萬法牢獄是死鬥，勝則奪走一門異屬性技法，收手沒有損失', () => {
    const met = use(at('wuxiang', { cultivation: 100 }), 'prisonDuel');
    expect(met.life.encounter).toMatchObject({ kind: 'prison', deadly: true });
    const captive = byId(sects, byId(enemies, met.life.encounter!.enemyId).sect!);
    expect(captive.faction).toBe('righteous');
    const left = living(act(met, { type: 'avoid' }).save).life;
    expect(left.cultivation).toBe(met.life.cultivation);
    expect(left.afflictions).toEqual([]);
    met.life.encounter!.strength = 0.05;
    const won = living(act(met, { type: 'fight' }).save).life;
    const gained = won.knownSkills.filter((id) => !met.life.knownSkills.includes(id));
    expect(gained).toHaveLength(1);
    expect(captive.skills).toContain(gained[0]);
    expect(byId(skills, gained[0]!).element).not.toBe('fire');
    met.life.encounter!.strength = 20;
    expect(act(met, { type: 'fight' }).save.phase).toBe('settlement');
  });
});

describe('宗風', () => {
  const bout = (sect: string, round = 0) => {
    const save = at(sect, { tournament: round, lastTournament: 0, encounter: { enemyId: byId(sects, sect).disciple, stage: 4, strength: 0.05, deadly: false, kind: 'tournament' } });
    return living(act(save, { type: 'fight' }).save).life;
  };

  it('庚金宗每勝一場都長氣血與防禦，貢獻多五成', () => {
    expect(bout('gengjin').training.body).toEqual({ hp: 0.005, defense: 0.005 });
    expect(bout('gengjin', 2).sect!.merit).toBe(sectRules.tournament.merit[3]! * 1.5);
    expect(bout('lieyang', 2).sect!.merit).toBe(sectRules.tournament.merit[3]);
    expect(bout('lieyang').training.body.hp).toBe(0);
  });

  it('長青門在山門靜養，經脈恢復加倍', () => {
    const hurt = { afflictions: [{ id: 'meridian', restMonthsLeft: 12 }] };
    const rest = (save: LivingSave) => living(act(save, { type: 'rest' }).save).life.afflictions;
    expect(rest(at('changqing', hurt))).toEqual([]);
    expect(rest(at('changqing', { ...hurt, location: 'city' }))).toEqual([{ id: 'meridian', restMonthsLeft: 6 }]);
    expect(rest(at('lieyang', hurt))).toEqual([{ id: 'meridian', restMonthsLeft: 6 }]);
  });

  it('滄瀾宗在水域較常遇到奇遇，買東西也可能另有機緣', () => {
    const count = (location: string, sect: string) => Array.from({ length: 500 }, (_, seed) => {
      const { save, story } = act(at(sect, { location }, 1, seed), { type: 'travel' });
      return Number(Boolean(story) || (save.phase === 'life' && save.life.adventure !== null));
    }).reduce((a, b) => a + b, 0);
    expect(count('marsh', 'canglan')).toBeGreaterThan(count('marsh', 'lieyang') * 1.2);
    const shop = { type: 'buy', id: 'longevity' } as const;
    search((seed) => {
      const { save, story } = act(at('canglan', { location: 'city' }, 1, seed), shop);
      return story || (save.phase === 'life' && save.life.adventure) || undefined;
    });
  });

  it('鎮嶽門從死鬥撤退的代價較低', () => {
    const encounter = { enemyId: 'bandit', stage: 4, strength: 1, deadly: true };
    const flee = (sect: string) => living(act(at(sect, { encounter, cultivation: 100, location: 'marsh' }), { type: 'avoid' }).save).life;
    expect(flee('zhenyue')).toMatchObject({ cultivation: 95, afflictions: [] });
    expect(flee('lieyang')).toMatchObject({ cultivation: 85, afflictions: [{ id: 'unsettled' }] });
  });

  it('太白劍宮晉升另看大比勝場，劍訣有折扣', () => {
    const { life } = at('taibai', { sect: { id: 'taibai', rank: 0, merit: 0, totalMerit: 500, joinedAge: 200, ...freshStanding() } });
    expect(canPromote(life)).toBe(false);
    life.training.bouts.taibai = 1;
    expect(canPromote(life)).toBe(true);
    expect(offersFor(life).find(({ id }) => id === 'taibaiArt')!.merit).toBe(24);
    expect(offersFor(life).find(({ id }) => id === pills[0]!.id)!.merit).toBe(pills[0]!.merit);
  });

  it('烈陽谷弟子在心魔戰首回合更強，心魔學不去，平常戰鬥也沒有', () => {
    const { life } = at('lieyang', { scenarios: ['scn_inner_demon_master'] });
    const other = { ...life, sect: { ...life.sect!, id: 'gengjin' } };
    expect(demonWinRate(life)).toBeGreaterThan(demonWinRate(other));
    expect(demonFighter(life)).toEqual(demonFighter(other));
    expect(playerFighter(life)).toEqual(playerFighter(other));
  });

  it('無相魔宗可獻祭氣血或壽元換貢獻，外門也行', () => {
    const save = at('wuxiang', {}, 0);
    const bled = use(save, 'bloodSacrifice').life;
    expect(bled).toMatchObject({ ageMonths: save.life.ageMonths, sect: { merit: 100, totalMerit: 100 }, training: { body: { hp: -0.03 } } });
    expect(use(save, 'lifeSacrifice').life.lifespanMonths).toBe(save.life.lifespanMonths - 36);
    expect(() => use(at('wuxiang', { lifespanMonths: save.life.ageMonths + 40 }), 'lifeSacrifice')).toThrow('壽元');
    expect(() => use(at('lieyang'), 'bloodSacrifice')).toThrow('沒有這件事');
  });
});

describe('第 15 版存檔', () => {
  it('補上空白的修練成果，奪過魁的保留名次，其他進度不變', () => {
    const save = at('taibai', { flags: ['champion:taibai'], heirlooms: ['zhoutian'].filter((id) => heirlooms.some((h) => h.id === id)) }, 0);
    const old = JSON.parse(JSON.stringify(save));
    old.version = 15;
    delete old.life.training;
    const upgraded = living(parseSave(JSON.stringify(old)));
    save.life.training.bouts = { taibai: 3 };
    expect(upgraded).toEqual(save);
    expect(() => parseSave(JSON.stringify({ ...save, life: { ...save.life, training: { ...save.life.training, insights: ['nothing'] } } }))).toThrow();
  });

  it('第 14 版一路升上來，宗門試玩檔也補得上金丹與心魔戰的欄位', () => {
    const save = at('lieyang');
    for (const version of [14, 16]) {
      const old = JSON.parse(JSON.stringify(save));
      old.version = version;
      delete old.life.artMonths;
      delete old.life.stolenTalents;
      if (version === 14) delete old.life.training;
      const { life } = living(parseSave(JSON.stringify(old)));
      expect(life.stolenTalents).toEqual([]);
      expect(life.artMonths).toBeDefined();
      expect(life.training).toEqual(save.life.training);
    }
  });
});
