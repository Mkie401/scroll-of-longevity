import { describe, expect, it } from 'vitest';
import { freshStanding } from '../src/core/sect';
import { previewBreakthrough, settlingMonthsLeft } from '../src/core/breakthrough';
import { adventures, byId, goods, map, perks, pills, realms, sectRules, spoils, type Effect } from '../src/core/data';
import { act } from '../src/core/game';
import { PILL } from '../src/core/life';
import { pillFor, rollPill } from '../src/core/pills';
import { applyEffects } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { offersFor } from '../src/core/sect-hall';
import { LAST_STAGE, requiredCultivation } from '../src/core/stages';
import type { Life } from '../src/core/types';
import { born, living, run } from './helpers';

const ready = (stage: number, change: Partial<Life> = {}) =>
  born(1, { stage, maxStage: stage, cultivation: requiredCultivation(stage), roots: ['fire', 'wood', 'water'], attributes: { insight: 5, mood: 5, luck: 5 }, lifespanMonths: 20000, ...change });

describe('破境丹藥', () => {
  it('每個突破都有對應的丹藥，小階段共用破障丹', () => {
    expect([1, 2, 3, 4, 6, 8, 9].map((stage) => pillFor(stage).id))
      .toEqual(['barrier', 'barrier', 'foundationPill', 'barrier', 'goldenPill', 'barrier', 'nascentPill']);
  });

  it('服用後提高這一次的成功率，不論成敗都用掉一枚並記下服過丹藥', () => {
    const save = ready(2, { pills: ['foundationPill', 'foundationPill', 'barrier'] });
    const gain = previewBreakthrough(save.life, 'foundationPill').rate - previewBreakthrough(save.life).rate;
    expect(gain).toBeCloseTo(0.15);
    for (let seed = 0; seed < 20; seed++) {
      const { save: after } = act({ ...save, rng: seed }, { type: 'breakthrough', pill: 'foundationPill' });
      if (after.phase !== 'life') continue;
      expect(after.life.pills).toEqual(['foundationPill', 'barrier']);
      expect(after.life.flags).toContain(PILL);
    }
    const without = act(save, { type: 'breakthrough' }).save;
    if (without.phase === 'life') {
      expect(without.life.pills).toHaveLength(3);
      expect(without.life.flags).not.toContain(PILL);
    }
  });

  it('沒有的丹藥或不對症的丹藥不能服用', () => {
    expect(() => act(ready(2), { type: 'breakthrough', pill: 'foundationPill' })).toThrow('這枚丹藥用不上');
    expect(() => act(ready(2, { pills: ['barrier'] }), { type: 'breakthrough', pill: 'barrier' })).toThrow('這枚丹藥用不上');
  });

  it('所有加成疊滿仍不會必定成功', () => {
    const everything = Object.fromEntries(perks.map((perk) => [perk.id, perk.maxLevel]));
    for (let stage = 0; stage < LAST_STAGE; stage++) {
      const { life } = ready(stage, {
        roots: ['fire'], attributes: { insight: 10, mood: 10, luck: 10 }, upgrades: everything, settledMonths: 999,
      });
      const { rate, major } = previewBreakthrough(life, pillFor(stage + 1).id);
      expect(rate).toBeLessThanOrEqual(major ? 0.9 : 0.95);
      expect(settlingMonthsLeft(life)).toBe(0);
    }
  });

  it('隨機得到的丹藥往後都用得上，走到盡頭後不再給', () => {
    const rng = new Rng(1);
    const got = (stage: number, major?: boolean) => new Set(Array.from({ length: 60 }, () => rollPill(ready(stage).life, rng, major)?.id));
    expect(got(0)).toEqual(new Set(['barrier', 'foundationPill']));
    expect(got(0, true)).toEqual(new Set(['foundationPill']));
    expect(got(2)).toEqual(new Set(['foundationPill']));
    expect(got(9)).toEqual(new Set(['barrier', 'soulPill']));
    expect(got(14)).toEqual(new Set(['voidPill']));
    expect(got(15)).toEqual(new Set(['barrier', 'integrationPill']));
    expect(got(20)).toEqual(new Set(['mahayanaPill']));
    expect(got(21)).toEqual(new Set(['barrier']));
    expect(got(LAST_STAGE)).toEqual(new Set([undefined]));
    const save = ready(0);
    applyEffects(save, rng, [{ type: 'pill', id: 'barrier' }]);
    expect(save.life.pills).toEqual(['barrier']);
  });

  it('秘境、奇遇與宗門都有來源，坊市不賣', () => {
    const has = (effects: Effect[]) => effects.some((e) => e.type === 'pill');
    expect(map.secretRealm.floors.some((f) => has(f.rewards))).toBe(true);
    expect(adventures.some((a) => (a.choices ?? []).some((c) => c.outcomes.some((o) => has(o.effects))))).toBe(true);
    expect(spoils.some((s) => has(s.effects))).toBe(true);
    expect(has(sectRules.tournament.championEffects)).toBe(true);
    expect(goods.some((g) => has(g.effects))).toBe(false);
  });

  it('宗門可用貢獻兌換，已經用不上的不能換', () => {
    const save = ready(4, { location: 'lieyang', sect: { id: 'lieyang', rank: 1, merit: 200, totalMerit: 200, joinedAge: 200, ...freshStanding() } });
    const blocked = Object.fromEntries(offersFor(save.life).map((o) => [o.id, o.blocked]));
    expect(blocked).toMatchObject({ barrier: null, foundationPill: '目前用不上', goldenPill: null, nascentPill: '須為真傳弟子' });
    const next = living(run(save, { type: 'exchange', id: 'goldenPill' }));
    expect(next.life.pills).toEqual(['goldenPill']);
    expect(next.life.sect!.merit).toBe(200 - byId(pills, 'goldenPill').merit!);
  });
});

describe('練氣期突破', () => {
  it('兩個小階段的一般成功率約八成，衝擊築基不變', () => {
    expect(realms[0]!.breakthroughRates).toEqual([null, 0.85, 0.8]);
    expect(previewBreakthrough(ready(2).life).rate).toBeCloseTo(0.45);
  });
});
