import { describe, expect, it } from 'vitest';
import { improveCost, inAbode } from '../src/core/abode';
import { isEligible } from '../src/core/adventure';
import { brewCost, brewRate, whyCannotBrew } from '../src/core/alchemy';
import { simulateBattle } from '../src/core/battle';
import { pillBonus, previewBreakthrough } from '../src/core/breakthrough';
import { abodeRules, adventures, balance, byId, elixirs, pills } from '../src/core/data';
import { playerFighter } from '../src/core/fighter';
import { act } from '../src/core/game';
import { coreParts } from '../src/core/golden-core';
import { auraOf, requirementOf } from '../src/core/life';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { addToxicity, efficacyOf } from '../src/core/toxicity';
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
    for (const key of ['abode', 'medicines', 'toxicity']) delete old.life[key];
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

describe('煉丹', () => {
  it('丹房等級決定能煉什麼，成功率隨等級與悟性提高', () => {
    expect(whyCannotBrew(home({}, { ...full, furnace: 0 }).life, recipe('gather'))).toContain('1 級');
    expect(whyCannotBrew(home({}, { ...full, furnace: 4 }).life, recipe('splendor'))).toContain('5 級');
    expect(whyCannotBrew(home().life, recipe('goldenPill'))).toContain('用不上');
    expect(whyCannotBrew(at('city', { abode: { ...full } }).life, recipe('gather'))).toContain('洞府');
    const rate = (furnace: number, insight = 5) => brewRate(home({ attributes: { insight, mood: 5, luck: 5 } }, { ...full, furnace }).life, recipe('essence'));
    expect(rate(5)).toBeCloseTo(rate(3) + 0.1);
    expect(rate(3, 8)).toBeCloseTo(rate(3) + 0.06);
  });

  it('成敗都要靈石與時間，煉成的收著，突破丹藥放進破境丹藥', () => {
    const attempt = (id: string, ok: boolean) => search((seed) => {
      const { life } = living(run(home({}, full, seed), { type: 'brew', recipe: id }));
      return life.medicines.length + life.pills.length > 0 === ok ? life : undefined;
    });
    const cost = brewCost(home().life, recipe('essence'));
    for (const life of [attempt('essence', true), attempt('essence', false)]) {
      expect(life.stones).toBe(100000 - cost);
      expect(life.ageMonths).toBe(home().life.ageMonths + recipe('essence').months);
    }
    expect(attempt('essence', true).medicines).toEqual(['essence', 'essence']);
    expect(attempt('nascentPill', true).pills).toEqual(['nascentPill']);
  });
});

describe('丹毒', () => {
  it('短時間內連服，藥效愈來愈低，隨時間消退', () => {
    let save = at('city', { medicines: Array(6).fill('essence') });
    const gains: number[] = [];
    for (let i = 0; i < 6; i++) {
      save = living(run({ ...save, life: { ...save.life, cultivation: 0 } }, { type: 'takeMedicine', id: 'essence' }));
      gains.push(save.life.cultivation);
    }
    expect(gains[1]).toBeCloseTo(gains[0]!);
    expect(gains[5]!).toBeLessThan(gains[2]! * 0.8);
    expect(save.life).toMatchObject({ toxicity: 90, medicines: [] });
    expect(save.life.flags).toContain('pill');
    const later = living(run(save, { type: 'sit', months: 12 }));
    expect(later.life.toxicity).toBeCloseTo(90 - 12 * 0.5);
    const swift = living(run({ ...save, life: { ...save.life, upgrades: { upg_instant_insight: 2 } } }, { type: 'sit', months: 12 }));
    expect(swift.life.toxicity).toBeCloseTo(90 - 12 * 0.75);
  });

  it('坊市買的與突破時服的也算，也都打折', () => {
    const bought = living(run(at('market'), { type: 'buy', id: 'gather' }));
    expect(bought.life.toxicity).toBe(10);
    expect(bought.life.medicines).toEqual([]);
    const { life } = at('city', { stage: 5, toxicity: 70, pills: ['goldenPill'] });
    const pill = byId(pills, 'goldenPill');
    expect(pillBonus(life, pill)).toBeCloseTo(pill.bonus * 0.6);
    expect(coreParts(life, true).find(({ label }) => label === '丹藥')!.value).toBe(Math.round(balance.goldenCore.pillScore * 0.6));
    const ready = { ...at('city', { stage: 3, pills: ['barrier'] }) };
    ready.life.cultivation = requirementOf(ready.life);
    const after = living(run(ready, { type: 'breakthrough', pill: 'barrier' }));
    expect(after.life.toxicity).toBeGreaterThan(0);
  });

  it('療傷丹在丹毒重時只能減輕傷勢，藥王脈撐得比較久', () => {
    const hurt = { afflictions: [{ id: 'meridian', restMonthsLeft: 12 }], medicines: ['nourish'] };
    const heal = (change: Partial<Life>) => living(run(at('city', { ...hurt, ...change }), { type: 'takeMedicine', id: 'nourish' })).life;
    expect(heal({}).afflictions).toEqual([]);
    expect(heal({ toxicity: 80 }).afflictions[0]!.restMonthsLeft).toBe(6);
    expect(heal({ toxicity: 45 }).afflictions).toHaveLength(1);
    expect(heal({ toxicity: 45, physique: 'venomProof' }).afflictions).toEqual([]);
    const tough = at('city', { physique: 'venomProof' }).life;
    addToxicity(tough, 20);
    expect(tough.toxicity).toBe(10);
  });

  it('清毒散一份化去五十點，沒有丹毒時不能服', () => {
    const training = { ...at('city').life.training, antidotes: 1 };
    const { life } = living(run(at('city', { toxicity: 80, training }), { type: 'takeAntidote' }));
    expect([life.toxicity, life.training.antidotes]).toEqual([30, 0]);
    expect(() => act(at('city', { training }), { type: 'takeAntidote' })).toThrow('沒有丹毒');
    expect(() => act(at('city', { toxicity: 80 }), { type: 'takeAntidote' })).toThrow('沒有清毒散');
  });

  it('藥煞入體不減藥效，戰鬥中傷害提高並流失氣血，但不會因此倒下', () => {
    const sha = at('city', { scenarios: ['scn_pill_sha_body'], toxicity: 100 }).life;
    expect(efficacyOf(sha)).toBe(1);
    const fighter = playerFighter(sha);
    expect(fighter.passives).toContainEqual({ damage: 0.4, sha: 0.04 });
    expect(playerFighter({ ...sha, scenarios: [] }).passives.some((p) => p.sha)).toBe(false);
    // 對手不會攻擊到致死：雙方都只剩藥煞在扣血
    const idle = { ...fighter, skills: [], stats: { ...fighter.stats, attack: 1, spirit: 1 }, passives: [{ damage: 0.4, sha: 0.04 }] };
    const report = simulateBattle(idle, { ...idle, name: '木人' }, new Rng(3));
    const lines = report.rounds.flatMap((round) => round.lines);
    expect(lines.some(({ action }) => action.type === 'ailment' && action.status === 'sha')).toBe(true);
    expect(lines.filter(({ action }) => action.type === 'ailment').every(({ hp }) => hp.player > 0 && hp.enemy > 0)).toBe(true);
    expect(report.opening.statuses.player.map(({ id }) => id)).toContain('sha');
    expect(hasStatusIcon('sha')).toBe(true);
  });
});
