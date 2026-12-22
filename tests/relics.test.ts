import { describe, expect, it } from 'vitest';
import { describeBoons } from '../src/core/boons';
import { previewBreakthrough } from '../src/core/breakthrough';
import { relics } from '../src/core/data';
import { monthlyGain } from '../src/core/life';
import { claimRelic, unclaimed } from '../src/core/relics';
import { applyEffects } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { combatStats } from '../src/core/life';
import { born, living, run } from './helpers';

describe('飾品', () => {
  it('每一件只會得到一次，全都有了改給其他獎勵', () => {
    const save = born(1);
    const rng = new Rng(3);
    const got = relics.map(() => claimRelic(save, rng)!.id);
    expect(new Set(got).size).toBe(relics.length);
    expect(unclaimed(save.meta)).toEqual([]);
    expect(claimRelic(save, rng)).toBeNull();
    const before = save.life.stones;
    expect(applyEffects(save, rng, [{ type: 'relic' }]).notes.length).toBeGreaterThan(0);
    expect(save.life.stones).toBeGreaterThan(before);
    expect(save.meta.relics).toHaveLength(relics.length);
  });

  it('得到的當下生效，下一世仍帶在身上', () => {
    const save = born(1, { roots: ['fire'] });
    const [gain, attack, lifespan] = [monthlyGain(save.life), combatStats(save.life).attack, save.life.lifespanMonths];
    const rng = new Rng(3);
    while (claimRelic(save, rng));
    expect(monthlyGain(save.life) / gain).toBeCloseTo(1.04 * 1.03 * 1.03);
    expect(combatStats(save.life).attack).toBeGreaterThanOrEqual(attack);
    expect(save.life.lifespanMonths - lifespan).toBe(120);
    expect(previewBreakthrough(save.life).factors).toContainEqual({ label: '飾品', value: 0.02 });
    const next = living(run(save, { type: 'retire' }, { type: 'nextLife' }, { type: 'reincarnate' }));
    expect(new Set(next.life.relics)).toEqual(new Set(relics.map(({ id }) => id)));
    expect(next.life.stones).toBeGreaterThanOrEqual(30);
  });

  it('每一件都有效果說明', () => {
    for (const { effects } of relics) expect(describeBoons(effects)).toMatch(/[+-]\d/);
  });
});
