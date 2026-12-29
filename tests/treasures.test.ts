import { describe, expect, it } from 'vitest';
import { canUseSkill, skillSlots } from '../src/core/arts';
import { simulateBattle, type Fighter } from '../src/core/battle';
import { byId, laws, locations, minions, sects, skills, treasureRules, treasures, type LawId } from '../src/core/data';
import { playerFighter } from '../src/core/fighter';
import { act } from '../src/core/game';
import { demonFighter } from '../src/core/inner-demon';
import { gradeOf, naturalRoots, rootDrawback, rootMultiplier, rootName } from '../src/core/life';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { whyCannotJoin } from '../src/core/sect';
import { settle } from '../src/core/settlement';
import { canGraft, offerTreasure, treasureChance } from '../src/core/treasure-offer';
import type { Life, LivingSave } from '../src/core/types';
import { born, living, run } from './helpers';

const offered = (ids: string[], change: Partial<Life> = {}) => born(1, { treasureOffer: ids, ...change });
const claim = (save: LivingSave, id: string | null, option?: string) => living(run(save, { type: 'claimTreasure', id, ...(option && { option }) }));
const took = (id: string, change: Partial<Life> = {}, option?: string) => claim(offered([id], change), id, option);

describe('異寶的出現', () => {
  it('五座秘境各有歸屬，沒遇上就累積機率，遇上後歸零', () => {
    const { chance } = treasureRules;
    expect(treasureChance({ treasureMisses: 0 })).toBe(chance.base);
    expect(treasureChance({ treasureMisses: 100 })).toBe(1);
    const tower = locations.find(({ realm }) => realm === 'tower')!.id;
    let offers = 0;
    for (let seed = 0; seed < 400; seed++) {
      const save = born(1, { location: tower });
      save.meta.treasureMisses = 1;
      offerTreasure(save, new Rng(seed * 7919));
      if (save.life.treasureOffer) offers += 1;
      expect(save.meta.treasureMisses).toBe(save.life.treasureOffer ? 0 : 2);
      if (save.life.treasureOffer) expect(save.life.treasureOffer).toEqual(['tribulationWood', 'skyLetter']);
    }
    expect(offers / 400).toBeCloseTo(chance.base + chance.step, 1);
  });

  it('登頂問天塔會真的走到異寶，取捨之前不能做別的事', () => {
    let save = living(run(born(1, { location: 'tower', stage: 3, maxStage: 3, lifespanMonths: 9000 }), { type: 'delve' }));
    save.meta.treasureMisses = 9;
    for (let i = 0; i < 40 && save.life.delve; i++) {
      Object.assign(save.life.delve, { vigor: 4 });
      if (save.life.encounter) save.life.encounter.strength = 0.01;
      save = living(run(save, save.life.encounter ? { type: 'fight' } : { type: 'explore', index: 0 }));
    }
    expect(save.life.treasureOffer).toEqual(['tribulationWood', 'skyLetter']);
    expect(save.meta.relics).toHaveLength(1);
    expect(parseSave(JSON.stringify(save))).toEqual(save);
    expect(() => act(save, { type: 'sit', months: 1 })).toThrow('異寶當前');
    expect(() => claim(save, 'millet')).toThrow('沒有這件');
    const empty = claim(save, null);
    expect(empty.life).toMatchObject({ treasureOffer: null, treasures: [] });
    const kept = claim(save, 'skyLetter');
    expect(kept.life.treasures).toEqual(['skyLetter']);
    expect(kept.meta.collection.treasures).toEqual(['skyLetter']);
    expect(parseSave(JSON.stringify(kept))).toEqual(kept);
  });
});

describe('附生靈根', () => {
  it('保留原有靈根，得到基礎技法、天賦與代價，也能拜入相合的宗門', () => {
    const plain = born(1, { roots: ['fire', 'wood'], stage: 3, maxStage: 3 });
    const { life } = took('frostSoul', { roots: ['fire', 'wood'], stage: 3, maxStage: 3 });
    expect(life).toMatchObject({ roots: ['fire', 'wood', 'ice'], graft: 'ice' });
    expect(naturalRoots(life)).toEqual(['fire', 'wood']);
    expect(rootName(life)).toBe('火木．雙靈根，附生冰');
    const basic = skills.find(({ starter, element }) => starter && element === 'ice')!;
    expect(life.knownSkills).toContain(basic.id);
    expect(canUseSkill(life, basic)).toBe(true);
    expect(gradeOf(life)).toEqual(gradeOf(plain.life));
    expect(rootMultiplier(life)).toBeGreaterThanOrEqual(rootMultiplier(plain.life));
    expect(rootDrawback(life)?.combat).toBeDefined();
    expect(playerFighter(life).elements).toEqual(['fire', 'wood']);
    expect(whyCannotJoin(plain.life, byId(sects, 'lingshuang'))).not.toBe(whyCannotJoin(life, byId(sects, 'lingshuang')));
  });

  it('已附生或無靈根的人改為煉入肉身，得到專屬能力', () => {
    for (const item of treasures.filter(({ graft }) => graft)) {
      for (const change of [{ roots: [] }, { roots: ['fire', item.graft === 'ice' ? 'sword' : 'ice'], graft: item.graft === 'ice' ? 'sword' : 'ice' }]) {
        const save = offered([item.id], change);
        expect(canGraft(save.life, item)).toBe(false);
        const after = claim(save, item.id);
        expect(after.life).toMatchObject({ roots: change.roots, embodied: [item.id], treasures: [item.id] });
        expect(playerFighter(after.life).passives).toContainEqual(item.body!.passive);
        expect(parseSave(JSON.stringify(after))).toEqual(after);
      }
    }
  });

  it('本命就是同一種靈根時淬成天靈根，已是天靈根才煉入肉身', () => {
    const { life } = took('frostSoul', { roots: ['ice'] });
    expect(rootName(life)).toBe('天冰靈根');
    expect(life.embodied).toEqual([]);
    expect(took('frostSoul', { roots: ['ice'], heavenly: true }).life.embodied).toEqual(['frostSoul']);
  });

  it('第一版試玩的存檔仍讀得進來', () => {
    const old = JSON.parse(JSON.stringify(took('frostSoul', { roots: ['fire'] })));
    old.version = 29;
    delete old.life.embodied;
    expect(parseSave(JSON.stringify(old)).version).toBe(38);
  });

  it('結算不把附生的靈根算成底蘊，存檔擋下不合理的附生', () => {
    const save = took('frostSoul', { roots: ['fire'] });
    expect(settle(structuredClone(save.life), save.meta, 'lifespan')).toMatchObject({ roots: ['fire', 'ice'], graft: 'ice', heavenly: false });
    const broken = structuredClone(save);
    broken.life.graft = 'sword';
    expect(() => parseSave(JSON.stringify(broken))).toThrow();
  });
});

describe('海市靈泉', () => {
  it('去掉選定的一種靈根，用不了的技法一併卸下', () => {
    const basic = skills.find(({ starter, element }) => starter && element === 'water')!.id;
    const save = offered(['mirageSpring'], { roots: ['fire', 'water', 'wood'], knownSkills: [basic] });
    save.life.loadout.skills = [basic];
    const { life } = claim(save, 'mirageSpring', 'water');
    expect(life.roots).toEqual(['fire', 'wood']);
    expect(life.loadout.skills).toEqual([]);
    expect(rootMultiplier(life)).toBeGreaterThan(rootMultiplier(save.life));
    expect(() => claim(save, 'mirageSpring', 'metal')).toThrow('用不上');
  });

  it('單靈根淬成天靈根，特殊靈根同時免去代價；附生的那種洗不掉', () => {
    const fire = took('mirageSpring', { roots: ['fire'] }, 'fire');
    expect(rootName(fire.life)).toBe('天火靈根');
    expect(rootMultiplier(fire.life)).toBe(1.8);
    expect(parseSave(JSON.stringify(fire))).toEqual(fire);
    const ice = took('mirageSpring', { roots: ['ice'] }, 'ice').life;
    expect(rootName(ice)).toBe('天冰靈根');
    expect(rootDrawback(ice)).toBeUndefined();
    expect(() => took('mirageSpring', { roots: ['fire', 'ice'], graft: 'ice' }, 'ice')).toThrow('用不上');
    expect(() => took('mirageSpring', { roots: [] }, 'fire')).toThrow('用不上');
  });
});

describe('黃粱枕、問天帖與引魂燈', () => {
  const doom = (save: LivingSave) => act({ ...save, life: { ...save.life, encounter: { enemyId: 'bandit', stage: 11, strength: 5, deadly: true } } }, { type: 'fight' });

  it('黃粱枕保命一次後碎去，圖鑑仍記得；有人相救時先不用', () => {
    const save = took('millet');
    const { save: after, battle } = doom(save);
    expect(battle).toMatchObject({ rescued: true });
    expect(battle!.rescue).toContain('黃粱');
    expect(living(after).life.treasures).toEqual([]);
    expect(after.meta.collection.treasures).toEqual(['millet']);
    expect(doom(living(after)).save.phase).toBe('settlement');
    save.life.flags = ['ally'];
    expect(living(doom(save).save).life).toMatchObject({ treasures: ['millet'], flags: [] });
  });

  it('問天帖多一格技法', () => {
    const { life } = took('skyLetter');
    expect(skillSlots(life)).toBe(skillSlots({ ...life, treasures: [] }) + 1);
  });

  it('引魂燈的燈靈開場就在，與丹靈各自重新凝聚', () => {
    const self = playerFighter(took('soulLamp').life);
    expect(self.passives).toContainEqual({ companion: 'lampSpirit' });
    const report = simulateBattle(self, playerFighter(born(2).life), new Rng(1));
    expect(JSON.stringify(report.opening.minions)).toContain('lampSpirit');
    expect(byId(minions, 'lampSpirit').ethereal).toBeFalsy();
  });
});

describe('殘界法印', () => {
  const base = (): Fighter => playerFighter(born(3, { stage: 15, maxStage: 15, roots: ['fire'] }).life);
  const wins = (a: Fighter, b: Fighter, total = 200) => Array.from({ length: total }, (_, i) => simulateBattle(a, b, new Rng(i * 977))).filter(({ winner }) => winner === 'player').length / total;

  it('四條法則擇一，心魔學不去', () => {
    const { life } = took('lawSeal', {}, 'karmaMirror');
    expect(life.imprint).toBe('karmaMirror');
    expect(playerFighter(life).imprint).toBe('karmaMirror');
    expect(demonFighter(life).imprint).toBeUndefined();
    expect(() => took('lawSeal', {}, 'nothing')).toThrow('用不上');
  });

  it('只落在對手身上', () => {
    const tough = { ...base(), stats: { ...base().stats, hp: base().stats.hp * 8 } };
    const thunder = simulateBattle({ ...tough, imprint: 'thunderCountdown' }, tough, new Rng(1));
    const bolts = thunder.rounds.flatMap(({ number, lines }) => lines.filter(({ action }) => action.type === 'thunder').map((line) => [number, line.hit?.target]));
    expect(bolts.slice(0, 2)).toEqual([[3, 'enemy'], [6, 'enemy']]);
    const dry = simulateBattle({ ...tough, imprint: 'qiDrought' }, tough, new Rng(1));
    const drained = dry.rounds.flatMap(({ lines }) => lines.filter(({ action }) => action.type === 'ailment' && action.status === 'drought').map(({ hit }) => hit?.target));
    expect(new Set(drained)).toEqual(new Set(['enemy']));
    expect(dry.field).toMatchObject({ laws: [], imprint: 'qiDrought' });
  });

  it('場上已有同一條法則時不會疊加', () => {
    const tough = { ...base(), stats: { ...base().stats, hp: base().stats.hp * 8 } };
    const report = simulateBattle({ ...tough, imprint: 'qiDrought' }, { ...tough, laws: ['qiDrought'] }, new Rng(1));
    const plain = simulateBattle(tough, { ...tough, laws: ['qiDrought'] }, new Rng(1));
    expect(report.rounds.at(-1)!.lines.at(-1)!.hp).toEqual(plain.rounds.at(-1)!.lines.at(-1)!.hp);
  });

  it('有法印不會比沒有差', () => {
    const plain = wins(base(), base());
    for (const { id } of laws) expect(wins({ ...base(), imprint: id as LawId }, base())).toBeGreaterThanOrEqual(plain - 0.02);
  });
});
