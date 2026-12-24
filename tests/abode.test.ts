import { describe, expect, it } from 'vitest';
import { improveCost, inAbode } from '../src/core/abode';
import { isEligible } from '../src/core/adventure';
import { brewCost, brewRate, furnaceLevel, productOf, whyCannotBrew } from '../src/core/alchemy';
import { simulateBattle } from '../src/core/battle';
import { pillBonus, previewBreakthrough } from '../src/core/breakthrough';
import { abodeRules, adventures, byId, elixirs, goods, pills } from '../src/core/data';
import { playerFighter } from '../src/core/fighter';
import { act, type Action } from '../src/core/game';
import { coreParts } from '../src/core/golden-core';
import { auraOf, requirementOf } from '../src/core/life';
import { swallow, takeOut } from '../src/core/pills';
import { applyEffects, priceOf } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { freshStanding } from '../src/core/sect';
import { offersFor } from '../src/core/sect-hall';
import { efficacyOf, toxicDeviation } from '../src/core/toxicity';
import { whyCannotBuy } from '../src/core/travel';
import type { Abode, Life, LivingSave } from '../src/core/types';
import { hasStatusIcon } from '../src/ui/status-icon';
import { born, living, outdated, run, search } from './helpers';

const { site, openCost, recipes, facilities } = abodeRules;
const full: Abode = { array: 5, furnace: 5, chamber: 5 };
const at = (location: string, change: Partial<Life> = {}, seed = 1): LivingSave =>
  born(seed, { attributes: { insight: 5, mood: 5, luck: 5 }, birthMood: 5, lifespanMonths: 12000, roots: ['fire'], stage: 6, stones: 100000, location, ...change });
const home = (change: Partial<Life> = {}, abode: Abode = full, seed = 1): LivingSave => {
  const save = at(site, { abode: { ...abode }, ...change }, seed);
  save.meta.abode = { ...abode };
  return save;
};
const recipe = (id: string) => byId(recipes, id);

describe('洞府', () => {
  it('結丹後在棲霞山才能開闢，花費固定', () => {
    expect(() => act(at('city'), { type: 'openAbode' })).toThrow('須前往');
    expect(() => act(at(site, { stage: 5 }), { type: 'openAbode' })).toThrow('金丹');
    expect(() => act(at(site, { stones: openCost - 1 }), { type: 'openAbode' })).toThrow('靈石不足');
    const save = living(run(at(site), { type: 'openAbode' }));
    expect(save.life.stones).toBe(100000 - openCost);
    expect(save.meta.abode).toEqual({ array: 0, furnace: 0, chamber: 0 });
    expect(() => act(save, { type: 'openAbode' })).toThrow('已有洞府');
  });

  it('逐級升到頂，跨世保留，下一世築基就能用', () => {
    let save = home({}, { array: 4, furnace: 0, chamber: 0 });
    const cost = improveCost(save.meta.abode!, 'array')!;
    save = living(run(save, { type: 'improveAbode', facility: 'array' }));
    expect(save.life.stones).toBe(100000 - cost);
    expect(() => act(save, { type: 'improveAbode', facility: 'array' })).toThrow('極致');
    expect(() => act(at('city', { abode: { ...full } }), { type: 'improveAbode', facility: 'array' })).toThrow('洞府');
    const next = living(run(save, { type: 'retire' }, { type: 'nextLife' }, { type: 'reincarnate' }));
    expect(next.life.abode).toEqual({ array: 5, furnace: 0, chamber: 0 });
    expect(inAbode({ ...next.life, stage: 3, location: site })).toBe(true);
    expect(parseSave(JSON.stringify(next))).toEqual(next);
  });

  it('設施只有人在洞府時才有作用', () => {
    const [inside, outside] = [home({ stage: 5 }).life, at('city', { stage: 5, abode: { ...full } }).life];
    expect(auraOf(inside)).toBeCloseTo(auraOf({ ...inside, abode: null }) + 0.35);
    expect(auraOf(outside)).toBe(auraOf({ ...outside, abode: null }));
    const chamber = (life: Life) => previewBreakthrough(life).factors.find(({ label }) => label === '靜室')?.value;
    expect([chamber(inside), chamber(outside)]).toEqual([0.1, undefined]);
    const array = (life: Life) => coreParts(life).find(({ label }) => label === '聚靈陣')!;
    expect([array(inside).value, array(outside).value, array(inside).max]).toEqual([10, 0, 10]);
  });

  it('在洞府打坐只會遇到洞府的事，遊歷照常', () => {
    const can = (save: LivingSave, id: string, during: 'sit' | 'settle' = 'sit') => isEligible(save, byId(adventures, id), { during, satMonths: 1 });
    expect([can(home(), 'abodeVein'), can(home(), 'sitRobber'), can(home(), 'sitInsight')]).toEqual([true, false, true]);
    expect([can(at(site), 'abodeVein'), can(at(site), 'sitRobber')]).toEqual([false, true]);
    expect(can(home(), 'abodeSilence', 'settle')).toBe(true);
  });

  it('等級與存檔不符會被擋下，第 16 版從沒有洞府開始', () => {
    const save = home();
    save.meta.abode!.array = 6;
    expect(() => parseSave(JSON.stringify(save))).toThrow('abode');
    const old = JSON.parse(JSON.stringify(at('city')));
    old.version = 16;
    delete old.meta.abode;
    for (const key of ['abode', 'medicines', 'toxicity', 'antidoteAge', 'superb', 'recipes', 'ingredients']) delete old.life[key];
    expect(parseSave(JSON.stringify(old))).toEqual(at('city'));
    expect(outdated(save, 13).life.toxicity).toBeUndefined();
  });

  it('每級的花費與效果都有寫，丹方對應存在的丹藥與等級', () => {
    for (const { costs, values } of facilities) expect(costs.length).toBe(values.length);
    for (const { id, kind, level } of recipes) {
      byId<{ id: string }>(kind === 'pill' ? pills : elixirs, id);
      expect(level).toBeLessThanOrEqual(byId(facilities, 'furnace').costs.length);
    }
  });
});

const sect = { id: 'lieyang', rank: 0, merit: 500, totalMerit: 500, joinedAge: 200, ...freshStanding() };

describe('煉丹', () => {
  it('丹房等級或丹方決定能煉什麼，宗門丹房依階級開放', () => {
    expect(whyCannotBrew(home({}, { ...full, furnace: 0 }).life, recipe('gather'))).toContain('沒有丹爐');
    expect(whyCannotBrew(home({}, { ...full, furnace: 4 }).life, recipe('splendor'))).toContain('5 級');
    expect(whyCannotBrew(home({ recipes: ['splendor'] }, { ...full, furnace: 4 }).life, recipe('splendor'))).toBeNull();
    expect(whyCannotBrew(home().life, recipe('goldenPill'))).toContain('用不上');
    expect(whyCannotBrew(at('city', { abode: { ...full } }).life, recipe('gather'))).toContain('沒有丹爐');
    expect([0, 1, 2, 3].map((rank) => furnaceLevel(at('lieyang', { sect: { ...sect, rank } }).life))).toEqual([1, 2, 3, 4]);
    expect(living(run(at('lieyang', { sect }), { type: 'brew', recipe: 'gather' })).life.stones).toBeLessThan(100000);
  });

  it('成功率看丹房、悟性、功法、體質、出身與靈材', () => {
    const rate = (furnace: number, change: Partial<Life> = {}, ingredient = false) => brewRate(home({ originId: 'farmer', ...change }, { ...full, furnace }).life, recipe('nascentPill'), ingredient);
    expect(rate(5)).toBeCloseTo(rate(3) + 0.1);
    expect(rate(3, { attributes: { insight: 8, mood: 5, luck: 5 } })).toBeCloseTo(rate(3) + 0.06);
    expect(rate(3, { physique: 'evergreen' })).toBeCloseTo(rate(3) + 0.05);
    expect(rate(3, { originId: 'apothecary' })).toBeCloseTo(rate(3) + 0.1);
    expect(rate(3, {}, true)).toBeCloseTo(rate(3) + 0.1);
  });

  it('自煉的聚氣丹與養元丹比坊市便宜三到四成，丹毒也較輕', () => {
    const { life } = home();
    for (const id of ['gather', 'nourish']) {
      const ratio = brewCost(life, recipe(id)) / recipe(id).batch / priceOf(life, byId(goods, id).price);
      expect(ratio).toBeGreaterThanOrEqual(0.6);
      expect(ratio).toBeLessThanOrEqual(0.7);
      expect(productOf(recipe(id)).toxicity).toBeLessThan(byId(elixirs, id).toxicity);
    }
  });

  it('三種結果都花去靈石與時間：成丹、極品、炸爐', () => {
    const attempt = (fits: (life: Life) => boolean, id = 'gather', furnace = 1) => search((seed) => {
      const save = home({ stage: 6 }, { ...full, furnace }, seed);
      const { life } = living(run(save, { type: 'brew', recipe: id }));
      expect(life.stones).toBe(100000 - brewCost(save.life, recipe(id)));
      expect(life.ageMonths).toBe(save.life.ageMonths + recipe(id).months);
      return fits(life) ? life : undefined;
    });
    expect(attempt((life) => life.medicines.length > 0 && !life.superb.length).medicines).toEqual(['gather', 'gather']);
    expect(attempt((life) => life.superb.length > 0).superb).toEqual(['gather', 'gather']);
    expect(attempt((life) => life.toxicity > 0)).toMatchObject({ toxicity: 10, medicines: [], afflictions: [] });
    expect(attempt((life) => life.afflictions.length > 0)).toMatchObject({ toxicity: 0, medicines: [], afflictions: [{ id: 'meridian' }] });
    // 高階丹方煉出極品，才有機會另得燃血破境丹
    expect(attempt((life) => life.pills.includes('bloodPill'), 'nascentPill', 5).superb).toEqual(['nascentPill']);
  });

  it('極品藥效一點三倍且沒有丹毒，優先服用；獻給宗門時留到最後', () => {
    const take = (superb: string[]) => living(run(at('city', { cultivation: 0, medicines: ['essence', 'essence'], superb }), { type: 'takeMedicine', id: 'essence' })).life;
    const [plain, fine] = [take([]), take(['essence'])];
    expect(fine.cultivation).toBeCloseTo(plain.cultivation * 1.3);
    expect([plain.toxicity, fine.toxicity, fine.superb.length, fine.medicines.length]).toEqual([16, 0, 0, 1]);
    const { life } = at('city', { stage: 5, pills: ['goldenPill', 'goldenPill'], superb: ['goldenPill'] });
    expect(pillBonus(life, byId(pills, 'goldenPill'))).toBeCloseTo(0.12 * 1.3);
    expect(takeOut(life, life.pills, 'goldenPill', false)).toBe(false);
    expect(takeOut(life, life.pills, 'goldenPill', false)).toBe(true);
    expect([life.pills, life.superb]).toEqual([[], []]);
  });

  it('燃血破境丹任何大境界都能用，折去壽元，宗門與隨機都不給', () => {
    const save = at('city', { stage: 5, pills: ['bloodPill'] });
    save.life.cultivation = requirementOf(save.life);
    expect(previewBreakthrough(save.life, 'bloodPill').rate - previewBreakthrough(save.life).rate).toBeCloseTo(0.2);
    swallow(save.life, 'bloodPill');
    expect(save.life.lifespanMonths).toBeLessThan(12000);
    const minor = at('city', { stage: 6, pills: ['bloodPill'] });
    minor.life.cultivation = requirementOf(minor.life);
    expect(() => act(minor, { type: 'breakthrough', pill: 'bloodPill' })).toThrow('用不上');
    expect(offersFor(at('lieyang', { sect }).life).some(({ id }) => id === 'bloodPill')).toBe(false);
  });
});

describe('丹毒', () => {
  it('三段：四十起藥效七折，八十起不能再服修為丹藥且大境界突破減一成', () => {
    const gain = (toxicity: number) => living(run(at('city', { cultivation: 0, toxicity, medicines: ['gather'] }), { type: 'takeMedicine', id: 'gather' })).life.cultivation;
    expect(gain(39)).toBeCloseTo(gain(0));
    expect(gain(40)).toBeCloseTo(gain(0) * 0.7);
    expect(() => gain(80)).toThrow('丹毒攻心');
    expect(whyCannotBuy(at('market', { toxicity: 80 }).life, 'gather')).toBe('丹毒攻心');
    expect(whyCannotBuy(at('market', { toxicity: 80 }).life, 'longevity')).toBeNull();
    const penalty = (stage: number, toxicity: number) => previewBreakthrough(at('city', { stage, toxicity }).life).factors.find(({ label }) => label === '丹毒')?.value;
    expect([penalty(5, 80), penalty(5, 79), penalty(6, 80)]).toEqual([-0.1, undefined, undefined]);
    expect([toxicDeviation(at('city', { toxicity: 39 }).life), toxicDeviation(at('city', { toxicity: 40 }).life)]).toEqual([1, 1.5]);
    expect(pillBonus(at('city', { stage: 5, toxicity: 50 }).life, byId(pills, 'goldenPill'))).toBeCloseTo(0.12 * 0.7);
  });

  it('坊市的丹藥照規格累積，只有打坐與靜養每月化去兩點', () => {
    const buy = (id: string) => living(run(at('market'), { type: 'buy', id })).life.toxicity;
    expect([buy('gather'), buy('longevity')]).toEqual([15, 25]);
    const after = (action: Action, change: Partial<Life> = {}) => living(run(at('city', { toxicity: 60, ...change }), action)).life.toxicity;
    expect(after({ type: 'sit', months: 1 })).toBe(58);
    expect(after({ type: 'rest' })).toBe(48);
    expect(after({ type: 'move', to: 'market' })).toBe(60);
    expect(after({ type: 'sit', months: 1 }, { upgrades: { upg_instant_insight: 2 } })).toBe(57);
  });

  it('清毒散化去四十點，六個月內不能服第二份；坊市、長青門與丹鼎閣才有', () => {
    const training = { ...at('city').life.training, antidotes: 2 };
    const save = living(run(at('city', { toxicity: 90, training }), { type: 'takeAntidote' }));
    expect([save.life.toxicity, save.life.training.antidotes]).toEqual([50, 1]);
    expect(() => act(save, { type: 'takeAntidote' })).toThrow('6 個月後');
    expect(living(run(save, { type: 'rest' }, { type: 'takeAntidote' })).life.toxicity).toBe(0);
    expect(() => act(at('city', { training }), { type: 'takeAntidote' })).toThrow('沒有丹毒');
    expect(living(run(at('market'), { type: 'buy', id: 'antidote' })).life.training.antidotes).toBe(1);
    const sells = (id: string) => offersFor(at(id, { sect: { ...sect, id } }).life).some((offer) => offer.id === 'antidote');
    expect(['changqing', 'danding', 'lieyang'].map(sells)).toEqual([true, true, false]);
    expect(living(run(at('danding', { sect: { ...sect, id: 'danding' } }), { type: 'exchange', id: 'antidote' })).life.training.antidotes).toBe(1);
  });

  it('混沌無垢體減半且不受封鎖，百毒不侵體把丹毒化為開場的毒', () => {
    const pure = at('city', { physique: 'primordialImmaculate', toxicity: 80, cultivation: 0, medicines: ['gather'] });
    expect(living(run(pure, { type: 'takeMedicine', id: 'gather' })).life.toxicity).toBe(86);
    const venom = at('city', { physique: 'myriadAntidote', toxicity: 60 }).life;
    expect(playerFighter(venom).passives).toContainEqual({ openingPoison: 3 });
    const foe = { ...playerFighter(at('city').life), name: '木人' };
    expect(simulateBattle(playerFighter(venom), foe, new Rng(1)).opening.statuses.enemy.map(({ id }) => id)).toContain('poison');
  });

  it('藥煞入體不受任何懲罰，戰鬥中傷害提高並流失氣血，但不會因此倒下', () => {
    const sha = at('city', { scenarios: ['scn_pill_sha_body'], toxicity: 100, medicines: ['gather'], cultivation: 0 });
    expect(living(run(sha, { type: 'takeMedicine', id: 'gather' })).life.cultivation).toBeGreaterThan(0);
    expect([efficacyOf(sha.life), toxicDeviation(sha.life)]).toEqual([1, 1]);
    const fighter = playerFighter(sha.life);
    expect(fighter.passives).toContainEqual({ damage: 0.4, sha: 0.04 });
    expect(playerFighter({ ...sha.life, scenarios: [] }).passives.some((p) => p.sha)).toBe(false);
    const idle = { ...fighter, skills: [], stats: { ...fighter.stats, attack: 1, spirit: 1 }, passives: [{ damage: 0.4, sha: 0.04 }] };
    const report = simulateBattle(idle, { ...idle, name: '木人' }, new Rng(3));
    const bleeding = report.rounds.flatMap((round) => round.lines).filter(({ action }) => action.type === 'ailment');
    expect(bleeding.length).toBeGreaterThan(0);
    expect(bleeding.every(({ hp }) => hp.player > 0 && hp.enemy > 0)).toBe(true);
    expect(report.opening.statuses.player.map(({ id }) => id)).toContain('sha');
    expect(hasStatusIcon('sha')).toBe(true);
  });

  it('奇遇能給丹方與靈材，丹方全有了改給修為', () => {
    const save = at('city', { cultivation: 0 });
    const { notes } = applyEffects(save, new Rng(1), [{ type: 'recipe' }, { type: 'ingredient', value: 2 }, { type: 'elixir', id: 'gather' }]);
    expect(notes).toHaveLength(3);
    expect(save.life).toMatchObject({ ingredients: 2, medicines: ['gather'] });
    save.life.recipes = recipes.map(({ id }) => id);
    applyEffects(save, new Rng(1), [{ type: 'recipe' }]);
    expect(save.life.cultivation).toBeGreaterThan(0);
  });
});
