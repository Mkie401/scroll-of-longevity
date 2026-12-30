import { describe, expect, it } from 'vitest';
import { describeAdventure, isEligible, meetAftermath } from '../src/core/adventure';
import { adventures, byId, enemies, sects } from '../src/core/data';
import { act, type Action } from '../src/core/game';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { freshStanding } from '../src/core/sect';
import type { Life, LivingSave } from '../src/core/types';
import { born, living, search } from './helpers';

const harvests = ['bloodHerbBoy', 'pillAtTemple', 'threeStones'];
const aftermaths = adventures.filter(({ during }) => during === 'aftermath');

function demon(change: Partial<Life> = {}): LivingSave {
  return born(1, {
    stage: 3, maxStage: 3, ageMonths: 400, lifespanMonths: 60000, stones: 9000, location: 'graves', flags: [], attributes: { insight: 5, mood: 5, luck: 5 },
    sect: { id: 'xuesha', rank: 0, merit: 0, totalMerit: 0, joinedAge: 390, ...freshStanding() }, ...change,
  });
}
const facing = (save: LivingSave, id: string): LivingSave => ({ ...save, life: { ...save.life, adventure: id } });
const choose = (save: LivingSave, id: string, index: number): LivingSave => living(act(facing(save, id), { type: 'choose', index } as Action).save);
const later = (save: LivingSave, years: number, change: Partial<Life> = {}): LivingSave => ({ ...save, life: { ...save.life, ageMonths: save.life.ageMonths + years * 12, ...change } });
const due = (save: LivingSave) => aftermaths.filter((a) => isEligible(save, a, { during: 'aftermath' })).map(({ id }) => id);

describe('收割與餘波', () => {
  it('只有魔道弟子會遇到收割；放過的人拿不到什麼，也不會有餘波', () => {
    for (const id of harvests) {
      const event = byId(adventures, id);
      expect(isEligible(demon(), event)).toBe(true);
      expect(isEligible(demon({ sect: null }), event)).toBe(false);
      const start = demon();
      const taken = choose(start, id, 0).life;
      const spared = choose(start, id, event.choices!.length - 1).life;
      expect(taken.cultivation).toBeGreaterThan(spared.cultivation + 1);
      expect(Object.values(taken.deeds)).toEqual([400]);
      expect(spared.deeds).toEqual({});
      expect(due(later(choose(start, id, event.choices!.length - 1), 60, { stage: 6 }))).toEqual([]);
    }
  });

  it('年月到了才遇上；老婦人等不了三十年，之後只剩畫像，而且只遇一次', () => {
    const done = choose(demon(), 'bloodHerbBoy', 0);
    expect(due(later(done, 4))).toEqual([]);
    expect(due(later(done, 5))).toEqual(['herbMother']);
    expect(due(later(done, 30))).toEqual(['herbMotherGone']);
    expect(due(later(done, 30, { location: 'dryAbyss' }))).toEqual([]);
    // 離了宗，餘波還在
    expect(due(later(done, 5, { sect: null }))).toEqual(['herbMother']);
    for (const index of [0, 1, 2]) expect(due(later(choose(later(done, 5), 'herbMother', index), 40))).toEqual([]);
    const met = search((seed) => { const save = structuredClone(later(done, 6)); return meetAftermath(save, new Rng(seed)) ? save : undefined; });
    expect(met.life.adventure).toBe('herbMother');
  });

  it('每則餘波都有冷眼、默默補償、親口認帳三種回應，各留一個線頭', () => {
    for (const { id, choices } of aftermaths) {
      const roads = choices!.map(({ outcomes }) => outcomes.map(({ effects }) => effects.flatMap((e) => (e.type === 'flag' ? [e.id.split(':')[1]] : []))));
      expect(roads.map((ways) => [...new Set(ways.flat())]), id).toEqual([['cold'], ['silent'], ['owned']]);
      expect(roads.flat().every((flags) => flags.length === 1), id).toBe(true);
      expect(choices!.map(({ stones }) => Boolean(stones)), id).toEqual([false, true, false]);
    }
  });

  it('留他一命也會有人來；來的人修同一路魔功，離了宗仍是', () => {
    const slain = choose(demon(), 'pillAtTemple', 0);
    const robbed = choose(demon(), 'pillAtTemple', 1);
    const brother = byId(adventures, 'rogueBrother');
    expect(due(later(robbed, 10))).toEqual([]);
    expect(due(later(robbed, 10, { stage: 6 }))).toEqual(['rogueBrother']);
    expect(describeAdventure(slain, brother)[0]).toContain('認出我哥');
    expect(describeAdventure(robbed, brother)[0]).toContain('留了我哥一命');
    for (const change of [{}, { sect: null, formerSects: ['taibai', 'wanhun'] }, { sect: null }] as Partial<Life>[]) {
      const { encounter } = choose(later(slain, 10, { stage: 6, ...change }), 'rogueBrother', 0).life;
      const from = byId(enemies, encounter!.enemyId).sect;
      expect(encounter).toMatchObject({ deadly: true, name: '掛木牌的人' });
      expect(from && byId(sects, from).id).toBe(change.sect === undefined ? 'xuesha' : change.formerSects ? 'wanhun' : undefined);
    }
  });

  it('存檔讀得回來，舊存檔補上空白的紀錄', () => {
    const save = choose(demon(), 'threeStones', 0);
    expect(living(parseSave(JSON.stringify(save)))).toEqual(save);
    for (const version of [35, 36, 37]) {
      const old = JSON.parse(JSON.stringify(demon()));
      old.version = version;
      delete old.life.deeds;
      expect(living(parseSave(JSON.stringify(old)))).toMatchObject({ version: 39, life: { deeds: {} } });
    }
    // 試玩檔的第 37 版只有餘波，還沒有後期強敵與天痕，做下的事要留著
    const trial = JSON.parse(JSON.stringify(save));
    trial.version = 37;
    delete trial.life.legends;
    delete trial.life.heaven;
    delete trial.meta.past;
    expect(living(parseSave(JSON.stringify(trial)))).toEqual(save);
    expect(() => parseSave(JSON.stringify({ ...save, life: { ...save.life, deeds: { tookThreeStones: '昨日' } } }))).toThrow();
  });
});
