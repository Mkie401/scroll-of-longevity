import { describe, expect, it } from 'vitest';
import { applyConsequence, previewBreakthrough } from '../src/core/breakthrough';
import { activeArts, artLayer, canStudy, canUseSkill } from '../src/core/arts';
import { boostedStats, elementMultiplier, simulateBattle } from '../src/core/battle';
import { arts, balance, byId, consequences, elements, enemies, expeditions, map, realms, sects, skills, talents } from '../src/core/data';
import { act } from '../src/core/game';
import { combatStats, monthlyGain, rootMultiplier, stageStats } from '../src/core/life';
import { masteryLevel } from '../src/core/mastery';
import { learnableArts, learnableSkills } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { addMerit, freshStanding } from '../src/core/sect';
import { offersFor } from '../src/core/sect-hall';
import { requiredCultivation } from '../src/core/stages';
import { playerFighter } from '../src/core/fighter';
import { estimateWinRate } from '../src/core/travel';
import { parseSave } from '../src/core/save';
import type { Life, LivingSave } from '../src/core/types';
import { born, living, run, search } from './helpers';

const calm = { attributes: { insight: 5, mood: 5, luck: 5 }, originId: 'orphan', upgrades: {}, relics: [] };
const holding = (art: string | null, held: string[] = []) => ({ art, second: null, formation: null, domain: null, skills: held, conditions: {} });
const single = (root: string, change: Partial<Life> = {}) => born(1, { ...calm, roots: [root], ...change }).life;

describe('單靈根與特殊靈根', () => {
  it('特殊靈根平時較慢，主修相合的功法才快；單靈根不受影響', () => {
    const sect = byId(sects, 'taibai');
    const studying = (root: string, art: string, stage = 3) => rootMultiplier(single(root, { stage, knownArts: [art], loadout: holding(art) }));
    expect(rootMultiplier(single('sword'))).toBe(1.1);
    expect(studying('sword', sect.art)).toBe(1.6);
    expect(studying('sword', 'canjianArt')).toBe(1.6);
    expect(studying('sword', 'jiuxiaoArt')).toBe(1.1);
    // 練氣期還修不動鎮派功法
    expect(studying('sword', sect.art, 2)).toBe(1.1);
    expect(studying('fire', 'lieyangArt')).toBe(1.6);
  });

  it('單靈根剋制時傷害更高，受制時損失較少，只限自己出手', () => {
    const purity = playerFighter(single('fire')).purity!;
    expect(elementMultiplier('fire', ['metal'], purity)).toBeCloseTo(1.3);
    expect(elementMultiplier('fire', ['water'], purity)).toBeCloseTo(0.85);
    expect(playerFighter(born(1, { roots: ['fire', 'wood'] }).life).purity).toBeUndefined();
    expect(playerFighter(single('ice')).purity).toBeUndefined();
  });

  it('特殊靈根施展本屬性技法另有加成，其他靈根沒有', () => {
    const extra = (root: string) => {
      const talent = byId(talents, `${root}Root`).passive.elementDamage?.[root] ?? 0;
      return playerFighter(single(root, { physique: null })).passives.reduce((sum, { elementDamage }) => sum + (elementDamage?.[root] ?? 0), 0) - talent;
    };
    expect(['thunder', 'ice', 'poison', 'sword'].map(extra)).toEqual(Array(4).fill(expect.closeTo(0.1)));
    expect(extra('fire')).toBeCloseTo(0);
  });

  it('單靈根突破大境界多 5%，雷靈根少 5%，小境界不變', () => {
    const rate = (root: string, stage: number) => previewBreakthrough(single(root, { stage, cultivation: requiredCultivation(stage) })).rate;
    const base = (stage: number) => realms[Math.floor((stage + 1) / 3)]!.breakthroughRates[(stage + 1) % 3]!;
    expect(rate('fire', 5) - base(5)).toBeCloseTo(0.1);
    expect(rate('thunder', 5) - base(5)).toBeCloseTo(-0.02);
    expect(rate('ice', 5) - base(5)).toBeCloseTo(0.03);
    expect(rate('fire', 3) - base(3)).toBeCloseTo(0.05);
    expect(rate('thunder', 3) - base(3)).toBeCloseTo(0.03);
  });

  it('冰靈根氣血低一成，劍靈根防禦低一成半，每種特殊靈根都有代價', () => {
    const plain = combatStats(single('thunder', { stage: 6 }));
    expect(combatStats(single('ice', { stage: 6 })).hp / plain.hp).toBeCloseTo(0.9, 2);
    expect(combatStats(single('sword', { stage: 6 })).defense / plain.defense).toBeCloseTo(0.85, 1);
    expect(elements.every(({ special, drawback }) => special === Boolean(drawback))).toBe(true);
  });

  it('毒靈根在千蠱門以外的正派少得貢獻，花用不受影響', () => {
    const gain = (id: string, value: number, root = 'poison') => {
      const life = single(root, { stage: 3, sect: { id, rank: 0, merit: 50, totalMerit: 50, joinedAge: 200, ...freshStanding() } });
      addMerit(life, value);
      return life.sect!.merit - 50;
    };
    expect(gain('jingang', 40)).toBe(34);
    expect(gain('qiangu', 40)).toBe(40);
    expect(gain('wanhun', 40)).toBe(40);
    expect(gain('jingang', 40, 'fire')).toBe(40);
    expect(gain('jingang', -10)).toBe(-10);
  });
});

/** 觸發重度後果，並在破局奇遇中選一條路 */
function cripple(id: string, index: number, change: Partial<Life> = {}): LivingSave {
  const save = born(1, {
    ...calm, roots: ['sword'], stage: 6, maxStage: 6, knownArts: ['taibaiArt', 'galeStep'], knownSkills: ['swordQi', 'myriadSwords', 'woodenPuppet'],
    mastery: { swordQi: 600, myriadSwords: 300 }, loadout: holding('taibaiArt', ['swordQi', 'myriadSwords', 'woodenPuppet']), ...change,
  });
  applyConsequence(save.life, save.meta, new Rng(1), byId(consequences, id));
  return index < 0 ? save : living(run(save, { type: 'choose', index }));
}

describe('癱瘓與筋脈俱損', () => {
  it('突破大境界失敗時會遇上，並立刻進入破局奇遇，選定之前不能做別的事', () => {
    for (const { id, crippled } of consequences.filter((c) => c.crippled)) {
      const { save, outcome } = search((seed) => {
        const result = act(born(seed, { ...calm, roots: ['fire'], stage: 2, maxStage: 2, cultivation: requiredCultivation(2), lifespanMonths: 5000 }), { type: 'breakthrough' });
        return result.outcome?.consequence?.id === id ? result : undefined;
      });
      expect(outcome!.type).toBe('failure');
      expect(living(save).life.adventure).toBe(crippled!.relief);
      expect(() => act(save, { type: 'travel' })).toThrow('奇遇當前');
      expect(save.meta.severeSeen).toContain(id);
      expect(parseSave(JSON.stringify(save))).toEqual(save);
    }
  });

  it('同一世不會既癱瘓又筋脈俱損', () => {
    const save = cripple('paralysis', 0, { stage: 5, maxStage: 5 });
    for (let seed = 0; seed < 1500; seed++) {
      const { life } = save;
      const { outcome } = act({ ...save, rng: seed * 7919, life: { ...life, cultivation: requiredCultivation(5), lifespanMonths: 9000 } }, { type: 'breakthrough' });
      expect(outcome?.consequence?.crippled).toBeUndefined();
    }
  });

  it('每條路都送一門能立刻施展的技法與生效的功法，練氣期也一樣', () => {
    for (const id of ['paralysis', 'severed']) {
      for (const index of [0, 1]) {
        for (const stage of [2, 6]) {
          const { life } = cripple(id, index, { stage, maxStage: stage });
          expect(activeArts(life)).toHaveLength(1);
          expect(canUseSkill(life, byId(skills, life.loadout.skills[0]!))).toBe(true);
          expect(life.loadout.skills.every((skill) => canUseSkill(life, byId(skills, skill)))).toBe(true);
          expect(life.adventure).toBeNull();
        }
      }
    }
  });

  it('筋脈俱損只能走體修與魂修', () => {
    const save = cripple('severed', 0);
    const { life } = save;
    expect(life.loadout).toMatchObject({ art: 'piledriving', skills: ['crushingFist'] });
    const open = sects.filter(({ art }) => canStudy(life, byId(arts, art))).map(({ id }) => id);
    expect(open).toEqual(['jingang', 'wanhun']);
    expect(() => act(save, { type: 'equip', loadout: holding('taibaiArt') })).toThrow('殘軀修不了');
    expect(() => act(save, { type: 'equip', loadout: holding('piledriving', ['swordQi']) })).toThrow();
    expect([...learnableArts(life), ...learnableSkills(life)]).toEqual([]);
    const member = { ...life, sect: { id: 'taibai', rank: 2, merit: 999, totalMerit: 999, joinedAge: 200, ...freshStanding() } };
    expect(offersFor(member).find(({ id }) => id === 'oneSword')!.blocked).toBe('殘軀無法修習');
  });

  it('癱瘓後攻擊大降、神識加倍，仍可用神識、召喚與輔助技法', () => {
    const { life } = cripple('paralysis', 0);
    const can = (id: string) => canUseSkill(life, byId(skills, id));
    expect(['mindSpike', 'thoughtStorm', 'callPillSpirit', 'spiritBurst', 'woodenPuppet'].map(can)).toEqual([true, true, true, true, true]);
    expect(['swordQi', 'skySword', 'crushingFist'].map(can)).toEqual([false, false, false]);
    expect(life.loadout.skills).toEqual(['mindSpike', 'woodenPuppet']);
    const before = combatStats(life);
    const after = boostedStats(playerFighter(life));
    expect(after.attack).toBeLessThan(before.attack / 2);
    expect(after.spirit).toBeGreaterThan(before.spirit * 2);
  });

  it('舊技法的熟練度化去一半成為新技法的底子，境界高的人至少有相應的重數', () => {
    const { life } = cripple('severed', 0);
    expect(life.mastery).toEqual({ crushingFist: 450 });
    const novice = cripple('severed', 1, { mastery: {} }).life;
    expect(novice.mastery).toEqual({ soulBite: balance.relearn.floor[2] });
    expect(masteryLevel(novice, 'soulBite')).toBe(3);
    // 原本就會的體修技法留著，再加上化入的熟練度
    const monk = cripple('severed', 0, { knownSkills: ['crushingFist', 'swordQi'], mastery: { crushingFist: 700, swordQi: 900 }, loadout: holding(null) }).life;
    expect(monk.mastery).toEqual({ crushingFist: 1000 });
  });

  it('基礎功法從練氣修到元嬰，不會在別處學到', () => {
    const basics = arts.filter(({ basic }) => basic);
    expect(basics).toHaveLength(3);
    for (const art of basics) {
      expect([0, 3, 6, 9].map((stage) => artLayer(single('fire', { stage }), art))).toEqual([1, 2, 3, 4]);
      expect(learnableArts(single('fire'))).not.toContain(art);
    }
  });

  it('氣血低於四成時觸發向死而生', () => {
    const { life } = cripple('severed', 0);
    const enemy = { ...playerFighter(single('fire', { stage: 6 })), name: '木人', stats: stageStats(6, {}, 1.4) };
    const { rounds, maxHp } = simulateBattle(playerFighter(life), enemy, new Rng(3));
    const lines = rounds.flatMap((round) => round.lines);
    expect(lines.some(({ hp }) => hp.player < maxHp.player * 0.4)).toBe(true);
    for (const { hp, statuses } of lines) {
      expect(statuses.player.some(({ id }) => id === 'defiance')).toBe(hp.player < maxHp.player * 0.4);
    }
  });

  it('換了路仍有一戰之力，四條路的勝算都有原本的一半左右', () => {
    // 秘境的守關者與問天人強度另外調過，不算尋常敵人
    const { tower, maze, voyage } = expeditions;
    const wardens = [...[...tower.rooms, ...tower.answers].map(({ fight }) => fight), maze.boss, voyage.boss, ...map.secretRealm.floors].flatMap((foe) => foe?.enemyId ?? []);
    const foes = enemies.filter(({ id, sect, minRealm }) => !sect && minRealm <= 2 && !wardens.includes(id));
    const strength = (life: Life) => foes.reduce((sum, { id }) => sum + estimateWinRate(life, { enemyId: id, stage: 6, strength: 0.95, deadly: false }, 40), 0) / foes.length;
    const before = strength({ ...cripple('severed', -1).life, afflictions: [] });
    // 劍靈根的本屬性加成也隨舊技法一起失去，留一點餘地
    for (const id of ['paralysis', 'severed']) {
      for (const index of [0, 1]) expect(strength(cripple(id, index).life), `${id}${index}`).toBeGreaterThan(before * 0.47);
    }
  }, 20_000);

  it('以殘軀結嬰，活到壽終得「殘軀問道」', () => {
    const save = cripple('severed', 0, { stage: 8, maxStage: 8, lifespanMonths: 9000 });
    const risen = search((seed) => {
      const result = act({ ...save, rng: seed, life: { ...save.life, cultivation: requiredCultivation(8) } }, { type: 'breakthrough' });
      return result.outcome?.type === 'success' ? living(result.save) : undefined;
    });
    const end = run({ ...risen, life: { ...risen.life, ageMonths: risen.life.lifespanMonths - 1 } }, { type: 'sit', months: 1 });
    expect(end.phase === 'settlement' && end.settlement.endingId).toBe('unbroken');
  });

  it('修練速度不因殘軀再打折', () => {
    const { life } = cripple('severed', 0, { roots: ['fire'] });
    expect(monthlyGain(life)).toBeCloseTo(monthlyGain({ ...life, afflictions: [] }));
  });
});
