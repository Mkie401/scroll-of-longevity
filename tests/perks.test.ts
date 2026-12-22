import { describe, expect, it } from 'vitest';
import { previewBreakthrough } from '../src/core/breakthrough';
import { byId, perks } from '../src/core/data';
import { act, newSave } from '../src/core/game';
import { combatStats, rootGrade } from '../src/core/life';
import { activePerks, effectsAt, nextCost } from '../src/core/perks';
import { boonFactor } from '../src/core/boons';
import { parseSave } from '../src/core/save';
import type { Save } from '../src/core/types';
import { living, run } from './helpers';

const unlock = (id: string) => ({ type: 'unlockPerk', id }) as const;
const toggle = (id: string) => ({ type: 'togglePerk', id }) as const;

/** 已點亮指定節點、正在等待投胎的存檔 */
function prepared(seed: number, unlocked: string[], off: string[] = []): Save {
  const save = newSave(seed);
  Object.assign(save.meta, { perks: unlocked, perksOff: off });
  return save;
}
const birth = (save: Save) => living(run(save, { type: 'reincarnate' })).life;

describe('輪迴樹', () => {
  it('每個節點都能從起點走到，位置不重疊', () => {
    const save = newSave(1);
    save.meta.points = perks.reduce((sum, perk) => sum + perk.costs[0]!, 0);
    const all = run(save, ...perks.map((perk) => unlock(perk.id)));
    expect(all.meta).toMatchObject({ points: 0, perks: perks.map((perk) => perk.id) });
    expect(new Set(perks.map((perk) => perk.at.join())).size).toBe(perks.length);
  });

  it('點亮要扣點數，點數不足、前置未點亮或重複點亮都拒絕', () => {
    const save = newSave(1);
    expect(() => act(save, unlock('spark'))).toThrow('輪迴點數不足');
    save.meta.points = 30;
    expect(() => act(save, unlock('luck1'))).toThrow('須先點亮前一個節點');
    const next = run(save, unlock('spark'), unlock('luck1'));
    expect(next.meta.points).toBe(30 - byId(perks, 'spark').costs[0]! - byId(perks, 'luck1').costs[0]!);
    const special = prepared(1, ['spark', 'luck1', 'seclusion']);
    special.meta.points = 999;
    expect(() => act(special, unlock('seclusion'))).toThrow('這個節點已經滿級');
  });

  it('數值節點可重複升級，花費遞增，升滿為止；特殊節點只有一級', () => {
    for (const { costs, toggle: special } of perks) {
      costs.slice(1).forEach((cost, i) => expect(cost).toBeGreaterThan(costs[i]!));
      if (special) expect(costs).toHaveLength(1);
    }
    const { costs } = byId(perks, 'mood1');
    let save = prepared(1, ['spark']);
    save.meta.points = costs.reduce((sum, cost) => sum + cost, 0);
    for (const cost of costs) {
      expect(nextCost(save.meta, byId(perks, 'mood1'))).toBe(cost);
      const before = save.meta.points;
      save = run(save, unlock('mood1'));
      expect(before - save.meta.points).toBe(cost);
    }
    expect(nextCost(save.meta, byId(perks, 'mood1'))).toBeNull();
    expect(() => act(save, unlock('mood1'))).toThrow('這個節點已經滿級');
  });

  it('等級的效果累加，倍率以加成部分累加', () => {
    const ids = (id: string, level: number) => Array<string>(level).fill(id);
    const plain = birth(newSave(3));
    const strong = birth(prepared(3, ['spark', ...ids('body1', 5), ...ids('mood1', 3), ...ids('longevity', 2)]));
    expect(strong.attributes.mood).toBe(Math.min(10, plain.attributes.mood + 3));
    expect(strong.lifespanMonths).toBe(plain.lifespanMonths + 25 * 12);
    expect(effectsAt(byId(perks, 'body1'), 5).combat!.hp).toBeCloseTo(0.22);
    expect(boonFactor({ perks: ids('comprehend', 3) }, 'lootFactor')).toBeCloseTo(1.5);
    expect(boonFactor({ perks: ['seclusion', 'daring'] }, 'deadlyFactor')).toBe(1);
  });

  it('舊存檔已點亮的節點視為第一級，超過上限的等級會被拒絕', () => {
    const save = prepared(1, ['spark', 'mood1', 'allIn'], ['allIn']);
    save.meta.points = 40;
    const loaded = parseSave(JSON.stringify(save));
    expect(loaded).toEqual(save);
    expect(run(loaded, unlock('mood1')).meta).toMatchObject({ points: 15, perks: ['spark', 'mood1', 'allIn', 'mood1'] });
    expect(() => parseSave(JSON.stringify(prepared(1, ['allIn', 'allIn'])))).toThrow('存檔欄位有誤：perks');
  });

  it('點亮一次後，每一世都生效且不再扣點', () => {
    let save = prepared(3, ['spark', 'luck1']);
    for (let i = 0; i < 3; i++) {
      save = run(save, { type: 'reincarnate' });
      expect(living(save).life.perks).toEqual(['spark', 'luck1']);
      const before = save.meta.points;
      save = run(save, { type: 'retire' });
      expect(save.phase === 'settlement' && save.meta.points - before).toBe(save.phase === 'settlement' && save.settlement.total);
      save = run(save, { type: 'nextLife' });
    }
  });

  it('屬性、壽元與戰鬥加成會套用', () => {
    const plain = birth(newSave(3));
    const strong = birth(prepared(3, ['spark', 'luck1', 'luck2', 'body1']));
    expect(strong.attributes.luck).toBe(Math.min(10, plain.attributes.luck + 2));
    expect(strong.lifespanMonths).toBe(plain.lifespanMonths + 60);
    expect(combatStats(strong).hp).toBe(Math.round(combatStats(plain).hp * 1.1));
  });

  it('可開關的節點關閉後不生效，其他節點不能關閉', () => {
    const save = prepared(3, ['spark', 'allIn']);
    const off = run(save, toggle('allIn'));
    expect(activePerks(off.meta)).toEqual(['spark']);
    expect(activePerks(run(off, toggle('allIn')).meta)).toEqual(['spark', 'allIn']);
    expect(() => act(save, toggle('spark'))).toThrow('這個節點不能關閉');
    expect(() => act(save, toggle('daring'))).toThrow('尚未點亮這個節點');
    const [on, plain] = [birth(save), birth(off)].map((life) => previewBreakthrough({ ...life, stage: 2 }));
    expect(on!.rate - plain!.rate).toBeCloseTo(0.08);
    expect(on!.severity.medium - plain!.severity.medium).toBeCloseTo(0.1);
  });

  it('當世途中調整只影響下一世', () => {
    const alive = run(prepared(3, ['spark', 'daring']), { type: 'reincarnate' }, toggle('daring'));
    expect(living(alive).life.perks).toContain('daring');
    expect(birth(run(alive, { type: 'retire' }, { type: 'nextLife' })).perks).toEqual(['spark']);
  });

  it('根骨節點會改變靈根分布', () => {
    const share = (unlocked: string[], match: (id: string) => boolean) => {
      let hits = 0;
      for (let seed = 0; seed < 1500; seed++) {
        if (match(rootGrade(birth(prepared(seed, unlocked)).roots).id)) hits += 1;
      }
      return hits / 1500;
    };
    const good = (id: string) => ['single', 'double', 'special'].includes(id);
    expect(share(['root1', 'root2', 'root3'], good)).toBeGreaterThan(share([], good) + 0.2);
    expect(share(['specialRoot'], (id) => id === 'special')).toBeGreaterThan(share([], (id) => id === 'special') * 1.7);
    expect(share(['root1', 'root2', 'root3', 'manyRoots'], (id) => id === 'quad' || id === 'penta')).toBeGreaterThan(0.6);
  });

  it('開局功法與技法符合靈根並已裝上', () => {
    for (let seed = 0; seed < 100; seed++) {
      const life = birth(prepared(seed, ['startingArt', 'startingSkill']));
      if (['youngMaster', 'exile'].includes(life.originId)) continue; // 出身另外帶著功法
      expect(life.loadout.art).toBe(life.knownArts[0]);
      expect(life.knownArts).toHaveLength(1);
      expect(new Set(life.knownSkills).size).toBe(2);
      expect(life.loadout.skills).toEqual(life.knownSkills);
    }
  });
});
