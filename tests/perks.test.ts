import { describe, expect, it } from 'vitest';
import { boonFactor, boonSum } from '../src/core/boons';
import { canEnterRealm } from '../src/core/expedition';
import { previewBreakthrough, settlingMonthsLeft } from '../src/core/breakthrough';
import { activeArts, canStudySecond, skillSlots } from '../src/core/arts';
import { simulateBattle } from '../src/core/battle';
import { adventures, arts, balance, byId, legacyPerks, perks, scenarios, sects, skills } from '../src/core/data';
import { act, newSave } from '../src/core/game';
import { combatStats, monthlyGain, requirementOf, rootGrade, sittingGain } from '../src/core/life';
import { masteryLevel } from '../src/core/mastery';
import { effectsAt, isReachable, nextCost, scenarioEffects } from '../src/core/perks';
import { redrawCost } from '../src/core/physique';
import { applyEffects, enrich, priceOf } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { enterSect, expose, whyCannotJoin } from '../src/core/sect';
import { playerFighter } from '../src/core/fighter';
import type { Life, LivingSave, Save } from '../src/core/types';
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
  it('開放的節點都能從起點走到並點滿，尚未開放的不能買也不擋路', () => {
    const save = newSave(1);
    save.meta.points = perks.reduce((sum, perk) => sum + (perk.unavailable ? 0 : perk.costs.reduce((a, b) => a + b, 0)), 0);
    const open = perks.filter((perk) => !perk.unavailable);
    const all = run(save, ...open.flatMap((perk) => perk.costs.map(() => unlock(perk.id))));
    expect(all.meta.points).toBe(0);
    expect(all.meta.upgrades).toEqual(Object.fromEntries(open.map((perk) => [perk.id, perk.maxLevel])));
    save.meta.points = 9999;
    expect(() => act(save, unlock('upg_broad_destiny'))).toThrow('尚未開放');
    expect(isReachable(save.meta, byId(perks, 'upg_unfinished_karma'))).toBe(false);
    save.meta.upgrades = { upg_lasting_blessing: 1 };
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
    expect(new Set(save.life.physiqueDraw!.options).size).toBe(5);
    for (let i = 0; i < 3; i++) {
      expect(redrawCost(save.life)).toBe(0);
      save = living(run(save, { type: 'redrawPhysique' }));
    }
    expect(redrawCost(save.life)).toBe(5);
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
    const at = (stage: number, upgrades: Record<string, number>) => blessed(upgrades, [], { stage, knownArts: [first!, second!], loadout: { art: first!, second: second!, formation: null, skills: [] } }).life;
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

describe('情境', () => {
  it('解鎖後才能開啟，互斥的自動關閉，尚未開放的不能解鎖', () => {
    const save = newSave(1);
    save.meta.points = 100;
    expect(() => act(save, toggle('scn_five_elements'))).toThrow('尚未解鎖');
    expect(() => act(save, { type: 'unlockScenario', id: 'scn_mortal_body' })).toThrow('尚未開放');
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
