import { describe, expect, it } from 'vitest';
import { isEligible } from '../src/core/adventure';
import { circleOf, formCircle, mentorOf, nameOf } from '../src/core/circle';
import { adventures, byId, ranks, sects, tribulation } from '../src/core/data';
import { act, type Action } from '../src/core/game';
import { Rng } from '../src/core/rng';
import { freshStanding } from '../src/core/sect';
import { prepareGuard } from '../src/core/tribulation';
import type { Life, LivingSave } from '../src/core/types';
import { born, living } from './helpers';

const leader = byId(sects, 'jingang').leader!;
const LESSON = 'jingangFirstLesson';
const BELL = 'jingangIronBell';
const STORM = 'leaderJingang';

function disciple(rank: number, change: Partial<Life> = {}, sect = 'jingang'): LivingSave {
  const stage = ranks[rank]!.minStage;
  const save = born(1, {
    attributes: { insight: 5, mood: 5, luck: 5 }, birthMood: 5, originId: 'martial', physique: null, flags: [], lifespanMonths: 60000, stage, maxStage: stage,
    roots: ['earth'], location: byId(sects, sect).location, sect: { id: sect, rank, merit: 500, totalMerit: 5000, joinedAge: 200, ...freshStanding() },
  });
  if (rank > 0) formCircle(save.life, new Rng(1));
  Object.assign(save.life, change);
  return save;
}
/** 帶著一門拳法，熟練度才有地方累積 */
function trained(rank: number, change: Partial<Life>): LivingSave {
  const save = disciple(rank, { cultivation: 0, knownSkills: ['crushingFist'], mastery: {}, ...change });
  save.life.loadout.skills = ['crushingFist'];
  return save;
}
const after = (save: LivingSave, action: Action) => living(act(save, action).save);
const texts = ({ life }: LivingSave) => life.log.map(({ text }) => text);
const meets = (save: LivingSave, id: string) => isEligible(save, byId(adventures, id), { during: 'circle' });

describe('晨鐘授拳', () => {
  it('晉升內門便由方丈統一授課，不走通用拜師', () => {
    expect(after(disciple(0, { stage: 4, maxStage: 4 }), { type: 'promote' }).life.adventure).toBe(LESSON);
  });

  it('兩種取向各得其所，之後不再遇上任何拜師', () => {
    const before = trained(1, { adventure: LESSON });
    const [strict, hermit] = [0, 1].map((index) => after(before, { type: 'choose', index }));
    expect([mentorOf(strict!.life), mentorOf(hermit!.life)]).toEqual(['strict', 'hermit']);
    expect(strict!.life.mastery.crushingFist).toBeGreaterThan(0);
    expect(hermit!.life.attributes.insight).toBe(6);
    for (const save of [strict!, hermit!]) {
      expect(circleOf(save.life)!.bond.mentor).toBe(10);
      expect([LESSON, 'chooseMentor'].map((id) => meets(save, id))).toEqual([false, false]);
    }
  });

  it('舊存檔已拜實權或倦世師父的，不會再授一次課', () => {
    for (const id of ['magnate', 'weary']) expect(meets(disciple(1, { flags: [`mentor:${id}`] }), LESSON)).toBe(false);
  });

  it('金剛寺的師父一律稱苦行方丈，探望的日誌也是；別宗不受影響', () => {
    for (const id of ['strict', 'hermit']) {
      const save = disciple(1, { flags: [`mentor:${id}`] });
      expect(nameOf(save.life, 'mentor')).toBe('苦行方丈');
      expect(texts(after(save, { type: 'visit', who: 'mentor' })).at(-1)).toContain('與苦行方丈的情誼');
    }
    const other = disciple(1, { flags: ['mentor:hermit'] }, 'canglan');
    expect(nameOf(other.life, 'mentor')).toBe(circleOf(other.life)!.names.hermit);
    const { life } = disciple(1);
    expect(nameOf(life, 'rival')).toBe(circleOf(life)!.names.rival);
  });
});

describe('方丈一直都在', () => {
  it('不會遇到師父過世、離去、咳病與奪舍，其餘共用劇情照舊', () => {
    const at = (sect: string, bond: number) => {
      const save = disciple(1, { stage: 9, maxStage: 9, flags: ['mentor:hermit'] }, sect);
      circleOf(save.life)!.bond.mentor = bond;
      return save;
    };
    for (const [id, bond] of [['masterLegacy', 60], ['hermitWound', 0], ['hermitParting', 0]] as const) {
      expect(meets(at('jingang', bond), id)).toBe(false);
      expect(meets(at('changqing', bond), id)).toBe(true);
    }
    for (const id of ['magnateGifts', 'magnatePulse', 'magnateRoom', 'magnatePill', 'magnateSeize']) expect(byId(adventures, id).except).toContain('jingang');
    for (const id of ['masterGuidance', 'hermitShield']) expect(meets(at('jingang', 0), id)).toBe(true);
  });
});

describe('鐵鐘試拳', () => {
  it('只在築基中期到元嬰後期的金剛寺弟子身上發生，可以重複', () => {
    const can = (stage: number, sect?: string) => isEligible(disciple(0, { stage, maxStage: stage, adventures: [BELL] }, sect), byId(adventures, BELL), { during: 'sit' });
    expect([3, 4, 11, 12].map((stage) => can(stage))).toEqual([false, true, true, false]);
    expect(can(4, 'zhenyue')).toBe(false);
  });

  it('撼鐘長修為與熟練，挑水長心境與貢獻', () => {
    const before = trained(0, { stage: 4, maxStage: 4, adventure: BELL });
    const [struck, carried] = [0, 1].map((index) => after(before, { type: 'choose', index }).life);
    expect(struck!.cultivation).toBeGreaterThan(carried!.cultivation);
    expect(carried!.cultivation).toBeGreaterThan(0);
    expect(struck!.mastery.crushingFist).toBeGreaterThan(0);
    expect([struck!.attributes.mood, carried!.attributes.mood]).toEqual([5, 6]);
    expect(carried!.sect!.merit).toBeGreaterThan(before.life.sect!.merit);
  });
});

describe('苦行方丈', () => {
  it('晉升、離寺與護道時各有一句', () => {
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

  it('暴雨拍鐘只有元嬰的真傳遇得到，一世一次', () => {
    const can = (rank: number, change: Partial<Life> = {}) => isEligible(disciple(rank, change), byId(adventures, STORM), { during: 'sit' });
    expect([can(2, { stage: 8 }), can(1, { stage: 9 }), can(2, { stage: 9 }), can(2, { stage: 9, adventures: [STORM] })]).toEqual([false, false, true, false]);
  });

  it('遞拳得修為、熟練與聲望，靜聽得悟性與心境，各留下一個標記', () => {
    const before = trained(2, { stage: 9, maxStage: 9, adventure: STORM });
    const [struck, listened] = [0, 1].map((index) => after(before, { type: 'choose', index }).life);
    expect(struck).toMatchObject({ sect: { renown: 20 }, flags: expect.arrayContaining(['jingangLeaderBell']) });
    expect(struck!.cultivation).toBeGreaterThan(0);
    expect(struck!.mastery.crushingFist).toBeGreaterThan(0);
    expect(listened).toMatchObject({ attributes: { insight: 6, mood: 7 }, flags: expect.arrayContaining(['jingangLeaderListen']) });
  });
});
