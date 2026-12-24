import { describe, expect, it } from 'vitest';
import { freshStanding } from '../src/core/sect';
import { newSave } from '../src/core/game';
import { parseSave } from '../src/core/save';
import type { LivingSave, Save } from '../src/core/types';
import { chineseNumber, duration, worldDate } from '../src/ui/format';
import { LEGACY_KEYS, born, collectionOf, living, outdated, run } from './helpers';

describe('存檔', () => {
  it('三個階段都能存入再讀出', () => {
    const life = run(born(1), { type: 'sit', months: 12 });
    for (const save of [newSave(1), life, run(life, { type: 'retire' })]) {
      expect(parseSave(JSON.stringify(save))).toEqual(save);
    }
  });

  it('拒絕損壞或不相容的存檔', () => {
    const life = born(1);
    const broken: unknown[] = [
      null,
      {},
      { ...newSave(1), version: 119 },
      { ...newSave(1), phase: 'unknown' },
      { ...life, life: { ...life.life, originId: 'nobody' } },
      { ...life, life: { ...life.life, roots: ['fire', 'sword'] } },
      { ...life, life: { ...life.life, stage: 99 } },
      { ...life, meta: { ...life.meta, upgrades: { nothing: 1 } } },
      { ...life, life: { ...life.life, location: 'nowhere' } },
      { ...life, life: { ...life.life, adventure: 'nothing' } },
      { ...life, life: { ...life.life, delve: { kind: 'cave', floor: 9, cleared: false } } },
      { ...life, life: { ...life.life, sect: { id: 'nowhere', rank: 0, merit: 0, totalMerit: 0, joinedAge: 200, ...freshStanding() } } },
      { ...life, life: { ...life.life, tournament: 0 } },
      { ...life, life: { ...life.life, goldenCore: 'nothing' } },
      { ...life, life: { ...life.life, gear: { owned: ['nothing'], worn: { sword: null, robe: null, treasure: null } } } },
      { ...life, life: { ...life.life, gear: { owned: ['taie'], worn: { sword: null, robe: 'taie', treasure: null } } } },
      { ...life, life: { ...life.life, pills: ['nothing'] } },
      { ...life, life: { ...life.life, realmsVisited: ['nowhere'] } },
      { ...life, life: { ...life.life, relics: ['nothing'] } },
      { ...life, meta: { ...life.meta, relics: ['auraRing', 'auraRing'] } },
      { ...life, life: { ...life.life, log: [{}] } },
    ];
    for (const data of broken) expect(() => parseSave(JSON.stringify(data))).toThrow();
    expect(() => parseSave('不是 JSON')).toThrow('這不是有效的存檔檔案');
  });
});

const SECT = ['training', 'sect', 'formerSects', 'artLimits', 'pursuit', 'tournament', 'lastTournament', 'goldenCore'];
const WANDERING = ['location', 'stones', 'adventure', 'adventures', 'flags', 'pills', 'delve', 'realmsVisited'];

/** 舊存檔升級後，進行中的一世會多出一次待選的體質 */
/** 圖鑑依當時手上的東西補起 */
const awaiting = (save: LivingSave) => ({ ...save, meta: { ...save.meta, collection: collectionOf(save.life) }, life: { ...save.life, carried: [], physiqueDraw: { options: expect.any(Array), redraws: 0 } } });

describe('舊版存檔', () => {
  const toV1 = (save: Save) => {
    const old = outdated(save, 1);
    delete old.meta.timesSlain;
    delete old.meta.perks;
    delete old.meta.perksOff;
    delete old.meta.adventuresSeen;
    delete old.meta.sectsJoined;
    delete old.meta.relics;
    if (old.life?.loadout) delete old.life.loadout.second;
    if (old.life) {
      for (const key of ['knownArts', 'knownSkills', 'loadout', 'encounter', 'overcameRealm', 'perks', 'settledMonths', ...WANDERING, ...SECT, 'gear', 'relics']) delete old.life[key];
    }
    return JSON.stringify(old);
  };

  it('第 1 版進行中的一世會補上入門技法，其他進度不變', () => {
    const save = born(1, { roots: ['wood', 'fire'], cultivation: 42 });
    save.meta.points = 77;
    const upgraded = parseSave(toV1(save));
    expect(upgraded).toMatchObject({
      version: 28,
      meta: { points: 77, timesSlain: 0 },
      life: { cultivation: 42, knownSkills: ['rejuvenate'], loadout: { art: null, second: null, formation: null, domain: null, skills: ['rejuvenate'], conditions: {} }, encounter: null },
    });
    expect(run(upgraded, { type: 'travel' }).phase).toBe('life');
  });

  it('第 2 版的點數與進行中的一世原樣保留，輪迴樹從空白開始', () => {
    const save = born(4);
    save.meta.points = 63;
    const old = outdated(save, 2);
    delete old.meta.perks;
    delete old.meta.perksOff;
    delete old.meta.adventuresSeen;
    delete old.meta.sectsJoined;
    if (old.life?.loadout) delete old.life.loadout.second;
    delete old.life.perks;
    for (const key of ['settledMonths', ...WANDERING, ...SECT, 'gear', 'relics']) delete old.life[key];
    expect(parseSave(JSON.stringify(old))).toEqual(awaiting(save));
  });

  it('第 3 版進行中的一世依境界安置到地圖上，其他進度不變', () => {
    for (const [stage, location] of [[1, 'village'], [3, 'qixia']] as const) {
      const save = born(4, { stage, maxStage: stage, location, settledMonths: 3 });
      const old = outdated(save, 3);
      delete old.meta.adventuresSeen;
    delete old.meta.sectsJoined;
    if (old.life?.loadout) delete old.life.loadout.second;
      for (const key of [...WANDERING, ...SECT, 'gear', 'relics']) delete old.life[key];
      expect(parseSave(JSON.stringify(old))).toEqual(awaiting(save));
    }
  });

  it('第 4 版的散修保留學過的宗門技法，從無門無派開始', () => {
    const skills = ['fireball', 'blazingBody'];
    const save = born(4, { roots: ['fire'], stage: 5, maxStage: 5, location: 'cliff', knownSkills: skills, loadout: { art: null, second: null, formation: null, domain: null, skills, conditions: {} } });
    const old = outdated(save, 4);
    delete old.meta.sectsJoined;
    delete old.life.loadout.second;
    for (const key of [...SECT, 'gear', 'relics']) delete old.life[key];
    expect(parseSave(JSON.stringify(old))).toEqual(awaiting(save));
  });

  it('第 5 版進行中的一世保留原有進度，從沒有裝備開始', () => {
    const save = born(4, { stage: 5, maxStage: 5, location: 'cliff' });
    const old = outdated(save, 5);
    delete old.life.gear;
    expect(parseSave(JSON.stringify(old))).toEqual(awaiting(save));
  });

  it('第 6 版已服下的藥力換成下一次突破用得上的丹藥', () => {
    const save = born(4, { stage: 5, maxStage: 5, location: 'cliff' });
    for (const [aid, pills] of [[0.05, ['goldenPill']], [0, []]] as [number, string[]][]) {
      const old = outdated(save, 6);
      delete old.life.pills;
      old.life.breakthroughAid = aid;
      expect(parseSave(JSON.stringify(old))).toEqual(awaiting({ ...save, life: { ...save.life, pills } }));
    }
  });

  it('第 8 版進行中的一世補上待選的體質，不改動原本的進度', () => {
    const save = born(4, { stage: 5, maxStage: 5, ageMonths: 500 });
    const old = outdated(save, 8);
    delete old.life.physique;
    delete old.life.physiqueDraw;
    const upgraded = living(parseSave(JSON.stringify(old)));
    expect(upgraded).toEqual(awaiting(save));
    expect(new Set(upgraded.life.physiqueDraw!.options).size).toBe(3);
    // 同一份舊存檔反覆載入，抽到的都一樣
    expect(parseSave(JSON.stringify(old))).toEqual(upgraded);
    // 不選也能照常過日子
    expect(run(upgraded, { type: 'sit', months: 1 }).phase).toBe('life');
  });

  it('第 1 版的投胎與結算階段也能讀取', () => {
    expect(parseSave(toV1(newSave(1))).version).toBe(28);
    expect(parseSave(toV1(run(born(1), { type: 'retire' }))).phase).toBe('settlement');
  });
});

describe('第 23 版存檔', () => {
  it('補上領域、道標強敵與道韻，其餘不變', () => {
    const save = born(2, { stage: 15, maxStage: 15 });
    const old = JSON.parse(JSON.stringify(save));
    old.version = 23;
    delete old.life.loadout.domain;
    delete old.life.defeatedBosses;
    delete old.life.rhymes;
    const upgraded = living(parseSave(JSON.stringify(old)));
    expect(upgraded).toEqual(save);
    expect(upgraded.life).toMatchObject({ defeatedBosses: [], rhymes: [], loadout: { domain: null } });
  });

  it('不存在的領域與強敵讀不進來', () => {
    const save = born(2, { stage: 15, maxStage: 15 });
    const changed = (change: object) => () => parseSave(JSON.stringify({ ...save, life: { ...save.life, ...change } }));
    expect(changed({ loadout: { ...save.life.loadout, domain: 'soulDomain' }, defeatedBosses: ['qiEater'], rhymes: ['qiEater'] })).not.toThrow();
    expect(changed({ loadout: { ...save.life.loadout, domain: 'noSuch' } })).toThrow();
    expect(changed({ defeatedBosses: ['noSuch'] })).toThrow();
    expect(changed({ rhymes: ['qiEater'] })).toThrow();
    expect(changed({ defeatedBosses: undefined })).toThrow();
  });
});

describe('中文格式', () => {
  it('數字與時間', () => {
    expect([10, 16, 20, 101, 110, 200, 1005].map(chineseNumber)).toEqual(['十', '十六', '二十', '一百零一', '一百一十', '二百', '一千零五']);
    expect([10_000, 10_005, 12_010, 21_300].map(chineseNumber)).toEqual(['一萬', '一萬零五', '一萬二千零一十', '二萬一千三百']);
    expect(duration(24)).toBe('兩年');
    expect(duration(147)).toBe('十二年三個月');
    expect(worldDate(0)).toBe('天衍元年 正月');
  });
});

describe('第 7 版存檔', () => {
  it('補上熟練度，已學會的技法從一重開始；沒學過的技法不能有熟練度', () => {
    const old = outdated(born(1), 7);
    delete old.life.mastery;
    const save = parseSave(JSON.stringify(old));
    expect(save).toMatchObject({ version: 28, life: { mastery: {} } });
    expect(() => parseSave(JSON.stringify({ ...born(1), life: { ...born(1).life, knownSkills: [], loadout: { art: null, second: null, formation: null, domain: null, skills: [], conditions: {} }, mastery: { fireball: 3 } } }))).toThrow('mastery');
  });
});

describe('第 27 版存檔', () => {
  const older = (save: Save, change: object = {}) => {
    const old = JSON.parse(JSON.stringify(save));
    old.version = 26;
    for (const key of LEGACY_KEYS) delete old.meta[key];
    Object.assign(old.meta, change);
    return JSON.stringify(old);
  };

  it('補上歷世最高階段、野外圖錄與天劫紀錄', () => {
    const save = born(2);
    expect(parseSave(older(save))).toEqual(save);
    expect(parseSave(older(save)).meta).toMatchObject({ highestStageReached: 0, unlockedWildArts: [], unlockedWildSkills: [], tribulationSeen: false, heirArt: null });
    const veteran = parseSave(older(save, { rootRealms: ['fire:foundation', 'fire:golden', 'none:soulFormation'] }));
    expect(veteran.meta.highestStageReached).toBe(12);
    expect(parseSave(older(run(born(2, { stage: 7, maxStage: 8 }), { type: 'retire' }))).meta.highestStageReached).toBe(8);
  });

  it('不是野外的功法與技法、沒見過的承緒都讀不進來', () => {
    const save = born(2);
    const changed = (change: object) => () => parseSave(JSON.stringify({ ...save, meta: { ...save.meta, ...change } }));
    expect(changed({ unlockedWildArts: ['galeStep'], unlockedWildSkills: ['skySword'], heirArt: 'galeStep' })).not.toThrow();
    for (const change of [{ highestStageReached: 99 }, { unlockedWildArts: ['taibaiArt'] }, { unlockedWildSkills: ['fireball'] }, { tribulationSeen: 1 }, { heirArt: 'galeStep' }]) {
      expect(changed(change), JSON.stringify(change)).toThrow();
    }
  });
});
