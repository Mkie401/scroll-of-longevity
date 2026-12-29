import { describe, expect, it } from 'vitest';
import { activeArts, isWhole, secondFactor, skillSlots } from '../src/core/arts';
import { simulateBattle, type BattleReport } from '../src/core/battle';
import { arts, balance, byId, endings, gearItems, gearRules, mainClues, sects } from '../src/core/data';
import { playerFighter } from '../src/core/fighter';
import { act, type Action } from '../src/core/game';
import { rollGear } from '../src/core/gear';
import { freshStanding } from '../src/core/sect';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { LAST_STAGE, requiredCultivation } from '../src/core/stages';
import { enemyFighter } from '../src/core/travel';
import { canWithdraw, passTribulation, tribulationEncounter } from '../src/core/tribulation';
import type { FinalChoice, Life, LivingSave, Save, TribulationDelve } from '../src/core/types';
import { born, living, run, search } from './helpers';

const at = (stage: number, change: Partial<Life> = {}, seed = 1) => born(seed, {
  stage, maxStage: stage, roots: ['fire'], attributes: { insight: 5, mood: 5, luck: 5 }, birthMood: 5,
  ageMonths: 60_000, lifespanMonths: 200_000, lifespanWarned: false, location: 'voidPost', ...change,
});
const peak = (change: Partial<Life> = {}, seed = 1) => at(LAST_STAGE, { cultivation: requiredCultivation(LAST_STAGE), ...change }, seed);
const inSect = (rank: number, merit = 9000): Partial<Life> => ({ location: 'lieyang', sect: { id: 'lieyang', rank, merit, totalMerit: merit, joinedAge: 200, ...freshStanding() } });
const facing = (step: 1 | 2 | 3, change: Partial<Life> = {}, delve: Partial<TribulationDelve> = {}) =>
  peak({ delve: { kind: 'tribulation', step, health: 1, qi: 1, ...delve }, ...change });
/** 某一格的古寶 */
function relic(slot: string): string {
  return gearItems.find((item) => item.slot === slot && item.tier === gearRules.tiers.length - 1)!.id;
}
/** 殘劍谷的大乘劍修，功法、技法、領域都齊了，三劫都有一搏之力 */
const VALLEY = byId(sects, 'canjian');
const mighty: Partial<Life> = {
  roots: ['metal'], physique: 'innateSword', knownArts: [VALLEY.art, 'breathFragment'], knownSkills: VALLEY.skills, mastery: Object.fromEntries(VALLEY.skills.map((id) => [id, 200])),
  loadout: { ...born().life.loadout, art: VALLEY.art, second: 'breathFragment', skills: VALLEY.skills.slice(0, 4) },
  gear: { owned: ['sword', 'robe', 'treasure'].map(relic), worn: { sword: relic('sword'), robe: relic('robe'), treasure: relic('treasure') } },
};
const everyClue = mainClues.flatMap(({ id, fragments }) => fragments?.map((part) => part.id) ?? [id]);
const ending = (save: Save): string => {
  if (save.phase !== 'settlement') throw new Error('還沒有結算');
  return save.settlement.endingId;
};
const encounterOf = ({ life }: LivingSave) => tribulationEncounter(life as Life & { delve: TribulationDelve });

describe('合體與大乘', () => {
  it('四個技法格，輔修從合體起完整生效', () => {
    const [main, second] = arts.filter((art) => art.layers && !art.lost);
    const loadout = { ...born().life.loadout, art: main!.id, second: second!.id };
    const before = at(17, { knownArts: [main!.id, second!.id], loadout }).life;
    const after = at(18, { knownArts: [main!.id, second!.id], loadout }).life;
    expect([before, after].map(skillSlots)).toEqual([3, 4]);
    expect(isWhole(before)).toBe(false);
    expect(secondFactor(before)).toBeLessThan(1);
    expect(secondFactor(after)).toBe(1);
    expect(activeArts(after)).toHaveLength(2);
    // 主輔對調，輔修那一門給的效果一樣
    const swapped = activeArts({ ...after, loadout: { ...loadout, art: second!.id, second: main!.id } });
    expect(activeArts(after)[1]!.passive).toEqual(swapped[0]!.passive);
  });

  it('裝備止於古寶，任何境界都抽得到', () => {
    for (const realm of [5, 6, 7]) {
      for (let seed = 0; seed < 40; seed++) {
        const item = rollGear(at(realm * 3).life, new Rng(seed));
        if (item) expect(item.tier).toBeLessThan(gearRules.tiers.length);
      }
    }
  });

  it('平靜遊歷一次三年，閉關以十年計', () => {
    const before = at(18);
    const after = living(run(before, { type: 'travel' }));
    expect(after.life.ageMonths - before.life.ageMonths).toBe(36);
    expect(balance.pace.at(-1)).toMatchObject({ sit: [{ months: 120 }, { months: 360 }] });
  });

  it('封山舊客考校得勝，或說動了他，才得《斷橋之證》', () => {
    const met = at(18, { location: 'silentHall', adventure: 'sealedGuest' });
    const fought = living(run(met, { type: 'choose', index: 0 }));
    expect(fought.life.encounter).toMatchObject({ enemyId: 'sealedGuest', deadly: false, laws: ['karmaMirror'] });
    const won = search((seed) => {
      const { save, battle } = act({ ...fought, rng: seed * 7919, life: { ...fought.life, ...mighty } }, { type: 'fight' });
      return battle!.report.winner === 'player' ? living(save) : undefined;
    });
    expect(won.meta.clues).toContain('brokenBridge');
    const told = search((seed) => {
      const save = living(act({ ...met, rng: seed * 7919 }, { type: 'choose', index: 1 }).save);
      return save.meta.clues.length ? save : undefined;
    });
    expect(told.meta.clues).toEqual(['brokenBridge']);
  });
});

describe('護道底蘊', () => {
  it('真傳以上在自家山門立下護道大陣', () => {
    const before = at(21, inSect(2));
    const after = living(run(before, { type: 'prepareGuard', way: 'sect' }));
    expect(after.life.flags).toContain('sectGuard');
    expect(after.life.sect!.merit).toBe(6000);
    expect(after.worldMonths).toBe(before.worldMonths);
    for (const change of [inSect(1), inSect(2, 2999), { ...inSect(2), location: 'voidPost' }]) {
      expect(() => run(at(21, change), { type: 'prepareGuard', way: 'sect' })).toThrow();
    }
    expect(() => run(at(20, inSect(3)), { type: 'prepareGuard', way: 'sect' })).toThrow();
    expect(() => run(after, { type: 'prepareGuard', way: 'sect' })).toThrow('已備妥');
  });

  it('無門無派的人在古域驛站煉製避雷陣盤', () => {
    const after = living(run(at(21, { stones: 80_000 }), { type: 'prepareGuard', way: 'array' }));
    expect(after.life.flags).toContain('arrayGuard');
    expect(after.life.stones).toBe(20_000);
    expect(() => run(at(21, { stones: 10 }), { type: 'prepareGuard', way: 'array' })).toThrow('靈石不足');
    expect(() => run(at(21, { ...inSect(3), location: 'voidPost', stones: 80_000 }), { type: 'prepareGuard', way: 'array' })).toThrow();
  });
});

describe('渡劫', () => {
  it('大乘圓滿才能引動，之後只能渡劫或整備，也不花時間', () => {
    expect(() => run(at(LAST_STAGE), { type: 'startTribulation' })).toThrow();
    const before = peak();
    const save = living(run(before, { type: 'startTribulation' }));
    expect(save.life.delve).toEqual({ kind: 'tribulation', step: 1, health: 1, qi: 1 });
    expect(parseSave(JSON.stringify(save))).toEqual(save);
    for (const action of [{ type: 'travel' }, { type: 'sit', months: 120 }, { type: 'retire' }, { type: 'withdrawTribulation' }, { type: 'chooseFinalEnding', id: 'carveNight' }] as Action[]) {
      expect(() => act(save, action), action.type).toThrow();
    }
    expect(() => run(save, { type: 'equip', loadout: { ...save.life.loadout, skills: [] } })).not.toThrow();
    expect(act(save, { type: 'advanceTribulation' }).save.worldMonths).toBe(before.worldMonths);
  });

  it('第一劫雙法則並存，宗門大陣或避雷陣盤擋下靈氣斷流並用掉', () => {
    expect(encounterOf(facing(1)).laws).toEqual(['thunderCountdown', 'qiDrought']);
    for (const flag of ['sectGuard', 'arrayGuard']) {
      const save = facing(1, { flags: [flag], ...mighty });
      expect(encounterOf(save).laws).toEqual(['thunderCountdown']);
      const { save: after, battle } = act(save, { type: 'advanceTribulation' });
      expect(battle!.report.rounds[0]!.lines[0]!.text).toMatch(/護道大陣|避雷陣盤/);
      if (after.phase === 'life') expect(after.life.flags).not.toContain(flag);
    }
    expect(act(facing(1), { type: 'advanceTribulation' }).battle!.report.rounds[0]!.lines[0]!.text).not.toMatch(/護道大陣|避雷陣盤/);
  });

  it('第二劫的領域與衰朽由同行的澄雲壓下，因果鏡面仍在', () => {
    expect(encounterOf(facing(2))).toMatchObject({ domain: 'silenceDomain', laws: ['karmaMirror', 'decayingLife'] });
    const save = facing(2, { flags: ['cyFinalCompanion'] });
    expect(encounterOf(save).laws).toEqual(['karmaMirror']);
    expect(encounterOf(save).domain).toBeUndefined();
    const { battle } = act(save, { type: 'advanceTribulation' });
    expect(battle!.report.rounds[0]!.lines[0]!.text).toContain('澄雲展卷');
  });

  it('第三劫每三回合輪替一條法則', () => {
    const save = facing(3);
    const encounter = encounterOf(save);
    expect(encounter.lawCycle).toBe(3);
    // 雙方都打不死對方，看滿全程
    const mute = (fighter: ReturnType<typeof playerFighter>) => ({ ...fighter, stats: { ...fighter.stats, hp: 1e9 }, skills: [] });
    const report = simulateBattle(mute(playerFighter(save.life)), mute(enemyFighter(encounter)), new Rng(1));
    const turns = report.rounds.map(({ lines }) => /雷罰倒數|因果鏡面|靈氣斷流/.exec(lines.filter(({ hit }) => !hit).map((line) => line.text).join('\n'))?.[0]);
    expect([turns[0], turns[3], turns[6], turns[9]]).toEqual(['雷罰倒數', '因果鏡面', '靈氣斷流', '雷罰倒數']);
  });

  it('定界殘圖排在護道之後，只抹平剩下的，用過即毀；輪替的法則少一條照樣輪轉', () => {
    const opening = (step: 1 | 2 | 3, flags: string[]) => {
      const save = facing(step, { flags: [...flags, 'cyDomainScroll'] });
      const { save: after, battle } = act(save, { type: 'advanceTribulation' });
      if (after.phase === 'life') expect(after.life.flags).not.toContain('cyDomainScroll');
      return { field: battle!.report.field, lines: battle!.report.rounds.flatMap(({ lines }) => lines.map((line) => line.text)) };
    };
    const second = opening(2, []);
    expect(second.field.domains).not.toContain('silenceDomain');
    expect(second.field.laws).toEqual(['karmaMirror', 'decayingLife']);
    // 殘圖與澄雲各寫一條，互不蓋掉
    const both = opening(2, ['cyFinalCompanion']);
    expect(both.field.laws).toEqual([]);
    expect(both.lines[0]).toContain('定界殘圖');
    expect(both.lines[1]).toContain('澄雲展卷');
    const third = opening(3, []);
    expect(third.field).toMatchObject({ laws: ['karmaMirror', 'qiDrought'], lawCycle: 3 });
    expect(third.lines).toContainEqual(expect.stringContaining('「因果鏡面」先行'));
    // 再加陣盤只剩一條，不再輪替
    expect(opening(3, ['arrayGuard']).field.laws).toEqual(['karmaMirror']);
  });

  it('過了一劫，傷勢帶進下一劫；三劫連過便來到斷橋前', () => {
    const won = (save: LivingSave) => search((seed) => {
      const { save: after } = act({ ...save, rng: seed * 7919 }, { type: 'advanceTribulation' });
      return after.phase === 'life' ? after : undefined;
    });
    const second = won(facing(1, mighty));
    expect(second.life.delve).toMatchObject({ step: 2 });
    const { health } = second.life.delve as TribulationDelve;
    expect(health).toBeGreaterThan(0);
    expect(health).toBeLessThanOrEqual(1);
    const wounded = facing(2, {}, { health: 0.4 });
    const { battle } = act(wounded, { type: 'advanceTribulation' });
    expect(battle!.report.rounds[0]!.lines[0]!.hp.player).toBeLessThanOrEqual(Math.round(battle!.report.maxHp.player * 0.4));
    const bridge = won(won(second));
    expect(bridge.life.delve).toMatchObject({ step: 3, deciding: true });
    expect(parseSave(JSON.stringify(bridge))).toEqual(bridge);
    expect(() => act(bridge, { type: 'advanceTribulation' })).toThrow();
  });

  it('劫前餘裕讓第一劫之後多回復四成氣血與靈力，第二劫之後不加', () => {
    const passed = (step: 1 | 2, upgrades: Life['upgrades']) => {
      const { life } = facing(step, { upgrades });
      // 只剩一成氣血與靈力，險勝這一劫
      const report = { winner: 'player', maxHp: { player: 100, enemy: 100 }, maxQi: { player: 100, enemy: 100 }, rounds: [{ lines: [{ hp: { player: 10, enemy: 0 }, qi: { player: 10, enemy: 0 } }] }] } as unknown as BattleReport;
      expect(passTribulation(life, report)).toBe(true);
      const { health, qi } = life.delve as TribulationDelve;
      expect(qi).toBe(health);
      return health;
    };
    expect(passed(1, {})).toBeCloseTo(0.4);
    expect(passed(1, { tribulationBuffer: 1 })).toBeCloseTo(0.8);
    expect(passed(2, { tribulationBuffer: 1 })).toBeCloseTo(0.4);
  });

  it('引動天劫便永久記下，與勝敗無關', () => {
    const save = living(run(peak(), { type: 'startTribulation' }));
    expect(save.meta.tribulationSeen).toBe(true);
    const lost = run({ ...save, life: { ...save.life, delve: { kind: 'tribulation', step: 1, health: 0.01, qi: 1 }, attributes: { insight: 1, mood: 1, luck: 1 } } }, { type: 'advanceTribulation' });
    expect(lost.phase).toBe('settlement');
    expect(lost.meta).toMatchObject({ tribulationSeen: true, highestStageReached: LAST_STAGE });
  });

  it('敗於任何一劫都是《道消劫下》，護身的手段也救不了', () => {
    for (const step of [1, 2, 3] as const) {
      const { save } = act(facing(step, { flags: ['cyCompanion'], attributes: { insight: 1, mood: 1, luck: 1 } }, { health: 0.01 }), { type: 'advanceTribulation' });
      expect(ending(save)).toBe('tribulationDeath');
    }
    expect(byId(endings, 'tribulationDeath').points).toBe(15);
  });

  it('第三劫前可以收劍，沒有留白約定時是《封山長生》', () => {
    expect([1, 2, 3].map((step) => canWithdraw({ kind: 'tribulation', step: step as 1, health: 1, qi: 1 }))).toEqual([false, false, true]);
    expect(ending(run(facing(3), { type: 'withdrawTribulation' }))).toBe('sealMountain');
    expect(ending(run(facing(3, { flags: ['cyBlankRetire'] }), { type: 'withdrawTribulation' }))).toBe('blankLife');
    expect(ending(run(peak(), { type: 'retire' }))).toBe('sealMountain');
    expect(ending(run(peak({ flags: ['cyBlankRetire'] }), { type: 'retire' }))).toBe('blankLife');
  });
});

describe('終局抉擇', () => {
  const bridge = (known: string[], flags: string[] = []) => {
    const save = facing(3, { flags }, { deciding: true });
    save.meta.clues = known;
    return save;
  };
  const choose = (save: LivingSave, id: FinalChoice) => run(save, { type: 'chooseFinalEnding', id });

  it('集齊八條主線才能破界，凡軀之證不算在內', () => {
    expect(ending(choose(bridge(everyClue), 'breakBound'))).toBe('breakBound');
    for (const missing of everyClue) {
      const known = [...everyClue.filter((id) => id !== missing), 'mortal'];
      expect(() => choose(bridge(known), 'breakBound'), missing).toThrow();
      expect(ending(choose(bridge(known), 'carveNight'))).toBe('carveNight');
    }
  });

  it('兩個終局各給八十與六十點，澄雲同行時破界多一段', () => {
    expect(['breakBound', 'carveNight', 'sealMountain'].map((id) => byId(endings, id).points)).toEqual([80, 60, 40]);
    const settled = (flags: string[]) => {
      const save = choose(bridge(everyClue, flags), 'breakBound');
      expect(parseSave(JSON.stringify(save))).toEqual(save);
      return save.phase === 'settlement' ? save.settlement.asides : [];
    };
    expect(settled([])).toEqual([]);
    expect(settled(['cyFinalCompanion'])).toEqual(['cyFinalCompanion']);
    expect(byId(endings, 'breakBound').asides![0]!.text).toContain('澄雲');
  });
});

describe('第 26 版存檔', () => {
  it('第 25 版停在煉虛圓滿的人多一則提示，之後能衝擊合體', () => {
    const capped = at(17, { cultivation: requiredCultivation(17) });
    const upgraded = living(parseSave(JSON.stringify({ ...capped, version: 25 })));
    expect(upgraded.version).toBe(34);
    expect(upgraded.life.log.at(-1)!.text).toContain('合體');
    expect(() => act(upgraded, { type: 'breakthrough' })).not.toThrow();
  });

  it('不合理的渡劫進度讀不進來', () => {
    for (const delve of [{ step: 4 }, { health: 2 }, { step: 1, deciding: true }]) {
      expect(() => parseSave(JSON.stringify(facing(3, {}, delve as never)))).toThrow();
    }
    expect(() => parseSave(JSON.stringify(at(20, { delve: { kind: 'tribulation', step: 1, health: 1, qi: 1 } })))).toThrow();
  });
});
