import { describe, expect, it } from 'vitest';
import { isEligible } from '../src/core/adventure';
import { circleOf, formCircle, mentorOf, nameOf } from '../src/core/circle';
import { adventures, byId, ranks, sects, tribulation } from '../src/core/data';
import { act, type Action } from '../src/core/game';
import { Rng } from '../src/core/rng';
import { freshStanding } from '../src/core/sect';
import { prepareGuard } from '../src/core/tribulation';
import type { Life, LivingSave } from '../src/core/types';
import { born, living, search } from './helpers';

const leader = byId(sects, 'taiqing').leader!;
const CHOOSE = 'taiqingChooseMentor';
const STARS = 'taiqingStargazing';
const CHART = 'leaderTaiqing';

function disciple(rank: number, change: Partial<Life> = {}, sect = 'taiqing'): LivingSave {
  const stage = ranks[rank]!.minStage;
  const save = born(1, {
    attributes: { insight: 5, mood: 5, luck: 5 }, birthMood: 5, originId: 'martial', physique: null, flags: [], lifespanMonths: 60000, stage, maxStage: stage,
    roots: ['water'], location: byId(sects, sect).location, sect: { id: sect, rank, merit: 500, totalMerit: 5000, joinedAge: 200, ...freshStanding() },
  });
  if (rank > 0) formCircle(save.life, new Rng(1));
  Object.assign(save.life, change);
  return save;
}
/** 帶著一門技法，熟練度才有地方累積 */
function trained(rank: number, change: Partial<Life>): LivingSave {
  const save = disciple(rank, { cultivation: 0, knownSkills: ['mindSpike'], mastery: {}, ...change });
  save.life.loadout.skills = ['mindSpike'];
  return save;
}
const after = (save: LivingSave, action: Action) => living(act(save, action).save);
const texts = ({ life }: LivingSave) => life.log.map(({ text }) => text);
const meets = (save: LivingSave, id: string) => isEligible(save, byId(adventures, id), { during: 'circle' });

describe('無聲擇師', () => {
  it('晉升內門便無聲擇師，不走通用拜師', () => {
    expect(after(disciple(0, { stage: 4, maxStage: 4 }), { type: 'promote' }).life.adventure).toBe(CHOOSE);
  });

  it('辨偽長老給熟練，格物長老給悟性，之後不再遇上任何拜師', () => {
    const before = trained(1, { adventure: CHOOSE });
    const [strict, hermit] = [0, 1].map((index) => after(before, { type: 'choose', index }));
    expect([mentorOf(strict!.life), mentorOf(hermit!.life)]).toEqual(['strict', 'hermit']);
    expect(strict!.life.mastery.mindSpike).toBeGreaterThan(0);
    expect(hermit!.life.attributes.insight).toBe(6);
    for (const [save, id] of [[strict!, 'strict'], [hermit!, 'hermit']] as const) {
      const circle = circleOf(save.life)!;
      expect(circle.bond.mentor).toBe(10);
      expect(nameOf(save.life, 'mentor')).toBe(circle.names[id]);
      expect([CHOOSE, 'chooseMentor'].map((story) => meets(save, story))).toEqual([false, false]);
    }
  });

  it('舊存檔已拜實權或倦世師父的，不會再拜一次', () => {
    for (const id of ['magnate', 'weary']) expect(meets(disciple(1, { flags: [`mentor:${id}`] }), CHOOSE)).toBe(false);
  });
});

describe('觀星註疏', () => {
  it('只在築基中期到元嬰後期的太清神宮弟子身上發生，可以重複', () => {
    const can = (stage: number, sect?: string) => isEligible(disciple(0, { stage, maxStage: stage, adventures: [STARS] }, sect), byId(adventures, STARS), { during: 'sit' });
    expect([3, 4, 11, 12].map((stage) => can(stage))).toEqual([false, true, true, false]);
    expect(can(4, 'zhenyue')).toBe(false);
  });

  it('在自家山門打坐時遇到', () => {
    const met = search((seed) => {
      const { life } = after({ ...disciple(1, { stage: 6, maxStage: 6, cultivation: 0, flags: ['mentor:strict'] }), rng: seed }, { type: 'sit', months: 12 });
      return life.adventure === STARS ? life : undefined;
    });
    expect(met.location).toBe('taiqing');
  });

  it('測繪得貢獻與心境，校辯長更多修為與熟練但耗心境', () => {
    const before = trained(0, { stage: 4, maxStage: 4, adventure: STARS });
    const [chart, debate] = [0, 1].map((index) => after(before, { type: 'choose', index }).life);
    expect(chart!.cultivation).toBeGreaterThan(0);
    expect(debate!.cultivation).toBeGreaterThan(chart!.cultivation);
    expect(debate!.mastery.mindSpike).toBeGreaterThan(0);
    expect(chart!.sect!.merit).toBeGreaterThan(before.life.sect!.merit);
    expect([chart!.attributes.mood, debate!.attributes.mood]).toEqual([6, 4]);
  });
});

describe('太清宮主', () => {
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

  it('玉筆註雷只有元嬰的真傳遇得到，一世一次', () => {
    const can = (rank: number, change: Partial<Life> = {}) => isEligible(disciple(rank, change), byId(adventures, CHART), { during: 'sit' });
    expect([can(2, { stage: 8 }), can(1, { stage: 9 }), can(2, { stage: 9 }), can(2, { stage: 9, adventures: [CHART] })]).toEqual([false, false, true, false]);
  });

  it('補註腳得悟性、熟練與聲望，靜記得修為、心境與貢獻，各留下一個標記', () => {
    const before = trained(2, { stage: 9, maxStage: 9, adventure: CHART });
    const [annotated, observed] = [0, 1].map((index) => after(before, { type: 'choose', index }).life);
    expect(annotated).toMatchObject({ attributes: { insight: 6 }, sect: { renown: 20 }, flags: expect.arrayContaining(['taiqingLeaderAnnotate']) });
    expect(annotated!.mastery.mindSpike).toBeGreaterThan(0);
    expect(observed).toMatchObject({ attributes: { mood: 6 }, flags: expect.arrayContaining(['taiqingLeaderObserve']) });
    expect(observed!.cultivation).toBeGreaterThan(0);
    expect(observed!.sect!.merit).toBeGreaterThan(before.life.sect!.merit);
  });
});
