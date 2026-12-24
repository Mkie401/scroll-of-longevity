import { describe, expect, it } from 'vitest';
import { previewBreakthrough } from '../src/core/breakthrough';
import { boostedStats, simulateBattle, type Fighter } from '../src/core/battle';
import { byId, innateSkills, legacyPhysiques, origins, physiqueGrades, physiqueRules, physiques, routes, skills, talents, type Passive } from '../src/core/data';
import { act, newSave } from '../src/core/game';
import { monthlyGain, requirementOf, stageStats } from '../src/core/life';
import { drawPhysiques, isMatched, physiquePassive } from '../src/core/physique';
import { inflict } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { requiredCultivation } from '../src/core/stages';
import { activeTalents } from '../src/core/fighter';
import type { Life } from '../src/core/types';
import { born, living, outdated, run } from './helpers';

const offered = (id: string, change = {}) => born(1, { physiqueDraw: { options: [id], redraws: 0 }, ...change });
const life = (physique: string | null, change: Partial<Life> = {}) => born(1, { originId: 'orphan', roots: ['fire'], physique, attributes: { insight: 5, mood: 5, luck: 5 }, ...change }).life;

describe('體質資料', () => {
  it('共十二種，依使用者的表格；只管防禦、氣血與壽元，不碰攻擊與修練', () => {
    const allowed = ['stats', 'regen', 'poisonImmune', 'dotImmune', 'senseGuard', 'steadfast'];
    expect(physiques.map(({ name }) => name)).toEqual([
      '磐石靈體', '長青靈體', '通明靈體', '先天劍骨', '真龍寶體', '百毒不侵體', '不滅戰體', '天生道體', '枯榮道體', '混沌無垢體', '太初輪迴體', '鴻蒙不朽體',
    ]);
    expect(physiqueGrades.map(({ name }) => name)).toEqual(['靈體', '聖體', '道體', '混沌']);
    for (const { name, passive, innate, routes: suited } of physiques) {
      expect(Object.keys(passive).filter((key) => !allowed.includes(key)), name).toEqual([]);
      expect(Object.keys(passive.stats ?? {}).filter((key) => ['attack', 'spirit'].includes(key)), name).toEqual([]);
      expect(innate?.effects.some((e) => e.type === 'damage') ?? false, name).toBe(false);
      suited.forEach((id) => byId(routes, id));
    }
  });

  it('移入體質的四種永遠不當出身', () => {
    const moved = ['先天劍骨', '天生道體', '真龍寶體', '通明靈體', '劍胎', '龍族後裔', '靈台天成'];
    expect(origins.filter(({ name }) => moved.includes(name))).toEqual([]);
  });

  it('每個品階都有體質，抽到的三種不重複，機率接近設定', () => {
    const rng = new Rng(7);
    const counts = new Map<string, number>();
    for (let i = 0; i < 4000; i++) {
      const drawn = drawPhysiques(rng);
      expect(new Set(drawn).size).toBe(physiqueRules.choices);
      const { grade } = physiques.find((p) => p.id === drawn[0])!;
      counts.set(grade, (counts.get(grade) ?? 0) + 1);
    }
    for (const { id, weight } of physiqueGrades) expect((counts.get(id) ?? 0) / 40).toBeCloseTo(weight, -1);
  });
});

describe('抽選與重抽', () => {
  it('投胎時給三種體質，選定後不能再換', () => {
    const { save } = act(newSave(3), { type: 'reincarnate' });
    const { options } = living(save).life.physiqueDraw!;
    expect(options).toHaveLength(3);
    const other = physiques.find((p) => !options.includes(p.id))!;
    expect(() => run(save, { type: 'choosePhysique', id: other.id })).toThrow();
    const chosen = living(run(save, { type: 'choosePhysique', id: options[1]! }));
    expect(chosen.life).toMatchObject({ physique: options[1], physiqueDraw: null });
    expect(() => run(chosen, { type: 'choosePhysique', id: options[0]! })).toThrow();
    expect(() => run(chosen, { type: 'redrawPhysique' })).toThrow();
  });

  it('第一次重抽免費，之後花費輪迴點數，次數有限', () => {
    let save = offered('bedrock');
    save = living(run(save, { type: 'redrawPhysique' }));
    expect(save.life.physiqueDraw!.redraws).toBe(1);
    expect(save.meta.points).toBe(0);
    expect(() => run(save, { type: 'redrawPhysique' })).toThrow('輪迴點數不足');
    save.meta.points = 100;
    save = living(run(save, { type: 'redrawPhysique' }, { type: 'redrawPhysique' }, { type: 'redrawPhysique' }));
    expect(save.meta.points).toBe(100 - 5 - 10 - 20);
    expect(() => run(save, { type: 'redrawPhysique' })).toThrow('不能再重抽');
  });
});

describe('體質的效果', () => {
  it('壽元倍率只影響餘下的日子，心境在覺醒時提高', () => {
    const dao = living(run(offered('bornDao', { ageMonths: 200, lifespanMonths: 1200, birthMood: 5, attributes: { insight: 5, mood: 5, luck: 5 } }), { type: 'choosePhysique', id: 'bornDao' }));
    expect(dao.life).toMatchObject({ lifespanMonths: 900, birthMood: 8, attributes: { mood: 8 } });
  });

  it('路線相合時加成放大，代價不變', () => {
    const studying = (physique: string, art: string | null, equipped: string[] = []) =>
      life(physique, { stage: 6, loadout: { art, second: null, formation: null, skills: equipped } });
    expect(physiquePassive(studying('undyingBody', null))!.stats).toEqual({ hp: 0.3, qi: -0.15 });
    expect(physiquePassive(studying('undyingBody', 'jingangArt'))!.stats!.hp).toBeCloseTo(0.39);
    expect(physiquePassive(studying('undyingBody', 'jingangArt'))!.stats!.qi).toBe(-0.15);
    const matched = (id: string, art: string | null, equipped?: string[]) => isMatched(studying(id, art, equipped), byId(physiques, id));
    expect([matched('swordBone', 'taibaiArt'), matched('swordBone', 'canjianArt'), matched('swordBone', null, ['swordQi']), matched('swordBone', 'lieyangArt')]).toEqual([true, true, true, false]);
    // 魔修看宗門的正魔，召喚系看流派
    expect([matched('witherDao', 'xueshaArt'), matched('witherDao', 'dandingArt'), matched('witherDao', 'taibaiArt')]).toEqual([true, true, false]);
    expect(matched('chaosPure', null)).toBe(true);
    expect(matched('bedrock', 'piledriving')).toBe(true);
  });

  it('突破：道體成功率較高、不會走火入魔；真龍與輪迴體大境界前要積累更多；輪迴體沒有重度後果', () => {
    const ready = (id: string | null, stage = 5) => life(id, { stage, cultivation: 9999 });
    expect(previewBreakthrough(ready('bornDao')).rate - previewBreakthrough(ready(null)).rate).toBeCloseTo(0.15);
    expect(requirementOf(ready('trueDragon'))).toBe(528);
    expect(requirementOf(ready('samsara'))).toBe(552);
    expect(requirementOf(ready('samsara', 4))).toBe(requiredCultivation(4));
    expect(requirementOf(ready('samsara', 11))).toBe(requiredCultivation(11));
    expect(previewBreakthrough(ready('samsara')).severity.severe).toBe(0);
    expect(previewBreakthrough(ready(null)).severity.severe).toBeGreaterThan(0);
    const dao = born(1, { physique: 'bornDao' });
    expect(inflict(dao, new Rng(1), 'deviation')).toContain('免去走火入魔');
    expect(dao.life.afflictions).toEqual([]);
  });

  it('混沌無垢體前兩個大境界打坐較慢', () => {
    const ratio = (stage: number) => monthlyGain(life('chaosPure', { stage })) / monthlyGain(life(null, { stage }));
    expect(ratio(0)).toBeCloseTo(0.85);
    expect(ratio(3)).toBeLessThan(1);
    expect(ratio(6)).toBe(1);
  });
});

describe('體質的神通', () => {
  const dummy = (change: Partial<Fighter> = {}): Fighter => ({
    name: '木人', stats: stageStats(6), elements: ['fire'], skills: [], passives: [], realm: 2, luck: 5, attackName: '拳掌', ...change,
  });
  /** 以某種體質上場，只留體質的效果 */
  const embody = (id: string, change: Partial<Fighter> = {}): Fighter => {
    const { innate, trait, passive, fixed } = byId(physiques, id);
    return dummy({
      name: '主角', passives: [passive, fixed, trait?.passive].filter((p) => p !== undefined),
      ...(innate && { innates: [{ skill: byId(innateSkills, innate.id), when: innate.when, below: innate.below }] }), ...change,
    });
  };
  const fight = (a: Fighter, b: Fighter, seed = 1) => simulateBattle(a, b, new Rng(seed));
  const linesOf = (a: Fighter, b: Fighter, seed = 1) => fight(a, b, seed).rounds.flatMap((round) => round.lines);
  const strong = { stats: stageStats(6, {}, 1.4) };

  it('每種主動的神通每場只施展一次，不計入熟練度', () => {
    for (const { id, innate } of physiques) {
      if (!innate) continue;
      const casts = linesOf(embody(id), dummy(strong), 3).filter(({ action }) => action.type === 'skill' && action.skillId === innate.id);
      expect(casts.length, id).toBeLessThanOrEqual(1);
      if (innate.when === 'opening') expect(casts, id).toHaveLength(1);
    }
    expect(boostedStats(embody('everlasting')).hp).toBe(Math.round(stageStats(6).hp * 1.45));
  });

  it('劍氣護體：護盾先於氣血承受傷害，擊破時反擊一次', () => {
    const { rounds, maxHp } = fight(embody('swordBone'), dummy(strong));
    const lines = rounds.flatMap((round) => round.lines);
    expect(lines[0]!.statuses.player.find(({ id }) => id === 'shield')!.count).toBe(Math.round(maxHp.player * 0.15));
    const broken = lines.findIndex(({ text }) => text.includes('應聲碎裂'));
    expect(lines.slice(0, broken).every(({ hp }) => hp.player === maxHp.player)).toBe(true);
    expect(lines.filter(({ text }) => text.includes('護盾碎成滿天劍氣'))).toHaveLength(1);
    expect(lines[broken + 1]!.text).toContain('護盾碎成滿天劍氣');
  });

  it('丈六金身與輪迴映照在氣血跌破的當下發動', () => {
    const drop = (id: string, below: number, mark: string) => {
      const { rounds, maxHp } = fight(embody(id), dummy({ stats: stageStats(6, { hp: 3 }, 1.2) }), 2);
      const lines = rounds.flatMap((round) => round.lines);
      const at = lines.findIndex(({ hp }) => hp.player < maxHp.player * below);
      expect(at, id).toBeGreaterThan(0);
      expect(lines[at + 1]!.text).toContain(mark);
      return { before: lines[at]!, after: lines[at + 1]! };
    };
    drop('undyingBody', 0.3, '丈六金身');
    const { before, after } = drop('samsara', 0.2, '輪迴映照');
    expect(after.hp.player).toBeGreaterThan(before.hp.player);
  });

  it('道心清明：前兩回合不受任何負面狀態', () => {
    const plague = dummy({ skills: ['venomSwarm', 'petrify', 'soulLock'].map((id) => byId(skills, id)), passives: [{ attackPoison: 1, ember: { power: 0.1, rounds: 2 } }] });
    const { rounds } = fight(embody('bornDao'), plague, 4);
    expect(rounds.slice(0, 2).flatMap((r) => r.lines).every(({ statuses }) => statuses.player.every(({ good }) => good))).toBe(true);
    expect(rounds.slice(2).flatMap((r) => r.lines).some(({ statuses }) => statuses.player.some(({ good }) => !good))).toBe(true);
  });

  it('歲月替死：致命傷後回復四成，戰後扣去餘下壽元兩成', () => {
    expect(fight(embody('witherDao'), dummy(strong)).fated).toBe(true);
    const save = born(1, { physique: 'witherDao', roots: ['fire'], stage: 6, maxStage: 6, ageMonths: 1000, lifespanMonths: 6000, encounter: { enemyId: 'rogue', stage: 6, strength: 5, deadly: false } });
    const { save: after, battle } = act(save, { type: 'fight' });
    expect(living(after).life.lifespanMonths).toBe(5000);
    expect(battle!.notes.join()).toContain('歲月替死耗去壽元');
  });

  it('萬法不侵：每四回合化去一次技法的傷害；境界壓制減半', () => {
    const { rounds } = fight(embody('chaosPure'), dummy({ skills: [{ ...byId(skills, 'swordQi'), cooldown: 0, qiCost: 0 }] }));
    const spared = rounds.filter((round) => round.lines.some(({ text }) => text.includes('萬法不侵'))).map(({ number }) => number);
    expect(spared.slice(0, 2)).toEqual([1, 5]);
    const hp = (passives: Passive[]) => fight(dummy({ passives, realm: 1 }), dummy()).maxHp.player / stageStats(6).hp;
    expect(hp([])).toBeCloseTo(0.85, 2);
    expect(hp([{ realmGuard: 0.5 }])).toBeCloseTo(0.925, 2);
  });

  it('不朽道軀：第四回合起疊加，滿五層後免疫控制，灼燒與中毒無效', () => {
    const { rounds } = fight(embody('everlasting'), dummy({ stats: stageStats(6, { hp: 9, attack: 0.6 }), skills: ['fireball', 'boneVenom'].map((id) => byId(skills, id)) }));
    const layers = rounds.map((round) => round.lines.at(-1)!.statuses.player.find(({ id }) => id === 'ascend')?.count ?? 0);
    expect(layers.slice(0, 10)).toEqual([0, 0, 0, 1, 2, 3, 4, 5, 5, 5]);
    expect(rounds.flatMap((r) => r.lines).every(({ statuses }) => !statuses.player.some(({ id }) => ['burn', 'poison'].includes(id)))).toBe(true);
  });

  it('通明靈體減少神識傷害，也較不易受控制', () => {
    const cast = (skill: string, passive: Passive, count: (text: string, amount: number) => number) => Array.from({ length: 400 }, (_, seed) => {
      const line = linesOf(dummy({ skills: [byId(skills, skill)] }), dummy({ passives: [passive] }), seed).find(({ action, side }) => side === 'player' && action.type === 'skill')!;
      return count(line.text, line.hit?.amount ?? 0);
    }).reduce((a, b) => a + b);
    const hurt = (passive: Passive) => cast('mindSpike', passive, (_, amount) => amount);
    const held = (passive: Passive) => cast('petrify', passive, (text) => Number(text.includes('陷入石化')));
    expect(hurt({ senseGuard: 0.3 }) / hurt({})).toBeCloseTo(0.7, 1);
    expect(held({ steadfast: 0.25 }) / held({})).toBeCloseTo(0.75, 1);
  });

  it('藥王脈提高破境丹藥的效果', () => {
    const rate = (id: string | null) => previewBreakthrough(life(id, { stage: 2, cultivation: 9999, roots: ['fire', 'wood', 'water'] }), 'foundationPill').factors.find(({ label }) => label === '丹藥')!.value;
    expect(rate('venomProof') / rate(null)).toBeCloseTo(1.2);
  });
});

describe('舊存檔的體質', () => {
  it('改版前的體質都換成現有的一種，壽元不變；還沒選定的重新抽', () => {
    expect(Object.keys(legacyPhysiques)).toHaveLength(23);
    for (const [old, successor] of Object.entries(legacyPhysiques)) {
      const save = born(1, { physique: 'bedrock', lifespanMonths: 2000 });
      const text = JSON.stringify(outdated({ ...save, life: { ...save.life, physique: old } }, 12));
      expect(living(parseSave(text)).life).toMatchObject({ physique: successor, lifespanMonths: 2000 });
    }
    const undecided = born(1);
    const text = JSON.stringify(outdated({ ...undecided, life: { ...undecided.life, physiqueDraw: { options: ['stoneBone', 'greatSun', 'tortoise'], redraws: 1 } } }, 12));
    const { options, redraws } = living(parseSave(text)).life.physiqueDraw!;
    expect(options.every((id) => physiques.some((p) => p.id === id))).toBe(true);
    expect(redraws).toBe(1);
  });
});

describe('靈根天賦', () => {
  it('每種靈根都有進攻天賦，愈駁雜單項愈淡', () => {
    expect(talents).toHaveLength(9);
    const fire = (roots: string[]) => activeTalents(born(1, { roots }).life).find((t) => t.root === 'fire')!.passive.elementDamage!.fire!;
    expect(fire(['fire'])).toBeGreaterThan(fire(['fire', 'wood']));
    expect(fire(['fire', 'wood'])).toBeGreaterThan(fire(['fire', 'wood', 'water', 'metal', 'earth']));
  });
});
