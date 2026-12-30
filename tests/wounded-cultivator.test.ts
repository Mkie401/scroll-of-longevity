import { describe, expect, it } from 'vitest';
import { describeAdventure, isEligible, openChoices } from '../src/core/adventure';
import { simulateBattle, type BattleReport, type Fighter } from '../src/core/battle';
import { beatAt, nextBeat } from '../src/core/characters';
import { adventures, balance, byId, characters, gearItems, skills, tribulation, type Skill } from '../src/core/data';
import { playerFighter, payBattle, profileOf } from '../src/core/fighter';
import { act } from '../src/core/game';
import { describePassive, rollGear } from '../src/core/gear';
import { stirAbyss, tiesOf } from '../src/core/oarsman';
import { shelterOf } from '../src/core/comrade';
import { enemyFighter } from '../src/core/travel';
import { MASTERY_MAX, masteredSkill } from '../src/core/mastery';
import { applyEffects } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { freshStanding } from '../src/core/sect';
import type { SignatureRule } from '../src/core/signature-rules';
import { wardsFor } from '../src/core/tribulation';
import type { Life, LivingSave } from '../src/core/types';
import { hasStatusIcon } from '../src/ui/status-icon';
import { born, living, search } from './helpers';

const him = byId(characters, 'woundedCultivator');
const others = characters.filter(({ id }) => id !== him.id).flatMap(({ beats }) => beats.map(({ id }) => id));
const at = (location: string, stage: number, flags: string[] = [], change: Partial<Life> = {}) =>
  born(1, { location, stage, maxStage: stage, flags, adventures: [...others], stones: 5000, lifespanMonths: 24_000, ...change });
const meet = (...args: Parameters<typeof at>) => living(act(at(...args), { type: 'travel' }).save);
const pick = (save: LivingSave, label: string) => {
  const { index } = openChoices(save, byId(adventures, save.life.adventure!)).find(({ choice }) => choice.label.includes(label))!;
  return living(act(save, { type: 'choose', index }).save);
};
const settle = (save: LivingSave, won: boolean) => search((seed) => {
  const ready = structuredClone(save);
  ready.life.encounter!.strength = won ? 0.1 : 6;
  const { save: after, battle } = act({ ...ready, rng: seed * 7919 }, { type: 'fight' });
  return (battle!.report.winner === 'player') === won && after.phase === 'life' ? after : undefined;
}, 50);
const sect = (id: string): Partial<Life> => ({ sect: { id, rank: 1, merit: 500, totalMerit: 500, joinedAge: 200, ...freshStanding(), renown: 50 } });

describe('負傷魔修', () => {
  it('練氣：救他、搶釘、打輸、釘回去，各留下不同的關係；沒遇過就不再出現', () => {
    const save = meet('oldMine', 1);
    expect(save.life.adventure).toBe('wmMeet');
    const saved = pick(save, '止血');
    expect(saved.life.flags).toEqual(['wmMet', 'wmSaved']);
    expect(saved.meta.pages).toContain('wmNails');
    const duel = pick(save, '動手');
    expect(duel.life.encounter!.deadly).toBe(false);
    const robbed = pick(settle(duel, true), '收起');
    expect(robbed.life.gear.owned).toContain('rustyNail');
    expect(nextBeat(robbed, him)!.id).toBe('wmDebt');
    expect(nextBeat(pick(settle(duel, false), '走'), him)!.id).toBe('wmVine');
    expect(nextBeat(pick(save, '釘回去'), him)!.id).toBe('wmVine');
    for (const [place, stage] of [['vineVillage', 3], ['pineHunt', 6], ['seaEye', 9]] as const) expect(beatAt(at(place, stage))).toBeUndefined();
  });

  it('築基：取藤心或付壽元都學得餵魔；正派扣貢獻、魔道添惡名；拒絕什麼也沒有', () => {
    const visit = (change: Partial<Life> = {}) => meet('vineVillage', 3, ['wmMet', 'wmSaved'], change);
    expect(describeAdventure(visit(), byId(adventures, 'wmVine')).join('')).toContain('你的藥很苦');
    const won = (change: Partial<Life>) => pick(settle(pick(visit(change), '取藤心'), true), '枯藤').life;
    const righteous = won(sect('changqing'));
    expect(righteous.knownSkills).toContain('feedDemon');
    expect(righteous.sect!.merit).toBeLessThan(500);
    expect(righteous.infamy).toBe(0);
    const demonic = won(sect('xuesha'));
    expect(demonic.sect!.merit).toBe(500);
    expect(demonic.infamy).toBeGreaterThan(0);
    expect(won({}).knownSkills).toContain('feedDemon');
    const lost = pick(settle(pick(visit(), '取藤心'), false), '離開');
    expect(lost.life.knownSkills).not.toContain('feedDemon');
    const before = visit();
    const bled = pick(before, '壽元');
    expect(bled.life.lifespanMonths).toBe(before.life.lifespanMonths - 240);
    expect(bled.life.knownSkills).toContain('feedDemon');
    expect(pick(visit(), '不幫').life.knownSkills).not.toContain('feedDemon');
    for (const { life } of [lost, bled]) expect(nextBeat({ ...lost, life: { ...life, stage: 6 } }, him)!.id).toBe('wmPine');
  });

  it('搶過釘子：還釘、讓它咬一口都回到一般路線，拔劍取勝他便被吞掉', () => {
    const gear: Life['gear'] = { owned: ['rustyNail'], worn: { sword: null, robe: null, treasure: 'rustyNail' } };
    const save = meet('graves', 4, ['wmMet', 'wmNailed'], { gear, cultivation: 100 });
    expect(save.life.adventure).toBe('wmDebt');
    const returned = pick(save, '還給他').life;
    expect(returned.gear).toEqual({ owned: [], worn: { sword: null, robe: null, treasure: null } });
    const bitten = pick(save, '咬一口').life;
    expect(bitten.cultivation).toBeCloseTo(save.life.cultivation * 0.7);
    expect(bitten.gear.owned).toEqual(['rustyNail']);
    for (const life of [returned, bitten]) expect(nextBeat({ ...save, life: { ...life, stage: 6 } }, him)!.id).toBe('wmPine');
    const duel = pick(save, '拔劍');
    expect(duel.life.encounter!.deadly).toBe(true);
    const swallowed = pick(settle(duel, true), '看著');
    expect(beatAt({ ...swallowed, life: { ...swallowed.life, stage: 9, location: 'seaEye' } })!.id).toBe('wmMimic');
    // 船釘已經賣掉，就沒得還
    const sold = meet('graves', 4, ['wmMet', 'wmNailed']);
    expect(openChoices(sold, byId(adventures, 'wmDebt')).map(({ choice }) => choice.label)).toEqual(['拔劍', '讓它咬一口抵債']);
    // 一直沒有還，到了元嬰也一樣
    expect(beatAt(at('seaEye', 9, ['wmMet', 'wmNailed']))!.id).toBe('wmMimic');
    expect(beatAt(at('pineHunt', 6, ['wmMet', 'wmNailed']))).toBeUndefined();
  });

  it('金丹：每條路接到元嬰的哪一段；魔道弟子看到的是另一套說法', () => {
    const then = (save: LivingSave) => beatAt({ ...save, life: { ...save.life, stage: 9, location: 'seaEye' } })!.id;
    const save = meet('pineHunt', 6, ['wmMet'], sect('changqing'));
    expect(openChoices(save, byId(adventures, 'wmPine'))).toHaveLength(3);
    const lied = pick(save, '不是');
    expect(lied.life.sect!.merit).toBeLessThan(500);
    expect(lied.life.deeds).toHaveProperty('wmLied');
    expect(then(pick(settle(lied, true), '目送'))).toBe('wmLastNail');
    const hurt = pick(settle(lied, false), '傷口');
    expect(hurt.life.afflictions).not.toEqual([]);
    expect(then(hurt)).toBe('wmLastNail');
    expect(then(pick(save, '讓開路'))).toBe('wmLastNail');
    const hunt = pick(save, '圍上去');
    expect(then(pick(settle(hunt, false), '孩子'))).toBe('wmMimic');
    const won = settle(hunt, true);
    expect(then(pick(won, '了結'))).toBe('wmBoat');
    const handed = pick(won, '寒關城');
    expect(then(handed)).toBe('wmMimic');
    expect(handed.life.sect!.merit).toBeGreaterThan(pick(won, '了結').life.sect!.merit);
    const demon = meet('pineHunt', 6, ['wmMet'], sect('xuesha'));
    expect(describeAdventure(demon, byId(adventures, 'wmPine')).join('')).toContain('同門');
    const seized = pick(settle(pick(demon, '奪下'), true), '交給同門');
    expect(seized.life.infamy).toBeGreaterThan(0);
    expect(then(seized)).toBe('wmMimic');
  });

  it('你說不是：二十年後孩子長大了，不回答的話她會再來一次', () => {
    const save = born(1, { stage: 9, ageMonths: 6000, lifespanMonths: 24_000, stones: 5000, deeds: { wmLied: 6000 - 240 }, location: 'graves' });
    const event = byId(adventures, 'wmOrphan');
    expect(isEligible(save, event, { during: 'aftermath' })).toBe(true);
    save.life.adventure = 'wmOrphan';
    expect(pick(save, '不知道').life.attributes.mood).toBe(save.life.attributes.mood - 1);
    const quiet = pick(save, '不回答');
    quiet.life.ageMonths += 120;
    expect(isEligible(quiet, byId(adventures, 'wmOrphanDuel'), { during: 'return' })).toBe(true);
    const owned = pick(save, '「知道');
    owned.life.ageMonths += 1200;
    expect(isEligible(owned, byId(adventures, 'wmOrphanDuel'), { during: 'return' })).toBe(false);
  });

  it('元嬰：殺他、封回海眼、分走一半，各有所得與代價', () => {
    const save = meet('seaEye', 9, ['wmMet', 'wmAlone', 'wmBlood'], { cultivation: 1000 });
    const words = describeAdventure(save, byId(adventures, 'wmLastNail')).join('');
    expect(words).toContain('你的血');
    const kill = pick(save, '殺了他');
    expect(kill.life.encounter!.deadly).toBe(true);
    // 負傷逃走的人更難壓住它
    expect(kill.life.encounter!.strength).toBeGreaterThan(pick(meet('seaEye', 9, ['wmMet']), '殺了他').life.encounter!.strength);
    const slain = pick(settle(kill, true), '收下');
    expect(slain.life.gear.owned).toContain('silentThroat');
    expect(slain.life.flags).toContain('wmSlain');
    const freed = pick(save, '封回海眼');
    expect(freed.life.cultivation).toBeCloseTo(save.life.cultivation * 0.4);
    expect(freed.life.lifespanMonths).toBe(save.life.lifespanMonths - 1440);
    expect(wardsFor(freed.life, tribulation.steps[0]!).map(({ flag }) => flag)).toEqual(['wmFreed']);
    // 宗門護道照樣輪得到，兩邊不搶位置
    freed.life.flags.push('sectGuard');
    expect(wardsFor(freed.life, tribulation.steps[0]!)).toHaveLength(2);
    const half = pick(save, '分走一半');
    expect(half.life.attributes.mood).toBeLessThanOrEqual(balance.wounded.moodCap);
    expect(parseSave(JSON.stringify(half))).toEqual(half);
    // 之後怎麼養，都回不到從前
    half.life.attributes.mood = 9;
    expect(living(act(half, { type: 'rest' }).save).life.attributes.mood).toBe(balance.wounded.moodCap);
    expect(profileOf(half.life).talents.map(({ name }) => name)).toContain('神通．半縷');
    const boat = meet('seaEye', 9, ['wmMet', 'wmDead']);
    expect(pick(boat, '推進').meta.pages).toContain('wmKeel');
    const mimic = pick(settle(pick(meet('seaEye', 9, ['wmMet', 'wmLost']), '動手'), true), '撿起來');
    expect(mimic.life.gear.owned).toContain('sevenNails');
  });

  it('下一世他不記得你，只有台詞不同', () => {
    for (const [echo, words] of [['wmFreed', '船上見過'], ['wmSlain', '退了半步'], ['wmDead', '退了半步'], ['wmHalf', '它怕你']] as const) {
      const save = at('oldMine', 1);
      const plain = openChoices(save, him.beats[0]!);
      save.meta.echoes = [echo];
      expect(describeAdventure(save, him.beats[0]!)[1]).toContain(words);
      expect(openChoices(save, him.beats[0]!)).toEqual(plain);
    }
  });

  it('五件獎勵都不會在別處隨機得到', () => {
    const save = born(1, { stage: 9, knownSkills: skills.filter(({ rank, id }) => rank === 'wander' && id !== 'feedDemon').map(({ id }) => id) });
    for (let seed = 0; seed < 100; seed++) {
      const { life } = structuredClone(save);
      applyEffects({ ...save, life }, new Rng(seed), [{ type: 'skill', rank: 'inner' }]);
      expect(life.knownSkills).not.toContain('feedDemon');
      expect(['rustyNail', 'silentThroat', 'sevenNails']).not.toContain(rollGear(life, new Rng(seed), 'treasure', true)?.id);
    }
  });
});

describe('負傷魔修的獎勵機制', () => {
  const LONG = { hp: 1e6, qi: 1e6, attack: 100, defense: 100, speed: 20, spirit: 20 };
  const fighter = (change: Partial<Fighter> = {}): Fighter => ({ name: '甲', stats: LONG, elements: [], skills: [], passives: [], realm: 0, luck: 5, attackName: '拳', ...change });
  const foe = (ids: string[], change: Partial<Fighter> = {}) => fighter({ name: '乙', stats: { ...LONG, speed: 30 }, skills: ids.map((id) => ({ ...byId(skills, id), cooldown: 1 })), ...change });
  const wearing = (id: string) => fighter({ passives: [byId(gearItems, id).passive] });
  const rule = <T extends SignatureRule['type']>(id: string) => byId(gearItems, id).passive.signature as Extract<SignatureRule, { type: T }>;
  const casts = ({ rounds }: BattleReport, id: string, side = 'enemy') =>
    rounds.filter(({ lines }) => lines.some((l) => l.side === side && l.action.type === 'skill' && l.action.skillId === id)).map(({ number }) => number);
  const fight = (a: Fighter, b: Fighter) => {
    const report = simulateBattle(a, b, new Rng(3));
    for (const { text, statuses } of report.rounds.flatMap(({ lines }) => lines)) {
      expect(text).not.toMatch(/undefined|NaN/);
      for (const status of [...statuses.player, ...statuses.enemy]) {
        expect(hasStatusIcon(status.id), status.id).toBe(true);
        if (status.rounds !== undefined) expect(status.rounds, status.name).toBeGreaterThan(0);
      }
    }
    return report;
  };
  const feed = (branch?: string): Skill => masteredSkill('feedDemon', branch ? MASTERY_MAX : 1, branch);

  it('說明寫著同樣的數字，畫面也讀得到', () => {
    for (const [id, ...numbers] of [['rustyNail', rule<'rivet'>('rustyNail').rounds], ['silentThroat', rule<'throat'>('silentThroat').every], ['sevenNails', rule<'shackle'>('sevenNails').slow]] as const) {
      const { passive } = byId(gearItems, id);
      expect(describePassive(passive)).toContain(passive.signature!.description);
      for (const value of numbers) expect(passive.signature!.description).toContain(`${value} 回合`);
    }
    const { below, rounds, toll, description } = balance.wounded.wisp;
    for (const value of [`${below * 100}%`, `${rounds} 回合`, `${toll * 100}%`]) expect(description).toContain(value);
  });

  it('生鏽船釘：只釘住第一門，期滿才能再用', () => {
    const report = fight(wearing('rustyNail'), foe(['swordQi', 'goldSlash']));
    const [first, second] = casts(report, 'swordQi');
    expect(first).toBe(1);
    expect(second! - first!).toBeGreaterThanOrEqual(rule<'rivet'>('rustyNail').rounds);
    expect(casts(report, 'goldSlash').length).toBeGreaterThan(3);
  });

  it('七釘鎖：七枚用完，那門技法愈來愈慢', () => {
    const plain = casts(fight(fighter(), foe(['swordQi'])), 'swordQi');
    const report = fight(wearing('sevenNails'), foe(['swordQi']));
    const slowed = casts(report, 'swordQi');
    expect(slowed.length).toBeLessThan(plain.length / 2);
    expect(slowed[2]! - slowed[1]!).toBeGreaterThan(slowed[1]! - slowed[0]!);
  });

  it('無聲之喉：對方的護盾與增益變成自己的，吞過要等幾回合', () => {
    const report = fight(wearing('silentThroat'), foe(['goldenBell']));
    const swallowed = report.rounds.filter(({ lines }) => lines.some(({ text }) => text.includes('沒有聲音'))).map(({ number }) => number);
    expect(swallowed[0]).toBe(1);
    expect(swallowed[1]! - swallowed[0]!).toBeGreaterThanOrEqual(rule<'throat'>('silentThroat').every);
    const line = report.rounds[0]!.lines.find(({ text }) => text.includes('沒有聲音'))!;
    expect(line.statuses.player.some(({ id }) => id === 'defense:up')).toBe(true);
    expect(line.statuses.enemy.some(({ id }) => id === 'defense:up')).toBe(false);
  });

  it('餵魔：自己最後一門與對方剛用過的那門，整場都回不來', () => {
    const own = (skill: Skill) => fighter({ skills: [skill, byId(skills, 'goldSlash')] });
    const report = fight(own(feed()), foe(['swordQi', 'fireball']));
    expect(casts(report, 'goldSlash', 'player')).toEqual([]);
    expect(casts(report, 'swordQi')).toEqual([1]);
    // 沒有別的可餵，就不再施展
    expect(casts(report, 'feedDemon', 'player')).toEqual([1]);
    expect(casts(fight(fighter({ skills: [feed()] }), foe(['swordQi'])), 'feedDemon', 'player')).toEqual([]);
    const bled = fight(own(feed('bleed')), foe(['swordQi', 'fireball']));
    expect(casts(bled, 'goldSlash', 'player').length).toBeGreaterThan(0);
    expect(casts(bled, 'feedDemon', 'player')).toHaveLength(2);
    expect(casts(fight(own(feed('chew')), foe(['swordQi', 'fireball'])), 'swordQi', 'player').length).toBeGreaterThan(0);
  });

  it('半縷：瀕死時接手，技法連發但回不了血；戰後吃掉修為，沒發動就不吃', () => {
    const save = born(1, { stage: 9, flags: ['wmHalf'], cultivation: 1000 });
    const { wisp } = balance.wounded;
    expect(playerFighter(save.life).passives).toContainEqual({ wisp: { below: wisp.below, rounds: wisp.rounds } });
    const passives = [{ wisp: { below: wisp.below, rounds: wisp.rounds } }];
    const report = fight(fighter({ health: 0.2, passives, skills: [{ ...byId(skills, 'swordQi'), cooldown: 9 }, { ...byId(skills, 'rejuvenate'), cooldown: 1, condition: 'otherOnCd' }] }), foe([]));
    expect(report.possessed).toBe(true);
    expect(casts(report, 'swordQi', 'player').slice(0, wisp.rounds)).toEqual([1, 2, 3]);
    expect(payBattle(save.life, report).join()).toContain('150');
    expect(save.life.cultivation).toBe(850);
    const calm = fight(fighter({ passives }), foe([]));
    expect(calm.possessed).toBeUndefined();
    expect(payBattle(save.life, calm)).toEqual([]);
  });
});

describe('與皇族之女在東海交會', () => {
  const previewFight = (life: Life, encounter: NonNullable<Life['encounter']>) => {
    const player = playerFighter(life);
    const enemy = enemyFighter(encounter);
    player.shelter = shelterOf(life, encounter);
    stirAbyss(life, encounter, player, enemy);
    return { player, enemy };
  };
  const past = him.beats.map(({ id }) => id).filter((id) => !['wmFerry', 'wmLastNail', 'wmMimic', 'wmBoat'].includes(id));
  // 只留下她的決戰，其餘人物都當作遇過了
  const sea = (flags: string[], location = 'lamplessSea', change: Partial<Life> = {}) =>
    at(location, 10, flags, { adventures: [...others.filter((id) => id !== 'prAbyss'), ...past], ...change });
  const go = (flags: string[]) => living(act(sea(flags, 'harbor'), { type: 'move', to: 'lamplessSea' }).save);
  const jiao = { enemyId: 'abyssJiao', stage: 10, deadly: true } as Life['encounter'] & object;

  it('沒遇過他的人直接遇上決戰，看不到任何關於他的句子', () => {
    const save = go(['prMet']);
    expect(save.life.adventure).toBe('prAbyss');
    expect(tiesOf(save.life, jiao)).toEqual([]);
    const dive = pick(save, '一同下去');
    const won = pick(settle(dive, true), byId(adventures, 'prSlayWon').choices![0]!.label);
    expect(won.life.adventure).toBeNull();
  });

  it('讓他先下去：魔蛟開戰就少兩成氣血，斬了牠他也回不來', () => {
    const save = pick(go(['prMet', 'wmMet']), '先下去');
    expect(save.life.adventure).toBe('prAbyss');
    const dive = pick(save, '一同下去');
    expect(previewFight(dive.life, dive.life.encounter!).enemy.health).toBeCloseTo(0.8);
    const won = pick(settle(dive, true), byId(adventures, 'prSlayWon').choices![0]!.label);
    expect(won.life.adventure).toBe('wmSunk');
    const done = pick(won, '槳');
    for (const place of ['seaEye', 'lamplessSea']) expect(beatAt({ ...done, life: { ...done.life, location: place } })).toBeUndefined();
  });

  it('留他在船上：魔蛟照常，斬了牠他就活下來，成為摯友', () => {
    const dive = pick(pick(go(['prMet', 'wmMet']), '留在船上'), '一同下去');
    expect(previewFight(dive.life, dive.life.encounter!).enemy.health).toBeUndefined();
    const won = pick(settle(dive, true), byId(adventures, 'prSlayWon').choices![0]!.label);
    expect(won.life.adventure).toBe('wmFreedAshore');
    const friend = pick(won, '上來再說');
    expect(friend.life.flags).toContain('wmFreed');
    expect(beatAt({ ...friend, life: { ...friend.life, location: 'seaEye' } })).toBeUndefined();
  });

  it('讓儀式做完，他也坐進陣裡，海眼不再有人等', () => {
    for (const label of ['先下去', '留在船上']) {
      const sealed = pick(pick(go(['prMet', 'wmMet']), label), '老祖那一邊');
      expect(sealed.life.adventure).toBe('wmSeat');
      expect(describeAdventure(sealed, byId(adventures, 'wmSeat')).join('')).toContain('兩個人說說話');
      const done = pick(sealed, '海面合攏');
      expect(beatAt({ ...done, life: { ...done.life, location: 'seaEye' } })).toBeUndefined();
    }
  });

  it('奪走本源：還沒解決的他一律被吞，海眼等著的是學人的東西', () => {
    for (const flags of [['wmMet'], ['wmMet', 'wmWait'], ['wmMet', 'wmDrag'], ['wmMet', 'wmLost']])
      expect(beatAt(sea([...flags, 'prPlundered'], 'seaEye'))?.id).toBe('wmMimic');
    expect(beatAt(sea(['wmMet', 'wmFreed', 'prPlundered'], 'seaEye'))).toBeUndefined();
    expect(beatAt(sea(['prPlundered'], 'seaEye'))).toBeUndefined();
  });

  it('已經被吞：決戰多一個敵人，斬了魔蛟就連它一起了結', () => {
    const dive = pick(go(['prMet', 'wmMet', 'wmLost']), '一同下去');
    expect(previewFight(dive.life, dive.life.encounter!).enemy.passives.some(({ companion }) => companion === 'stolenVoice')).toBe(true);
    const won = pick(settle(dive, true), byId(adventures, 'prSlayWon').choices![0]!.label);
    expect(won.life.adventure).toBe('wmVoiceEnd');
    const done = pick(won, '撿起來');
    expect(done.life.gear.owned).toContain('sevenNails');
    expect(beatAt({ ...done, life: { ...done.life, location: 'seaEye' } })).toBeUndefined();
  });

  it('封回海眼的朋友讓煞氣晚五回合才來；分走一半的人擋去一些煞氣，但魔蛟先出手', () => {
    const murky = (flags: string[]) => {
      const dive = pick(go(['prMet', ...flags]), '一同下去');
      const { player, enemy } = previewFight(dive.life, dive.life.encounter!);
      // 拉長戰鬥，才看得到煞氣漫上來的那一回合
      for (const unit of [player, enemy]) unit.stats = { ...unit.stats, hp: unit.stats.hp * 10 };
      return { player, enemy, report: simulateBattle(player, enemy, new Rng(5)) };
    };
    const rises = ({ rounds }: BattleReport) => rounds.findIndex(({ lines }) => lines.some(({ text }) => text.includes('蝕靈煞氣漫了上來')));
    expect(rises(murky([]).report)).toBe(0);
    const ferried = murky(['wmFreed']).report;
    expect(ferried.rounds.length).toBeGreaterThan(5);
    expect(rises(ferried)).toBe(5);
    const half = murky(['wmHalf']);
    expect(half.enemy.forestalls).toBe(true);
    expect(half.player.shelter! - murky([]).player.shelter!).toBeCloseTo(0.15);
  });
});
