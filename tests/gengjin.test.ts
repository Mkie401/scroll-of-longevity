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

const leader = byId(sects, 'gengjin').leader!;
const CHOOSE = 'gengjinChooseMentor';
const DUTY = 'gengjinDuty';
const LEDGER = 'leaderGengjin';

function disciple(rank: number, change: Partial<Life> = {}, sect = 'gengjin'): LivingSave {
  const stage = ranks[rank]!.minStage;
  const save = born(1, {
    attributes: { insight: 5, mood: 5, luck: 5 }, birthMood: 5, originId: 'martial', physique: null, flags: [], lifespanMonths: 60000, stage, maxStage: stage,
    roots: ['metal'], location: byId(sects, sect).location, sect: { id: sect, rank, merit: 500, totalMerit: 5000, joinedAge: 200, ...freshStanding() },
  });
  if (rank > 0) formCircle(save.life, new Rng(1));
  Object.assign(save.life, change);
  return save;
}
/** 帶著一門技法，熟練度才有地方累積 */
function trained(rank: number, change: Partial<Life>): LivingSave {
  const save = disciple(rank, { cultivation: 0, knownSkills: ['goldSlash'], mastery: {}, ...change });
  save.life.loadout.skills = ['goldSlash'];
  return save;
}
const after = (save: LivingSave, action: Action) => living(act(save, action).save);
const texts = ({ life }: LivingSave) => life.log.map(({ text }) => text);
const meets = (save: LivingSave, id: string) => isEligible(save, byId(adventures, id), { during: 'circle' });

describe('分司受印', () => {
  it('晉升內門便分司受印，不走通用拜師', () => {
    expect(after(disciple(0, { stage: 4, maxStage: 4 }), { type: 'promote' }).life.adventure).toBe(CHOOSE);
  });

  it('軍械司得靈石，鎮山營得熟練，之後不再遇上任何拜師', () => {
    const before = trained(1, { adventure: CHOOSE });
    const [magnate, strict] = [0, 1].map((index) => after(before, { type: 'choose', index }));
    expect([mentorOf(magnate!.life), mentorOf(strict!.life)]).toEqual(['magnate', 'strict']);
    expect(magnate!.life.stones).toBeGreaterThan(before.life.stones);
    expect(strict!.life.mastery.goldSlash).toBeGreaterThan(0);
    for (const [save, id] of [[magnate!, 'magnate'], [strict!, 'strict']] as const) {
      const circle = circleOf(save.life)!;
      expect(circle.bond.mentor).toBe(10);
      expect(nameOf(save.life, 'mentor')).toBe(circle.names[id]);
      expect([CHOOSE, 'chooseMentor'].map((story) => meets(save, story))).toEqual([false, false]);
    }
  });

  it('舊存檔已拜隱脈或倦世師父的，不會再拜一次', () => {
    for (const id of ['hermit', 'weary']) expect(meets(disciple(1, { flags: [`mentor:${id}`] }), CHOOSE)).toBe(false);
  });
});

describe('鐵牌當值', () => {
  it('只在築基中期到元嬰後期的庚金宗弟子身上發生，可以重複', () => {
    const can = (stage: number, sect?: string) => isEligible(disciple(0, { stage, maxStage: stage, adventures: [DUTY] }, sect), byId(adventures, DUTY), { during: 'sit' });
    expect([3, 4, 11, 12].map((stage) => can(stage))).toEqual([false, true, true, false]);
    expect(can(4, 'zhenyue')).toBe(false);
  });

  it('宗門專屬奇遇只在自家山門打坐時遇到，會打斷打坐；下山遊歷與在別處打坐都不會', () => {
    const met = search((seed) => {
      const { life } = after({ ...disciple(1, { stage: 6, maxStage: 6, cultivation: 0, flags: ['mentor:strict'] }), rng: seed }, { type: 'sit', months: 12 });
      return life.adventure === DUTY ? life : undefined;
    });
    expect(met.location).toBe('gengjin');
    const own = adventures.filter(({ during, kinds, only }) => only && during === 'sit' && kinds?.[0] === 'sect');
    expect(own).toHaveLength(33);
    expect(adventures.filter(({ during, only }) => only && !during)).toEqual([]);
    for (const story of own) {
      const sect = story.only![0]!;
      const at = (location: string) => disciple(2, { stage: 9, maxStage: 9, location }, sect);
      expect(isEligible(at(byId(sects, sect).location), story, { during: 'sit' })).toBe(true);
      expect(isEligible(at(byId(sects, sect).location), story)).toBe(false);
      for (const away of ['village', sect === 'canglan' ? 'zhenyue' : 'canglan']) expect(isEligible(at(away), story, { during: 'sit' })).toBe(false);
    }
  });

  it('巡山長修為、熟練與貢獻，核帳得靈石與心境', () => {
    const before = trained(0, { stage: 4, maxStage: 4, adventure: DUTY });
    const [patrol, ledger] = [0, 1].map((index) => after(before, { type: 'choose', index }).life);
    expect(patrol!.cultivation).toBeGreaterThan(ledger!.cultivation);
    expect(ledger!.cultivation).toBeGreaterThan(0);
    expect(patrol!.mastery.goldSlash).toBeGreaterThan(0);
    expect(patrol!.sect!.merit).toBeGreaterThan(before.life.sect!.merit);
    expect(ledger!.stones).toBeGreaterThan(before.life.stones);
    expect([patrol!.attributes.mood, ledger!.attributes.mood]).toEqual([5, 6]);
  });
});

describe('鐵鋒老祖', () => {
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

  it('百年鐵帳只有元嬰的真傳遇得到，一世一次', () => {
    const can = (rank: number, change: Partial<Life> = {}) => isEligible(disciple(rank, change), byId(adventures, LEDGER), { during: 'sit' });
    expect([can(2, { stage: 8 }), can(1, { stage: 9 }), can(2, { stage: 9 }), can(2, { stage: 9, adventures: [LEDGER] })]).toEqual([false, false, true, false]);
  });

  it('留下核帳得修為、悟性與聲望，守分退下得貢獻、熟練與心境，各留下一個標記', () => {
    const before = trained(2, { stage: 9, maxStage: 9, adventure: LEDGER });
    const [stayed, left] = [0, 1].map((index) => after(before, { type: 'choose', index }).life);
    expect(stayed).toMatchObject({ attributes: { insight: 6 }, sect: { renown: 20 }, flags: expect.arrayContaining(['gengjinLeaderLedger']) });
    expect(stayed!.cultivation).toBeGreaterThan(0);
    expect(left).toMatchObject({ attributes: { mood: 6 }, flags: expect.arrayContaining(['gengjinLeaderOrder']) });
    expect(left!.mastery.goldSlash).toBeGreaterThan(0);
    expect(left!.sect!.merit).toBeGreaterThan(before.life.sect!.merit);
  });
});
