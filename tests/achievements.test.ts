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

const stateOf = (id: string, { meta, life }: LivingSave) => progressOf(byId(achievements, id), meta, life).state;
const lines = (save: ReturnType<typeof run>) => (save.phase === 'settlement' ? save.settlement.lines.map(({ label }) => label) : []);

describe('成就', () => {
  it('資料沒有重複，條件都指得到東西，數量不超過上限', () => {
    expect(new Set(achievements.map(({ id }) => id)).size).toBe(achievements.length);
    expect(new Set(achievements.map(({ name }) => name)).size).toBe(achievements.length);
    const limits: Record<string, number> = { bosses: bosses.length, sects: sects.length, relics: relics.length, clues: mainClues.length, infamy: 100 };
    for (const { id, group, points, condition } of achievements) {
      byId(achievementGroups, group);
      expect(points, id).toBeGreaterThanOrEqual(5);
      expect(points, id).toBeLessThanOrEqual(30);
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
    expect(stateOf(id, save)).toBe('open');
    Object.assign(save.life, life);
    Object.assign(save.meta, meta);
    expect(stateOf(id, save)).toBe('ready');
  });

  it('達成當下寫進日誌，之後失去條件仍會結算，跨世只給一次', () => {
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

    const ended = run(save, { type: 'retire' });
    expect(lines(ended)).toContain('成就：三寶隨身');
    expect(progressOf(byId(achievements, 'geared'), ended.meta, null).state).toBe('done');
    const again = run(ended, { type: 'nextLife' }, { type: 'reincarnate' }, { type: 'retire' });
    expect(lines(again)).not.toContain('成就：三寶隨身');
  });

  it('秘境走到盡頭才留下紀錄，半途折返沒有', () => {
    for (const triumph of [true, false]) {
      const save = born(1, { location: 'tower', delve: { kind: 'tower', floor: 0, vigor: 1, options: [], chosen: null, haul: [] } });
      leaveWith(save, new Rng(1), { text: '', triumph });
      expect(stateOf('tower', save)).toBe(triumph ? 'ready' : 'open');
    }
  });
});
