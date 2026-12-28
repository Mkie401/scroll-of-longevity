import { describe, expect, it } from 'vitest';
import { describeAdventure, isEligible } from '../src/core/adventure';
import { circleOf, formCircle, mentorOf } from '../src/core/circle';
import { adventures, byId, ranks, sects, tribulation } from '../src/core/data';
import { act, type Action } from '../src/core/game';
import { Rng } from '../src/core/rng';
import { freshStanding } from '../src/core/sect';
import { prepareGuard } from '../src/core/tribulation';
import type { Life, LivingSave } from '../src/core/types';
import { born, living } from './helpers';

const leader = byId(sects, 'lieyang').leader!;
const STORY = 'lieyangChooseMentor';
const SEED = 'lieyangFireSeed';

function disciple(rank: number, change: Partial<Life> = {}, sect = 'lieyang'): LivingSave {
  const { element, location } = byId(sects, sect);
  const stage = ranks[rank]!.minStage;
  const save = born(1, {
    attributes: { insight: 5, mood: 5, luck: 5 }, birthMood: 5, originId: 'martial', physique: null, flags: [], lifespanMonths: 60000, stage, maxStage: stage,
    roots: [element!], location, sect: { id: sect, rank, merit: 500, totalMerit: 5000, joinedAge: 200, ...freshStanding() },
  });
  if (rank > 0) formCircle(save.life, new Rng(1));
  Object.assign(save.life, change);
  return save;
}
const after = (save: LivingSave, action: Action) => living(act(save, action).save);
const texts = ({ life }: LivingSave) => life.log.map(({ text }) => text);
const meets = (save: LivingSave, id: string) => isEligible(save, byId(adventures, id), { during: 'circle' });

describe('篝火搶徒', () => {
  it('晉升內門便觸發專屬的拜師，兩位長老都有名字', () => {
    const inner = after(disciple(0, { stage: 4, maxStage: 4 }), { type: 'promote' });
    expect(inner.life.adventure).toBe(STORY);
    const { names } = circleOf(inner.life)!;
    const [text] = describeAdventure(inner, byId(adventures, STORY));
    for (const name of [names.strict!, names.magnate]) expect(text).toContain(name);
  });

  it('兩個選擇各得一位師父與見面禮，之後不再遇上任何拜師', () => {
    const before = disciple(1, { adventure: STORY, knownSkills: ['fireball'], mastery: {} });
    before.life.loadout.skills = ['fireball'];
    const [strict, magnate] = [0, 1].map((index) => after(before, { type: 'choose', index }));
    expect([mentorOf(strict!.life), mentorOf(magnate!.life)]).toEqual(['strict', 'magnate']);
    expect(strict!.life.mastery.fireball).toBeGreaterThan(0);
    expect(magnate!.life.stones).toBeGreaterThan(before.life.stones);
    for (const save of [strict!, magnate!]) {
      expect(circleOf(save.life)!.bond.mentor).toBe(10);
      expect([STORY, 'chooseMentor'].map((id) => meets(save, id))).toEqual([false, false]);
    }
  });

  it('改版前已拜隱脈師父的人，不會再被搶一次', () => {
    expect(meets(disciple(1, { flags: ['mentor:hermit'] }), STORY)).toBe(false);
  });
});

describe('掌心火種', () => {
  it('只在築基中期到元嬰後期的烈陽谷弟子身上發生，可以重複', () => {
    const can = (stage: number, sect?: string) => isEligible(disciple(0, { stage, maxStage: stage, adventures: [SEED] }, sect), byId(adventures, SEED), { during: 'sit' });
    expect([3, 4, 11, 12].map((stage) => can(stage))).toEqual([false, true, true, false]);
    expect(can(4, 'zhenyue')).toBe(false);
  });

  it('添柴長修為與熟練而心境微降，壓火則長心境與貢獻', () => {
    const before = disciple(0, { stage: 4, maxStage: 4, adventure: SEED, cultivation: 0, knownSkills: ['fireball'], mastery: {} });
    before.life.loadout.skills = ['fireball'];
    const [fed, calmed] = [0, 1].map((index) => after(before, { type: 'choose', index }).life);
    expect(fed!.cultivation).toBeGreaterThan(calmed!.cultivation);
    expect(calmed!.cultivation).toBeGreaterThan(0);
    expect(fed!.mastery.fireball).toBeGreaterThan(0);
    expect([fed!.attributes.mood, calmed!.attributes.mood]).toEqual([4, 6]);
    expect(calmed!.sect!.merit).toBeGreaterThan(before.life.sect!.merit);
  });
});

describe('赤陽真人', () => {
  it('晉升、離宗與護道時各有一句', () => {
    for (const rank of [0, 1, 2]) {
      const stage = ranks[rank + 1]!.minStage;
      expect(texts(after(disciple(rank, { stage, maxStage: stage, flags: ['rival:seat'] }), { type: 'promote' }))).toContain(leader.promotionLines[rank + 1]);
    }
    expect(texts(after(disciple(1), { type: 'leaveSect', way: 'betray' })).at(-1)).toBe(leader.leaveLine);
    const elder = disciple(3, { stage: 21, maxStage: 21 });
    elder.life.sect!.merit = tribulation.guards.ways.find(({ id }) => id === 'sect')!.merit!;
    prepareGuard(elder.life, 'sect');
    expect(texts(elder).at(-1)!.endsWith(leader.guardLine)).toBe(true);
  });

  it('元嬰真傳才會在槐樹下認出他，兩個選項都能走完', () => {
    const own = byId(adventures, 'leaderLieyang');
    const at = (rank: number, stage: number, sect?: string) => disciple(rank, { stage, maxStage: stage }, sect);
    expect([at(2, 9), at(2, 8), at(1, 9), at(2, 9, 'zhenyue')].map((save) => isEligible(save, own, { during: 'sit' }))).toEqual([true, false, false, false]);
    const before = disciple(2, { stage: 9, maxStage: 9, adventure: own.id, knownSkills: ['fireball'], mastery: {} });
    before.life.loadout.skills = ['fireball'];
    const [drunk, asked] = [0, 1].map((index) => after(before, { type: 'choose', index }).life);
    expect(drunk!.flags).toContain('lieyangLeaderDrink');
    expect([drunk!.attributes.mood, drunk!.sect!.renown]).toEqual([6, 20]);
    expect(asked!.flags).toContain('lieyangLeaderTruth');
    expect(asked!.attributes.insight).toBe(6);
    expect(asked!.mastery.fireball).toBeGreaterThan(0);
  });
});
