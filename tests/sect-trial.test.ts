import { describe, expect, it } from 'vitest';
import { RIVAL_GONE, TRUSTED, circleOf, formCircle } from '../src/core/circle';
import { ancestorPages, arts, byId, expeditions, plates, ranks, sects, sectTrials } from '../src/core/data';
import { playerFighter } from '../src/core/fighter';
import { act, type Action } from '../src/core/game';
import { conditionsOf, heirloomOf } from '../src/core/heirloom';
import { applyEffects } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { freshStanding } from '../src/core/sect';
import { quotaSchedule, tournamentSchedule } from '../src/core/sect-hall';
import { caughtChance, checkChance, disputeWays, trialPrice, trialSchedule, wayOf, whyCannotTry } from '../src/core/sect-trial';
import type { Dispute, LivingSave, Membership, TrialDelve } from '../src/core/types';
import { born, living } from './helpers';

const { schedule, templates, dispute: rivalry } = sectTrials;

function disciple(sect: string, rank = 1, member: Partial<Membership> = {}, seed = 1): LivingSave {
  const { element, location } = byId(sects, sect);
  const stage = 7;
  const save = born(seed, {
    attributes: { insight: 6, mood: 6, luck: 6 }, birthMood: 5, originId: 'martial', flags: [], lifespanMonths: 60000, stage, maxStage: stage, stones: 500,
    roots: [element ?? 'fire'], location, sect: { id: sect, rank, merit: 500, totalMerit: ranks[rank]!.merit, joinedAge: 200, ...freshStanding() },
  });
  if (rank > 0) formCircle(save.life, new Rng(seed));
  Object.assign(save.life.sect!, member);
  save.worldMonths = schedule.offsetMonths;
  return save;
}
const after = (save: LivingSave, action: Action) => living(act(save, action).save);
const inside = (sect: string, change: Partial<TrialDelve> = {}, seed = 1): LivingSave => {
  const save = after(disciple(sect, 1, {}, seed), { type: 'trial' });
  Object.assign(save.life.delve!, change);
  return save;
};
const delveOf = (save: LivingSave) => save.life.delve as TrialDelve;
const reload = (save: LivingSave) => living(parseSave(JSON.stringify(save)));
const quarrel = (change: Partial<Dispute> = {}): Partial<TrialDelve> =>
  ({ disputed: true, dispute: { name: '沈舟', rival: false, loot: 'greatPill', carried: ['stones', 'marrow'], fighting: false, ...change } });

describe('宗門秘境的開放與名額', () => {
  it('每十年一次，與大比、名額之爭都不重疊', () => {
    for (let month = 0; month < 240; month++) {
      expect([trialSchedule(month).open, tournamentSchedule(month).open, quotaSchedule(month).open].filter(Boolean).length).toBeLessThanOrEqual(1);
    }
    expect(trialSchedule(schedule.offsetMonths).open).toBe(true);
    expect(trialSchedule(schedule.offsetMonths + schedule.periodMonths).edition).toBe(trialSchedule(schedule.offsetMonths).edition + 1);
  });

  it('內門以上花貢獻，外門須保送；每屆只能去一次', () => {
    const inner = disciple('taibai');
    const entered = after(inner, { type: 'trial' });
    expect(entered.life.sect!.merit).toBe(500 - sectTrials.prices[1]!);
    expect(entered.life.ageMonths - inner.life.ageMonths).toBe(sectTrials.months);
    const back = after(entered, { type: 'leaveRealm' });
    expect(whyCannotTry(back)).toBe('這一屆已去過');
    back.worldMonths += schedule.periodMonths;
    expect(whyCannotTry(back)).toBeNull();

    expect(whyCannotTry(disciple('taibai', 0))).toContain('內門');
    const sent = disciple('taibai', 0, { pass: true, merit: 0 });
    expect([whyCannotTry(sent), trialPrice(sent.life)]).toEqual([null, 0]);
    expect(after(sent, { type: 'trial' }).life.sect!.pass).toBe(false);
    expect(whyCannotTry(disciple('taibai', 1, { merit: 10 }))).toBe('貢獻不足');
    const early = disciple('taibai');
    early.worldMonths = 0;
    expect(() => act(early, { type: 'trial' })).toThrow('尚未開啟');
  });

  it('大比勝兩場或奪得秘境名額便得到保送', () => {
    const strong = disciple('taibai', 2);
    strong.life.stage = 11;
    strong.worldMonths = 60;
    let save = after(strong, { type: 'tournament' });
    while (save.life.encounter) {
      Object.assign(save.life.encounter, { stage: 0 });
      save = after(save, { type: 'fight' });
    }
    expect(save.life.sect!.pass).toBe(true);
    const quota = disciple('taibai', 2);
    quota.worldMonths = 0;
    save = after(quota, { type: 'quota' });
    while (save.life.encounter) {
      Object.assign(save.life.encounter, { stage: 0 });
      save = after(save, { type: 'fight' });
    }
    expect(save.life.sect!.pass).toBe(true);
  });
});

describe('十八宗的試煉資料', () => {
  it('每一宗都有一座，三種試煉的分配照設定', () => {
    expect(sectTrials.sects.map(({ sect }) => sect).sort()).toEqual(sects.map(({ id }) => id).sort());
    const of = (kind: string) => sectTrials.sects.filter((trial) => trial.kind === kind).map(({ sect }) => sect).sort();
    expect(of('arena')).toEqual(['canjian', 'gengjin', 'jingang', 'jiuxiao', 'taibai']);
    expect(of('vein')).toEqual(['canglan', 'changqing', 'danding', 'lieyang', 'qiangu']);
    for (const trial of sectTrials.sects) {
      expect(Object.keys(trial.ways)).toEqual(Object.keys(templates[trial.kind].tiers));
      expect(Boolean(trial.final)).toBe(Boolean(templates[trial.kind].final));
      expect(trial.words?.length ?? 0).toBe(trial.kind === 'stele' ? 2 : 0);
      trial.drops.forEach((id) => byId(expeditions.loot, id));
    }
    for (const { tiers, final } of Object.values(templates)) {
      [...Object.values(tiers).flatMap(({ loot }) => loot.map(({ id }) => id)), ...(final?.loot ?? [])].forEach((id) => byId(expeditions.loot, id));
    }
    (['arena', 'vein', 'stele'] as const).forEach((kind) => rivalry[kind].loot.forEach((id) => byId(expeditions.loot, id)));
  });

  it('十八宗都能從頭走到尾，途中隨時存讀檔', () => {
    for (const { id } of sects) {
      for (let seed = 1; seed <= 6; seed++) {
        let save = after(disciple(id, 1, {}, seed), { type: 'trial' });
        for (let step = 0; save.life.delve; step++) {
          expect(step).toBeLessThan(40);
          save = reload(save);
          const delve = delveOf(save);
          if (save.life.encounter) {
            save = after(save, { type: seed % 3 ? 'fight' : 'avoid' });
            continue;
          }
          const open = delve.dispute ? disputeWays(save.life).map((_, i) => i)
            : delve.options.flatMap((option, i) => ((wayOf(delve, option).tier.cost ?? 0) <= delve.vigor ? [i] : []));
          save = after(save, { type: 'explore', index: open[(step + seed) % open.length]! });
        }
        expect(save.life.encounter).toBeNull();
        expect(save.life.realmsVisited).toEqual([]);
      }
    }
  });
});

describe('演武試煉', () => {
  it('帶著上一場的傷打下一場，全勝得兩枚祖師印記', () => {
    let save = inside('gengjin', { disputed: true });
    save.life.stage = 11;
    save.life.maxStage = 11;
    for (let bout = 1; bout <= 4; bout++) {
      save = after(save, { type: 'explore', index: 0 });
      Object.assign(save.life.encounter!, { stage: 3 });
      const result = act(save, { type: 'fight' });
      save = living(result.save);
      if (bout < 4) {
        const { report } = result.battle!;
        const left = report.rounds.at(-1)!.lines.at(-1)!.hp.player / report.maxHp.player;
        expect(delveOf(save).vigor).toBeCloseTo(Math.min(1, left + templates.arena.recover!));
      }
    }
    expect(save.life.delve).toBeNull();
    expect(save.life.sect!.marks).toBe(2);
    expect(save.life.chronicle.at(-1)!.text).toContain('走完千錘臺');
  });

  it('剩餘氣血會帶進戰鬥，落敗遺落一半行囊，認輸則全數保留', () => {
    const save = inside('jingang', { vigor: 0.5, haul: ['stones', 'stones', 'stones', 'stones'], disputed: true });
    expect(playerFighter(save.life).health).toBe(0.5);
    const facing = after(save, { type: 'explore', index: 2 });
    Object.assign(facing.life.encounter!, { stage: 11, strength: 3 });
    const lost = act(facing, { type: 'fight' });
    expect(lost.battle!.report.maxHp.player).toBeGreaterThan(lost.battle!.report.rounds[0]!.lines[0]!.hp.player);
    expect(living(lost.save).life.stones - 500).toBe((after(facing, { type: 'avoid' }).life.stones - 500) / 2);
  });

  it('祖師印記抵得了一項條件，抵不了階級', () => {
    const save = disciple('gengjin', 2, { marks: 2 });
    save.life.stage = 8;
    const heirloom = heirloomOf(save.life)!;
    expect(conditionsOf(save.life, heirloom).every(({ met }) => met)).toBe(true);
    expect(after(save, { type: 'seekHeirloom' }).life.sect!.marks).toBe(0);
    const low = disciple('gengjin', 1, { marks: 2 });
    expect(conditionsOf(low.life, heirloom).some(({ met }) => !met)).toBe(true);
    expect(conditionsOf(disciple('gengjin', 2, { marks: 1 }).life, heirloom).some(({ met }) => !met)).toBe(true);
  });
});

describe('靈脈採掘', () => {
  it('五步用完便離開，步數不夠的路走不了', () => {
    let save = inside('changqing', { disputed: true });
    for (let i = 0; i < 4; i++) save = after(save, { type: 'explore', index: 0 });
    expect(delveOf(save).vigor).toBe(1);
    expect(() => act(save, { type: 'explore', index: 1 })).toThrow('步數');
    expect(() => act(save, { type: 'explore', index: 2 })).toThrow('步數');
    save = after(save, { type: 'explore', index: 0 });
    expect(save.life.delve).toBeNull();
  });

  it('避開妖獸退回一步，落敗則兩步白費', () => {
    const facing = after(inside('danding', { disputed: true }), { type: 'explore', index: 1 });
    expect(delveOf(after(facing, { type: 'avoid' })).vigor).toBe(4);
    Object.assign(facing.life.encounter!, { stage: 11, strength: 3 });
    const beaten = after(facing, { type: 'fight' });
    expect([delveOf(beaten).vigor, delveOf(beaten).haul]).toEqual([3, []]);
  });
});

describe('禁地殘碑', () => {
  it('心神耗盡會被逐出；屬性愈高愈容易過關', () => {
    const save = inside('taiqing', { disputed: true });
    const delve = delveOf(save);
    const { tier } = wayOf(delve, delve.options[0]!);
    const before = checkChance(save.life, tier);
    save.life.attributes.mood = 9;
    expect(checkChance(save.life, tier)).toBeGreaterThan(before);
    for (let seed = 1; seed < 40; seed++) {
      const weak = inside('taiqing', { disputed: true, vigor: 1, haul: ['stones', 'stones'] }, seed);
      weak.life.attributes.mood = 1;
      const next = after(weak, { type: 'explore', index: 0 });
      if (next.life.delve) continue;
      expect(next.life.log.at(-1)!.text).toContain('遺落');
      return;
    }
    throw new Error('從未失敗');
  });

  it('祖師的話一次讀到一段，跨世保留，讀完就沒有了', () => {
    const words = ancestorPages.filter(({ sect }) => sect === 'wanhun');
    let pages: string[] = [];
    for (let seed = 1; seed < 60 && pages.length < 2; seed++) {
      const save = inside('wanhun', { disputed: true, step: templates.stele.steps, options: [{ tier: 'final', way: 0, loot: ['plate'] }] }, seed);
      save.meta.pages = [...pages];
      const { save: next, story } = act(save, { type: 'explore', index: 0 });
      if (story) expect(story.readings![0]!.text).toBe(words[pages.length]!.text);
      pages = next.meta.pages;
    }
    expect(pages).toEqual(words.map(({ id }) => id));
  });

  it('陣盤佔陣法欄，殘頁湊齊拼成功法', () => {
    const save = disciple('zhenyue');
    const rng = new Rng(3);
    plates.forEach(() => applyEffects(save, rng, [{ type: 'plate' }]));
    expect([...save.life.plates].sort()).toEqual(plates.map(({ id }) => id).sort());
    expect(save.life.loadout.formation).toBe(save.life.plates[0]);
    const other = save.life.plates[1]!;
    save.life.loadout.skills = [];
    const changed = after(save, { type: 'equip', loadout: { ...save.life.loadout, formation: other } });
    expect(playerFighter(changed.life).passives).toContainEqual(byId(plates, other).passive);
    expect(reload(changed).life.loadout.formation).toBe(other);
    const bare = disciple('zhenyue');
    expect(() => act(bare, { type: 'equip', loadout: { ...bare.life.loadout, skills: [], formation: other } })).toThrow('陣法');
    for (let i = 0; i < sectTrials.fragmentsNeeded; i++) applyEffects(save, rng, [{ type: 'fragment' }]);
    expect(save.life.knownArts).toContain(byId(arts, sectTrials.fragmentArt).id);
    expect(save.life.fragments).toBe(0);
  });
});

describe('同門爭奪', () => {
  it('正派只能謙讓或切磋，魔道多了滅口', () => {
    expect(disputeWays(disciple('taibai').life)).toEqual(['yield', 'duel']);
    expect(disputeWays(disciple('canjian').life)).toEqual(['yield', 'duel', 'slay']);
    expect(() => act(inside('taibai', quarrel()), { type: 'explore', index: 2 })).toThrow();
    expect(() => act(inside('taibai', quarrel()), { type: 'leaveRealm' })).toThrow('爭執');
  });

  it('謙讓得貢獻，對同期的那個人另有情誼', () => {
    const save = inside('changqing', quarrel({ rival: true }));
    const next = after(save, { type: 'explore', index: 0 });
    expect(next.life.sect!.merit - save.life.sect!.merit).toBe(rivalry.yield.merit);
    expect(circleOf(next.life)!.bond.rival).toBe(rivalry.yield.bond);
    expect([delveOf(next).dispute, delveOf(next).haul]).toEqual([null, []]);
  });

  it('切磋勝了拿走，敗了也不受傷，都回到原來的路上', () => {
    const save = after(inside('changqing', quarrel()), { type: 'explore', index: 1 });
    expect(save.life.encounter).toMatchObject({ name: '沈舟', deadly: false });
    const options = delveOf(save).options;
    const won = structuredClone(save);
    Object.assign(won.life.encounter!, { stage: 0 });
    const victor = after(won, { type: 'fight' });
    expect(delveOf(victor)).toMatchObject({ haul: ['greatPill'], dispute: null, options });
    Object.assign(save.life.encounter!, { stage: 11, strength: 3 });
    const loser = after(save, { type: 'fight' });
    expect(delveOf(loser)).toMatchObject({ haul: [], dispute: null, options });
    expect(loser.life.afflictions).toEqual([]);
  });

  it('滅口連對方的東西一起拿走，偶爾會被追贓或遭人仇視', () => {
    const results = { quiet: 0, charged: 0, hated: 0 };
    for (let seed = 1; seed <= 300; seed++) {
      const save = inside('canjian', quarrel({ rival: true }), seed);
      const next = after(save, { type: 'explore', index: 2 });
      expect(next.life.flags).toContain(RIVAL_GONE);
      const { haul } = delveOf(next);
      if (!haul.length) {
        results.charged += 1;
        expect(next.life.sect!.merit).toBe(save.life.sect!.merit - rivalry.slay.merit);
      } else {
        expect(haul).toEqual(['greatPill', 'stones', 'marrow']);
        if (circleOf(next.life)!.bond.elder < 0) results.hated += 1;
        else results.quiet += 1;
      }
    }
    expect((results.charged + results.hated) / 300).toBeCloseTo(rivalry.slay.caught, 0);
    expect(Math.min(...Object.values(results))).toBeGreaterThan(15);
    const trusted = disciple('canjian');
    trusted.life.flags.push(TRUSTED);
    expect(caughtChance(trusted.life)).toBeLessThan(rivalry.slay.caught);
  });
});

it('第二批試玩檔的存檔補上缺的欄位後能讀取', () => {
  const save = disciple('taibai') as unknown as { life: Record<string, unknown> & { sect: Record<string, unknown> } };
  for (const key of ['plates', 'fragments']) delete save.life[key];
  for (const key of ['pass', 'lastTrial', 'marks']) delete save.life.sect[key];
  const next = living(parseSave(JSON.stringify(save)));
  expect(next.life.sect).toMatchObject({ pass: false, lastTrial: -1, marks: 0, merit: 500 });
  expect(next.life.plates).toEqual([]);
});
