import { describe, expect, it } from 'vitest';
import { achievementPoints } from '../src/core/achievement-shop';
import { achievements, byId, origins, shopItems } from '../src/core/data';
import { act, newSave } from '../src/core/game';
import { IMMORTAL } from '../src/core/immortal';
import { redrawCost } from '../src/core/physique';
import { parseSave } from '../src/core/save';
import type { LivingSave, Meta, RerollKind } from '../src/core/types';
import { born, living, run, search } from './helpers';

const FULL = Object.fromEntries(shopItems.map(({ id, prices }) => [id, prices.length]));

/** 剛投胎，商店全買滿 */
function newborn(seed: number, change: Partial<Meta> = {}): LivingSave {
  const save = newSave(seed);
  Object.assign(save.meta, { achievements: achievements.map(({ id }) => id), shop: { ...FULL }, ...change });
  return living(run(save, { type: 'reincarnate' }));
}
const reroll = (save: LivingSave, kind: RerollKind) => living(run(save, { type: 'reroll', kind }));

describe('成就點與商店', () => {
  it('達成的成就給點，買東西扣點，點數不足或買滿都不能買', () => {
    expect(achievements.reduce((sum, { points }) => sum + points, 0)).toBe(137);
    const save = newSave(1);
    save.meta.achievements = ['mahayana'];
    expect(achievementPoints(save.meta)).toBe(5);
    const bought = run(save, { type: 'buyShopItem', id: 'keep' });
    expect(bought.meta.shop).toEqual({ keep: 1 });
    expect(achievementPoints(bought.meta)).toBe(0);
    expect(bought.meta.points).toBe(0);
    expect(() => run(bought, { type: 'buyShopItem', id: 'physique' })).toThrow('成就點不足');
    expect(() => run(bought, { type: 'buyShopItem', id: 'keep' })).toThrow('已經買滿了');
  });

  it('舊存檔已達成的成就補發點數，進行中的一世不能重骰', () => {
    const old = JSON.parse(JSON.stringify(born(1)));
    old.version = 42;
    old.meta.achievements = ['foundation', 'mahayana'];
    delete old.meta.shop;
    delete old.life.birth;
    const save = living(parseSave(JSON.stringify(old)));
    expect(achievementPoints(save.meta)).toBe(6);
    expect(save.life.birth).toBeNull();
    save.meta.shop = { roots: 3 };
    expect(() => parseSave(JSON.stringify(save))).toThrow('shop');
  });
});

describe('投胎重骰', () => {
  it('靈根重骰必定不同，天資、出身與抽到的體質都留著，次數用完為止', () => {
    let save = newborn(3);
    for (let i = 0; i < 3; i++) {
      const next = reroll(save, 'roots');
      expect(next.life.roots).not.toEqual(save.life.roots);
      expect(next.life.originId).toBe(save.life.originId);
      expect(next.life.attributes).toEqual(save.life.attributes);
      expect(next.life.name).toBe(save.life.name);
      expect(next.life.physiqueDraw!.options.filter((id) => id !== IMMORTAL)).toEqual(save.life.physiqueDraw!.options.filter((id) => id !== IMMORTAL));
      parseSave(JSON.stringify(next));
      save = next;
    }
    expect(() => reroll(save, 'roots')).toThrow('次數已盡');
  });

  it('天資重骰只動三項屬性；出身重骰照新出身重算，靈根不變', () => {
    const save = newborn(5);
    const next = reroll(save, 'attributes');
    expect(next.life.birthMood).toBe(next.life.attributes.mood);
    expect({ ...next.life, attributes: 0, birthMood: 0, birth: 0, log: 0 }).toEqual({ ...save.life, attributes: 0, birthMood: 0, birth: 0, log: 0 });
    const other = reroll(next, 'origin');
    expect(other.life.originId).not.toBe(save.life.originId);
    expect(other.life.roots).toEqual(save.life.roots);
    const { luck = 0 } = byId(origins, other.life.originId).attributes ?? {};
    expect(other.life.attributes.luck).toBe(Math.min(10, Math.max(1, other.life.birth!.rolls.luck + luck)));
  });

  it('沒買、已踏入仙途、指定的出身與鎖定的靈根都不能重骰', () => {
    expect(() => reroll(newborn(1, { shop: {} }), 'roots')).toThrow('次數已盡');
    const save = newborn(1);
    const chosen = living(run(save, { type: 'choosePhysique', id: save.life.physiqueDraw!.options[0]! }));
    expect(() => reroll(chosen, 'roots')).toThrow('已經踏入仙途');
    expect(() => reroll(living(run(save, { type: 'sit', months: 1 })), 'attributes')).toThrow('已經踏入仙途');
    expect(() => reroll(newborn(1, { destined: { id: 'halfYao', paid: 0 } }), 'origin')).toThrow('指定');
    const locked = newborn(1, { scenarios: ['scn_five_elements'], scenariosOn: ['scn_five_elements'] });
    expect(() => reroll(locked, 'roots')).toThrow('情境鎖定');
  });

  it('換掉出身時，線索與第一次拜入的宗門一併撤回，能再得到', () => {
    const save = newborn(1, { destined: { id: 'immortalBone', paid: 0 } });
    const [clue] = save.life.clues;
    expect(save.meta.clues).toContain(clue);
    const same = reroll(save, 'roots');
    expect(same.life.clues).toEqual([clue]);
    expect(same.meta.clues.filter((id) => id === clue)).toHaveLength(1);
    const heir = search((seed) => {
      const found = newborn(seed);
      return found.life.originId === 'youngMaster' ? found : undefined;
    });
    expect(heir.meta.sectsJoined).toHaveLength(1);
    const next = reroll(heir, 'origin');
    expect(next.meta.sectsJoined).toEqual([]);
    expect(next.life.sect).toBeNull();
  });

  it('改過的名字不會被重骰換掉', () => {
    const save = living(run(newborn(2), { type: 'rename', name: '李四' }));
    expect(reroll(reroll(save, 'origin'), 'roots').life.name).toBe('李四');
  });
});

describe('重抽體質', () => {
  it('商店多給免費次數，留一換二留住選中的那一種', () => {
    let save = newborn(4);
    const free = Array.from({ length: 4 }, () => {
      const cost = redrawCost(save.life, save.meta);
      const [first] = save.life.physiqueDraw!.options;
      save = living(act(save, { type: 'redrawPhysique', keep: first }).save);
      expect(save.life.physiqueDraw!.options[0]).toBe(first);
      expect(new Set(save.life.physiqueDraw!.options).size).toBe(save.life.physiqueDraw!.options.length);
      return cost;
    });
    expect(free).toEqual([0, 0, 0, 0]);
    expect(redrawCost(save.life, save.meta)).toBe(5);
  });

  it('沒買留一換二就不能留', () => {
    const save = newborn(4, { shop: {} });
    expect(() => run(save, { type: 'redrawPhysique', keep: save.life.physiqueDraw!.options[0] })).toThrow('不能留住');
  });
});
