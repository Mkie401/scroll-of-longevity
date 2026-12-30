import { describe, expect, it } from 'vitest';
import { boonFactor, boonSum } from '../src/core/boons';
import { canEnterRealm } from '../src/core/expedition';
import { previewBreakthrough, settlingMonthsLeft } from '../src/core/breakthrough';
import { activeArts, canStudySecond, secondFactor, skillSlots } from '../src/core/arts';
import { boostedStats, clashDomains, clashSpirit, simulateBattle, type Fighter } from '../src/core/battle';
import { adventures, arts, balance, byId, legacyPerks, perks, scenarios, sects, skills, type LawId } from '../src/core/data';
import { probe } from '../src/core/divine-sense';
import { openDomains } from '../src/core/domains';
import { act, newSave } from '../src/core/game';
import { combatStats, monthlyGain, requirementOf, rootGrade, sittingGain, stageStats } from '../src/core/life';
import { gainMastery, masteryLevel } from '../src/core/mastery';
import { effectsAt, isReachable, nextCost, scenarioEffects } from '../src/core/perks';
import { redrawCost } from '../src/core/physique';
import { applyEffects, enrich, priceOf } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { enterSect, expose, whyCannotJoin } from '../src/core/sect';
import { playerFighter } from '../src/core/fighter';
import { lootFavor } from '../src/core/haul';
import { enterTower, retreatInTower } from '../src/core/tower';
import { enemyFighter } from '../src/core/travel';
import type { Life, LivingSave, Meta, Save } from '../src/core/types';
import { born, living, run, search } from './helpers';

const unlock = (id: string) => ({ type: 'unlockPerk', id }) as const;
const toggle = (id: string) => ({ type: 'toggleScenario', id }) as const;

/** 已點亮指定節點、開啟指定情境，正在等待投胎的存檔 */
function prepared(seed: number, upgrades: Record<string, number> = {}, active: string[] = []): Save {
  const save = newSave(seed);
  Object.assign(save.meta, { upgrades, scenarios: [...active], scenariosOn: [...active] });
  return save;
}
const reborn = (save: Save): LivingSave => living(run(save, { type: 'reincarnate' }));
const birth = (save: Save): Life => reborn(save).life;
/** 出身普通的一世，直接帶著節點或情境 */
const blessed = (upgrades: Record<string, number>, active: string[] = [], change: Partial<Life> = {}) => born(1, { upgrades, scenarios: active, ...change });

describe('輪迴樹', () => {
  it('開放的節點都能從起點走到並點滿，前置沒點亮就走不到', () => {
    const save = newSave(1);
    save.meta.points = perks.reduce((sum, perk) => sum + (perk.unavailable ? 0 : perk.costs.reduce((a, b) => a + b, 0)), 0);
    // 中後期節點要歷世走到那一步才會顯現
    Object.assign(save.meta, { highestStageReached: 12, tribulationSeen: true, unlockedWildArts: ['galeStep'], unlockedWildSkills: ['skySword'] });
    const open = perks.filter((perk) => !perk.unavailable);
    const all = run(save, ...open.flatMap((perk) => perk.costs.map(() => unlock(perk.id))));
    expect(all.meta.points).toBe(0);
    expect(all.meta.upgrades).toEqual(Object.fromEntries(open.map((perk) => [perk.id, perk.maxLevel])));
    save.meta.upgrades = { upg_lasting_blessing: 1 };
    expect(isReachable(save.meta, byId(perks, 'upg_unfinished_karma'))).toBe(false);
    save.meta.upgrades.upg_broad_destiny = 1;
    expect(isReachable(save.meta, byId(perks, 'upg_unfinished_karma'))).toBe(true);
  });

  it('每個節點與情境的效果都讀得懂，級數與花費對得上', () => {
    for (const perk of perks) {
      expect(perk.costs).toHaveLength(perk.maxLevel);
      for (let level = 1; level <= perk.maxLevel; level++) expect(() => effectsAt(perk, level), perk.name).not.toThrow();
      if (!perk.unavailable) expect(effectsAt(perk, perk.maxLevel).some((effect) => Object.keys(effect).length > 0), perk.name).toBe(true);
    }
    for (const scenario of scenarios) {
      if (!scenario.unavailable) expect(scenarioEffects(scenario).some((effect) => Object.keys(effect).length > 0), scenario.name).toBe(true);
      for (const id of scenario.mutuallyExclusiveWith) expect(byId(scenarios, id).mutuallyExclusiveWith).toContain(scenario.id);
    }
  });

  it('點亮要扣點數，點數不足、前置未點亮或已滿級都拒絕', () => {
    const save = newSave(1);
    expect(() => act(save, unlock('upg_spark_of_spirit'))).toThrow('輪迴點數不足');
    save.meta.points = 100;
    expect(() => act(save, unlock('upg_refine_roots'))).toThrow('須先點亮前一個節點');
    const next = run(save, unlock('upg_spark_of_spirit'), unlock('upg_refine_roots'));
    expect(next.meta.points).toBe(65);
    expect(nextCost(next.meta, byId(perks, 'upg_refine_roots'))).toBe(40);
    const full = run(next, unlock('upg_refine_roots'));
    expect(() => act(full, unlock('upg_refine_roots'))).toThrow('已經滿級');
  });

  it('等級的數值是總值，不會逐級相加', () => {
    const { life } = blessed({ upg_spark_of_spirit: 3, upg_iron_bones: 2, upg_full_pouch: 3 }, [], { roots: ['fire'], originId: 'orphan' });
    const plain = { ...life, upgrades: {} };
    expect(monthlyGain(life) / monthlyGain(plain)).toBeCloseTo(1.3);
    expect(combatStats(life).hp / combatStats(plain).hp).toBeCloseTo(1.16);
    expect(priceOf(life, 100)).toBe(85);
    expect(birth(prepared(3, { upg_full_pouch: 2 })).stones).toBeGreaterThanOrEqual(400);
  });

  it('屬性不超過上限，壽元在投胎與突破時都放大', () => {
    const [plain, strong] = [birth(newSave(3)), birth(prepared(3, { upg_calm_water: 3, upg_longevity: 3 }))];
    expect(strong.attributes.mood).toBe(Math.min(10, plain.attributes.mood + 6));
    expect(strong.lifespanMonths).toBeGreaterThan(plain.lifespanMonths * 1.25);
    const reached = (upgrades: Record<string, number>) => search((seed) => {
      const save = blessed(upgrades, [], { stage: 2, maxStage: 2, roots: ['fire'], originId: 'orphan', lifespanMonths: 9000 });
      const { save: after, outcome } = act({ ...save, rng: seed, life: { ...save.life, cultivation: requirementOf(save.life) } }, { type: 'breakthrough' });
      return outcome?.type === 'success' ? living(after).life.lifespanMonths - 9000 : undefined;
    });
    expect(reached({ upg_longevity: 1 }) / reached({})).toBeCloseTo(1.1);
  });

  it('換骨只加在大境界，沉澱上限提高，失敗的輕、中度後果減少', () => {
    const at = (stage: number, upgrades: Record<string, number>) => blessed(upgrades, [], { stage, roots: ['fire', 'wood', 'metal'], originId: 'orphan', attributes: { insight: 5, mood: 5, luck: 5 } }).life;
    expect(previewBreakthrough(at(2, { upg_change_bones: 2 })).rate - previewBreakthrough(at(2, {})).rate).toBeCloseTo(0.1);
    expect(previewBreakthrough(at(1, { upg_change_bones: 2 })).rate).toBeCloseTo(previewBreakthrough(at(1, {})).rate);
    expect(previewBreakthrough(at(2, { upg_still_well: 2 })).severity.light).toBeCloseTo(previewBreakthrough(at(2, {})).severity.light * 0.7);
    const full = (life: Life) => settlingMonthsLeft({ ...life, cultivation: requirementOf(life) });
    expect(full(at(5, { upg_instant_insight: 2 })) - full(at(5, {}))).toBe(20);
  });

  it('練氣期坐至瓶頸要點滿一點靈明，築基後人人都會', () => {
    expect(() => act(born(1), { type: 'sitUntilFull' })).toThrow('一點靈明');
    expect(() => act(blessed({ upg_spark_of_spirit: 3 }), { type: 'sitUntilFull' })).not.toThrow();
    expect(() => act(born(1, { stage: 3 }), { type: 'sitUntilFull' })).not.toThrow();
  });

  it('體質預設三選一，重塑仙軀多兩次免費重抽、滿級五選一', () => {
    const first = reborn(prepared(5)).life;
    expect(first.physiqueDraw!.options).toHaveLength(3);
    let save = reborn(prepared(5, { upg_reshape_body: 2 }));
    // 仙體另外擲骰，不佔這五個位子
    expect(new Set(save.life.physiqueDraw!.options.filter((id) => id !== 'immortalBody')).size).toBe(5);
    for (let i = 0; i < 3; i++) {
      expect(redrawCost(save.life, save.meta)).toBe(0);
      save = living(run(save, { type: 'redrawPhysique' }));
    }
    expect(redrawCost(save.life, save.meta)).toBe(5);
  });

  it('洗練根骨與脫胎改變抽到的機率', () => {
    const grades = (upgrades: Record<string, number>) => Array.from({ length: 1500 }, (_, seed) => rootGrade(birth(prepared(seed, upgrades)).roots).id);
    const share = (ids: string[], wanted: string[]) => ids.filter((id) => wanted.includes(id)).length / ids.length;
    const [plain, refined] = [grades({}), grades({ upg_refine_roots: 2 })];
    expect(share(refined, ['single', 'double'])).toBeGreaterThan(share(plain, ['single', 'double']) + 0.03);
    expect(share(refined, ['quad', 'penta'])).toBeLessThan(share(plain, ['quad', 'penta']) - 0.03);
  }, 20_000);

  it('道心不移：金丹起輔修五折，元嬰八折', () => {
    const [first, second] = arts.filter((art) => !art.sect && !art.secret && !art.basic && art.passive?.stats).map(({ id }) => id);
    const at = (stage: number, upgrades: Record<string, number>) => blessed(upgrades, [], { stage, knownArts: [first!, second!], loadout: { art: first!, second: second!, formation: null, domain: null, skills: [], conditions: {} } }).life;
    expect(canStudySecond(at(6, {}))).toBe(false);
    expect(canStudySecond(at(5, { upg_unwavering_dao: 1 }))).toBe(false);
    const [[id, whole]] = Object.entries(byId(arts, second!).passive!.stats!) as [[keyof ReturnType<typeof combatStats>, number]];
    const strength = (life: Life) => activeArts(life).find((art) => art.second)!.passive.stats![id]! / whole;
    expect(strength(at(6, { upg_unwavering_dao: 2 }))).toBeCloseTo(0.5);
    expect(strength(at(9, { upg_unwavering_dao: 1 }))).toBeCloseTo(0.5);
    expect(strength(at(9, { upg_unwavering_dao: 2 }))).toBeCloseTo(0.8);
  });

  it('宿世武學：上一世最熟練的技法從二重開始', () => {
    const end = run(born(1, { mastery: { fireball: 90 } as Record<string, number>, knownSkills: skills.slice(0, 3).map(({ id }) => id) }), { type: 'retire' });
    expect(end.meta.lastSkill).toBe('fireball');
    const wander = skills.find(({ rank, element }) => rank === 'wander' && element === 'none')!;
    const save = prepared(2, { upg_past_life_martial: 1 });
    save.meta.lastSkill = wander.id;
    const life = birth(save);
    expect(life.knownSkills).toContain(wander.id);
    expect(masteryLevel(life, wander.id)).toBe(2);
    save.meta.upgrades = {};
    expect(birth(save).knownSkills).not.toContain(wander.id);
  });

  it('前塵遺物：結算時刻印，下一世築基後遊歷取回一次', () => {
    const save = blessed({ upg_past_life_relic: 1 }, [], { gear: { owned: ['greenSteel'], worn: { sword: 'greenSteel', robe: null, treasure: null } } });
    const end = run(save, { type: 'retire' });
    if (end.phase !== 'settlement') throw new Error('沒有結算');
    expect(end.settlement.keepsakes).toContainEqual({ kind: 'gear', id: 'greenSteel' });
    expect(end.settlement.keepsakes.some(({ kind, id }) => kind === 'skill' && !['outer', 'wander'].includes(byId(skills, id).rank))).toBe(false);
    expect(() => act(end, { type: 'mark', keepsake: { kind: 'gear', id: 'nothing' } })).toThrow();
    const next = reborn(run(end, { type: 'mark', keepsake: { kind: 'gear', id: 'greenSteel' } }, { type: 'nextLife' }));
    expect(living(run(next, { type: 'travel' })).meta.marked).not.toBeNull();
    Object.assign(next.life, { stage: 3, maxStage: 3, location: 'village', gear: { owned: [], worn: { sword: null, robe: null, treasure: null } } });
    const { save: after, story } = act(next, { type: 'travel' });
    expect(story?.name).toBe('前塵遺物');
    expect(living(after).life.gear.owned).toEqual(['greenSteel']);
    expect(after.meta.marked).toBeNull();
    expect(run(born(1), { type: 'retire' })).toMatchObject({ settlement: { keepsakes: [] } });
  });

  it('塵緣未盡：滿級時每世可以再進一座去過的秘境', () => {
    const visited = (upgrades: Record<string, number>, realmsVisited: string[]) => blessed(upgrades, [], { realmsVisited }).life;
    expect(canEnterRealm(visited({ upg_unfinished_karma: 1 }, ['a', 'b']), 'a')).toBe(false);
    const karma = { upg_unfinished_karma: 2 };
    expect(canEnterRealm(visited(karma, ['a', 'b']), 'a')).toBe(true);
    expect(canEnterRealm(visited(karma, ['a', 'b', 'a']), 'b')).toBe(false);
    expect(canEnterRealm(visited(karma, ['a', 'b', 'a']), 'c')).toBe(true);
  });
});

describe('輪迴樹的中後期節點', () => {
  const rich = (change: Partial<Meta> = {}) => {
    const save = newSave(1);
    Object.assign(save.meta, { points: 999, upgrades: { upg_spark_of_spirit: 1 }, ...change });
    return save;
  };
  const arted = (art: string, second: string | null, change: Partial<Life> = {}) =>
    ({ knownArts: [art, ...(second ? [second] : [])], loadout: { art, second, formation: null, domain: null, skills: [], conditions: {} }, ...change });

  it('歷世沒到化神、沒引動過天劫，節點只有剪影，不能點亮', () => {
    expect(() => act(rich({ highestStageReached: 11 }), unlock('piercingSense'))).toThrow('待更高境界印證');
    expect(run(rich({ highestStageReached: 12 }), unlock('piercingSense')).meta.upgrades.piercingSense).toBe(1);
    const late = rich({ highestStageReached: 23, upgrades: { upg_spark_of_spirit: 1, daoEchoKeep: 1 } });
    expect(() => act(late, unlock('tribulationBuffer'))).toThrow('待更高境界印證');
    late.meta.tribulationSeen = true;
    expect(run(late, unlock('tribulationBuffer')).meta.upgrades.tribulationBuffer).toBe(1);
  });

  it('偏門的節點要先在某一世得過野外功法與技法', () => {
    const save = rich({ upgrades: { upg_spark_of_spirit: 1, relicEye: 1 } });
    expect(() => act(save, unlock('wildArtHeir'))).toThrow('野外功法');
    expect(() => act(save, unlock('wildSkillCache'))).toThrow('野外技法');
    Object.assign(save.meta, { unlockedWildArts: ['galeStep'], unlockedWildSkills: ['skySword'] });
    expect(run(save, unlock('wildArtHeir'), unlock('wildSkillCache')).meta.upgrades).toMatchObject({ wildArtHeir: 1, wildSkillCache: 1 });
  });

  it('結算時記下最高階段與野外所得，宗門與秘傳的不算', () => {
    const save = born(1, { stage: 7, maxStage: 8, knownArts: ['galeStep', 'taibaiArt', 'witherBloom', 'piledriving'], knownSkills: ['fireball', 'skySword'] });
    Object.assign(save.meta, { highestStageReached: 5, unlockedWildArts: ['borrowLight', 'galeStep'] });
    expect(run(save, { type: 'retire' }).meta).toMatchObject({ highestStageReached: 8, unlockedWildArts: ['borrowLight', 'galeStep'], unlockedWildSkills: ['skySword'] });
    save.meta.highestStageReached = 14;
    expect(run(save, { type: 'retire' }).meta.highestStageReached).toBe(14);
  });

  it('偏門承緒帶上選定的功法，沒選就不帶；奇招備匣隨機帶一門技法', () => {
    const save = prepared(3, { wildArtHeir: 1, wildSkillCache: 1 });
    Object.assign(save.meta, { unlockedWildArts: ['borrowLight'], unlockedWildSkills: ['skySword', 'diceSword'] });
    expect(() => act(save, { type: 'chooseHeirArt', id: 'galeStep' })).toThrow('不能帶上');
    expect(birth(save).knownArts).not.toContain('borrowLight');
    const chosen = run(save, { type: 'chooseHeirArt', id: 'borrowLight' });
    expect(parseSave(JSON.stringify(chosen))).toEqual(chosen);
    const life = birth(chosen);
    expect(life.knownArts).toContain('borrowLight');
    expect(life.knownSkills.filter((id) => ['skySword', 'diceSword'].includes(id))).toHaveLength(1);
    expect(run(chosen, { type: 'chooseHeirArt', id: '' }).meta.heirArt).toBeNull();
    chosen.meta.upgrades = {};
    expect(birth(chosen).knownArts).not.toContain('borrowLight');
  });

  it('早悟雙修：金丹起就能輔修，與道心不移同時點亮也一樣', () => {
    const at = (stage: number, upgrades: Record<string, number>) => blessed(upgrades, [], { stage, ...arted('galeStep', 'breathFragment') }).life;
    expect(canStudySecond(at(5, { earlyDualArt: 1 }))).toBe(false);
    expect(canStudySecond(at(6, { earlyDualArt: 1 }))).toBe(true);
    expect(canStudySecond(at(6, { earlyDualArt: 1, upg_unwavering_dao: 2 }))).toBe(true);
    expect(secondFactor(at(6, { earlyDualArt: 1 }))).toBe(0.5);
    expect(() => act(blessed({ earlyDualArt: 1 }, [], { stage: 6, ...arted('galeStep', null, { knownArts: ['galeStep', 'breathFragment'] }) }), { type: 'equip', loadout: at(6, {}).loadout })).not.toThrow();
  });

  it('共鳴相生：元嬰起、有共鳴才提高，與其他折數取最高而不疊加', () => {
    const factor = (upgrades: Record<string, number>, art = 'taibaiArt', second = 'lieyangArt', stage = 9) => secondFactor(blessed(upgrades, [], { stage, ...arted(art, second) }).life);
    expect(factor({})).toBe(0.5);
    expect([1, 2].map((level) => factor({ resonanceBoost: level }))).toEqual([0.6, 0.7]);
    expect(factor({ resonanceBoost: 2 }, 'galeStep', 'breathFragment')).toBe(0.5);
    expect(factor({ resonanceBoost: 2, earlyDualArt: 1 }, 'taibaiArt', 'lieyangArt', 6)).toBe(0.5);
    // 散道歸元本來就有六成五
    expect([0, 1, 2].map((level) => factor(level ? { resonanceBoost: level } : {}, 'galeStep', 'taibaiArt'))).toEqual([0.65, 0.65, 0.7]);
    expect(factor({ resonanceBoost: 2, upg_unwavering_dao: 2 })).toBe(0.8);
  });

  it('宿世手感：熟練度每級多得 25%', () => {
    const gained = (upgrades: Record<string, number>) => {
      const { life } = blessed(upgrades);
      gainMastery(life, 'fireball', 20);
      return life.mastery.fireball;
    };
    expect([0, 1, 2, 3].map((level) => gained(level ? { pastMastery: level } : {}))).toEqual([20, 25, 30, 35]);
  });

  it('化境重參：化境與道統合計每世一次', () => {
    const save = blessed({ recastMastery: 1 }, [], { stage: 9, knownSkills: ['fireball'], mastery: { fireball: 1000 }, ...arted('taibaiArt', null) });
    const [first, second] = byId(skills, 'fireball').branches!;
    const ways = byId(arts, 'taibaiArt').layers![2]!.branches!;
    const settled = living(run(save, { type: 'chooseMasteryBranch', skillId: 'fireball', branchId: first!.id }, { type: 'chooseArtBranch', artId: 'taibaiArt', branchId: ways[0]!.id }));
    expect(() => act(save, { type: 'recast', target: 'skill', id: 'fireball' })).toThrow('還沒有選定');
    const recast = living(run(settled, { type: 'recast', target: 'skill', id: 'fireball' }, { type: 'chooseMasteryBranch', skillId: 'fireball', branchId: second!.id }));
    expect(recast.life.masteryBranches.fireball).toBe(second!.id);
    expect(recast.life.flags).toContain('recastUsed');
    expect(() => act(recast, { type: 'recast', target: 'art', id: 'taibaiArt' })).toThrow('已經重參過');
    expect(living(run(settled, { type: 'recast', target: 'art', id: 'taibaiArt' }, { type: 'chooseArtBranch', artId: 'taibaiArt', branchId: ways[1]!.id })).life.artBranches.taibaiArt).toBe(ways[1]!.id);
    settled.life.upgrades = {};
    expect(() => act(settled, { type: 'recast', target: 'skill', id: 'fireball' })).toThrow('化境重參');
  });

  it('殘卷眼力：藏著失傳之物的更容易遇上', () => {
    const { life } = blessed({ relicEye: 2 });
    expect([['slip'], ['fragment'], ['windScore', 'stones'], ['stones'], []].map((loot) => lootFavor(life, loot))).toEqual([1.7, 1.7, 1.7, 1, 1]);
    const seen = (upgrades: Record<string, number>) => {
      const hero = blessed(upgrades, [], { stage: 6 }).life;
      return Array.from({ length: 1500 }, (_, seed) => {
        const delve = { ...enterTower(hero, new Rng(seed)), floor: 3 };
        retreatInTower({ ...born(1), life: { ...hero, delve } }, new Rng(seed), delve, true);
        return delve.options.filter((id) => ['blankWall', 'gambler', 'mimicMirror', 'windBell'].includes(id)).length;
      }).reduce((a, b) => a + b, 0);
    };
    expect(seen({ relicEye: 2 })).toBeGreaterThan(seen({}) * 1.2);
  });

  it('洞微神識：神識不及對方也能看穿，領域對撞時多算神識', () => {
    const base = blessed({}, [], { stage: 12, maxStage: 12 }).life;
    const spirit = boostedStats(playerFighter(base)).spirit;
    const facing = (ratio: number) => {
      const encounter = { enemyId: 'hollowSage', stage: 12, strength: 1, deadly: false };
      encounter.strength = spirit / boostedStats(enemyFighter(encounter)).spirit / ratio;
      return [0, 1, 2].map((level) => probe({ ...base, upgrades: level ? { piercingSense: level } : {} }, encounter).clear);
    };
    expect(facing(1.02)).toEqual([true, true, true]);
    expect(facing(0.9)).toEqual([false, true, true]);
    expect(facing(0.75)).toEqual([false, false, true]);
    expect(facing(0.65)).toEqual([false, false, false]);
    const { passives } = playerFighter({ ...base, upgrades: { piercingSense: 2 } });
    expect(clashSpirit(100, passives)).toBeCloseTo(120);
    const clash = (own: number) => clashDomains({ domain: 'swordDomain', spirit: own }, { domain: 'soulDomain', spirit: 100 }).crushedBy;
    expect([clash(100), clash(clashSpirit(100, passives))]).toEqual([null, 'player']);
  });

  it('萬法隨心：煉虛後五種領域都能選', () => {
    const sword = blessed({}, [], { stage: 15, ...arted('taibaiArt', null) }).life;
    expect(openDomains(sword).map(({ id }) => id)).toEqual(['swordDomain']);
    expect(openDomains({ ...sword, upgrades: { freeDomain: 1 } })).toHaveLength(5);
  });

  it('抗律道心：扣血、反震與劫雷都減輕，衰朽界域不變', () => {
    const stats = { ...stageStats(12), attack: 1 };
    const hero = (level: number): Fighter => ({ name: '甲', stats, elements: [], skills: [], realm: 4, luck: 5, attackName: '拳掌', passives: level ? [{ lawWard: level * 0.15 }] : [] });
    const foe = (laws: LawId[]): Fighter => ({ ...hero(0), name: '乙', realm: 3, laws });
    const suffered = (law: LawId, type: 'thunder' | 'ailment') => [0, 1, 2].map((level) =>
      simulateBattle(hero(level), foe([law]), new Rng(1)).rounds.flatMap(({ lines }) => lines).find(({ action, hit }) => action.type === type && hit?.target === 'player')!.hit!.amount);
    for (const amounts of [suffered('thunderCountdown', 'thunder'), suffered('qiDrought', 'ailment')]) {
      expect(amounts[1]! / amounts[0]!).toBeCloseTo(0.85, 1);
      expect(amounts[2]! / amounts[0]!).toBeCloseTo(0.7, 1);
    }
    const mirrored = [0, 2].map((level) => {
      const giant = { ...hero(level), stats: { ...stats, attack: 1e5, speed: 1e4 } };
      const { text } = simulateBattle(giant, { ...foe(['karmaMirror']), stats: { ...stats, hp: 1000 } }, new Rng(1)).rounds[0]!.lines.find(({ text: line }) => line.includes('因果如鏡'))!;
      return Number(text.match(/承回(\d+)點/)![1]);
    });
    expect(mirrored[1]).toBeLessThanOrEqual(mirrored[0]!);
  });

  it('燃壽無悔：古宮每層只燃八年', () => {
    const climb = (upgrades: Record<string, number>) => {
      const save = blessed(upgrades, [], { location: 'invertedPalace', stage: 15, maxStage: 15, lifespanMonths: 20000 });
      const inside = living(run(save, { type: 'delve' }));
      return inside.life.lifespanMonths - living(run(inside, { type: 'explore', index: 0 })).life.lifespanMonths;
    };
    expect([climb({}), climb({ burnLifespanGrace: 1 })]).toEqual([180, 96]);
  });

  it('道韻長存：加成更厚，大境界失敗時留得住，成功後照樣用掉', () => {
    const bearer = (level: number) => {
      const save = blessed(level ? { daoEchoKeep: level } : {}, [], { stage: 14, maxStage: 14, lifespanMonths: 30000, defeatedBosses: ['qiEater', 'wingedRemains'], rhymes: ['qiEater', 'wingedRemains'] });
      save.life.cultivation = requirementOf(save.life);
      return save;
    };
    const bonus = (level: number) => previewBreakthrough(bearer(level).life).factors.find(({ label }) => label === '道韻')!.value;
    expect([bonus(0), bonus(1), bonus(2)]).toEqual([expect.closeTo(0.11), expect.closeTo(0.15), expect.closeTo(0.19)]);
    const after = (level: number, wanted: string) => search((seed) => {
      const { save, outcome } = act({ ...bearer(level), rng: seed }, { type: 'breakthrough' });
      return outcome?.type === wanted && save.phase === 'life' ? save.life.rhymes : undefined;
    });
    expect(after(0, 'failure')).toEqual([]);
    expect(after(1, 'failure')).toEqual(['qiEater', 'wingedRemains']);
    expect(after(1, 'success')).toEqual([]);
  });
});

describe('情境', () => {
  it('解鎖後才能開啟，互斥的自動關閉，尚未開放的不能解鎖', () => {
    const save = newSave(1);
    save.meta.points = 100;
    expect(() => act(save, toggle('scn_five_elements'))).toThrow('尚未解鎖');
    expect(() => act(save, { type: 'unlockScenario', id: 'scn_old_acquaintance' })).toThrow('尚未開放');
    const both = run(save, { type: 'unlockScenario', id: 'scn_five_elements' }, { type: 'unlockScenario', id: 'scn_heavenly_talent' });
    expect(both.meta).toMatchObject({ points: 55, scenariosOn: [] });
    expect(run(both, toggle('scn_five_elements'), toggle('scn_heavenly_talent')).meta.scenariosOn).toEqual(['scn_heavenly_talent']);
  });

  it('投胎時鎖定，途中調整只影響下一世', () => {
    const alive = run(prepared(3, { upg_spark_of_spirit: 1 }, ['scn_five_elements']), { type: 'reincarnate' }, toggle('scn_five_elements'));
    alive.meta.points = 99;
    const later = run(alive, unlock('upg_spark_of_spirit'));
    expect(living(later).life).toMatchObject({ upgrades: { upg_spark_of_spirit: 1 }, scenarios: ['scn_five_elements'] });
    expect(birth(run(later, { type: 'retire' }, { type: 'nextLife' }))).toMatchObject({ upgrades: { upg_spark_of_spirit: 2 }, scenarios: [] });
  });

  it('鎖定靈根，天眷異稟的大境界需求提高一成', () => {
    for (let seed = 0; seed < 40; seed++) {
      expect(rootGrade(birth(prepared(seed, {}, ['scn_heavenly_talent'])).roots).id).toBe('special');
      expect(birth(prepared(seed, {}, ['scn_five_elements'])).roots).toHaveLength(5);
    }
    const { life } = blessed({}, ['scn_heavenly_talent'], { stage: 2 });
    expect(requirementOf(life) / requirementOf({ ...life, scenarios: [] })).toBeCloseTo(1.1, 1);
  });

  it('殘軀問道：帶著殘軀與基礎功法出生，馬上能打', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 60; seed++) {
      const life = birth(prepared(seed, {}, ['scn_broken_vessel']));
      seen.add(life.afflictions[0]!.id);
      expect(byId(arts, life.loadout.art!).basic).toBe(true);
      expect(life.adventure).toBeNull();
      expect(playerFighter(life).skills.length).toBeGreaterThan(0);
    }
    expect(seen).toEqual(new Set(['paralysis', 'severed']));
  });

  it('以戰養道只減打坐，戰勝所得加倍', () => {
    const { life } = blessed({}, ['scn_battle_cultivation']);
    expect(sittingGain(life)).toBeCloseTo(monthlyGain(life) * 0.4);
    expect(boonFactor(life, 'winGainFactor')).toBe(2);
  });

  it('破釜沉舟：失敗必有重度後果，大境界成功率提高', () => {
    const { life } = blessed({}, ['scn_burn_the_boats'], { stage: 2, roots: ['fire', 'wood', 'metal'], originId: 'orphan', attributes: { insight: 5, mood: 5, luck: 5 } });
    const plain = previewBreakthrough({ ...life, scenarios: [] });
    expect(previewBreakthrough(life).rate - plain.rate).toBeCloseTo(0.15);
    for (const stage of [1, 2]) expect(previewBreakthrough({ ...life, stage }).severity).toEqual({ light: 0, medium: 0, severe: 1 });
  });

  it('孤注一擲：技法兩格，技法傷害提高、普通攻擊不變', () => {
    const { life } = blessed({}, ['scn_all_in_two_slots'], { stage: 9 });
    expect(skillSlots(life)).toBe(2);
    expect(playerFighter(life).passives).toContainEqual({ skillDamage: 0.4 });
    expect(playerFighter(life).passives).toContainEqual({ haste: 1 });
    const mean = (passives: object[], bare: boolean) => {
      const hero = { ...playerFighter({ ...life, scenarios: [] }), elements: [], skills: bare ? [] : [{ ...byId(skills, 'fireball'), cooldown: 0, qiCost: 0, element: 'none' }], passives };
      let sum = 0;
      for (let seed = 0; seed < 300; seed++) {
        const { rounds } = simulateBattle(hero, { ...hero, skills: [], stats: { ...hero.stats, speed: 1, hp: 1e7 } }, new Rng(seed));
        sum += rounds[0]!.lines.find(({ side }) => side === 'player')!.hit!.amount;
      }
      return sum / 300;
    };
    expect(mean([{ skillDamage: 0.4 }], false) / mean([], false)).toBeCloseTo(1.4, 1);
    expect(mean([{ skillDamage: 0.4 }], true) / mean([], true)).toBeCloseTo(1, 1);
  });

  it('五行逆轉：受制不減傷，被剋制的技法打中時反彈並回復靈力', () => {
    const base = playerFighter(blessed({}, [], { stage: 6, roots: ['metal'] }).life);
    const blaze = { ...byId(skills, 'fireball'), element: 'fire', cooldown: 0, qiCost: 0 };
    const hero = { ...base, passives: [{ reversed: { reflect: 0.3, qi: 0.1 } }], skills: [] };
    const report = simulateBattle(hero, { ...base, elements: ['fire'], passives: [], skills: [blaze] }, new Rng(4));
    const line = report.rounds.flatMap(({ lines }) => lines).find(({ text }) => text.includes('五行逆轉'))!;
    expect(line.hit!.target).toBe('player');
    expect(line.text).toMatch(/反受\d+點傷害/);
  });

  it('燃壽搏命：突破與死鬥都能燃去兩成餘壽', () => {
    const save = blessed({}, ['scn_burn_lifespan'], { stage: 2, ageMonths: 200, lifespanMonths: 5200, roots: ['fire', 'wood', 'metal', 'water'], attributes: { insight: 5, mood: 5, luck: 5 } });
    expect(previewBreakthrough(save.life, undefined, true).rate - previewBreakthrough(save.life).rate).toBeCloseTo(0.3);
    save.life.cultivation = requirementOf(save.life);
    expect(living(act({ ...save, rng: 8 }, { type: 'breakthrough', burn: true }).save).life.lifespanMonths % 1000).not.toBeNaN();
    const foe = { enemyId: 'fox', stage: 0, strength: 0.1, deadly: true };
    const fought = living(act({ ...save, life: { ...save.life, encounter: foe } }, { type: 'fight', burn: true }).save);
    expect(fought.life.lifespanMonths).toBe(4200);
    expect(() => act({ ...save, life: { ...save.life, encounter: { ...foe, deadly: false } } }, { type: 'fight', burn: true })).toThrow('死鬥');
    expect(() => act({ ...save, life: { ...save.life, scenarios: [], encounter: foe } }, { type: 'fight', burn: true })).toThrow('燃壽');
  });

  it('正魔雙修：入門時偷學一門敵對技法，裝著它可能被識破', () => {
    const save = blessed({}, ['scn_dual_alignment'], { stage: 4, roots: ['sword'] });
    const { life } = save;
    enterSect(life, save.meta, byId(sects, 'taibai'), new Rng(3));
    const source = sects.find((sect) => sect.skills.includes(life.crossSkill!))!;
    expect(source.faction).toBe('demonic');
    const exposed = (equipped: string[]) => Array.from({ length: 1000 }, (_, seed) => expose({ ...structuredClone(life), loadout: { ...life.loadout, skills: equipped } }, new Rng(seed))).filter(({ length }) => length).length;
    expect(exposed([])).toBe(0);
    expect(Math.abs(exposed([life.crossSkill!]) - 150)).toBeLessThan(45);
  });

  it('避世清修：不入宗門，也不會生在宗門裡', () => {
    for (let seed = 0; seed < 60; seed++) expect(birth(prepared(seed, {}, ['scn_hermit_cultivator'])).sect).toBeNull();
    const { life } = blessed({}, ['scn_hermit_cultivator'], { stage: 6 });
    for (const sect of sects) expect(whyCannotJoin(life, sect)).toContain('避世');
  });

  it('險中求道：奇遇所得加倍，死鬥更多', () => {
    const save = blessed({}, ['scn_seek_dao_in_peril']);
    expect(boonFactor(save.life, 'deadlyFactor')).toBe(1.6);
    expect(enrich(save.life, [{ type: 'stones', value: 10 }, { type: 'stones', value: -10 }, { type: 'gear' }])).toEqual([{ type: 'stones', value: 20 }, { type: 'stones', value: -10 }, { type: 'gear', better: true }]);
  });

  it('結算點數依開啟的情境加成', () => {
    const end = (active: string[]) => run(blessed({}, active, { stage: 6, maxStage: 6 }), { type: 'retire' });
    const [plain, bold] = [end([]), end(['scn_broken_vessel', 'scn_five_elements'])];
    if (plain.phase !== 'settlement' || bold.phase !== 'settlement') throw new Error('沒有結算');
    expect(bold.settlement.total).toBe(plain.settlement.total + Math.round(plain.settlement.total * 0.35));
  });
});

describe('舊輪迴樹轉換', () => {
  const old = (save: Save, owned: string[], lifePerks: string[] = []) => {
    const raw = JSON.parse(JSON.stringify(save));
    raw.version = 13;
    for (const key of ['upgrades', 'scenarios', 'scenariosOn', 'equipped', 'marked', 'lastSkill']) delete raw.meta[key];
    Object.assign(raw.meta, { perks: owned, perksOff: [], points: 7 });
    if (raw.life) {
      for (const key of ['upgrades', 'scenarios', 'remembered', 'crossSkill', 'artMonths', 'stolenTalents']) delete raw.life[key];
      raw.life.perks = lifePerks;
    }
    return JSON.stringify(raw);
  };

  it('花掉的點數全額退還，升過的每一級都算', () => {
    const everything = legacyPerks.flatMap(({ id, costs }) => costs.map(() => id));
    const spent = legacyPerks.reduce((sum, { costs }) => sum + costs.reduce((a, b) => a + b, 0), 0);
    expect(parseSave(old(newSave(1), everything)).meta).toMatchObject({ points: 7 + spent, upgrades: {}, scenarios: [] });
    expect(parseSave(old(newSave(1), ['spark', 'body1', 'body1'])).meta.points).toBe(7 + 5 + 12 + 20);
  });

  it('進行中的一世保有原本的加成與飾品，下一世才換新樹', () => {
    const save = born(1, { stage: 2, relics: ['auraRing', 'rivulet', 'starSand'] });
    save.meta.relics = ['auraRing', 'rivulet', 'starSand'];
    const loaded = living(parseSave(old(save, ['spark', 'body1', 'body1', 'allIn'], ['spark', 'body1', 'body1', 'allIn'])));
    expect(combatStats(loaded.life).hp / combatStats(save.life).hp).toBeCloseTo(1.1 * 1.03, 1);
    expect(boonSum(loaded.life, 'mediumSeverity')).toBeCloseTo(0.1);
    expect(loaded.life.relics).toHaveLength(3);
    expect(loaded.meta.equipped).toEqual(['auraRing', 'rivulet']);
    expect(() => act(loaded, { type: 'sitUntilFull' })).not.toThrow();
    expect(parseSave(JSON.stringify(loaded))).toEqual(loaded);
    expect(birth(run(loaded, { type: 'retire' }, { type: 'nextLife' })).carried).toBeUndefined();
  });

  it('超過上限的等級與不存在的情境會被拒絕', () => {
    expect(() => parseSave(JSON.stringify(prepared(1, { upg_change_bones: 3 })))).toThrow('upgrades');
    expect(() => parseSave(JSON.stringify(prepared(1, {}, ['nothing'])))).toThrow();
  });
});

it('奇遇取回的東西已經有了，就化為修為', () => {
  const save = born(1, { gear: { owned: ['greenSteel'], worn: { sword: null, robe: null, treasure: null } } });
  save.meta.marked = { kind: 'gear', id: 'greenSteel' };
  expect(applyEffects(save, new Rng(1), byId(adventures, 'keepsake').outcomes![0]!.effects).notes[0]).toContain('修為');
  expect(balance.adventure.fallbackMonths).toBeGreaterThan(0);
});
