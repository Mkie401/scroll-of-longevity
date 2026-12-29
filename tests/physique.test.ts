import { describe, expect, it } from 'vitest';
import { previewBreakthrough } from '../src/core/breakthrough';
import { whyCannotTake } from '../src/core/alchemy';
import { canUseSkill, skillSlots } from '../src/core/arts';
import { simulateBattle, type BattleLine, type Fighter } from '../src/core/battle';
import { bodyConsequences, byId, locations, gearItems, innateSkills, legacyPhysiques, origins, physiqueGrades, physiqueRules, physiques, renamedPhysiques, routes, sects, skills, talents, type Passive } from '../src/core/data';
import { act, newSave } from '../src/core/game';
import { describePassive } from '../src/core/gear';
import { auraOf, devouredBonus, requirementOf, rootMultiplier, stageStats } from '../src/core/life';
import { foesMet, isOpenTo, travelMonths } from '../src/core/map';
import { masteryLevel } from '../src/core/mastery';
import { drawPhysiques, freshBody, isMatched, physiquePassive } from '../src/core/physique';
import { applyEffects, inflict } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { requiredCultivation } from '../src/core/stages';
import { advanceMonth } from '../src/core/time';
import { isCornered } from '../src/core/travel';
import { innateText } from '../src/ui/physique-view';
import { hasStatusIcon } from '../src/ui/status-icon';
import { activeTalents, readyInnate, type BattleResult } from '../src/core/fighter';
import type { Life } from '../src/core/types';
import { born, living, outdated, run, search } from './helpers';

const offered = (id: string, change = {}) => born(1, { physiqueDraw: { options: [id], redraws: 0 }, ...change });
const life = (physique: string | null, change: Partial<Life> = {}) => born(1, { originId: 'orphan', roots: ['fire'], physique, attributes: { insight: 5, mood: 5, luck: 5 }, ...change }).life;

describe('體質資料', () => {
  it('共二十六種，品階與路線都對得上', () => {
    const count = (grade: string) => physiques.filter((p) => p.grade === grade).length;
    expect(['spirit', 'saint', 'dao', 'chaos'].map(count)).toEqual([8, 8, 5, 5]);
    expect(physiqueGrades.map(({ name }) => name)).toEqual(['靈體', '聖體', '道體', '混沌']);
    for (const { routes: suited } of physiques) suited.forEach((id) => byId(routes, id));
    const schools = new Set(routes.flatMap(({ elements }) => elements));
    sects.forEach(({ id }) => expect(routes.some((route) => route.sects.includes(id)), id).toBe(true));
    expect(schools.size).toBe(routes.flatMap(({ elements }) => elements).length);
  });

  it('說明寫得出每一種體質的加成、神通與代價', () => {
    for (const physique of physiques) expect(innateText(physique) + describePassive(physique.passive), physique.name).not.toMatch(/undefined|NaN/);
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
    let save = offered('stoneBone');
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
    const dao = living(run(offered('innateDao', { ageMonths: 200, lifespanMonths: 1200, birthMood: 5, attributes: { insight: 5, mood: 5, luck: 5 } }), { type: 'choosePhysique', id: 'innateDao' }));
    expect(dao.life).toMatchObject({ lifespanMonths: 200 + Math.round(1000 * byId(physiques, 'innateDao').lifespanFactor), birthMood: 8, attributes: { mood: 8 } });
  });

  it('路線相合時加成放大，代價不變；不拘路線的不放大', () => {
    const studying = (physique: string, art: string | null, equipped: string[] = []) =>
      life(physique, { stage: 6, loadout: { art, second: null, formation: null, domain: null, skills: equipped, conditions: {} } });
    expect(physiquePassive(studying('mysticSpirit', null))!.stats).toEqual({ qi: 0.25, defense: 0.15, hp: -0.1 });
    const matchedStats = physiquePassive(studying('mysticSpirit', 'lieyangArt'))!.stats!;
    expect(matchedStats.qi).toBeCloseTo(0.325);
    expect(matchedStats.hp).toBe(-0.1);
    const matched = (id: string, art: string | null, equipped?: string[]) => isMatched(studying(id, art, equipped), byId(physiques, id));
    expect([matched('innateSword', 'taibaiArt'), matched('innateSword', 'canjianArt'), matched('innateSword', null, ['swordQi']), matched('innateSword', 'lieyangArt')]).toEqual([true, true, true, false]);
    expect([matched('darkYin', 'xueshaArt'), matched('darkYin', 'dandingArt')]).toEqual([true, false]);
    expect(matched('weaponlessDao', 'jingangArt')).toBe(false);
  });

  it('突破：道體較易、不打心魔也不走火入魔；真龍大境界前要積累更多；鴻蒙不傷肉身', () => {
    const ready = (id: string | null, stage = 5) => life(id, { stage, cultivation: 9999 });
    expect(previewBreakthrough(ready('innateDao')).rate - previewBreakthrough(ready(null)).rate).toBeCloseTo(byId(physiques, 'innateDao').traits.breakthroughBonus!);
    expect(requirementOf(ready('trueDragon'))).toBe(528);
    expect(requirementOf(ready('trueDragon', 4))).toBe(requiredCultivation(4));
    expect(requirementOf(ready('primordialImmaculate', 4))).toBe(Math.round(requiredCultivation(4) * byId(physiques, 'primordialImmaculate').traits.cultivationReqFactor!));
    const dao = born(1, { physique: 'innateDao', stage: 5, cultivation: 9999 });
    expect(inflict(dao, new Rng(1), 'deviation')).toContain('免去走火入魔');
    expect(act(dao, { type: 'breakthrough' }).outcome!.battle).toBeUndefined();
    const months = (id: string | null) => previewBreakthrough(ready(id)).months[1];
    expect(months('coldMoon')).toBe(Math.round(months(null) * 1.2));
    for (let seed = 0; seed < 40; seed++) {
      const save = born(seed + 1, { physique: 'hongmengImmortal', stage: 5, cultivation: 9999 });
      const { outcome } = act(save, { type: 'breakthrough' });
      expect(bodyConsequences).not.toContain(outcome!.consequence?.id);
    }
  });

  it('修練倍率、靈氣與運氣可以被體質鎖定', () => {
    const locked = byId(physiques, 'primordialImmaculate').traits.lockRootMultiplier;
    expect([['fire'], ['fire', 'wood', 'water']].map((roots) => rootMultiplier(life('primordialImmaculate', { roots })))).toEqual([locked, locked]);
    expect(auraOf(life('heavenScorned', { location: 'qixia' }))).toBe(1);
    const scorned = living(run(offered('heavenScorned'), { type: 'choosePhysique', id: 'heavenScorned' }));
    expect(scorned.life.attributes.luck).toBe(1);
    applyEffects(scorned, new Rng(1), [{ type: 'attribute', id: 'luck', value: 3 }]);
    expect(scorned.life.attributes.luck).toBe(1);
  });

  it('天忌劫體可越境一個大境界，秘境仍照門檻', () => {
    const at = (stage: number, physique: string | null = 'heavenScorned') => life(physique, { stage, location: stage < 3 ? 'village' : 'city', sect: null });
    expect([travelMonths(at(2, null), 'city'), travelMonths(at(5, null), 'quicksand')]).toEqual([null, null]);
    expect([travelMonths(at(0), 'city'), travelMonths(at(3), 'quicksand'), travelMonths(at(5), 'quicksand')]).not.toContain(null);
    // 每次只跨一個大境界
    expect([travelMonths(at(2), 'quicksand'), travelMonths(at(5), 'whiteSand')]).toEqual([null, null]);
    for (const place of locations.filter(({ kind }) => kind === 'secretRealm')) {
      expect(isOpenTo(at(place.minStage - 1), place), place.name).toBe(false);
      expect(isOpenTo(at(place.minStage), place), place.name).toBe(true);
    }
    // 對手照當地的境界，不會遷就來者
    expect(foesMet(at(5), byId(locations, 'quicksand'))![0]).toBe(6);
    const moved = living(run(born(1, { physique: 'heavenScorned', stage: 5, location: 'city' }), { type: 'move', to: 'sandCity' }));
    expect(moved.life.location).toBe('sandCity');
  });

  it('苦行不受丹藥，幽冥不受療傷藥，無器不能穿戴', () => {
    const save = born(1, { physique: 'ascetic', medicines: ['gather', 'nourish'], pills: ['foundationPill'], stage: 2, cultivation: 9999 });
    expect(whyCannotTake(save.life, 'gather')).toBe('體質不受此藥');
    expect(() => act(save, { type: 'breakthrough', pill: 'foundationPill' })).toThrow();
    save.life.physique = 'netherSpirit';
    save.life.cultivation = 0;
    expect([whyCannotTake(save.life, 'nourish'), whyCannotTake(save.life, 'gather')]).toEqual(['體質不受此藥', null]);
    const { id, slot } = gearItems[0]!;
    const bare = born(1, { physique: 'weaponlessDao', gear: { owned: [id], worn: { sword: null, robe: null, treasure: null } } });
    expect(() => act(bare, { type: 'wear', slot, id })).toThrow('留不住外物');
  });

  it('混沌無垢：不拘靈根，多一格技法，不犯門規', () => {
    const plain = life(null, { stage: 6 });
    const pure = life('primordialImmaculate', { stage: 6 });
    const ice = skills.find((s) => s.element === 'ice')!;
    expect([canUseSkill(plain, ice), canUseSkill(pure, ice)]).toEqual([false, true]);
    expect(skillSlots(pure)).toBe(skillSlots(plain) + 1);
  });

  it('鴻蒙不能逃，同門比試也不能認輸，但可以收手', () => {
    const foe = { enemyId: 'rogue', stage: 0, strength: 1, deadly: true };
    expect(() => act(born(1, { physique: 'hongmengImmortal', encounter: foe }), { type: 'avoid' })).toThrow('躲不開');
    for (const kind of ['tournament', 'quota'] as const) {
      const bout = { ...foe, deadly: false, kind };
      expect(() => act(born(1, { physique: 'hongmengImmortal', encounter: bout }), { type: 'avoid' })).toThrow('躲不開');
      expect(isCornered(life(null, { encounter: bout }))).toBe(false);
    }
    expect(isCornered(life('hongmengImmortal', { encounter: { ...foe, kind: 'prison' } }))).toBe(false);
  });

  it('噬道：死鬥得勝累積屬性並吃飽，太久不勝會反噬；閉關不計', () => {
    const { hungerMonthsLimit: limit } = byId(physiques, 'ruinsDevourer').traits;
    const save = born(1, { physique: 'ruinsDevourer', stage: 3, encounter: { enemyId: 'rogue', stage: 0, strength: 0.1, deadly: true }, bodyState: { ...freshBody(), hungry: 10 } });
    const won = living(act(save, { type: 'fight' }).save);
    expect(won.life.bodyState).toMatchObject({ hungry: 0, devoured: 1 });
    expect(devouredBonus(won.life)).toBeCloseTo(byId(physiques, 'ruinsDevourer').traits.deadlyWinPermanentAllStats!);
    const starving = born(1, { physique: 'ruinsDevourer', cultivation: 0, lifespanMonths: 3000, bodyState: { ...freshBody(), hungry: limit! } });
    advanceMonth(starving, new Rng(1), 'seclusion');
    expect(starving.life.lifespanMonths).toBe(3000);
    advanceMonth(starving, new Rng(1), 'rest');
    expect(starving.life.lifespanMonths).toBeLessThan(3000);
  });

  it('太初輪迴：帶著上一世的技法，死鬥落敗回到戰前一次', () => {
    const birth = offered('primordialSamsara', { roots: ['fire'], knownSkills: ['fireball'], ageMonths: 200, lifespanMonths: 1200 });
    birth.meta.lastSkill = 'swordQi';
    const woken = living(run(birth, { type: 'choosePhysique', id: 'primordialSamsara' }));
    expect(masteryLevel(woken.life, 'swordQi')).toBe(2);
    expect(canUseSkill(woken.life, byId(skills, 'swordQi'))).toBe(true);
    woken.life.encounter = { enemyId: 'rogue', stage: 6, strength: 5, deadly: true };
    const { save: back, battle } = act(woken, { type: 'fight' });
    expect(battle!.rewound).toBe(true);
    expect(living(back).life).toMatchObject({ lifespanMonths: 200 + 750, encounter: { enemyId: 'rogue' }, bodyState: { rewound: 1 } });
    expect(masteryLevel(living(back).life, 'swordQi')).toBe(1);
    expect(act(back, { type: 'fight' }).save.phase).toBe('settlement');
  });

  it('祭命：開戰前獻出壽元換取戰力，不獻就沒有', () => {
    const vow = byId(physiques, 'lifeOffering').vow!;
    const save = born(1, { physique: 'lifeOffering', ageMonths: 200, lifespanMonths: 1400, encounter: { enemyId: 'rogue', stage: 0, strength: 1, deadly: false } });
    const cast = (battle: BattleResult) => battle.report.rounds[0]!.lines.some(({ action }) => action.type === 'skill' && action.skillId === 'lifeOfferingInnate');
    const offeredFight = act(save, { type: 'fight', offer: true });
    expect(living(offeredFight.save).life.lifespanMonths).toBe(1400 - Math.max(vow.minYears * 12, Math.floor(1200 * vow.ratio)));
    expect([cast(offeredFight.battle!), cast(act(save, { type: 'fight' }).battle!)]).toEqual([true, false]);
  });
});

describe('體質的神通', () => {
  const dummy = (change: Partial<Fighter> = {}): Fighter => ({
    name: '木人', stats: stageStats(6), elements: ['fire'], skills: [], passives: [], realm: 2, luck: 5, attackName: '拳掌', ...change,
  });
  /** 以某種體質上場，只留體質的效果 */
  const embody = (id: string, change: Partial<Fighter> = {}): Fighter => {
    const { innate, passive, fixed } = byId(physiques, id);
    return dummy({ name: '主角', stage: 6, passives: [passive, ...fixed], ...(innate && { innates: [readyInnate(innate)] }), ...change });
  };
  const fight = (a: Fighter, b: Fighter, seed = 1) => simulateBattle(a, b, new Rng(seed));
  const linesOf = (a: Fighter, b: Fighter, seed = 1) => fight(a, b, seed).rounds.flatMap((round) => round.lines);
  const strong = { stats: stageStats(6, {}, 1.4) };
  const castsOf = (lines: BattleLine[], id: string) => lines.filter(({ action, side }) => side === 'player' && action.type === 'skill' && action.skillId === id);

  it('二十六種體質都打得完，開戰的神通恰好施展一次', () => {
    const foe = dummy({ ...strong, stage: 6, skills: ['fireball', 'boneVenom', 'petrify'].map((id) => byId(skills, id)), passives: [{ damage: 0.1 }] });
    for (const { id, innate } of physiques) {
      for (let seed = 0; seed < 5; seed++) {
        const lines = linesOf(embody(id), foe, seed);
        expect(lines.every(({ hp, qi }) => [hp.player, hp.enemy, qi.player, qi.enemy].every((v) => Number.isFinite(v) && v >= 0)), id).toBe(true);
        if (innate?.when === 'opening') expect(castsOf(lines, innate.id), id).toHaveLength(1);
        for (const { statuses } of lines) for (const s of [...statuses.player, ...statuses.enemy]) expect(hasStatusIcon(s.id), s.id).toBe(true);
      }
    }
  });

  it('劍氣護體擊破時反擊一次；靈幕以靈力計，不反擊', () => {
    const { rounds, maxHp } = fight(embody('innateSword'), dummy(strong));
    const lines = rounds.flatMap((round) => round.lines);
    expect(lines[0]!.statuses.player.find(({ id }) => id === 'shield')!.count).toBe(Math.round(maxHp.player * 0.15));
    const broken = lines.findIndex(({ text }) => text.includes('應聲碎裂'));
    expect(lines.slice(0, broken).every(({ hp }) => hp.player === maxHp.player)).toBe(true);
    expect(lines.filter(({ text }) => text.includes('護盾碎成滿天劍氣'))).toHaveLength(1);
    const mystic = fight(embody('mysticSpirit'), dummy(strong));
    expect(mystic.rounds[0]!.lines[0]!.statuses.player.find(({ id }) => id === 'shield')!.count).toBe(Math.round(mystic.maxQi.player * 0.3));
    expect(mystic.rounds.flatMap((r) => r.lines).some(({ text }) => text.includes('護盾碎成滿天劍氣'))).toBe(false);
  });

  it('天雷附不上護盾與護身；焚血每回合自損但不會因此倒下', () => {
    const shield = { ...byId(innateSkills, 'innateSwordInnate') };
    const thunder = embody('skyThunder', { innates: [{ skill: shield, when: 'opening' }] });
    thunder.passives.push({ ward: true });
    expect(linesOf(thunder, dummy(strong)).every(({ statuses }) => !statuses.player.some(({ id }) => id === 'shield' || id === 'ward'))).toBe(true);
    const idle = dummy({ stats: stageStats(6, { attack: 0.01, hp: 50, defense: 9 }) });
    const bleeding = linesOf(embody('bloodFrenzy'), idle).filter(({ text }) => text.includes('血煞沸騰'));
    expect(bleeding.length).toBeGreaterThan(10);
    expect(bleeding.every(({ hp }) => hp.player > 0)).toBe(true);
  });

  it('道心清明：前兩回合不受任何負面狀態', () => {
    const plague = dummy({ skills: ['venomSwarm', 'petrify', 'soulLock'].map((id) => byId(skills, id)), passives: [{ attackPoison: 1, ember: { power: 0.1, rounds: 2 } }] });
    const { rounds } = fight(embody('innateDao'), plague, 4);
    expect(rounds.slice(0, 2).flatMap((r) => r.lines).every(({ statuses }) => statuses.player.every(({ good }) => good))).toBe(true);
    expect(rounds.slice(2).flatMap((r) => r.lines).some(({ statuses }) => statuses.player.some(({ good }) => !good))).toBe(true);
  });

  it('歲月替死：致命傷後回復四成，戰後扣去餘下壽元兩成', () => {
    expect(fight(embody('witherBloomDao'), dummy(strong)).fated).toBe(true);
    const save = born(1, { physique: 'witherBloomDao', roots: ['fire'], stage: 6, maxStage: 6, ageMonths: 1000, lifespanMonths: 6000, encounter: { enemyId: 'rogue', stage: 6, strength: 5, deadly: false } });
    // 點到為止的比試不會發動
    expect(act(save, { type: 'fight' }).battle!.report.fated).toBe(false);
    save.life.encounter!.deadly = true;
    save.life.encounter!.strength = 1.1;
    const { save: after, battle } = search((seed) => {
      const result = act({ ...save, rng: seed }, { type: 'fight' });
      return result.battle!.report.fated && result.save.phase === 'life' ? result : undefined;
    });
    expect(living(after).life.lifespanMonths).toBe(5000);
    expect(battle!.notes.join()).toContain('歲月替死耗去壽元');
  });

  it('血肉重塑：最多兩次，每次震暈對手，不耗壽元', () => {
    const report = fight(embody('hongmengImmortal'), dummy(strong));
    const reborn = report.rounds.flatMap((r) => r.lines).filter(({ text }) => text.includes('一縷生機不肯散去'));
    expect(reborn).toHaveLength(2);
    expect(reborn.every(({ text }) => text.includes('木人陷入暈眩'))).toBe(true);
    expect(report.fated).toBe(false);
  });

  it('因果倒懸：跌破門檻時回復氣血並反還傷害', () => {
    const { rounds, maxHp } = fight(embody('primordialSamsara'), dummy({ stats: stageStats(6, { hp: 3 }, 1.2) }), 2);
    const lines = rounds.flatMap((round) => round.lines);
    const at = lines.findIndex(({ hp }) => hp.player < maxHp.player * 0.25);
    expect(lines[at + 1]!.text).toContain('因果倒懸');
    expect(lines[at + 1]!.hp.player).toBeGreaterThan(lines[at]!.hp.player);
    expect(lines[at + 1]!.hit!.amount).toBeGreaterThan(0);
  });

  it('引劫落雷：對手不弱於自己時劈對手，較弱時先劈自己；逆壓免去境界壓制', () => {
    const thunder = (stage: number) => linesOf(embody('heavenScorned'), dummy({ stage, realm: Math.floor(stage / 3), stats: stageStats(6, { hp: 5 }) })).filter(({ text }) => text.includes('引劫落雷') || text.includes('劈在自己身上'));
    expect(thunder(7)[0]!.text).toContain('引劫落雷');
    expect(thunder(5)[0]!.text).toContain('劈在自己身上');
    expect(fight(embody('heavenScorned', { realm: 1, stage: 5 }), dummy({ stage: 8 })).maxHp.player).toBe(stageStats(6).hp);
  });

  it('噬陰續命：對手陷入負面狀態時回復並疊加攻擊，最多五次', () => {
    const lines = linesOf(embody('netherSpirit', { passives: [{ attackPoison: 1 }] }), dummy({ stats: stageStats(6, { hp: 9 }) }));
    expect(castsOf(lines, 'netherSpiritInnate')).toHaveLength(5);
    expect(lines.at(-1)!.statuses.player.find(({ id }) => id.startsWith('attack'))!.name).toContain('30%');
  });

  it('歸墟竊法：照搬對手最耗靈力的技法，不耗自己的靈力', () => {
    const lines = linesOf(embody('ruinsDevourer'), dummy({ skills: [byId(skills, 'fireball')] }));
    expect(castsOf(lines, 'fireball')).toHaveLength(1);
    expect(lines.at(-1)!.qi.player).toBe(stageStats(6).qi);
  });

  it('逆脈：冷卻縮短但至少一回合，靈力耗盡以氣血施法', () => {
    const skill = { ...byId(skills, 'fireball'), cooldown: 2, qiCost: 0.5 };
    const wall = dummy({ stats: stageStats(6, { hp: 9, attack: 0.01 }) });
    const { rounds, maxHp } = fight(embody('reverseMeridian', { skills: [skill] }), wall);
    const used = rounds.filter((r) => castsOf(r.lines, 'fireball').length).map(({ number }) => number);
    expect(used.slice(0, 2)).toEqual([1, 3]);
    const paid = rounds.flatMap((r) => castsOf(r.lines, 'fireball')).find(({ qi }) => qi.player === 0)!;
    expect(paid.hp.player).toBeLessThan(maxHp.player * 0.95);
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

  it('藥王脈提高破境丹藥的效果，路線相合時再放大', () => {
    const rate = (id: string | null) => previewBreakthrough(life(id, { stage: 2, cultivation: 9999, roots: ['fire', 'wood', 'water'] }), 'foundationPill').factors.find(({ label }) => label === '丹藥')!.value;
    expect(rate('myriadAntidote') / rate(null)).toBeCloseTo(1.26);
  });
});

describe('舊存檔的體質', () => {
  it('兩次改版前的體質都換成現有的一種，壽元不變；還沒選定的重新抽', () => {
    expect(Object.keys(legacyPhysiques)).toHaveLength(23);
    for (const [old, successor] of Object.entries(legacyPhysiques)) {
      const save = born(1, { physique: 'stoneBone', lifespanMonths: 2000 });
      const text = JSON.stringify(outdated({ ...save, life: { ...save.life, physique: old } }, 12));
      expect(living(parseSave(text)).life).toMatchObject({ physique: renamedPhysiques[successor], lifespanMonths: 2000 });
    }
    for (const [old, successor] of Object.entries(renamedPhysiques)) {
      const save: any = JSON.parse(JSON.stringify(born(1, { lifespanMonths: 2000 })));
      save.version = 19;
      save.life.physique = old;
      delete save.life.bodyState;
      expect(living(parseSave(JSON.stringify(save))).life).toMatchObject({ physique: successor, lifespanMonths: 2000, bodyState: freshBody() });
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
