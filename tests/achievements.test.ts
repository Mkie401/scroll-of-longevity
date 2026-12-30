import { describe, expect, it } from 'vitest';
import { noteAchievements, progressOf } from '../src/core/achievements';
import { achievementGroups, achievements, bosses, byId, clues, endings, gearItems, locations, mainClues, ranks, realms, relics, sects, abodeRules } from '../src/core/data';
import { leaveWith } from '../src/core/haul';
import { conqueredFlag } from '../src/core/life';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { freshStanding } from '../src/core/sect';
import type { Life, LivingSave, Meta } from '../src/core/types';
import { born, run } from './helpers';

const reached = (id: string, { meta, life }: LivingSave) => {
  const { now, need } = progressOf(byId(achievements, id), meta, life);
  return now >= need;
};

describe('成就', () => {
  it('資料沒有重複，條件都指得到東西，數量不超過上限', () => {
    expect(new Set(achievements.map(({ id }) => id)).size).toBe(achievements.length);
    expect(new Set(achievements.map(({ name }) => name)).size).toBe(achievements.length);
    const limits: Record<string, number> = { bosses: bosses.length, sects: sects.length, relics: relics.length, clues: mainClues.length, infamy: 100 };
    for (const { id, group, condition } of achievements) {
      byId(achievementGroups, group);
      if ('realm' in condition) byId(realms, condition.realm);
      if ('place' in condition) expect(byId(locations, condition.place).realm, id).toBeTruthy();
      if ('ending' in condition) byId(endings, condition.ending);
      if ('rank' in condition) byId(ranks, condition.rank);
      if ('count' in condition) expect(condition.count, id).toBeLessThanOrEqual(limits[condition.type] ?? Infinity);
    }
  });

  const cases: [id: string, life: Partial<Life>, meta?: Partial<Meta>][] = [
    ['soulFormation', { maxStage: 12 }],
    ['soulFormation', {}, { highestStageReached: 12 }],
    ['rootlessNascent', { roots: [], maxStage: 9 }],
    ['tribulation', {}, { tribulationSeen: true }],
    ['mastered', { knownSkills: ['goldSlash'], mastery: { goldSlash: 1e6 } }],
    ['bosses', { defeatedBosses: bosses.map(({ id }) => id) }],
    ['elder', { sect: { id: 'gengjin', rank: 3, merit: 0, totalMerit: 0, joinedAge: 0, ...freshStanding() } }],
    ['infamous', { infamy: 80 }],
    ['superb', { superb: ['goldenPill'] }],
    ['cave', { flags: [conqueredFlag('secretRealm')] }],
    ['relicsAll', {}, { relics: relics.map(({ id }) => id) }],
    ['cluesAll', {}, { clues: clues.flatMap(({ id, fragments }) => fragments?.map((piece) => piece.id) ?? [id]) }],
    ['abodeFull', {}, { abode: { array: abodeRules.facilities[0]!.costs.length, furnace: abodeRules.facilities[1]!.costs.length, chamber: abodeRules.facilities[2]!.costs.length } }],
    ['breakBound', {}, { endingsSeen: ['breakBound'] }],
  ];
  it.each(cases)('%s 達到條件才算達成', (id, life, meta = {}) => {
    const save = born(1);
    expect(reached(id, save)).toBe(false);
    Object.assign(save.life, life);
    Object.assign(save.meta, meta);
    expect(reached(id, save)).toBe(true);
  });

  it('達成當下就記下並寫進日誌，之後失去條件仍算數，不給輪迴點', () => {
    const worn = Object.fromEntries((['sword', 'robe', 'treasure'] as const).map((slot) => [slot, gearItems.find((item) => item.slot === slot && !item.sect)!.id])) as Life['gear']['worn'];
    const save = born(1, { gear: { owned: Object.values(worn) as string[], worn } });
    const last = save.life.log.at(-1)!;
    noteAchievements(save.meta, save.life);
    expect(save.life.log.at(-1)).toBe(last);
    expect(save.life.log.at(-2)!.text).toContain('三寶隨身');
    const { length } = save.life.log;
    noteAchievements(save.meta, save.life);
    expect(save.life.log).toHaveLength(length);
    save.life.gear.worn = { sword: null, robe: null, treasure: null };
    expect(parseSave(JSON.stringify(save))).toEqual(save);

    expect(save.meta.achievements).toContain('geared');
    const ended = run(save, { type: 'retire' });
    expect(ended.phase === 'settlement' && ended.settlement.total).toBe(5);
    expect(ended.meta.achievements.filter((id) => id === 'geared')).toHaveLength(1);
  });

  it('結算時才達成的寫進大事紀', () => {
    const save = born(1);
    save.meta.lives = 4;
    const ended = run(save, { type: 'retire' });
    expect(ended.phase === 'settlement' && ended.settlement.chronicle.at(-1)!.text).toBe('達成成就「五世為人」，成就點 +1。');
  });

  it('秘境走到盡頭才留下紀錄，半途折返沒有', () => {
    for (const triumph of [true, false]) {
      const save = born(1, { location: 'tower', delve: { kind: 'tower', floor: 0, vigor: 1, options: [], chosen: null, haul: [] } });
      leaveWith(save, new Rng(1), { text: '', triumph });
      expect(reached('tower', save)).toBe(triumph);
    }
  });
});
