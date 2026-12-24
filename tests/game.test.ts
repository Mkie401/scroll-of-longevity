import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { previewBreakthrough } from '../src/core/breakthrough';
import { demonWinRate } from '../src/core/inner-demon';
import { balance, byId, elements, origins } from '../src/core/data';
import { act, newSave } from '../src/core/game';
import { combatStats, monthlyGain, remainingMonths, rootGrade } from '../src/core/life';
import { LAST_STAGE, requiredCultivation, stageName } from '../src/core/stages';
import { born, living, run, search } from './helpers';

const neutral = { originId: 'martial', attributes: { insight: 5, mood: 5, luck: 5 }, birthMood: 5 };

// 這裡只驗證打坐本身的規則，途中的事件另在 sitting.test.ts 驗證
const chances = { ...balance.sitting };
beforeAll(() => Object.assign(balance.sitting, { eventChance: [0, 0, 0, 0], settleChance: 0 }));
afterAll(() => Object.assign(balance.sitting, chances));

/** 練氣期也能坐至瓶頸 */
const throughout: Record<string, number> = { upg_spark_of_spirit: 3 };

describe('投胎', () => {
  it('靈根組合與屬性都合法', () => {
    for (let seed = 0; seed < 500; seed++) {
      const { life } = born(seed);
      expect(new Set(life.roots).size).toBe(life.roots.length);
      const specials = life.roots.filter((id) => byId(elements, id).special);
      if (specials.length) expect(life.roots).toHaveLength(1);
      for (const value of Object.values(life.attributes)) {
        expect(value).toBeGreaterThanOrEqual(1);
        expect(value).toBeLessThanOrEqual(10);
      }
    }
  });

  it('種田人家多十年壽元', () => {
    const { life } = search((seed) => {
      const save = born(seed);
      return save.life.originId === 'farmer' ? save : undefined;
    });
    expect(life.lifespanMonths).toBe(110 * 12);
  });
});

describe('數值', () => {
  it('符合設計文件的境界數值表', () => {
    const { life } = born(1, { ...neutral, originId: 'orphan' });
    expect(combatStats(life)).toEqual({ hp: 100, qi: 50, attack: 10, defense: 5, speed: 10, spirit: 10 });
    expect(combatStats({ ...life, stage: 5 }).hp).toBe(400);
    expect([0, 1, 2, 3, 4, 5].map(requiredCultivation)).toEqual([100, 130, 160, 300, 390, 480]);
    expect(stageName(3)).toBe('築基前期');
  });
});

describe('打坐', () => {
  it('一個月的修為在平均值上下 15% 之內', () => {
    const save = born(5, neutral);
    const average = monthlyGain(save.life);
    const { life } = living(run(save, { type: 'sit', months: 1 }));
    expect(life.ageMonths).toBe(save.life.ageMonths + 1);
    expect(life.cultivation).toBeGreaterThanOrEqual(average * 0.85);
    expect(life.cultivation).toBeLessThanOrEqual(average * 1.15);
  });

  it('坐至瓶頸時修為剛好等於需求', () => {
    const save = living(run(born(5, { ...neutral, roots: ['fire'], upgrades: throughout }), { type: 'sitUntilFull' }));
    expect(save.life).toMatchObject({ cultivation: 100, settledMonths: 0 });
  });

  it('不修改傳入的存檔，相同存檔得到相同結果', () => {
    const save = born(9);
    const copy = structuredClone(save);
    const first = act(save, { type: 'sit', months: 12 });
    expect(save).toEqual(copy);
    expect(act(copy, { type: 'sit', months: 12 })).toEqual(first);
  });

  it('壽元警示時會中斷久坐，壽盡則進入結算', () => {
    const start = born(2, { ...neutral, roots: ['metal', 'wood', 'water', 'fire', 'earth'], lifespanMonths: 16 * 12 + 65, upgrades: throughout });
    const warned = living(run(start, { type: 'sitUntilFull' }));
    expect(warned.life.lifespanWarned).toBe(true);
    expect(remainingMonths(warned.life)).toBe(60);
    const ended = run(warned, { type: 'sitUntilFull' });
    expect(ended.phase === 'settlement' && ended.settlement.endingId).toBe('peaceful');
  });

  it('築基後靜養也會自動增長修為', () => {
    const save = born(4, { ...neutral, stage: 3, maxStage: 3 });
    expect(living(run(save, { type: 'rest' })).life.cultivation).toBeGreaterThan(0);
  });
});

describe('靜養', () => {
  it('心境回復有上限，並能治癒經脈受損', () => {
    const save = born(6, { ...neutral, afflictions: [{ id: 'meridian', restMonthsLeft: 12 }] });
    const rested = living(run(save, ...Array.from({ length: 5 }, () => ({ type: 'rest' }) as const)));
    expect(rested.life.attributes.mood).toBe(8);
    expect(rested.life.afflictions).toEqual([]);
    const sitting = living(run(save, { type: 'sit', months: 12 }));
    expect(sitting.life.afflictions).toHaveLength(1);
  });
});

describe('突破', () => {
  const ready = (stage: number, seed: number, change = {}) =>
    born(seed, { ...neutral, roots: ['fire', 'wood', 'water'], stage, maxStage: stage, cultivation: requiredCultivation(stage), lifespanMonths: 5000, ...change });
  const failWith = (id: string, stage = 2, change = {}) =>
    search((seed) => {
      const before = ready(stage, seed, change);
      const result = act(before, { type: 'breakthrough' });
      return result.outcome?.consequence?.id === id ? { before, ...result } : undefined;
    });

  it('修為未滿不能突破', () => {
    expect(() => act(born(1), { type: 'breakthrough' })).toThrow('尚未達到突破條件');
  });

  it('實際成功率與預覽一致，大境界要先勝過心魔', () => {
    const { life } = ready(2, 0);
    const expected = previewBreakthrough(life).rate * demonWinRate(life, 1000);
    const total = 4000;
    let wins = 0;
    for (let seed = 0; seed < total; seed++) {
      if (act(ready(2, seed), { type: 'breakthrough' }).outcome?.type === 'success') wins += 1;
    }
    expect(wins / total).toBeCloseTo(expected, 1);
  }, 20_000);

  it('修為圓滿後打坐會沉澱，提高成功率並花費壽元，到上限為止', () => {
    const save = ready(2, 1);
    const year = living(run(save, { type: 'sit', months: 12 }));
    expect(year.life.ageMonths).toBe(save.life.ageMonths + 12);
    expect(previewBreakthrough(year.life).rate - previewBreakthrough(save.life).rate).toBeCloseTo(0.06);
    const most = living(run(year, { type: 'sitUntilFull' }));
    expect(most.life.settledMonths).toBe(30);
    expect(previewBreakthrough(most.life).rate - previewBreakthrough(save.life).rate).toBeCloseTo(0.15);
    expect(() => act(most, { type: 'sit', months: 1 })).toThrow('修為已滿，打坐無益');
  });

  it('成功率達到上限就不能再沉澱', () => {
    const save = ready(1, 1, { roots: ['fire'], attributes: { insight: 5, mood: 5, luck: 5 } });
    const most = living(run(save, { type: 'sitUntilFull' }));
    expect(previewBreakthrough(most.life).rate).toBeCloseTo(0.95);
    expect(most.life.settledMonths).toBeLessThan(30);
    expect(() => act(most, { type: 'sit', months: 1 })).toThrow();
  });

  it('只有打坐會沉澱，突破後不論成敗都歸零', () => {
    expect(living(run(ready(2, 1), { type: 'rest' })).life.settledMonths).toBe(0);
    for (const type of ['success', 'failure']) {
      const save = search((seed) => {
        const result = act(ready(2, seed, { settledMonths: 30 }), { type: 'breakthrough' });
        return result.outcome?.type === type ? living(result.save) : undefined;
      });
      expect(save.life.settledMonths).toBe(0);
    }
  });

  it('築基成功會提高壽元上限一百年', () => {
    const save = search((seed) => {
      const result = act(ready(2, seed), { type: 'breakthrough' });
      return result.outcome?.type === 'success' ? living(result.save) : undefined;
    });
    expect(save.life.stage).toBe(3);
    expect(save.life.lifespanMonths).toBe(5000 + 1200);
    expect(save.life.cultivation).toBe(0);
  });

  it('失敗會損失修為與一點心境', () => {
    const save = search((seed) => {
      const result = act(ready(0, seed), { type: 'breakthrough' });
      return result.outcome?.type === 'failure' ? living(result.save) : undefined;
    });
    expect(save.life.cultivation).toBeGreaterThanOrEqual(60);
    expect(save.life.cultivation).toBeLessThanOrEqual(80);
    expect(save.life.attributes.mood).toBe(4);
  });

  it('靈根受損會多一種五行靈根，五靈根與特殊靈根不會觸發', () => {
    expect(rootGrade(living(failWith('rootDamage').save).life.roots).id).toBe('quad');
    for (const roots of [['sword'], ['metal', 'wood', 'water', 'fire', 'earth']]) {
      for (let seed = 0; seed < 800; seed++) {
        const { outcome } = act(ready(2, seed, { roots }), { type: 'breakthrough' });
        expect(outcome?.consequence?.id).not.toBe('rootDamage');
      }
    }
  });

  it('修為盡廢跌回練氣前期，回到原境界後加成消失', () => {
    const fallen = living(failWith('lostCultivation', 2).save);
    expect(fallen.life).toMatchObject({ stage: 0, cultivation: 0, maxStage: 2 });
    let save = { ...fallen, life: { ...fallen.life, upgrades: throughout } };
    while (save.life.stage < 2) {
      expect(save.life.afflictions.some((a) => a.id === 'lostCultivation')).toBe(true);
      const next = run(save, { type: save.life.cultivation >= requiredCultivation(save.life.stage) ? 'breakthrough' : 'sitUntilFull' });
      save = living(next);
    }
    expect(save.life.afflictions.some((a) => a.id === 'lostCultivation')).toBe(false);
  });

  it('壽元大損讓剩餘壽元減半', () => {
    const { save, before } = failWith('lostLifespan');
    const { life } = living(save);
    expect(remainingMonths(life)).toBe(Math.floor((before.life.lifespanMonths - life.ageMonths) / 2));
  });

  it('身死道消直接結算，至少拿到保底點數', () => {
    const { save, outcome } = failWith('daoDeath');
    expect(outcome?.type).toBe('death');
    expect(save.phase === 'settlement' && save.settlement).toMatchObject({ endingId: 'deviationDeath', total: 5 });
    expect(save.meta.severeSeen).toContain('daoDeath');
  });

  it('閉關途中壽盡算壽終正寢', () => {
    const { save, outcome } = act(ready(2, 1, { lifespanMonths: 16 * 12 + 10 }), { type: 'breakthrough' });
    expect(outcome?.type).toBe('death');
    expect(save.phase === 'settlement' && save.settlement.endingId).toBe('peaceful');
  });

  it('築基圓滿是目前的終點，可以閉門終老', () => {
    const save = ready(LAST_STAGE, 1);
    expect(() => act(save, { type: 'breakthrough' })).toThrow();
    expect(() => act(save, { type: 'sit', months: 1 })).toThrow();
    expect(run(save, { type: 'awaitEnd' }).phase).toBe('settlement');
  });
});

describe('輪迴結算', () => {
  it('依境界、結局、靈根與成就給點，首次獎勵不重複', () => {
    const change = { roots: ['fire', 'wood'], stage: 3, maxStage: 3, ageMonths: 2399, lifespanMonths: 2400 };
    const first = run(born(1, change), { type: 'sit', months: 1 });
    expect(first.phase === 'settlement' && first.settlement.total).toBe(10 + 20 + 2 + 10);
    const again = living(run(first, { type: 'nextLife' }, { type: 'reincarnate' }));
    Object.assign(again.life, change);
    const second = run(again, { type: 'sit', months: 1 });
    expect(second.phase === 'settlement' && second.settlement.total).toBe(30);
    expect(second.meta).toMatchObject({ lives: 2, points: 72 });
  });

  it('早早歸隱是棄道從凡，晚年歸隱是隱居山林', () => {
    const early = run(born(1), { type: 'retire' });
    expect(early.phase === 'settlement' && early.settlement).toMatchObject({ endingId: 'mortal', total: 5 });
    const late = run(born(1, { ageMonths: 1100, lifespanMonths: 1200 }), { type: 'retire' });
    expect(late.phase === 'settlement' && late.settlement.endingId).toBe('hermit');
  });

  it('輪迴五世解鎖成就', () => {
    let save = newSave(8);
    for (let i = 0; i < 5; i++) {
      save = run(save, { type: 'reincarnate' }, { type: 'retire' }, { type: 'nextLife' });
    }
    expect(save.meta.achievements).toContain('lives5');
  });
});

it('每個出身都能被抽到', () => {
  const seen = new Set(Array.from({ length: 400 }, (_, seed) => living(act(newSave(seed), { type: 'reincarnate' }).save).life.originId));
  expect(seen.size).toBe(origins.length);
});
