import { describe, expect, it } from 'vitest';
import { isEligible } from '../src/core/adventure';
import { artLayer, describeArt } from '../src/core/arts';
import { simulateBattle, type Fighter } from '../src/core/battle';
import { stageStats } from '../src/core/life';
import { adventures, arts, byId, skills, type Passive } from '../src/core/data';
import { masteredSkill } from '../src/core/mastery';
import { Rng } from '../src/core/rng';
import { inheritWild } from '../src/core/wild';
import { born } from './helpers';

const layer = (art: string, index: number): Passive => byId(arts, art).layers![index]!.passive;
const fighter = (extra: Partial<Fighter> = {}): Fighter => ({ name: '甲', stage: 19, stats: stageStats(19), elements: ['earth'], passives: [], skills: [], realm: 6, luck: 5, attackName: '以拳掌攻擊', ...extra });
const fight = (own: Partial<Fighter>, foe: Partial<Fighter> = {}, seed = 3) => simulateBattle(fighter(own), fighter({ name: '乙', ...foe }), new Rng(seed));
const tank = { stats: { ...stageStats(19), hp: stageStats(19).hp * 40 } };

describe('沸血訣', () => {
  it('從金丹起每境一層，境界不到修不動', () => {
    const { life } = born();
    const art = byId(arts, 'boilingBlood');
    const at = (stage: number) => artLayer(Object.assign(life, { stage }), art);
    expect([3, 6, 9, 12, 15, 18, 21].map(at)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    life.stage = 0;
    expect(describeArt(life, art)).toContain('金丹');
    expect([9, 12, 21].map((stage) => artLayer(Object.assign(life, { stage }), byId(arts, 'colossusArt')))).toEqual([0, 1, 4]);
  });

  it('燒血不會把自己燒死，燒滿就停', () => {
    const report = fight({ passives: [layer('boilingBlood', 0)] }, { stats: { ...stageStats(19), attack: 1, spirit: 1, hp: stageStats(19).hp * 40 } });
    const burns = report.rounds.flatMap(({ lines }) => lines).filter(({ action }) => action.type === 'ailment' && action.status === 'blood');
    expect(burns).toHaveLength(4);
    expect(burns.at(-1)!.text).toContain('沸騰');
    expect(report.rounds.flatMap(({ lines }) => lines).some(({ text }) => text.includes('連擊兩次'))).toBe(true);
  });

  it('燃盡之後三回合誰也打不倒，期滿沒贏就落敗', () => {
    const { rounds, winner } = fight({ passives: [layer('boilingBlood', 5)], skills: [masteredSkill('lastEmber', 1)], stats: { ...stageStats(19), hp: stageStats(19).hp * 3 } }, { stats: { ...tank.stats, attack: tank.stats.attack * 4 } });
    const cast = rounds.findIndex(({ lines }) => lines.some(({ action }) => action.type === 'skill' && action.skillId === 'lastEmber'));
    expect(cast).toBeGreaterThanOrEqual(0);
    expect(winner).toBe('enemy');
    expect(rounds).toHaveLength(cast + 4);
    expect(rounds.at(-1)!.lines.at(-1)!.action.type).toBe('spent');
    for (const { lines } of rounds.slice(cast + 1, -1)) for (const { hp } of lines) expect(hp.player).toBeGreaterThan(0);
  });
});

describe('巨靈真身', () => {
  it('開戰就有一重，第三重撐破對方的領域', () => {
    const { rounds } = fight({ passives: [layer('colossusArt', 3)], stats: tank.stats }, { ...tank, stats: { ...tank.stats, spirit: stageStats(19).spirit * 3 }, domain: 'witherDomain' });
    const grown = rounds.flatMap(({ lines }) => lines).flatMap(({ action }) => (action.type === 'grow' ? [action.tier] : []));
    expect(grown).toEqual([2, 3]);
    const torn = rounds.flatMap(({ lines }) => lines).flatMap(({ action }) => (action.type === 'grow' ? action.torn : []));
    expect(torn).toEqual(['witherDomain']);
  });

  it('收身用掉全部身形，之後重新長起', () => {
    const { rounds } = fight({ passives: [layer('colossusArt', 1)], skills: [masteredSkill('titanFold', 1)], stats: tank.stats }, tank);
    const lines = rounds.flatMap((round) => round.lines);
    const cast = lines.findIndex(({ action }) => action.type === 'skill' && action.skillId === 'titanFold');
    expect(lines[cast]!.statuses.player.find(({ id }) => id === 'colossus')?.count ?? 0).toBe(0);
    expect(lines.slice(cast).some(({ action }) => action.type === 'grow' && action.tier === 1)).toBe(true);
  });
});

describe('取得途徑', () => {
  const event = (id: string) => adventures.find((item) => item.id === id)!;
  it('跟鐵屠練過體的人才會再遇見他，學過就不再遇上', () => {
    const save = born();
    Object.assign(save.life, { stage: 6, location: 'beasts' });
    const meets = () => isEligible(save, event('tietuKettle'), { during: 'story' });
    expect(meets()).toBe(false);
    save.life.adventures.push('severedRelief');
    save.life.knownArts.push('piledriving');
    expect(meets()).toBe(true);
    save.life.knownArts.push('boilingBlood');
    expect(meets()).toBe(false);
  });

  it('癱瘓的人遇不到，也不會在練氣期帶著後期技法投胎', () => {
    const save = born();
    Object.assign(save.life, { stage: 12, location: 'dryAbyss' });
    expect(isEligible(save, event('giantFootprint'))).toBe(true);
    save.life.afflictions.push({ id: 'paralysis' } as never);
    expect(isEligible(save, event('giantFootprint'))).toBe(false);
    const { life, meta } = born();
    Object.assign(life, { stage: 0, knownSkills: [], upgrades: { ...life.upgrades, wildSkillCache: 1 } });
    inheritWild(life, { ...meta, unlockedWildSkills: skills.filter(({ minStage }) => minStage).map(({ id }) => id) }, new Rng(1));
    expect(life.knownSkills).toEqual([]);
  });
});
