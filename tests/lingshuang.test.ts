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

const leader = byId(sects, 'lingshuang').leader!;
const STORY = 'lingshuangChooseMentor';
const HEARTH = 'lingshuangSnowHearth';
const PLUM = 'leaderLingshuang';

function disciple(rank: number, change: Partial<Life> = {}, sect = 'lingshuang'): LivingSave {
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

describe('雪院擇師', () => {
  it('晉升內門便觸發專屬的拜師，兩位長老都有名字', () => {
    const inner = after(disciple(0, { stage: 4, maxStage: 4 }), { type: 'promote' });
    expect(inner.life.adventure).toBe(STORY);
    const { names } = circleOf(inner.life)!;
    const [text] = describeAdventure(inner, byId(adventures, STORY));
    for (const name of [names.hermit, names.magnate]) expect(text).toContain(name);
  });

  it('兩個選擇各得一位師父與見面禮，之後不再遇上任何拜師', () => {
    const before = disciple(1, { adventure: STORY });
    const [hermit, magnate] = [0, 1].map((index) => after(before, { type: 'choose', index }));
    expect([mentorOf(hermit!.life), mentorOf(magnate!.life)]).toEqual(['hermit', 'magnate']);
    expect(hermit!.life.attributes.insight).toBe(6);
    expect(magnate!.life.stones).toBeGreaterThan(before.life.stones);
    for (const save of [hermit!, magnate!]) {
      expect(circleOf(save.life)!.bond.mentor).toBe(10);
      expect([STORY, 'chooseMentor'].map((id) => meets(save, id))).toEqual([false, false]);
    }
  });
});

describe('雪夜巡爐', () => {
  it('只在築基中期到元嬰後期的凌霜閣弟子身上發生，可以重複', () => {
    const can = (stage: number, sect?: string) => isEligible(disciple(0, { stage, maxStage: stage, adventures: [HEARTH] }, sect), byId(adventures, HEARTH), { during: 'sit' });
    expect([3, 4, 11, 12].map((stage) => can(stage))).toEqual([false, true, true, false]);
    expect(can(4, 'zhenyue')).toBe(false);
  });

  it('守火長心境與貢獻，踏雪長修為與熟練而心境微降', () => {
    const before = disciple(0, { stage: 4, maxStage: 4, adventure: HEARTH, cultivation: 0, knownSkills: ['iceSpike'], mastery: {} });
    before.life.loadout.skills = ['iceSpike'];
    const [tended, froze] = [0, 1].map((index) => after(before, { type: 'choose', index }).life);
    expect(froze!.cultivation).toBeGreaterThan(tended!.cultivation);
    expect(tended!.cultivation).toBeGreaterThan(0);
    expect(froze!.mastery.iceSpike).toBeGreaterThan(0);
    expect([tended!.attributes.mood, froze!.attributes.mood]).toEqual([6, 4]);
    expect(tended!.sect!.merit).toBeGreaterThan(before.life.sect!.merit);
  });
});

describe('霜閣主', () => {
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

  it('冰封冬梅只有元嬰的真傳遇得到，一世一次', () => {
    const can = (rank: number, change: Partial<Life> = {}) => isEligible(disciple(rank, change), byId(adventures, PLUM), { during: 'sit' });
    expect([can(2, { stage: 8 }), can(1, { stage: 9 }), can(2, { stage: 9 }), can(2, { stage: 9, adventures: [PLUM] })]).toEqual([false, false, true, false]);
  });

  it('喝茶得心境、修為與聲望，直言得悟性與熟練，各留下一個標記', () => {
    const before = disciple(2, { stage: 9, maxStage: 9, adventure: PLUM, cultivation: 0, knownSkills: ['iceSpike'], mastery: {} });
    before.life.loadout.skills = ['iceSpike'];
    const [tea, resolve] = [0, 1].map((index) => after(before, { type: 'choose', index }).life);
    expect(tea).toMatchObject({ attributes: { insight: 5, mood: 7 }, sect: { renown: 20 }, flags: expect.arrayContaining(['lingshuangLeaderTea']) });
    expect(tea!.cultivation).toBeGreaterThan(0);
    expect(resolve).toMatchObject({ attributes: { insight: 6, mood: 5 }, flags: expect.arrayContaining(['lingshuangLeaderResolve']) });
    expect(resolve!.mastery.iceSpike).toBeGreaterThan(0);
  });
});
