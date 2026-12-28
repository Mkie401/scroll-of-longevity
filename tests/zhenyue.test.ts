import { describe, expect, it } from 'vitest';
import { describeAdventure, isEligible } from '../src/core/adventure';
import { addBond, circleOf, fillNames, formCircle, mentorOf, nameOf } from '../src/core/circle';
import { adventures, byId, ranks, sects, tribulation } from '../src/core/data';
import { act, type Action } from '../src/core/game';
import { requirementOf } from '../src/core/life';
import { Rng } from '../src/core/rng';
import { freshStanding } from '../src/core/sect';
import { prepareGuard } from '../src/core/tribulation';
import type { Life, LivingSave } from '../src/core/types';
import { born, living, search } from './helpers';

const zhenyue = byId(sects, 'zhenyue');
const leader = zhenyue.leader!;
const WATCH = 'zhenyueTakeWatch';
const WHISPER = 'zhenyueGateWhisper';
const NINTH = 'leaderZhenyue';
const KEEPER = '聽印長老';

function disciple(rank: number, change: Partial<Life> = {}, sect = 'zhenyue'): LivingSave {
  const stage = ranks[rank]!.minStage;
  const save = born(1, {
    attributes: { insight: 5, mood: 5, luck: 5 }, birthMood: 5, originId: 'martial', physique: null, flags: [], lifespanMonths: 60000, stage, maxStage: stage,
    roots: ['earth'], location: byId(sects, sect).location, sect: { id: sect, rank, merit: 500, totalMerit: 5000, joinedAge: 200, ...freshStanding() },
  });
  if (rank > 0) formCircle(save.life, new Rng(1));
  Object.assign(save.life, change);
  return save;
}
/** 帶著一門技法，熟練度才有地方累積 */
function trained(rank: number, change: Partial<Life>): LivingSave {
  const save = disciple(rank, { cultivation: 0, knownSkills: ['petrify'], mastery: {}, ...change });
  save.life.loadout.skills = ['petrify'];
  return save;
}
const after = (save: LivingSave, action: Action) => living(act(save, action).save);
const texts = ({ life }: LivingSave) => life.log.map(({ text }) => text);
const meets = (save: LivingSave, id: string) => isEligible(save, byId(adventures, id), { during: 'circle' });

describe('孤燈換防', () => {
  it('晉升內門便下石門換防，不走通用拜師', () => {
    expect(after(disciple(0, { stage: 4, maxStage: 4 }), { type: 'promote' }).life.adventure).toBe(WATCH);
  });

  it('硬頂得熟練，聽門得悟性，兩種守法的師父都是聽印長老，不會再拜一次', () => {
    const before = trained(1, { adventure: WATCH });
    const [strict, hermit] = [0, 1].map((index) => after(before, { type: 'choose', index }));
    expect([mentorOf(strict!.life), mentorOf(hermit!.life)]).toEqual(['strict', 'hermit']);
    expect(strict!.life.mastery.petrify).toBeGreaterThan(0);
    expect(hermit!.life.attributes.insight).toBe(6);
    for (const save of [strict!, hermit!]) {
      expect(circleOf(save.life)!.bond.mentor).toBe(10);
      expect([nameOf(save.life, 'mentor'), fillNames(save.life, '{mentor}')]).toEqual([KEEPER, KEEPER]);
      expect(texts(save).join()).toContain(`與${KEEPER}的情誼 +10`);
      expect([WATCH, 'chooseMentor'].map((story) => meets(save, story))).toEqual([false, false]);
    }
  });

  it('舊存檔已拜其他師父的，不會再拜一次', () => {
    for (const id of ['magnate', 'weary']) expect(meets(disciple(1, { flags: [`mentor:${id}`] }), WATCH)).toBe(false);
  });

  it('只有鎮嶽門的師父固定是聽印長老', () => {
    const { life } = disciple(1, { flags: ['mentor:strict'] }, 'canglan');
    expect(nameOf(life, 'mentor')).toBe(circleOf(life)!.names.strict);
  });

  it('換班用鎮嶽門自己的文案與效果', () => {
    const visited = (mentor: 'strict' | 'hermit') => after(trained(1, { flags: [`mentor:${mentor}`] }), { type: 'visit', who: 'mentor' });
    const [strict, hermit] = [visited('strict'), visited('hermit')];
    expect(texts(strict).join()).toContain(zhenyue.circleVisit!.strict!.text);
    expect(strict.life.mastery.petrify).toBeGreaterThan(0);
    expect(texts(hermit).join()).toContain(zhenyue.circleVisit!.hermit!.text);
    expect(hermit.life.attributes.insight).toBe(6);
    for (const { life } of [strict, hermit]) expect(life.cultivation).toBeGreaterThan(0);
  });
});

describe('守門的師父', () => {
  it('共用的隱脈劇情只留下煮茶，其餘四則不會遇到', () => {
    const stories = ['masterGuidance', 'masterLegacy', 'hermitWound', 'hermitShield', 'hermitParting'];
    const met = [0, 50].flatMap((bond) => {
      const save = disciple(2, { stage: 9, maxStage: 9, flags: ['mentor:hermit'] });
      addBond(save.life, 'mentor', bond);
      return stories.filter((id) => meets(save, id));
    });
    expect([...new Set(met)]).toEqual(['masterGuidance']);
  });

  it('死鬥落敗時隔著群山相救，不離開石門，每個大境界一次', () => {
    const encounter = { enemyId: 'bandit', stage: 4, strength: 20, deadly: true };
    const { save, battle } = act(disciple(1, { stage: 4, maxStage: 4, flags: ['mentor:hermit'], encounter }), { type: 'fight' });
    expect(battle).toMatchObject({ rescued: true, rescuer: KEEPER, rescue: `千鈞一髮之際，${KEEPER}隔著群山替你接下了這一擊。` });
    const saved = living(save);
    expect(texts(saved).join()).toContain('還等你回來換班。');
    expect(texts(saved).join()).not.toMatch(/回去吃飯|\{/);
    saved.life.encounter = { ...encounter };
    expect(act(saved, { type: 'fight' }).save.phase).toBe('settlement');
  });

  it('突破失敗時也守在石門前替你擋下後果', () => {
    const { outcome } = search((seed) => {
      const save = { ...disciple(1, { stage: 5, maxStage: 5, flags: ['mentor:hermit'] }), rng: seed };
      save.life.cultivation = requirementOf(save.life);
      const result = act(save, { type: 'breakthrough' });
      return result.outcome?.text.includes('雙掌貼石') ? result : undefined;
    });
    expect(outcome!.consequence).toBeUndefined();
    expect(outcome!.text).toMatch(/你免去了[^{}]+，他掌下/);
  });
});

describe('石門異響', () => {
  it('只在領到鐵燈後、築基中期到元嬰後期發生，可以重複', () => {
    const can = (stage: number, rank = 1, sect?: string) => isEligible(disciple(rank, { stage, maxStage: stage, adventures: [WHISPER] }, sect), byId(adventures, WHISPER), { during: 'sit' });
    expect([3, 4, 11, 12].map((stage) => can(stage))).toEqual([false, true, true, false]);
    expect([can(4, 0), can(4, 1, 'canglan')]).toEqual([false, false]);
  });

  it('在自家山門打坐時遇到', () => {
    const met = search((seed) => {
      const { life } = after({ ...disciple(1, { stage: 6, maxStage: 6, cultivation: 0, flags: ['mentor:strict'] }), rng: seed }, { type: 'sit', months: 12 });
      return life.adventure === WHISPER ? life : undefined;
    });
    expect(met.location).toBe('zhenyue');
  });

  it('補印得心境與貢獻，窺紋長更多修為與熟練但耗心境', () => {
    const before = trained(1, { stage: 4, maxStage: 4, adventure: WHISPER });
    const [sealed, peeked] = [0, 1].map((index) => after(before, { type: 'choose', index }).life);
    expect(sealed!.cultivation).toBeGreaterThan(0);
    expect(peeked!.cultivation).toBeGreaterThan(sealed!.cultivation);
    expect(peeked!.mastery.petrify).toBeGreaterThan(0);
    expect([sealed!.attributes.mood, peeked!.attributes.mood]).toEqual([6, 4]);
    expect(sealed!.sect!.merit).toBeGreaterThan(before.life.sect!.merit);
  });
});

describe('嶽門主', () => {
  it('晉升、離宗與護道時各有一句', () => {
    for (const rank of [0, 1, 2]) {
      const stage = ranks[rank + 1]!.minStage;
      expect(texts(after(disciple(rank, { stage, maxStage: stage, flags: ['rival:seat'] }), { type: 'promote' }))).toContain(leader.promotionLines[rank + 1]);
    }
    expect(texts(after(disciple(1), { type: 'leaveSect', way: 'betray' })).at(-1)).toBe(leader.leaveLine);
    const elder = disciple(3, { stage: tribulation.stage, maxStage: tribulation.stage });
    elder.life.sect!.merit = 9999;
    prepareGuard(elder.life, 'sect');
    expect(texts(elder).at(-1)!.endsWith(leader.guardLine)).toBe(true);
  });

  it('遇過第九道門的人，升長老時不再寫成初見；先升長老的人改看另一種開場', () => {
    const promoted = (met: string[]) => texts(after(disciple(2, { stage: ranks[3]!.minStage, maxStage: ranks[3]!.minStage, adventures: met }), { type: 'promote' }));
    const known = leader.acquainted!.promotionLines[3]!;
    expect(promoted([NINTH])).toContain(known);
    expect(promoted([NINTH])).not.toContain(leader.promotionLines[3]);
    expect(promoted([])).toContain(leader.promotionLines[3]);
    const story = byId(adventures, NINTH);
    const opening = (rank: number) => describeAdventure(disciple(rank, { stage: 9, maxStage: 9, adventure: NINTH }), story);
    expect(opening(2)).toEqual([story.text]);
    expect(opening(3)).toEqual([story.retellings![0]!.text]);
    const shared = story.text!.slice(story.text!.indexOf('嶽門主指了指黑碑'));
    expect(opening(3)[0]!.endsWith(shared)).toBe(true);
  });

  it('第九道門只有元嬰的真傳遇得到，一世一次', () => {
    const can = (rank: number, change: Partial<Life> = {}) => isEligible(disciple(rank, change), byId(adventures, NINTH), { during: 'sit' });
    expect([can(2, { stage: 8 }), can(1, { stage: 9 }), can(2, { stage: 9 }), can(2, { stage: 9, adventures: [NINTH] })]).toEqual([false, false, true, false]);
  });

  it('共鎮得修為、貢獻與聲望，參悟得悟性、熟練與心境，各留下一個標記', () => {
    const before = trained(2, { stage: 9, maxStage: 9, adventure: NINTH });
    const [seal, study] = [0, 1].map((index) => after(before, { type: 'choose', index }).life);
    expect(seal).toMatchObject({ sect: { renown: 20 }, flags: expect.arrayContaining(['zhenyueLeaderSeal']) });
    expect(seal!.cultivation).toBeGreaterThan(0);
    expect(seal!.sect!.merit).toBeGreaterThan(before.life.sect!.merit);
    expect(study).toMatchObject({ attributes: { insight: 6, mood: 6 }, flags: expect.arrayContaining(['zhenyueLeaderStudy']) });
    expect(study!.mastery.petrify).toBeGreaterThan(0);
  });
});
