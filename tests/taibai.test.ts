import { describe, expect, it } from 'vitest';
import { describeAdventure, isEligible } from '../src/core/adventure';
import { circleOf, fillNames, formCircle, mentorOf, nameOf } from '../src/core/circle';
import { adventures, byId, gearItems, ranks, sects, tribulation } from '../src/core/data';
import { act, type Action } from '../src/core/game';
import { rollGear } from '../src/core/gear';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { freshStanding } from '../src/core/sect';
import { untrained } from '../src/core/training';
import { prepareGuard } from '../src/core/tribulation';
import type { Life, LivingSave } from '../src/core/types';
import { born, living } from './helpers';

const taibai = byId(sects, 'taibai');
const leader = taibai.leader!;
const STORY = 'taibaiChooseMentor';
const PATHS = [['hermit', 'taibaiStillWater'], ['strict', 'taibaiCloudCleaver'], ['weary', 'taibaiNameless']] as const;

function disciple(rank: number, change: Partial<Life> = {}, sect = 'taibai'): LivingSave {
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
/** 太白重劍輕利，晉升另看大比勝場 */
const champion = (): Pick<Life, 'training'> => ({ training: { ...untrained(), bouts: { taibai: 2 } } });
const worn = (sword: string | null) => ({ owned: sword ? [sword] : [], worn: { sword, robe: null, treasure: null } });

describe('外門贈劍', () => {
  const visitor = (gear: Life['gear'], sect = 'taibai') => after(disciple(0, { sect: null, stage: 4, maxStage: 4, gear }, sect), { type: 'joinSect', id: sect });

  it('入門時得到制式劍，兩手空空便直接佩上', () => {
    const bare = visitor(worn(null));
    expect(bare.life.gear).toEqual(worn('taibaiStandard'));
    expect(texts(bare).at(-1)).toContain('太白制式劍');
    const armed = visitor(worn('greenSteel'));
    expect(armed.life.gear).toMatchObject({ owned: ['greenSteel', 'taibaiStandard'], worn: { sword: 'greenSteel' } });
  });

  it('已有的不重複發，別的宗門也不發', () => {
    expect(visitor(worn('taibaiStandard')).life.gear.owned).toEqual(['taibaiStandard']);
    expect(visitor(worn(null), 'lieyang').life.gear.owned).toEqual([]);
  });

  it('四柄劍不會隨機掉落', () => {
    const { life } = disciple(1, { gear: worn(null) });
    const own = gearItems.filter(({ sect, signature }) => sect === 'taibai' && !signature).map(({ id }) => id);
    expect(own).toHaveLength(4);
    for (let seed = 0; seed < 300; seed++) for (const tier of [undefined, 0, 2]) expect(own).not.toContain(rollGear(life, new Rng(seed), 'sword', false, tier)!.id);
  });
});

describe('懸劍自擇', () => {
  const chosen = (index: number) => after(disciple(1, { adventure: STORY, gear: worn('taibaiStandard') }), { type: 'choose', index });

  it('晉升內門便觸發專屬的拜師，之後不再遇上通用拜師', () => {
    const inner = after(disciple(0, { stage: 4, maxStage: 4, ...champion() }), { type: 'promote' });
    expect(inner.life.adventure).toBe(STORY);
    const { names } = circleOf(inner.life)!;
    const [text] = describeAdventure(inner, byId(adventures, STORY));
    for (const name of [names.hermit, names.strict!, names.weary!]) expect(text).toContain(name);
    expect(new Set(Object.values(names)).size).toBe(6);
    PATHS.forEach((_, index) => {
      const { life, ...rest } = after(inner, { type: 'choose', index });
      for (const id of [STORY, 'chooseMentor']) expect(isEligible({ ...rest, life } as LivingSave, byId(adventures, id), { during: 'circle' })).toBe(false);
    });
    expect(after(disciple(0, { stage: 4, maxStage: 4 }, 'canglan'), { type: 'promote' }).life.adventure).toBe('chooseMentor');
  });

  it('三個選擇各得一位師父與一柄遺劍', () => {
    PATHS.forEach(([mentor, sword], index) => {
      const save = chosen(index);
      expect(mentorOf(save.life)).toBe(mentor);
      expect(save.life.gear.owned).toEqual(['taibaiStandard', sword]);
      expect(circleOf(save.life)!.bond.mentor).toBe(10);
      expect(texts(save).at(-1)).toContain(byId(gearItems, sword).name);
    });
  });

  it('已有那柄劍時不重複加入', () => {
    const save = after(disciple(1, { adventure: STORY, gear: worn('taibaiNameless') }), { type: 'choose', index: 2 });
    expect(save.life.gear.owned).toEqual(['taibaiNameless']);
  });

  it('問劍與折劍兩位師父都能探望', () => {
    const strict = after(chosen(1), { type: 'visit', who: 'mentor' });
    expect(texts(strict).some((text) => text.includes('虎口都在發麻'))).toBe(true);
    const before = chosen(2);
    const weary = after(before, { type: 'visit', who: 'mentor' });
    expect(weary.life.attributes.insight).toBe(before.life.attributes.insight + 1);
  });

  it('舊存檔沒有這兩人的名字，以稱號代替', () => {
    const old = disciple(1, { flags: ['mentor:strict'] });
    delete circleOf(old.life)!.names.strict;
    delete circleOf(old.life)!.names.weary;
    const { life } = living(parseSave(JSON.stringify(old)));
    expect(nameOf(life, 'mentor')).toBe('問劍長老');
    expect(fillNames(life, '{mentor}、{strict}、{weary}')).toBe('問劍長老、問劍長老、折劍師叔');
    Object.assign(circleOf(old.life)!.names, { strict: 3 });
    expect(() => parseSave(JSON.stringify(old))).toThrow('circle');
  });
});

describe('白宮主', () => {
  it('晉升、離宗與護道時各有一句', () => {
    for (const rank of [0, 1, 2]) {
      const stage = ranks[rank + 1]!.minStage;
      const save = disciple(rank, { stage, maxStage: stage, flags: ['rival:seat'], ...champion() });
      expect(texts(after(save, { type: 'promote' }))).toContain(leader.promotionLines[rank + 1]);
    }
    expect(texts(after(disciple(1), { type: 'leaveSect', way: 'betray' })).at(-1)).toBe(leader.leaveLine);
    const elder = disciple(3, { stage: 21, maxStage: 21 });
    elder.life.sect!.merit = tribulation.guards.ways.find(({ id }) => id === 'sect')!.merit!;
    prepareGuard(elder.life, 'sect');
    expect(texts(elder).at(-1)!.endsWith(leader.guardLine)).toBe(true);
  });

  it('元嬰真傳才會撞見殿頂焦劍，兩個選項都能走完', () => {
    const own = byId(adventures, 'leaderTaibai');
    const at = (rank: number, stage: number, sect?: string) => disciple(rank, { stage, maxStage: stage }, sect);
    expect([at(2, 9), at(2, 8), at(1, 9), at(2, 9, 'lieyang')].map((save) => isEligible(save, own, { during: 'sit' }))).toEqual([true, false, false, false]);
    const [bold, steady] = [0, 1].map((index) => after(disciple(2, { stage: 9, maxStage: 9, adventure: own.id }), { type: 'choose', index }).life);
    expect(bold!.flags).toContain('taibaiLeaderApproved');
    expect([bold!.attributes.insight, steady!.attributes.mood]).toEqual([6, 6]);
  });
});
