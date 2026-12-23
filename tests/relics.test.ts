import { describe, expect, it } from 'vitest';
import { describeBoons } from '../src/core/boons';
import { previewBreakthrough } from '../src/core/breakthrough';
import { relics } from '../src/core/data';
import { monthlyGain } from '../src/core/life';
import { claimRelic, relicSlots, unclaimed } from '../src/core/relics';
import { applyEffects } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { act } from '../src/core/game';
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

  it('格子有空才當場戴上，下一世帶選定的幾件', () => {
    const save = born(1, { roots: ['fire'] });
    const lifespan = save.life.lifespanMonths;
    const gain = monthlyGain(save.life);
    const rng = new Rng(3);
    while (claimRelic(save, rng));
    expect(save.life.relics).toHaveLength(2);
    expect(save.meta.equipped).toEqual(save.life.relics);
    save.life.relics = relics.map(({ id }) => id);
    expect(monthlyGain(save.life) / gain).toBeCloseTo(1.04 * 1.03 * 1.03);
    expect(previewBreakthrough(save.life).factors).toContainEqual({ label: '飾品', value: 0.02 });
    save.life.relics = [];
    save.life.lifespanMonths = lifespan;

    const [first, second] = save.meta.equipped as [string, string];
    const other = relics.find(({ id }) => id !== first && id !== second)!.id;
    const settled = run(save, { type: 'retire' });
    expect(() => act(settled, { type: 'toggleRelic', id: other })).toThrow();
    const next = living(run(settled, { type: 'toggleRelic', id: first }, { type: 'toggleRelic', id: other }, { type: 'nextLife' }, { type: 'reincarnate' }));
    expect(next.life.relics).toEqual([second, other]);
    expect(living(run(next, { type: 'toggleRelic', id: other })).life.relics).toEqual([second, other]);
  });

  it('福澤綿長每級多帶一件，滿級四件', () => {
    const { meta } = born(1);
    expect([0, 1, 2].map((level) => relicSlots({ ...meta, upgrades: level ? { upg_lasting_blessing: level } : {} }))).toEqual([2, 3, 4]);
  });

  it('每一件都有效果說明', () => {
    for (const { effects } of relics) expect(describeBoons(effects)).toMatch(/[+-]\d/);
  });
});
