import { describe, expect, it } from 'vitest';
import { describeAdventure, isEligible } from '../src/core/adventure';
import { circleOf, formCircle, isAround, isGuarded, mentorOf, nameOf } from '../src/core/circle';
import { adventures, byId, ranks, sectRules, sects, tribulation } from '../src/core/data';
import { act, type Action } from '../src/core/game';
import { Rng } from '../src/core/rng';
import { freshStanding, promotionNeeds } from '../src/core/sect';
import { prepareGuard } from '../src/core/tribulation';
import type { Life, LivingSave } from '../src/core/types';
import { born, living, search } from './helpers';

const danding = byId(sects, 'danding');
const leader = danding.leader!;
const NOTES = 'dandingInheritNotes';
const FURNACE = 'dandingOpenFurnace';
const AUTHOR = 'leaderDanding';
const BOOK = '《試藥殘札》';

function disciple(rank: number, change: Partial<Life> = {}, sect = 'danding'): LivingSave {
  const stage = ranks[rank]!.minStage;
  const save = born(1, {
    attributes: { insight: 5, mood: 5, luck: 5 }, birthMood: 5, originId: 'martial', physique: null, flags: [], lifespanMonths: 60000, stage, maxStage: stage,
    roots: ['fire'], location: byId(sects, sect).location, sect: { id: sect, rank, merit: 500, totalMerit: 5000, joinedAge: 200, ...freshStanding() },
  });
  if (rank > 0) formCircle(save.life, new Rng(1));
  Object.assign(save.life, change);
  return save;
}
/** 帶著一門技法，熟練度才有地方累積 */
function trained(rank: number, change: Partial<Life>): LivingSave {
  const save = disciple(rank, { cultivation: 0, knownSkills: ['temperedFlame'], mastery: {}, ...change });
  save.life.loadout.skills = ['temperedFlame'];
  return save;
}
const after = (save: LivingSave, action: Action) => living(act(save, action).save);
const texts = ({ life }: LivingSave) => life.log.map(({ text }) => text);
const meets = (save: LivingSave, id: string) => isEligible(save, byId(adventures, id), { during: 'circle' });

describe('舊房殘札', () => {
  it('晉升內門便接手殘札，不走通用拜師', () => {
    expect(after(disciple(0, { stage: 4, maxStage: 4 }), { type: 'promote' }).life.adventure).toBe(NOTES);
  });

  it('前半頁得靈石，後半頁得悟性，兩種取向都以殘札為師，不會再拜一次', () => {
    const before = disciple(1, { adventure: NOTES });
    const [magnate, hermit] = [0, 1].map((index) => after(before, { type: 'choose', index }));
    expect([mentorOf(magnate!.life), mentorOf(hermit!.life)]).toEqual(['magnate', 'hermit']);
    expect(magnate!.life.stones).toBeGreaterThan(before.life.stones);
    expect(hermit!.life.attributes.insight).toBe(6);
    for (const save of [magnate!, hermit!]) {
      expect(circleOf(save.life)!.bond.mentor).toBe(10);
      expect(nameOf(save.life, 'mentor')).toBe(BOOK);
      expect(texts(save).join()).toContain(`對${BOOK}的領會 +10`);
      expect([NOTES, 'chooseMentor'].map((story) => meets(save, story))).toEqual([false, false]);
    }
  });
});

describe('研讀殘札', () => {
  const visited = (flags: string[], sect?: string) => {
    const save = disciple(1, { cultivation: 0, flags }, sect);
    return { before: save.life, after: after(save, { type: 'visit', who: 'mentor' }) };
  };

  it('用丹鼎閣自己的文案與效果', () => {
    const hermit = visited(['mentor:hermit']);
    expect(texts(hermit.after).join()).toContain(danding.circleVisit!.hermit!.text);
    expect(hermit.after.life.attributes.insight).toBe(6);
    const magnate = visited(['mentor:magnate']);
    expect(texts(magnate.after).join()).toContain(danding.circleVisit!.magnate!.text);
    expect(magnate.after.life.stones).toBeGreaterThan(magnate.before.stones);
    for (const { after: { life } } of [hermit, magnate]) {
      expect(life.cultivation).toBeGreaterThan(0);
      expect(circleOf(life)!.bond.mentor).toBe(8);
    }
  });

  it('只寫了文字的宗門沿用共用的效果', () => {
    const own = sects.flatMap(({ id, circleVisit = {}, mentorAbout = {} }) => {
      expect(Object.keys(mentorAbout)).toEqual(Object.keys(circleVisit));
      return Object.entries(circleVisit).filter(([, { effects }]) => !effects).map(([mentor, { text }]) => ({ id, mentor, text }));
    });
    expect(own.map(({ id, mentor }) => `${id}:${mentor}`).sort()).toEqual(['gengjin:strict', 'jingang:strict', 'lieyang:strict', 'lingshuang:hermit', 'taiqing:hermit', 'taiqing:strict']);
    for (const { id, mentor, text } of own) {
      const { before, after: { life } } = visited([`mentor:${mentor}`], id);
      expect(life.log.map((entry) => entry.text).join()).toContain(text);
      expect(life.cultivation).toBeGreaterThan(before.cultivation);
    }
  });

  it('沒有專屬文案的宗門與其他人仍用共用的探望', () => {
    expect(texts(visited(['mentor:hermit'], 'canglan').after).join()).toContain(sectRules.circle.visit.hermit.text);
    expect(texts(after(disciple(1, { flags: ['mentor:hermit'] }), { type: 'visit', who: 'elder' })).join()).toContain('巡視各堂');
  });

  it('領會夠深便能憑殘札晉升真傳', () => {
    const save = disciple(1, { stage: ranks[2]!.minStage, flags: ['mentor:hermit'] });
    expect(promotionNeeds(save.life).at(-1)).toMatchObject({ met: false, text: expect.stringContaining(`憑${BOOK}獲薦`) });
    circleOf(save.life)!.bond.mentor = sectRules.promotion.mentorBond;
    expect(promotionNeeds(save.life).at(-1)!.met).toBe(true);
  });
});

describe('殘札不是活人', () => {
  it('跳過寫活人師父的共用劇情，別宗照舊', () => {
    const stories = ['masterGuidance', 'masterLegacy', 'hermitWound', 'hermitShield', 'hermitParting'];
    const met = (sect: string, bond: number) => stories.filter((id) => {
      const save = disciple(2, { stage: 9, maxStage: 9, flags: ['mentor:hermit'] }, sect);
      circleOf(save.life)!.bond.mentor = bond;
      return meets(save, id);
    });
    expect([...met('danding', 0), ...met('danding', 50)]).toEqual([]);
    expect(new Set([...met('canglan', 0), ...met('canglan', 50)]).size).toBe(stories.length);
  });

  it('不會替人擋災，舊存檔裡師父已經離去的也能重新研讀', () => {
    const flags = ['mentor:hermit', 'mentor:gone'];
    expect(isGuarded(disciple(1, { flags: ['mentor:hermit'] }).life)).toBe(false);
    expect(isGuarded(disciple(1, { flags: ['mentor:hermit'] }, 'zhenyue').life)).toBe(true);
    expect([isAround(disciple(1, { flags }).life, 'mentor'), isAround(disciple(1, { flags }, 'zhenyue').life, 'mentor')]).toEqual([true, false]);
  });
});

describe('開爐試方', () => {
  it('只在接手殘札後、築基中期到元嬰後期發生，可以重複', () => {
    const can = (stage: number, rank = 1, sect?: string) => isEligible(disciple(rank, { stage, maxStage: stage, adventures: [FURNACE] }, sect), byId(adventures, FURNACE), { during: 'sit' });
    expect([3, 4, 11, 12].map((stage) => can(stage))).toEqual([false, true, true, false]);
    expect([can(4, 0), can(4, 1, 'zhenyue')]).toEqual([false, false]);
  });

  it('在自家山門打坐時遇到', () => {
    const met = search((seed) => {
      const { life } = after({ ...disciple(1, { stage: 6, maxStage: 6, cultivation: 0, flags: ['mentor:hermit'] }), rng: seed }, { type: 'sit', months: 12 });
      return life.adventure === FURNACE ? life : undefined;
    });
    expect(met.location).toBe('danding');
  });

  it('試新方長更多修為與熟練但耗心境，穩火得靈石與貢獻', () => {
    const before = trained(1, { stage: 4, maxStage: 4, adventure: FURNACE });
    const [trial, steady] = [0, 1].map((index) => after(before, { type: 'choose', index }).life);
    expect(steady!.cultivation).toBeGreaterThan(0);
    expect(trial!.cultivation).toBeGreaterThan(steady!.cultivation);
    expect(trial!.mastery.temperedFlame).toBeGreaterThan(0);
    expect([trial!.attributes.mood, steady!.attributes.mood]).toEqual([4, 5]);
    expect(steady!.stones).toBeGreaterThan(before.life.stones);
    expect(steady!.sect!.merit).toBeGreaterThan(before.life.sect!.merit);
  });
});

describe('玄爐真人', () => {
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

  it('遇過殘札原主的人，升長老時不再重複相認，其他階級沿用原句', () => {
    const line = (rank: number, met: string[]) => {
      const stage = ranks[rank + 1]!.minStage;
      return texts(after(disciple(rank, { stage, maxStage: stage, adventures: met, flags: ['rival:seat'] }), { type: 'promote' }));
    };
    const known = leader.acquainted!.promotionLines[3]!;
    expect(line(2, [AUTHOR])).toContain(known);
    expect(line(2, [AUTHOR])).not.toContain(leader.promotionLines[3]);
    expect(line(2, [])).not.toContain(known);
    expect(line(1, [AUTHOR])).toContain(leader.promotionLines[2]);
    expect(byId(adventures, leader.acquainted!.story).id).toBe(AUTHOR);
  });

  it('已是長老的人遇到殘札原主，開場與遞札記的回應不再重複相認，獎勵相同', () => {
    const story = byId(adventures, AUTHOR);
    const meet = (rank: number) => {
      const save = trained(rank, { stage: 9, maxStage: 9, adventure: AUTHOR });
      const { life } = after(save, { type: 'choose', index: 0 });
      return { opening: describeAdventure(save, story), last: life.log.at(-1)!.text, insight: life.attributes.insight, renown: life.sect!.renown, mastery: life.mastery };
    };
    const [heir, elder] = [meet(2), meet(3)];
    expect(heir.opening).toEqual([story.text]);
    expect(heir.last).toContain('原來我當年那間舊丹房分給了你');
    expect(elder.opening).toEqual([story.retellings![0]!.text]);
    expect(elder.last).toContain('把後頭也續上了');
    expect(elder).toMatchObject({ insight: heir.insight, renown: heir.renown, mastery: heir.mastery });
  });

  it('殘札原主只有元嬰的真傳遇得到，一世一次', () => {
    const can = (rank: number, change: Partial<Life> = {}) => isEligible(disciple(rank, change), byId(adventures, AUTHOR), { during: 'sit' });
    expect([can(2, { stage: 8 }), can(1, { stage: 9 }), can(2, { stage: 9 }), can(2, { stage: 9, adventures: [AUTHOR] })]).toEqual([false, false, true, false]);
  });

  it('遞上札記得悟性、熟練與聲望，搭手壓火得修為、靈石與心境，各留下一個標記', () => {
    const before = trained(2, { stage: 9, maxStage: 9, adventure: AUTHOR });
    const [notes, fire] = [0, 1].map((index) => after(before, { type: 'choose', index }).life);
    expect(notes).toMatchObject({ attributes: { insight: 6 }, sect: { renown: 20 }, flags: expect.arrayContaining(['dandingLeaderNotes']) });
    expect(notes!.mastery.temperedFlame).toBeGreaterThan(0);
    expect(fire).toMatchObject({ attributes: { mood: 6 }, flags: expect.arrayContaining(['dandingLeaderFire']) });
    expect(fire!.cultivation).toBeGreaterThan(0);
    expect(fire!.stones).toBeGreaterThan(before.life.stones);
  });
});
