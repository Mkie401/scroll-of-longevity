import { describe, expect, it } from 'vitest';
import { simulateBattle, type Fighter } from '../src/core/battle';
import { balance, byId, realms, skills } from '../src/core/data';
import { act } from '../src/core/game';
import { MASTERY_MAX, enemyMastery, levelAt, masteryLevel, masteryName, nextNeed, ownSkill, practise, refineSkill } from '../src/core/mastery';
import { Rng } from '../src/core/rng';
import { playerFighter } from '../src/core/fighter';
import { enemyFighter } from '../src/core/travel';
import type { Encounter, Life } from '../src/core/types';
import { born, living, run } from './helpers';

const weakling: Encounter = { enemyId: 'fox', stage: 0, strength: 0.1, deadly: false };
const own = (change: Partial<Life>): Life => born(1, {
  roots: ['fire'], knownSkills: ['fireball'], loadout: { art: null, second: null, formation: null, domain: null, skills: ['fireball'], conditions: {} }, ...change,
}).life;

describe('熟練度的層級', () => {
  it('共五重，門檻遞增，每一重傷害更高、消耗與冷卻更低', () => {
    const { levels, names, enemyLevels } = balance.mastery;
    expect(MASTERY_MAX).toBe(5);
    expect(names).toHaveLength(5);
    expect(enemyLevels).toHaveLength(realms.length);
    for (let i = 1; i < levels.length; i++) {
      const [before, after] = [levels[i - 1]!, levels[i]!];
      expect(after.need).toBeGreaterThan(before.need);
      expect(after.power).toBeGreaterThan(before.power);
      expect(after.cost).toBeLessThan(before.cost);
      expect(after.cooldown).toBeLessThan(before.cooldown);
    }
    expect([0, 59, 60, 1000, 5000].map(levelAt)).toEqual([1, 1, 2, 5, 5]);
    expect([nextNeed(1), nextNeed(5)]).toEqual([60, null]);
  });

  it('每門技法練滿都有好處，冷卻至少一回合', () => {
    for (const skill of skills) {
      expect(refineSkill(skill, 1)).toBe(skill);
      const best = refineSkill(skill, MASTERY_MAX);
      // 血煞宗的技法以氣血為代價，本來就不耗靈力
      if (skill.qiCost > 0) expect(best.qiCost).toBeLessThan(skill.qiCost);
      expect(best.cooldown).toBeGreaterThanOrEqual(1);
      if (skill.cooldown >= 2) expect(best.cooldown).toBeLessThan(skill.cooldown);
      else expect(best.cooldown).toBe(skill.cooldown);
    }
    const slash = refineSkill(byId(skills, 'goldSlash'), 5);
    expect(slash.effects[0]).toMatchObject({ type: 'damage', power: 3.75 });
    expect(slash).toMatchObject({ cooldown: 3, originalCooldown: 5 });
  });
});

describe('累積', () => {
  it('實戰施放才累積，冷卻愈長每次愈多，升重時留下說明', () => {
    const life = own({ mastery: { fireball: 59 } });
    const report = simulateBattle(playerFighter(life), enemyFighter({ ...weakling, strength: 1 }), new Rng(1));
    const casts = report.rounds.flatMap((r) => r.lines).filter((l) => l.side === 'player' && l.action.type === 'skill').length;
    expect(casts).toBeGreaterThan(0);
    expect(practise(life, report)).toEqual(['火球術練至二重']);
    expect(life.mastery.fireball).toBe(59 + casts * 3);
  });

  it('戰鬥後寫進存檔，達到五重後不再增加', () => {
    const save = born(1, { ...own({}), encounter: weakling });
    expect(living(run(save, { type: 'fight' })).life.mastery.fireball).toBeGreaterThan(0);
    expect(living(run(save, { type: 'avoid' })).life.mastery).toEqual({});
    save.life.mastery = { fireball: 1000 };
    expect(living(run(save, { type: 'fight' })).life.mastery.fireball).toBe(1000);
    const { battle } = act(save, { type: 'fight' });
    expect(battle?.skills).toEqual([{ id: 'fireball', mastery: 5 }]);
  });

  it('敵人的熟練度隨境界提高，下一世重新練起', () => {
    expect(enemyFighter(weakling).skills[0]).toEqual(refineSkill(byId(skills, 'fireball'), enemyMastery(0)));
    expect(enemyFighter({ ...weakling, stage: 9 }).skills[0]).toEqual(refineSkill(byId(skills, 'fireball'), enemyMastery(3)));
    const next = living(run(born(1, { mastery: { fireball: 1000 }, knownSkills: ['fireball'] }), { type: 'retire' }, { type: 'nextLife' }, { type: 'reincarnate' }));
    expect(next.life.mastery).toEqual({});
  });
});

describe('戰鬥效果', () => {
  const fighter = (change: Partial<Fighter>): Fighter => ({
    name: '甲', stats: { hp: 5000, qi: 100, attack: 50, defense: 50, speed: 10, spirit: 10 },
    elements: [], skills: [], passives: [], realm: 0, luck: 5, attackName: '拳', ...change,
  });
  const lines = (id: string, level: number, passives: Fighter['passives'] = []) =>
    simulateBattle(fighter({ skills: [refineSkill(byId(skills, id), level)], passives }), fighter({ name: '乙' }), new Rng(5)).rounds.flatMap((r) => r.lines);

  it('練熟後單次傷害更高，施放更頻繁', () => {
    const casts = (level: number) => lines('goldSlash', level).filter((l) => l.action.type === 'skill');
    expect(casts(5).length).toBeGreaterThan(casts(1).length);
    expect(casts(5)[0]!.hit!.amount / casts(1)[0]!.hit!.amount).toBeCloseTo(1.25, 1);
    const poison = (level: number) => lines('venomSwarm', level).find((l) => l.action.type === 'ailment')!.hit!.amount;
    expect(poison(5)).toBeGreaterThan(poison(1));
  });

  it('冷卻縮短後，仍保有冷卻長的技法加成', () => {
    const first = (passives: Fighter['passives']) => lines('goldSlash', 5, passives)[0]!.hit!.amount;
    expect(first([{ heavySkill: 0.5 }]) / first([])).toBeCloseTo(1.5, 1);
  });

  it('角色施展的就是練到的那一重', () => {
    const life = own({ mastery: { fireball: 500 } });
    expect(masteryName(masteryLevel(life, 'fireball'))).toBe('四重');
    expect(playerFighter(life).skills).toEqual([ownSkill(life, 'fireball')]);
  });
});
