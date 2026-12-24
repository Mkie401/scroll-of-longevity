import { describe, expect, it } from 'vitest';
import { takeElixir } from '../src/core/alchemy';
import { byId, elixirs, goods, pills, sects } from '../src/core/data';
import { emptyCollection, isCollected } from '../src/core/collection';
import { newSave } from '../src/core/game';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import type { Save } from '../src/core/types';
import { RELIC_GRADE, gradeOfPill } from '../src/ui/item-grade';
import { born, living, run } from './helpers';

describe('圖鑑', () => {
  it('得到的東西當下就記，失去後與下一世仍在', () => {
    const save = born(1);
    save.life.knownArts.push('galeStep');
    save.life.gear.owned.push('greenSteel');
    save.life.pills.push('barrier');
    save.life.plates.push('guardPlate');
    const held = living(run(save, { type: 'rename', name: '甲' }));
    expect(held.meta.collection).toMatchObject({ arts: expect.arrayContaining(['galeStep']), gear: ['greenSteel'], pills: ['barrier'], plates: ['guardPlate'] });
    held.life.pills = [];
    const next = run(held, { type: 'retire' }, { type: 'nextLife' }, { type: 'reincarnate' });
    expect(next.meta.collection.gear).toContain('greenSteel');
    expect(next.meta.collection.pills.filter((id) => id === 'barrier')).toHaveLength(1);
    expect(isCollected(next.meta, 'gear', 'greenSteel')).toBe(true);
    expect(isCollected(next.meta, 'arts', 'mirrorHeart')).toBe(false);
  });

  it('投胎自帶的技法也算，當場服下的丹藥也算', () => {
    const save = born(1);
    expect(save.meta.collection.skills).toEqual(expect.arrayContaining(save.life.knownSkills));
    takeElixir(save, new Rng(1), byId(elixirs, 'gather'));
    expect(save.meta.collection.pills).toEqual(['gather']);
    expect(goods.some(({ elixir }) => elixir)).toBe(true);
  });

  it('行動途中喪命，那一刻手上的東西照樣記下', () => {
    const save = born(1);
    save.life.heirlooms.push('crowEmber');
    expect(run(save, { type: 'retire' }).meta.collection.heirlooms).toEqual(['crowEmber']);
  });
});

describe('品階', () => {
  it('每一種丹藥都有品階的稱呼，且不與飾品混淆', () => {
    for (const pill of pills) expect(gradeOfPill(pill)).toBeLessThan(RELIC_GRADE);
  });
});

describe('第 28 版存檔', () => {
  const older = (save: Save) => {
    const old = JSON.parse(JSON.stringify(save));
    old.version = 27;
    delete old.meta.collection;
    return old;
  };

  it('從手上的東西與往事補起圖鑑', () => {
    const save = born(2);
    save.life.gear.owned.push('greenSteel');
    const old = older(save);
    Object.assign(old.meta, {
      unlockedWildArts: ['mirrorHeart'], unlockedWildSkills: ['diceSword'], sectsJoined: ['taibai'], lastSkill: 'fireball',
      marked: { kind: 'gear', id: 'greenSteel' }, keptByPainter: { kind: 'pill', id: 'goldenPill' },
    });
    const { collection } = parseSave(JSON.stringify(old)).meta;
    expect(collection.arts).toEqual(expect.arrayContaining(['mirrorHeart', ...save.life.knownArts]));
    expect(collection.skills).toEqual(expect.arrayContaining(['diceSword', 'fireball', byId(sects, 'taibai').skills[0], ...save.life.knownSkills]));
    expect(collection).toMatchObject({ gear: ['greenSteel'], pills: ['goldenPill'] });
    expect(parseSave(JSON.stringify(older(newSave(1)))).meta.collection).toEqual(emptyCollection());
  });

  it('結算畫面的舊存檔從遺物補起', () => {
    const save = born(2);
    const old = older(run(save, { type: 'retire' }));
    old.settlement.keepsakes = [{ kind: 'gear', id: 'greenSteel' }];
    expect(parseSave(JSON.stringify(old)).meta.collection.gear).toEqual(['greenSteel']);
  });

  it('擋下查無此物或重複的圖鑑', () => {
    for (const skills of [['nothing'], ['fireball', 'fireball'], null]) {
      const save = JSON.parse(JSON.stringify(newSave(1)));
      save.meta.collection.skills = skills;
      expect(() => parseSave(JSON.stringify(save))).toThrow();
    }
  });
});
