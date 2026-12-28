import { describe, expect, it } from 'vitest';
import { describeAdventure, openChoices } from '../src/core/adventure';
import { attemptBreakthrough } from '../src/core/breakthrough';
import { nextBeat } from '../src/core/characters';
import { hasCompanion, treasured } from '../src/core/companion';
import { adventures, balance, byId, characters, gearItems, texts } from '../src/core/data';
import { act } from '../src/core/game';
import { applyEffects } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { requiredCultivation } from '../src/core/stages';
import { estimateWinRate } from '../src/core/travel';
import type { Encounter, Life, LivingSave, Meta } from '../src/core/types';
import { born, living, run, search } from './helpers';

const chengyun = byId(characters, 'chengyun');
/** 站在某段劇情面前 */
const facing = (id: string, flags: string[] = [], meta: Partial<Meta> = {}, change: Partial<Life> = {}): LivingSave => {
  const { minStage = 0, locations } = chengyun.beats.find((beat) => beat.id === id)!;
  const save = born(1, { adventure: id, flags, stage: minStage, maxStage: minStage, location: locations[0]!, lifespanMonths: 60_000, stones: 500, ...change });
  Object.assign(save.meta, meta);
  return save;
};
const labels = (save: LivingSave) => openChoices(save, byId(adventures, save.life.adventure!)).map(({ choice }) => choice.label);
const pick = (save: LivingSave, label: string) => {
  const { index } = openChoices(save, byId(adventures, save.life.adventure!)).find(({ choice }) => choice.label.includes(label))!;
  const { save: after, story } = act(save, { type: 'choose', index });
  return { save: living(after), story: story! };
};

describe('澄雲的選項與結果', () => {
  it('舊詞只有前世約定過才念得出來，看不見的選項也不能硬選', () => {
    const stranger = facing('cyMeet');
    expect(labels(stranger)).toEqual(['替她擋開驚鳥，陪她沿河走一段', '聊兩句風土便拱手告辭']);
    expect(() => act(stranger, { type: 'choose', index: 0 })).toThrow('沒有這個選項');
    expect(pick(stranger, '沿河').story.text).toContain('她叫澄雲');
    const known = facing('cyMeet', [], { echoes: ['cyMargin', 'cyCode'] });
    expect(labels(known)).toHaveLength(3);
    expect(pick(known, '舊詞').save.life.flags).toEqual(expect.arrayContaining(['cyMet', 'cyKnown', 'cyDoubt']));
    expect(pick(known, '沿河').story.text).toContain('該還給你');
    expect(pick(known, '告辭').save.meta.pages).toContain('cyMarginMissed');
  });

  it('望潮港依疑心與相認與否，各有各的選項', () => {
    expect(labels(facing('cyHarbor', ['cyMet']))).toEqual(['問她靈氣外漏之異', '只談海霧異狀，不多言己事']);
    expect(labels(facing('cyHarbor', ['cyMet', 'cyDoubt']))).toEqual(['如實相告，與她結為同行道侶', '如實相告，僅作同行知己', '只談海霧異狀，不多言己事']);
    expect(labels(facing('cyHarbor', ['cyMet', 'cyDoubt', 'cyKnown']))).toEqual(['問她可願與你結為同行道侶', '並肩看一陣海霧，聊聊古域後路']);
  });

  it('不論先前怎麼選，每一段都有選項，每個看得到的選項都只有一種合宜的結果', () => {
    const history = ['cyDoubt', 'cyKnown', 'cyDaoMate'];
    for (const { id } of chengyun.beats) {
      for (let mask = 0; mask < 16; mask++) {
        const flags = ['cyMet', ...history.filter((_, i) => mask & (1 << i))];
        const save = facing(id, flags, { echoes: mask & 8 ? ['cyMargin', 'cyCode'] : [] });
        const open = openChoices(save, byId(adventures, id));
        expect(open.length).toBeGreaterThan(0);
        for (const { index } of open) expect(act(save, { type: 'choose', index }).story!.text).toBeTruthy();
      }
    }
  });

  it('所有選項都不符時保留最後一項，不會卡住', () => {
    const choice = (label: string) => ({ label, flags: ['never'], outcomes: [] });
    expect(openChoices(born(1), { choices: [choice('甲'), choice('乙')] } as never)).toMatchObject([{ index: 1, choice: { label: '乙' } }]);
  });

  it('從相遇到約定，六段接得起來', () => {
    let save = pick(facing('cyMeet'), '沿河').save;
    for (const [id, stage, label] of [['cyDesert', 3, '補齊舊圖'], ['cyHarbor', 9, '結為同行道侶'], ['cyVoid', 12, '同勘'], ['cyMarginBeat', 15, '留一句'], ['cyFinalBlank', 23, '下山歸隱']] as const) {
      Object.assign(save.life, { stage, maxStage: stage, encounter: null, adventures: save.life.adventures.concat(id === 'cyDesert' ? 'cyMeet' : []) });
      expect(nextBeat(save, chengyun)!.id).toBe(id);
      Object.assign(save.life, { location: chengyun.beats.find((b) => b.id === id)!.locations[0], lifespanMonths: save.life.ageMonths + 9000 });
      save = living(act(save, { type: 'travel' }).save);
      // 同一個地方也可能先遇到別的故人
      if (save.life.adventure !== id) Object.assign(save.life, { adventure: id, adventures: [...save.life.adventures, id] });
      save = pick(save, label).save;
    }
    const ended = run(save, { type: 'retire' });
    expect(ended).toMatchObject({ phase: 'settlement', settlement: { endingId: 'blankLife' }, meta: { lastCause: 'cyBlankRetire', echoes: ['cyMargin', 'cyCode', 'cyDaoMate'] } });
    expect(parseSave(JSON.stringify(ended))).toEqual(ended);
  });
});

describe('上一世怎麼結束', () => {
  const asides = (lastCause: string | null, echoes = ['cyMargin']) => describeAdventure(facing('cyMeet', [], { echoes, lastCause }), chengyun.beats[0]!).slice(1);

  it('初見時依上一世的死因換一句話，沒有約定過就什麼也不說', () => {
    expect(asides('lampOut').join()).toContain('兩罐未拆封的燈油');
    expect(asides('daoDeath').join()).toContain('安神香');
    expect(asides('sectWar').join()).toContain('站最前面');
    for (const other of ['lifespan', null]) expect(asides(other)).toEqual([expect.stringContaining('寫的卻像是你')]);
    for (const cause of ['lampOut', 'daoDeath', 'sectWar', 'lifespan']) expect(asides(cause)).toHaveLength(1);
    expect(asides('daoDeath', [])).toEqual([]);
  });

  it('結算時記下，有 flag 的結局記 flag', () => {
    expect(run(born(1), { type: 'retire' }).meta.lastCause).toBe('retire');
    expect(run(born(1, { flags: ['cyBlankRetire'] }), { type: 'retire' }).meta.lastCause).toBe('cyBlankRetire');
  });
});

describe('跨世寄物', () => {
  const gear = (...owned: string[]): Partial<Life> => ({ gear: { owned, worn: { sword: null, robe: null, treasure: null } } });
  const [plain, fine] = [gearOf(0), gearOf(5)];

  it('挑最高階的裝備或破境丹；都沒有時靜默略過', () => {
    expect(treasured(born(1, { ...gear(plain!, fine!), pills: ['barrier', 'voidPill'] }).life)).toEqual({ kind: 'gear', id: fine });
    expect(treasured(born(1, { ...gear(plain!), pills: ['barrier', 'voidPill'] }).life)).toEqual({ kind: 'pill', id: 'voidPill' });
    const empty = born(1, { ...gear(), pills: [] });
    expect(applyEffects(empty, new Rng(1), [{ type: 'keepItem' }]).notes).toEqual([]);
    expect(empty.meta.keptByPainter).toBeNull();
  });

  it('裝備這一世照常使用，下一世初見取回一次', () => {
    const save = pick(facing('cyMarginBeat', ['cyMet', 'cyKnown'], {}, gear(fine!)), '留一句').save;
    expect(save.life.gear.owned).toContain(fine);
    expect(save.meta.keptByPainter).toEqual({ kind: 'gear', id: fine });
    const next = living(run(save, { type: 'retire' }, { type: 'nextLife' }, { type: 'reincarnate' }));
    Object.assign(next.life, { location: 'reedFerry', adventure: 'cyMeet', physiqueDraw: null, encounter: null });
    const { save: met, story } = pick(next, '舊詞');
    expect(met.life.gear.owned).toContain(fine);
    expect(met.meta.keptByPainter).toBeNull();
    expect(story.notes.join()).toContain('得到');
  });

  it('丹藥當場交出去，取回時不會多出一枚', () => {
    const save = born(1, { ...gear(), pills: ['voidPill', 'voidPill'], superb: ['voidPill'] });
    applyEffects(save, new Rng(1), [{ type: 'keepItem' }]);
    expect(save.life).toMatchObject({ pills: ['voidPill'], superb: ['voidPill'] });
    applyEffects(save, new Rng(1), [{ type: 'retrieveKeptItem' }, { type: 'retrieveKeptItem' }]);
    expect(save.life.pills).toHaveLength(2);
  });
});

function gearOf(tier: number): string {
  return gearItems.find((item) => item.tier === tier && item.slot === 'sword')!.id;
}

describe('閉關留字、護道與定界殘圖', () => {
  it('道侶閉關滿五年未被打斷，四成機會以留字取代紅塵紀事', () => {
    const rate = (months: number, flags: string[], stage = 12) => {
      const { worldlyChanges, chengyunSeclusionNotes: notes } = texts;
      const count = { note: 0, worldly: 0, sat: 0 };
      for (let seed = 1; seed <= 200; seed++) {
        const { save } = act(born(seed, { stage, maxStage: stage, flags, log: [], lifespanMonths: 600_000 }), { type: 'sit', months });
        const { life } = living(save);
        if (life.adventure || life.encounter) {
          expect(life.log.some(({ text }) => notes.includes(text))).toBe(false);
          continue;
        }
        const [note, worldly] = [notes, worldlyChanges].map((lines) => life.log.filter(({ text }) => lines.includes(text)).length);
        expect(note! + worldly!).toBe(months >= balance.worldlyMonths ? 1 : 0);
        count.sat += 1;
        count.note += note!;
      }
      expect(count.sat).toBeGreaterThan(50);
      return count.note / count.sat;
    };
    const mate = rate(60, ['cyDaoMate']);
    expect(mate).toBeGreaterThan(0.25);
    expect(mate).toBeLessThan(0.55);
    expect(rate(60, [])).toBe(0);
    expect(rate(59, ['cyDaoMate'])).toBe(0);
  });

  it('突破失敗的中重度後果替你擋下一次，輕傷不出手', () => {
    const fail = (flags: string[]) => search((seed) => {
      const save = born(1, { stage: 8, maxStage: 8, cultivation: requiredCultivation(8), flags, lifespanMonths: 60_000, attributes: { insight: 1, mood: 1, luck: 5 } });
      const outcome = attemptBreakthrough(save, new Rng(seed));
      const spared = outcome.text.includes('素絹');
      return spared ? { save, outcome } : undefined;
    });
    const { save, outcome } = fail(['cyDaoMate', 'cyGuardReady']);
    expect(outcome).toMatchObject({ type: 'failure' });
    expect(outcome.consequence).toBeUndefined();
    expect(save.life.afflictions).toEqual([]);
    expect(hasCompanion(save.life)).toBe(false);
  });

  it('死鬥落敗保住性命一次，之後就真的死了', () => {
    const fight = (save: LivingSave) => act({ ...save, life: { ...save.life, encounter: { enemyId: 'bandit', stage: 11, strength: 5, deadly: true } } }, { type: 'fight' });
    const { save: after, battle } = fight(born(1, { flags: ['cyDaoMate', 'cyGuardReady'], stage: 3 }));
    expect(battle).toMatchObject({ rescued: true, rescuer: '澄雲' });
    expect(living(after).life.flags).toEqual(['cyDaoMate']);
    expect(fight(living(after)).save.phase).toBe('settlement');
  });

  const face = (encounter: Partial<Encounter>, flags = ['cyDomainScroll']) => born(3, {
    stage: 15, maxStage: 15, flags, encounter: { enemyId: 'stairRemains', stage: 15, strength: 1, deadly: false, ...encounter },
  });
  const field = { domain: 'swordDomain', laws: ['thunderCountdown'] } as const;

  it('殘圖在第一場有領域或法則的戰鬥自動耗去：先抹平領域，沒有領域才抵消一條法則', () => {
    const { save, battle } = act(face({ domain: field.domain, laws: [...field.laws] }), { type: 'fight' });
    expect(battle!.report.field.laws).toEqual(field.laws);
    expect(battle!.report.field.domains).not.toContain(field.domain);
    expect(battle!.report.rounds[0]!.lines[0]!.text).toContain('定界殘圖');
    expect(living(save).life.flags).not.toContain('cyDomainScroll');

    const lawful = act(face({ laws: ['karmaMirror', 'qiDrought'] }), { type: 'fight' });
    expect(lawful.battle!.report.field.laws).toEqual(['qiDrought']);
    expect(living(lawful.save).life.flags).not.toContain('cyDomainScroll');
  });

  it('尋常戰鬥不耗殘圖；預估勝算算進殘圖卻不耗去', () => {
    const plain = act(face({}), { type: 'fight' });
    expect(living(plain.save).life.flags).toContain('cyDomainScroll');
    expect(plain.battle!.report.rounds[0]!.lines[0]!.text).not.toContain('定界殘圖');
    const { life } = face({ laws: ['karmaMirror'] });
    const { life: bare } = face({}, []);
    expect(estimateWinRate(life, life.encounter!, 40)).toBe(estimateWinRate(bare, bare.encounter!, 40));
    expect(life.flags).toContain('cyDomainScroll');
  });
});

describe('第 24 版存檔', () => {
  it('補上死因與寄物，其餘不變；不存在的東西讀不進來', () => {
    const save = born(2);
    const old = JSON.parse(JSON.stringify({ ...save, version: 24 }));
    delete old.meta.lastCause;
    delete old.meta.keptByPainter;
    expect(parseSave(JSON.stringify(old))).toEqual(save);
    const changed = (meta: object) => () => parseSave(JSON.stringify({ ...save, meta: { ...save.meta, ...meta } }));
    expect(changed({ lastCause: 'lampOut', keptByPainter: { kind: 'pill', id: 'barrier' } })).not.toThrow();
    expect(changed({ lastCause: 'daoDeath' })).not.toThrow();
    expect(changed({ lastCause: 'noSuch' })).toThrow();
    expect(changed({ lastCause: undefined })).toThrow();
    expect(changed({ keptByPainter: { kind: 'gear', id: 'barrier' } })).toThrow();
    expect(changed({ keptByPainter: { kind: 'art', id: 'barrier' } })).toThrow();
    // 試玩版寄放過的技法直接作廢，存檔仍讀得進來
    expect(changed({ keptByPainter: { kind: 'skill', id: 'any' } })()).toEqual(save);
  });
});
