import { describe, expect, it } from 'vitest';
import { freshStanding } from '../src/core/sect';
import { isEligible } from '../src/core/adventure';
import { adventures, byId, locations, map, type Adventure } from '../src/core/data';
import { act } from '../src/core/game';
import { requiredCultivation } from '../src/core/stages';
import type { Life, LivingSave } from '../src/core/types';
import { born, living, run, search } from './helpers';

const at = (location: string, change: Partial<Life> = {}, seed = 1) =>
  born(seed, { attributes: { insight: 5, mood: 5, luck: 5 }, birthMood: 5, lifespanMonths: 12000, location, ...change });
const events = adventures.filter(({ during }) => during);
const sitting = (id: string): Adventure => byId(adventures, id);
const member = { id: 'lieyang', rank: 0, merit: 0, totalMerit: 0, joinedAge: 200, ...freshStanding() };

describe('打坐時的事件', () => {
  it('遊歷不會遇到打坐的事件，打坐也不會遇到遊歷的奇遇', () => {
    const save = at('ridge', { stage: 5 });
    for (const event of events) expect(isEligible(save, event), event.name).toBe(false);
    for (const event of adventures) {
      if (!event.during) expect(isEligible(save, event, { during: 'sit', satMonths: 100 }), event.name).toBe(false);
    }
  });

  it('引用的地點種類與州都存在', () => {
    for (const { kinds, regions } of events) {
      kinds?.forEach((kind) => expect(kind === 'abode' || locations.some((l) => l.kind === kind)).toBe(true));
      regions?.forEach((id) => byId(map.regions, id));
    }
  });

  it('依所在地、連續坐了多久與身分決定會遇到什麼', () => {
    const can = (save: LivingSave, id: string, satMonths = 1) => isEligible(save, sitting(id), { during: 'sit', satMonths });
    expect(can(at('ridge'), 'sitBeast')).toBe(true);
    expect(can(at('village'), 'sitBeast')).toBe(false);
    expect(can(at('quicksand', { stage: 6 }), 'sitSand')).toBe(true);
    expect(can(at('beasts', { stage: 6 }), 'sitSand')).toBe(false);
    expect(can(at('ridge'), 'sitLetters', 59)).toBe(false);
    expect(can(at('ridge'), 'sitLetters', 60)).toBe(true);
    expect(can(at('lieyang', { stage: 3, sect: member }), 'sitTeach')).toBe(true);
    expect(can(at('gengjin', { stage: 3, sect: member }), 'sitTeach')).toBe(false);
    expect(can(at('ridge'), 'sitHerbFruit')).toBe(false);
    expect(can(at('ridge', { flags: ['sitHerb'] }), 'sitHerbFruit')).toBe(true);
  });

  it('需要抉擇的事會打斷打坐，選完可以繼續坐', () => {
    const met = search((seed) => {
      const { save } = act(at('ridge', { stage: 3 }, seed), { type: 'sitUntilFull' });
      return living(save).life.adventure ? living(save) : undefined;
    });
    expect(met.life.cultivation).toBeLessThan(requiredCultivation(3));
    expect(sitting(met.life.adventure!).during).toBe('sit');
    expect(met.meta.adventuresSeen).toContain(met.life.adventure);
    expect(() => act(met, { type: 'sit', months: 1 })).toThrow('奇遇當前');
    const last = sitting(met.life.adventure!).choices!.length - 1;
    const chosen = living(run(met, { type: 'choose', index: last }));
    expect(chosen.life.adventure).toBeNull();
  });

  it('感悟不會打斷，久坐途中的幾次感悟合成一則', () => {
    const { story } = search((seed) => {
      const result = act(at('village', { stage: 6 }, seed), { type: 'sitUntilFull' });
      return result.story?.name === '坐中所歷' ? result : undefined;
    });
    expect(story!.text.split('\n').length).toBeGreaterThan(1);
  });

  it('野外的對手不會超出當地的境界', () => {
    for (let seed = 0; seed < 60; seed++) {
      const { life } = living(act(at('ridge', { stage: 5, adventure: 'sitBeast' }, seed), { type: 'choose', index: 1 }).save);
      const { enemies, foes } = byId(locations, 'ridge');
      expect(enemies).toContain(life.encounter!.enemyId);
      expect(life.encounter!.stage).toBeLessThanOrEqual(foes![1]);
      expect(life.encounter).toMatchObject({ deadly: false, spoils: 'sitBeast' });
    }
  });

  it('沉澱時的事件加深沉澱，但不超過上限', () => {
    const full = { stage: 2, cultivation: requiredCultivation(2), adventure: 'settleMirror' };
    const deeper = living(act(at('ridge', { ...full, settledMonths: 4 }), { type: 'choose', index: 1 }).save);
    expect(deeper.life.settledMonths).toBe(6);
    const most = search((seed) => {
      const { save } = act(at('ridge', { ...full, adventure: null, attributes: { insight: 1, mood: 1, luck: 9 } }, seed), { type: 'sitUntilFull' });
      return living(save).life.adventure ? undefined : living(save);
    });
    expect(most.life.settledMonths).toBeLessThanOrEqual(30);
  });
});
