import { describe, expect, it } from 'vitest';
import { freshStanding } from '../src/core/sect';
import { attemptBreakthrough, previewBreakthrough, settlingMonthsLeft, type BreakthroughOutcome } from '../src/core/breakthrough';
import { balance, byId, sects } from '../src/core/data';
import { act } from '../src/core/game';
import { coreGradeFor, coreParts, demonScore, nextCoreGrade, sumOf } from '../src/core/golden-core';
import { demonFighter, demonWinRate, fightDemon } from '../src/core/inner-demon';
import { requirementOf } from '../src/core/life';
import { artLevel } from '../src/core/mastery';
import { activeTalents, playerFighter } from '../src/core/fighter';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import type { Life, LivingSave } from '../src/core/types';
import { born, living, run, search } from './helpers';

const { grades } = balance.goldenCore;
const art = byId(sects, 'gengjin').art;
/** 修為已滿，站在某個關隘前 */
function ready(stage: number, change: Partial<Life> = {}): LivingSave {
  const save = born(1, {
    stage, maxStage: stage, roots: ['metal'], originId: 'orphan', attributes: { insight: 5, mood: 5, luck: 5 }, lifespanMonths: 9000,
    loadout: { art, second: null, formation: null, domain: null, skills: [], conditions: {} }, knownArts: [art], ...change,
  });
  save.life.cultivation = requirementOf(save.life);
  return save;
}
type Tried = { save: LivingSave; outcome: BreakthroughOutcome };
const attempt = (save: LivingSave, wanted: (tried: Tried) => boolean, pill?: string): Tried => search((seed) => {
  const next = structuredClone(save);
  const outcome = attemptBreakthrough(next, new Rng(seed), pill);
  return wanted({ save: next, outcome }) ? { save: next, outcome } : undefined;
});

describe('結丹評分', () => {
  it('依靈根、沉澱、主修功法與丹藥累計，各有上限', () => {
    const total = (roots: string[]) => sumOf(coreParts(ready(5, { roots, loadout: { art: null, second: null, formation: null, domain: null, skills: [], conditions: {} } }).life));
    expect([['fire'], ['sword'], ['fire', 'wood'], ['fire', 'wood', 'water'], ['fire', 'wood', 'water', 'metal'], ['fire', 'wood', 'water', 'metal', 'earth']].map(total)).toEqual([30, 28, 24, 18, 12, 8]);
    const values = (change: Partial<Life>, pill = false) => coreParts(ready(5, change).life, pill).map(({ value }) => value);
    expect(values({ settledMonths: 17, artMonths: { [art]: 25 * 12 } })).toEqual([30, 6, 6, 0, 0]);
    expect(values({ settledMonths: 50, artMonths: { [art]: 9999 } }, true)).toEqual([30, 15, 10, 15, 0]);
  });

  it('門檻與品級照設定，心魔戰依剩餘氣血給分', () => {
    expect([0, 39, 40, 59, 60, 79, 80, 94, 95, 100].map((score) => coreGradeFor(score).id)).toEqual(
      ['lower', 'lower', 'middle', 'middle', 'upper', 'upper', 'supreme', 'supreme', 'flawless', 'flawless']);
    expect([1, 0.5, 0.05].map(demonScore)).toEqual([20, 13, 6]);
    expect(nextCoreGrade(byId(grades, 'supreme')).id).toBe('flawless');
    expect(nextCoreGrade(byId(grades, 'flawless')).id).toBe('flawless');
  });

  it('結成的品級與評分明細一致，只在結丹時結算', () => {
    const { save, outcome } = attempt(ready(5, { settledMonths: 30, pills: ['goldenPill'] }), ({ outcome: { type } }) => type === 'success', 'goldenPill');
    expect(outcome.core!.score).toBe(sumOf(outcome.core!.parts));
    expect(save.life.goldenCore).toBe(coreGradeFor(outcome.core!.score).id);
    expect(outcome.core!.parts.map(({ value }) => value).slice(0, 4)).toEqual([30, 15, 2, 15]);
    expect(attempt(ready(2), ({ outcome: { type } }) => type === 'success').outcome.core).toBeUndefined();
  });

  it('成功率到頂了，仍能為品級繼續沉澱', () => {
    const blessed = { attributes: { insight: 10, mood: 10, luck: 5 }, upgrades: { upg_change_bones: 2 }, physique: 'innateDao', relics: [] };
    const { life } = ready(5, blessed);
    expect(previewBreakthrough(life).rate).toBeGreaterThan(0.7);
    expect(settlingMonthsLeft(life)).toBe(30);
  });

  it('主修功法依年月累積重數，換了功法重新計算', () => {
    let save = born(1, { stage: 3, maxStage: 3, loadout: { art, second: null, formation: null, domain: null, skills: [], conditions: {} }, knownArts: [art], lifespanMonths: 9000 });
    expect(artLevel(save.life, art)).toBe(1);
    save.life.artMonths[art] = 119;
    save = living(run(save, { type: 'sit', months: 1 }));
    expect(artLevel(save.life, art)).toBe(2);
    expect(artLevel(save.life, 'breathFragment')).toBe(1);
  });
});

describe('心魔戰', () => {
  it('對手是同一身本事的自己，心境愈穩愈弱，古井無波再降', () => {
    const { life } = ready(5);
    const [self, demon] = [playerFighter(life), demonFighter(life)];
    expect(demon.passives).toEqual(self.passives);
    expect(demon.stats.attack / self.stats.attack).toBeCloseTo(balance.innerDemon.power, 1);
    const power = (change: Partial<Life>) => demonFighter({ ...life, ...change }).stats.hp;
    expect(power({ attributes: { insight: 5, mood: 9, luck: 5 } })).toBeLessThan(power({}));
    // 輪迴樹的倍數是六項屬性相乘後的整體強度
    expect((power({ upgrades: { upg_still_well: 2 } }) / power({})) ** 6).toBeCloseTo(0.8, 1);
    expect((power({ scenarios: ['scn_inner_demon_master'] }) / power({})) ** 6).toBeCloseTo(1.35, 1);
    expect(demonWinRate({ ...life, scenarios: ['scn_inner_demon_master'] })).toBeLessThan(demonWinRate(life));
  });

  it('只有大境界前才有，落敗則突破失敗，大敗走火入魔', () => {
    const small = structuredClone(ready(3));
    expect(attemptBreakthrough(small, new Rng(1)).battle).toBeUndefined();
    const hard = ready(5, { scenarios: ['scn_inner_demon_master'], attributes: { insight: 5, mood: 1, luck: 5 } });
    const { save, outcome } = attempt(hard, ({ outcome: { title, consequence } }) => title === '敗於心魔' && consequence?.id === 'deviation');
    expect(save.life.stage).toBe(5);
    expect(save.life.cultivation).toBeLessThan(hard.life.cultivation);
    expect(outcome.battle).toMatchObject({ enemyId: null, deadly: false, report: { winner: 'enemy' } });
  });

  it('久戰不下時以剩餘氣血論勝負，不分高下算守住，落後也不算大敗', () => {
    // 木靈根回復綿長，最容易打成僵局
    const { life } = ready(5, { roots: ['wood'], attributes: { insight: 5, mood: 5, luck: 5 }, physique: 'evergreen',
      knownArts: ['changqingArt'], loadout: { art: 'changqingArt', second: null, formation: null, domain: null, skills: [], conditions: {} }, knownSkills: [] });
    const fights = Array.from({ length: 60 }, (_, seed) => fightDemon(structuredClone(life), new Rng(seed)));
    const drawn = fights.filter(({ battle }) => battle.report.timeout);
    expect(drawn.length).toBeGreaterThan(0);
    for (const { battle: { report }, health, won, crushed } of drawn) {
      const demon = report.rounds.at(-1)!.lines.at(-1)!.hp.enemy / report.maxHp.enemy;
      expect(won).toBe(health >= demon);
      expect(crushed).toBe(false);
    }
  });

  it('不會走火入魔的體質，大敗也不受心魔反噬', () => {
    const hard = ready(5, { scenarios: ['scn_inner_demon_master'], attributes: { insight: 5, mood: 1, luck: 5 }, physique: 'innateDao',
      knownSkills: ['goldSlash', 'goldRend'], loadout: { art, second: null, formation: null, domain: null, skills: ['goldSlash', 'goldRend'], conditions: {} } });
    let crushed = 0;
    for (let seed = 0; seed < 200; seed++) {
      if (fightDemon(structuredClone(hard.life), new Rng(seed)).crushed) crushed += 1;
      const next = structuredClone(hard);
      expect(attemptBreakthrough(next, new Rng(seed)).consequence?.id).not.toBe('deviation');
    }
    expect(crushed).toBeGreaterThan(0);
  });

  it('心魔為師：結丹時品級跳升或竊得天賦，其他大境界竊得天賦', () => {
    const scenario = { scenarios: ['scn_inner_demon_master'] };
    const lifted = attempt(ready(5, scenario), ({ outcome: { core } }) => core?.uplifted === true);
    expect(lifted.save.life.goldenCore).toBe(nextCoreGrade(coreGradeFor(lifted.outcome.core!.score)).id);
    const robbed = attempt(ready(2, scenario), ({ outcome: { type } }) => type === 'success');
    expect(robbed.outcome.stolen).toBeTruthy();
    expect(activeTalents(robbed.save.life).map(({ name }) => name)).toContain(robbed.outcome.stolen);
    expect(parseSave(JSON.stringify(robbed.save))).toEqual(robbed.save);
  });

  it('無瑕金丹解鎖成就', () => {
    const fine = ready(5, { scenarios: ['scn_inner_demon_master'], settledMonths: 30, artMonths: { [art]: 9999 }, pills: ['goldenPill'], attributes: { insight: 10, mood: 10, luck: 5 } });
    const { save } = attempt(fine, ({ save: { life } }) => life.goldenCore === 'flawless', 'goldenPill');
    expect(run(save, { type: 'retire' }).meta.achievements).toContain('flawlessCore');
  });
});

it('第 14 版進行中的弟子，鎮派功法的年月從入門算起', () => {
  const save = born(1, { ageMonths: 600, sect: { id: 'gengjin', rank: 0, merit: 0, totalMerit: 0, joinedAge: 480, ...freshStanding() }, stage: 4, maxStage: 4, knownArts: [art], loadout: { art, second: null, formation: null, domain: null, skills: [], conditions: {} } });
  const old = JSON.parse(JSON.stringify(save));
  old.version = 14;
  delete old.life.artMonths;
  delete old.life.stolenTalents;
  const loaded = living(parseSave(JSON.stringify(old)));
  expect(loaded.life).toMatchObject({ artMonths: { [art]: 120 }, stolenTalents: [] });
  expect(() => act(loaded, { type: 'sit', months: 1 })).not.toThrow();
});
