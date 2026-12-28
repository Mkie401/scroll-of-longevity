import { describe, expect, it } from 'vitest';
import { describeAdventure, isEligible } from '../src/core/adventure';
import { USURPED, addBond, addRenown, circleOf, fillNames, formCircle, mentorOf, nameOf } from '../src/core/circle';
import { adventures, byId, endings, ranks, sectRules, sects } from '../src/core/data';
import { influence, stockOf } from '../src/core/duty';
import { act, type Action } from '../src/core/game';
import { requirementOf } from '../src/core/life';
import { Rng } from '../src/core/rng';
import { applyEffects } from '../src/core/rewards';
import { parseSave } from '../src/core/save';
import { canPromote, freshStanding, promotionNeeds } from '../src/core/sect';
import { quotaSchedule } from '../src/core/sect-hall';
import type { Life, LivingSave, Membership } from '../src/core/types';
import { born, living, run, search, sectTrialFile } from './helpers';

/** 某一階的弟子，內門以上已定下三人組並拜好師父 */
function disciple(rank: number, { sect = 'lieyang', mentor = 'hermit', seed = 1, member = {}, ...change }: Partial<Omit<Life, 'sect'>> & { sect?: string; mentor?: string; seed?: number; member?: Partial<Membership> } = {}): LivingSave {
  const { element, location } = byId(sects, sect);
  const stage = ranks[rank]!.minStage;
  const save = born(seed, {
    attributes: { insight: 5, mood: 5, luck: 5 }, birthMood: 5, originId: 'martial', flags: [], lifespanMonths: 60000, stage, maxStage: stage, stones: 1000,
    roots: [element ?? 'fire'], location, sect: { id: sect, rank, merit: 500, totalMerit: ranks[rank]!.merit, joinedAge: 200, ...freshStanding() },
  });
  if (rank > 0) {
    formCircle(save.life, new Rng(seed));
    if (mentor) save.life.flags.push(`mentor:${mentor}`);
  }
  const { flags = [], ...rest } = change;
  save.life.flags.push(...flags);
  Object.assign(save.life.sect!, member);
  Object.assign(save.life, rest);
  return save;
}
const after = (save: LivingSave, action: Action) => living(act(save, action).save);
const setStance = (life: Life, stance: string) => {
  life.flags = [...life.flags.filter((flag) => !['elder:radical', 'elder:conservative'].includes(flag)), `elder:${stance}`];
};
const can = (save: LivingSave, id: string) => isEligible(save, byId(adventures, id), { during: byId(adventures, id).during });

describe('拜師與三人組', () => {
  it('升內門時定下三個人並當場拜師，直到離宗都不變', () => {
    const outer = disciple(0, { sect: 'canglan', stage: 4, maxStage: 4, member: { totalMerit: 120 } });
    const inner = after(outer, { type: 'promote' });
    expect(inner.life.adventure).toBe('chooseMentor');
    const { names } = circleOf(inner.life)!;
    expect(new Set([...Object.values(names), inner.life.name]).size).toBe(7);
    expect(describeAdventure(inner, byId(adventures, 'chooseMentor')).join()).toContain(names.hermit);
    const poor = after(inner, { type: 'choose', index: 0 });
    const rich = after(inner, { type: 'choose', index: 1 });
    expect([mentorOf(poor.life), mentorOf(rich.life)]).toEqual(['hermit', 'magnate']);
    expect(poor.life.stones).toBe(inner.life.stones);
    expect(rich.life.stones).toBeGreaterThan(inner.life.stones);
    expect(rich.life.pills).toHaveLength(1);
    const gone = after(rich, { type: 'leaveSect', way: 'betray' });
    expect(gone.life.flags.filter((flag) => /^(mentor|rival|elder):/.test(flag))).toEqual([]);
  });

  it('文案裡的名字都會換成這一世的人', () => {
    const save = disciple(3, { stage: 10 });
    const ours = adventures.filter(({ during, flags = [] }) => during === 'circle' || during === 'court' || flags.some((flag) => flag.startsWith('elder:')));
    expect(ours.length).toBeGreaterThan(25);
    for (const adventure of ours) {
      const texts = [adventure.speaker ?? '', ...describeAdventure(save, adventure), ...adventure.choices!.flatMap(({ label, hint = '', outcomes }) => [label, hint, ...outcomes.map(({ text }) => text)])];
      for (const text of texts) expect(fillNames(save.life, text)).not.toMatch(/[{}]/);
      for (const { hint = '' } of adventure.choices!) expect(hint).not.toContain('{');
    }
  });

  it('不論先前怎麼選，每個選項都有結果', () => {
    for (const stance of ['radical', 'conservative']) {
      for (const extra of [[], ['mentor:clue'], ['mentor:array'], ['mentor:taint'], ['mentor:clue', 'mentor:array', 'mentor:taint'], ['elder:renowned']]) {
        for (const adventure of adventures.filter(({ during }) => during === 'circle')) {
          adventure.choices!.forEach((_, index) => {
            const save = disciple(3, { stage: 10, flags: extra, adventure: adventure.id });
            setStance(save.life, stance);
            expect(act(save, { type: 'choose', index }).story?.text).toBeTruthy();
          });
        }
      }
    }
  });

  it('留在山門時會自己找上門，兩次之間至少隔兩年；不在山門就不會', () => {
    const met = search((seed) => {
      const save = after(disciple(1, { seed, ageMonths: 400 }), { type: 'rest' });
      return save.life.adventure ? save : undefined;
    });
    expect(byId(adventures, met.life.adventure!).during).toBe('circle');
    expect(circleOf(met.life)!.lastMet).toBe(met.life.ageMonths);
    for (let seed = 0; seed < 60; seed++) {
      const recent = disciple(1, { seed, ageMonths: 400 });
      circleOf(recent.life)!.lastMet = 390;
      expect(after(recent, { type: 'rest' }).life.adventure).toBeNull();
      expect(after(disciple(1, { seed, ageMonths: 400, location: 'city' }), { type: 'rest' }).life.adventure).toBeNull();
    }
  });

  it('情誼決定走向，探望每人每年一次', () => {
    const save = disciple(1, { sect: 'canglan', stage: 7, maxStage: 7, ageMonths: 400 });
    circleOf(save.life)!.lastMet = 400;
    expect(can(save, 'masterLegacy')).toBe(false);
    const visited = after(save, { type: 'visit', who: 'mentor' });
    expect(circleOf(visited.life)!.bond.mentor).toBe(8);
    expect(visited.life.ageMonths).toBe(403);
    expect(() => act(visited, { type: 'visit', who: 'mentor' })).toThrow('不久前');
    expect(circleOf(after(visited, { type: 'visit', who: 'rival' }).life)!.bond.rival).toBe(8);
    addBond(save.life, 'mentor', 40);
    expect(can(save, 'masterLegacy')).toBe(true);
    save.life.flags.push('rival:gone');
    expect(() => act(save, { type: 'visit', who: 'rival' })).toThrow('不在');
  });
});

describe('師父', () => {
  it('隱脈師父在每個大境界替死鬥落敗擋下一次', () => {
    const doomed = disciple(1, { encounter: { enemyId: 'bandit', stage: 4, strength: 20, deadly: true } });
    const { save, battle } = act(doomed, { type: 'fight' });
    expect(battle).toMatchObject({ rescued: true, rescuer: nameOf(doomed.life, 'mentor') });
    const saved = living(save);
    saved.life.encounter = { ...doomed.life.encounter! };
    expect(act(saved, { type: 'fight' }).save.phase).toBe('settlement');
    const rich = disciple(1, { mentor: 'magnate', encounter: { ...doomed.life.encounter! } });
    expect(act(rich, { type: 'fight' }).save.phase).toBe('settlement');
  });

  it('隱脈師父替突破失敗的中重度後果兜底', () => {
    const spared = search((seed) => {
      const save = disciple(1, { seed, stage: 5, maxStage: 5 });
      save.life.cultivation = requirementOf(save.life);
      const result = act(save, { type: 'breakthrough' });
      return result.outcome?.text.includes('背心') ? result : undefined;
    });
    expect(spared.outcome).toMatchObject({ type: 'failure' });
    expect(spared.outcome!.consequence).toBeUndefined();
    const { life } = living(spared.save);
    expect(life.afflictions).toEqual([]);
    expect(circleOf(life)!.guarded).toEqual([1]);
  });

  it('看破得愈多，奪舍的老怪愈弱；落敗得「軀殼」，逃走則師徒緣盡', () => {
    const facing = (...clues: string[]) => after(disciple(2, { mentor: 'magnate', stage: 8, flags: clues, adventure: 'magnateSeize' }), { type: 'choose', index: 0 });
    const strengths = [facing(), facing('mentor:clue'), facing('mentor:array'), facing('mentor:clue', 'mentor:array')].map(({ life }) => life.encounter!.strength);
    expect(strengths).toEqual([1, 0.92, 0.92, 0.84]);
    const night = facing();
    expect(night.life.encounter).toMatchObject({ who: 'mentor', stage: 9, deadly: true });
    expect(after(night, { type: 'avoid' }).life.flags).toContain('mentor:gone');
    night.life.encounter!.strength = 20;
    const { save, battle } = act(night, { type: 'fight' });
    expect(battle!.enemyName).toBe(nameOf(night.life, 'mentor'));
    expect(save.phase === 'settlement' && save.settlement.endingId).toBe('vessel');
    expect(byId(endings, 'vessel').points).toBeGreaterThan(0);
    const fled = after(disciple(2, { mentor: 'magnate', stage: 8, adventure: 'magnateSeize' }), { type: 'choose', index: 2 });
    expect(fled.life).toMatchObject({ sect: null, pursuit: { sect: 'lieyang' } });
  });
});

describe('奪舍線', () => {
  const chain = adventures.filter(({ id }) => id.startsWith('magnate'));
  const met = (sect: string, stories = chain) => stories.filter((story) =>
    isEligible(disciple(2, { sect, mentor: 'magnate', stage: 9 }), story, { during: 'circle' })).length;

  it('全遊戲暫停，哪一宗都遇不到', () => {
    expect(chain).toHaveLength(5);
    expect(sects.map(({ id }) => met(id))).toEqual(sects.map(() => 0));
  });

  it('拿掉暫停就恢復，烈陽谷、凌霜閣、庚金宗與丹鼎閣仍然跳過', () => {
    const resumed = chain.map((story) => ({ ...story, paused: false }));
    expect(['lieyang', 'lingshuang', 'gengjin', 'danding', 'zhenyue', 'wuxiang'].map((sect) => met(sect, resumed))).toEqual([0, 0, 0, 0, 5, 5]);
  });

  it('停在這條線裡的舊存檔放行，師父與先前的進度都還在，可以接著玩', () => {
    const reload = (save: LivingSave) => living(parseSave(JSON.stringify(save)));
    const flags = ['mentor:clue', 'mentor:taint'];
    for (const { id } of chain) {
      const { life } = reload(disciple(2, { sect: 'zhenyue', mentor: 'magnate', stage: 8, flags, adventure: id }));
      expect(life.adventure).toBeNull();
      expect(life.flags).toEqual(expect.arrayContaining(['mentor:magnate', ...flags]));
    }
    const night = after(disciple(2, { sect: 'zhenyue', mentor: 'magnate', stage: 8, flags, adventure: 'magnateSeize' }), { type: 'choose', index: 0 });
    expect(night.life.encounter!.spoils).toBe('seized');
    const freed = reload(night);
    expect(freed.life.encounter).toBeNull();
    const later = after(freed, { type: 'visit', who: 'mentor' });
    expect(circleOf(later.life)!.bond.mentor).toBeGreaterThan(circleOf(freed.life)!.bond.mentor);
  });

  it('別的奇遇與敵人不受影響', () => {
    const other = disciple(2, { sect: 'zhenyue', stage: 8, adventure: 'hermitWound' });
    expect(living(parseSave(JSON.stringify(other))).life.adventure).toBe('hermitWound');
  });
});

describe('各階的日常', () => {
  it('正派升真傳須有人舉薦，大比或推舉名額也行；魔道光有貢獻不能晉升', () => {
    const ready = () => disciple(1, { stage: 6, maxStage: 6, member: { totalMerit: 450 } });
    expect(canPromote(ready().life)).toBe(false);
    expect(promotionNeeds(ready().life).filter(({ met }) => !met)).toHaveLength(1);
    const trusted = ready();
    addBond(trusted.life, 'mentor', sectRules.promotion.mentorBond);
    const winner = ready();
    winner.life.training.bouts.lieyang = 2;
    expect([trusted, winner, disciple(1, { stage: 6, flags: ['rival:seat'], member: { totalMerit: 450 } })].map(({ life }) => canPromote(life))).toEqual([true, true, true]);
    expect(canPromote(disciple(1, { sect: 'wuxiang', stage: 6, member: { totalMerit: 450 } }).life)).toBe(false);
    // 外門大比奪魁可抵貢獻
    expect(canPromote(disciple(0, { stage: 4, flags: ['champion:lieyang'] }).life)).toBe(true);
  });

  it('真傳免除雜役，長老不接差事', () => {
    for (const id of ['archive', 'patrol']) expect(() => act(disciple(2), { type: 'mission', id })).toThrow('不必');
    expect(() => act(disciple(3), { type: 'mission', id: 'hunt' })).toThrow('不必');
    expect(() => act(disciple(0), { type: 'mission', id: 'trek' })).toThrow('內門');
    const earned = after(disciple(0), { type: 'mission', id: 'archive' });
    expect(earned.life.stones).toBeGreaterThan(1000);
    // 外派途中會撞見同期的同門
    const rival = search((seed) => {
      const { life } = after(disciple(1, { seed }), { type: 'mission', id: 'trek' });
      return life.encounter?.who === 'rival' ? life : undefined;
    });
    expect(rival.log.at(-1)!.text).toContain(nameOf(rival, 'rival'));
  });

  it('傳功堂每個大境界有次數限制，靈脈只給真傳且耗貢獻', () => {
    const outer = disciple(0);
    const heard = after(outer, { type: 'useFacility', option: 'lecture' });
    const sat = after(outer, { type: 'sit', months: 6 });
    expect(heard.life.ageMonths).toBe(sat.life.ageMonths);
    expect(heard.life.cultivation).toBeGreaterThan(sat.life.cultivation);
    heard.life.training.uses['lecture:1'] = 4;
    expect(() => act(heard, { type: 'useFacility', option: 'lecture' })).toThrow('此境界');
    search((seed) => after(disciple(0, { seed }), { type: 'useFacility', option: 'comprehend' }).life.attributes.insight === 6 || undefined);
    expect(() => act(disciple(1), { type: 'useFacility', option: 'veinSitting' })).toThrow('真傳');
    const deep = after(disciple(2), { type: 'useFacility', option: 'veinSitting' }).life;
    expect(deep.sect!.merit).toBe(480);
    expect(deep.cultivation).toBeGreaterThan(after(disciple(2), { type: 'sit', months: 12 }).life.cultivation * 1.5);
    expect(() => act(disciple(2, { member: { merit: 5 } }), { type: 'useFacility', option: 'veinSitting' })).toThrow('貢獻不足');
  });

  it('真傳先勝同門再勝敵宗，奪得秘境名額；每屆一次', () => {
    const start = disciple(2);
    start.worldMonths = 240;
    expect(quotaSchedule(240).open).toBe(true);
    let save = after(start, { type: 'quota' });
    expect(save.life.encounter).toMatchObject({ kind: 'quota', who: 'rival', deadly: false });
    save.life.encounter!.strength = 0.05;
    save = after(save, { type: 'fight' });
    expect(save.life.encounter).toMatchObject({ kind: 'quota' });
    expect(save.life.encounter!.who).toBeUndefined();
    save.life.encounter!.strength = 0.05;
    save = after(save, { type: 'fight' });
    expect(save.life.sect).toMatchObject({ quota: null, lastQuota: quotaSchedule(240).edition });
    expect(save.life.pills).toHaveLength(1);
    expect(save.life.gear.owned).toHaveLength(1);
    expect(() => act(save, { type: 'quota' })).toThrow('已經比過');
    expect(after(after(start, { type: 'quota' }), { type: 'avoid' }).life.sect!.quota).toBeNull();
    expect(() => act(disciple(1), { type: 'quota' })).toThrow('真傳');
  });

  it('大比最後一場的對手是同期的那個人', () => {
    let save = disciple(1);
    save.worldMonths = 180;
    save = after(save, { type: 'tournament' });
    const names = [save.life.encounter!.who];
    for (let bout = 0; bout < 2; bout++) {
      save.life.encounter!.strength = 0.05;
      save = after(save, { type: 'fight' });
      names.push(save.life.encounter!.who);
    }
    expect(names).toEqual([undefined, undefined, 'rival']);
  });
});

describe('長老堂口', () => {
  const elder = (hall: 'elixir' | 'justice' | 'affairs', change = {}) => after(disciple(3, change), { type: 'takeHall', hall });

  it('三選一，任期十年內不能改換', () => {
    expect(() => act(disciple(2), { type: 'takeHall', hall: 'elixir' })).toThrow('長老');
    const save = elder('elixir');
    expect(() => act(save, { type: 'takeHall', hall: 'justice' })).toThrow('任期');
    expect(() => act(save, { type: 'judge' })).toThrow('不是你執掌');
    save.life.ageMonths += 120;
    expect(after(save, { type: 'takeHall', hall: 'justice' }).life.sect!.duty).toMatchObject({ hall: 'justice', stock: 0 });
  });

  it('丹堂每季抽成一份，存滿為止，換得清毒散', () => {
    const save = elder('elixir');
    expect(() => act(save, { type: 'drawShare', id: 'antidote' })).toThrow('份例不足');
    save.life.ageMonths += 7;
    expect(stockOf(save.life, save.life.sect!.duty!)).toBe(2);
    const drawn = after(save, { type: 'drawShare', id: 'antidote' });
    expect(drawn.life.training.antidotes).toBe(1);
    // 不足一季的零頭不會因為領取而損失
    drawn.life.ageMonths += 2;
    expect(stockOf(drawn.life, drawn.life.sect!.duty!)).toBe(1);
    drawn.life.ageMonths += 500;
    expect(stockOf(drawn.life, drawn.life.sect!.duty!)).toBe(12);
  });

  it('執法堂秉公得聲望，通融得靈石', () => {
    const save = elder('justice');
    expect(() => act(save, { type: 'judge' })).toThrow('沒有待審');
    save.life.ageMonths += 3;
    const court = after(save, { type: 'judge' });
    expect(byId(adventures, court.life.adventure!).during).toBe('court');
    const fair = after(court, { type: 'choose', index: 0 }).life;
    expect(fair.sect!.renown).toBeGreaterThan(0);
    court.life.sect!.renown = 20;
    const bribed = after(court, { type: 'choose', index: 1 }).life;
    expect(bribed.sect!.renown).toBeLessThan(20);
    expect(bribed.stones).toBeGreaterThan(court.life.stones);
  });

  it('外務堂派人下山，一年後依風險結算；影響力提高所得', () => {
    const rates = ['near', 'frontier'].map((id) => {
      let losses = 0;
      for (let seed = 0; seed < 60; seed++) {
        const sent = after(elder('affairs', { seed }), { type: 'dispatch', id });
        if (seed === 0) expect(() => act(sent, { type: 'collect' })).toThrow('還沒回來');
        sent.life.ageMonths += 12;
        const back = after(sent, { type: 'collect' }).life;
        expect(back.stones).toBeGreaterThan(sent.life.stones);
        expect(back.sect!.duty!.dispatch).toBeNull();
        if (back.sect!.merit < 500) losses += 1;
      }
      return losses;
    });
    expect(rates[0]).toBeLessThan(rates[1]!);
    const { life } = elder('affairs');
    expect(influence(life)).toBe(1);
    life.flags.push(USURPED);
    expect(influence(life)).toBe(1.5);
  });

  it('聲望夠高時，架空長老不必動手', () => {
    const throne = (renown: number) => {
      const save = disciple(3, { stage: 10, adventure: 'elderThrone' });
      addRenown(save.life, renown);
      return after(save, { type: 'choose', index: 1 }).life;
    };
    expect(throne(30).flags).toContain(USURPED);
    expect(throne(10).encounter).toMatchObject({ who: 'elder', deadly: false });
  });
});

describe('第 16 版存檔', () => {
  it('內門以上補上三個人，下次在山門時拜師；外門與散修不受影響', () => {
    const old = (rank: number) => {
      const save = JSON.parse(JSON.stringify(disciple(rank, { sect: 'canglan', flags: ['master', 'sworn', 'soul'], adventures: ['seniorProvoke', 'armoryFire'] })));
      save.version = 16;
      save.life.flags = save.life.flags.filter((flag: string) => !flag.includes(':'));
      for (const key of Object.keys(freshStanding())) delete save.life.sect[key];
      return living(parseSave(JSON.stringify(save)));
    };
    const inner = old(1);
    expect(inner.life.flags).toEqual(['soul', expect.stringMatching(/^elder:/)]);
    expect(inner.life.adventures).toEqual(['armoryFire']);
    expect(after(inner, { type: 'rest' }).life.adventure).toBe('chooseMentor');
    expect(old(0).life.sect).toMatchObject(freshStanding());
    expect(parseSave(JSON.stringify(inner))).toEqual(inner);
  });

  it('賠靈石最多賠到一塊不剩，已經變成負數的舊存檔歸零', () => {
    const save = disciple(3, { stones: 5 });
    expect(applyEffects(save, new Rng(1), [{ type: 'stones', value: -20 }]).notes).toEqual(['靈石 -5']);
    expect(save.life.stones).toBe(0);
    expect(applyEffects(save, new Rng(1), [{ type: 'stones', value: -20 }]).notes).toEqual([]);
    save.life.stones = -147;
    expect(living(parseSave(sectTrialFile(save))).life.stones).toBe(0);
  });

  it('堂口與三人組的欄位有誤時拒絕', () => {
    const save = living(run(disciple(3), { type: 'takeHall', hall: 'affairs' }, { type: 'dispatch', id: 'near' }));
    expect(parseSave(JSON.stringify(save))).toEqual(save);
    const broken = (change: Partial<Membership>) => () => parseSave(JSON.stringify({ ...save, life: { ...save.life, sect: { ...save.life.sect, ...change } } }));
    expect(broken({ circle: null })).toThrow('circle');
    expect(broken({ quota: 9 })).toThrow('quota');
    expect(broken({ duty: { ...save.life.sect!.duty!, dispatch: { id: 'nowhere', sentAt: 0 } } })).toThrow('nowhere');
  });
});
