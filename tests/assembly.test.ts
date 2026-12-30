import { describe, expect, it } from 'vitest';
import { describeAdventure, openChoices } from '../src/core/adventure';
import { assemblyOptions, assemblySchedule, attendance, boutEncounter, heirMood, isCompeting, opponentOf, whyNoAssembly, winsOf } from '../src/core/assembly';
import { underRule } from '../src/core/assembly-rules';
import type { Fighter } from '../src/core/battle';
import { adventures, assembly, byId, gearItems, mainClues, sects } from '../src/core/data';
import { act } from '../src/core/game';
import { parseSave } from '../src/core/save';
import { championFlag, freshStanding } from '../src/core/sect';
import type { AssemblyDelve, Life, LivingSave } from '../src/core/types';
import { born, living, search } from './helpers';

const OPEN = 360;
const member = (id: string, merit = 0) => ({ id, rank: 0, merit, totalMerit: merit, joinedAge: 0, ...freshStanding() });
/** 開鑼那個月，人在天衍城 */
const inCity = (stage: number, change: Partial<Life> = {}, worldMonths = OPEN): LivingSave => {
  const save = born(1, { location: 'city', stage, maxStage: stage, lifespanMonths: 12_000, stones: 500, ...change });
  save.worldMonths = worldMonths;
  return save;
};
const enter = (save: LivingSave) => living(act(save, { type: 'assembly' }).save);
const delveOf = ({ life }: LivingSave) => life.delve as AssemblyDelve;
const go = (save: LivingSave, type: string, scene?: string) => {
  const index = assemblyOptions(save, delveOf(save)).findIndex((o) => o.type === type && (!scene || (o.type === 'scene' && o.scene.id === scene)));
  if (index < 0) throw new Error(`沒有 ${scene ?? type}`);
  return living(act(save, { type: 'explore', index }).save);
};
const pick = (save: LivingSave, label: string) => {
  const { index } = openChoices(save, byId(adventures, save.life.adventure!)).find(({ choice }) => choice.label.includes(label))!;
  return living(act(save, { type: 'choose', index }).save);
};
const settle = (save: LivingSave, won: boolean) => search((seed) => {
  const ready = structuredClone(save);
  ready.life.encounter!.strength = won ? 0.05 : 8;
  const { save: after, battle } = act({ ...ready, rng: seed * 7919 }, { type: 'fight' });
  return (battle!.report.winner === 'player') === won ? living(after) : undefined;
}, 60);
const seated = (stage = 4, change: Partial<Life> = {}, worldMonths = OPEN) => enter(inCity(stage, { sect: member('taibai'), flags: [championFlag('taibai')], ...change }, worldMonths));
/** 一路打到底，回到夜裡 */
const sweep = (save: LivingSave, wins = 4) => {
  let now = go(save, 'dawn');
  while (delveOf(now).night) now = go(now.life.adventure ? pick(now, openChoices(now, byId(adventures, now.life.adventure)).at(-1)!.choice.label) : now, 'dawn');
  for (let i = 0; i < 4 && isCompeting(delveOf(now)); i++) now = settle(go(now, 'bout'), i < wins);
  return now;
};
const toAward = (save: LivingSave) => {
  let now = save;
  while (delveOf(now).day < 4) {
    now = go(now, 'dawn');
    if (now.life.adventure && delveOf(now).day < 4) now = pick(now, openChoices(now, byId(adventures, now.life.adventure)).at(-1)!.choice.label);
  }
  return now;
};

describe('賽程與名額', () => {
  it('六十年一屆，開放兩年，每屆只能去一次', () => {
    expect([0, 359, 360, 383, 384, 1080].map((m) => assemblySchedule(m).open)).toEqual([false, false, true, true, false, true]);
    expect(whyNoAssembly(inCity(4, {}, 100))).toBe('尚未開鑼');
    const save = enter(inCity(4));
    expect(whyNoAssembly(save)).toBe('這一屆已經去過');
    expect(whyNoAssembly({ ...save, worldMonths: 1080 })).toBeNull();
  });

  it('築基到合體下場，大乘坐貴賓席，練氣隨宗門觀禮；魔修只能易容潛入', () => {
    expect([3, 8, 9, 20, 21].map((stage) => attendance(inCity(stage).life))).toEqual(['contest', 'contest', 'contest', 'contest', 'guest']);
    expect(attendance(inCity(1).life)).toBeNull();
    expect(attendance(inCity(1, { sect: member('taibai'), location: byId(sects, 'taibai').location }).life)).toBe('escort');
    const demon = sects.find(({ faction }) => faction === 'demonic')!.id;
    expect(attendance(inCity(4, { sect: member(demon) }).life)).toBe('disguise');
    expect(whyNoAssembly(inCity(10, { sect: member(demon) }))).toContain('藏不住氣息');
    const guest = enter(inCity(21));
    expect(guest.life).toMatchObject({ adventure: 'asmGuest', delve: null });
    expect(pick(guest, '那面碑').meta.pages).toContain('asmRoster');
  });

  it('大比魁首直接入選；其餘以貢獻換或再比一場，落敗也能留下觀禮', () => {
    expect(delveOf(seated()).seat).toBe('held');
    const poor = enter(inCity(4, { sect: member('taibai', 10) }));
    expect(assemblyOptions(poor, delveOf(poor))[0]).toMatchObject({ type: 'merit', barred: '貢獻不足' });
    expect(() => go(poor, 'merit')).toThrow('貢獻不足');
    const bought = go(enter(inCity(4, { sect: member('taibai', 100) })), 'merit');
    expect(bought.life.sect!.merit).toBe(100 - assembly.seatPrice);
    const rogue = enter(inCity(4));
    expect(assemblyOptions(rogue, delveOf(rogue)).map(({ type }) => type)).toEqual(['contend', 'watch']);
    expect(delveOf(settle(go(rogue, 'contend'), true)).seat).toBe('held');
    const out = settle(go(rogue, 'contend'), false);
    expect(delveOf(out).seat).toBe('out');
    expect(go(pick(toAward(out), '低頭'), 'dawn').life.delve).toBeNull();
  });

  it('十六席裡十二宗各一人，散修四席；她在對面的半區，遇上你之前不會輸', () => {
    for (let seed = 1; seed < 30; seed++) {
      const save = enter({ ...inCity(7, { sect: member('taibai'), flags: [championFlag('taibai')] }), rng: seed * 7919 });
      const { entrants, self } = delveOf(save);
      const houses = entrants.flatMap(({ sect }) => (sect ? [sect] : []));
      expect([entrants.length, houses.length, new Set(houses).size]).toEqual([16, 12, 12]);
      const seat = entrants.findIndex(({ heir }) => heir);
      expect(Math.floor(seat / 4)).toBe(Math.floor(self / 4) ^ 1);
    }
    let now = sweep(seated(7), 0);
    expect(delveOf(now).rounds[2]).toContain(delveOf(now).entrants.findIndex(({ heir }) => heir));
    now = go(go(seated(), 'dawn'), 'bout');
    now = settle(now, true);
    now = settle(go(now, 'bout'), true);
    expect(delveOf(now).entrants[opponentOf(delveOf(now))]!.heir).toBe('stranger');
    expect(go(now, 'bout').life.flags).toContain('asmVeil');
  });

  it('她在不在、怎麼看你，依先前的來往而定', () => {
    const mood = (flags: string[], group: number) => heirMood(born(1, { flags }).life, group);
    expect([mood([], 0), mood(['prMet'], 1), mood(['prMet', 'prBetrayed'], 0), mood(['prMet', 'prBetrayed'], 1), mood(['prMet', 'prSlain'], 1)]).toEqual(['stranger', 'friend', undefined, 'foe', undefined]);
  });
});

describe('比試與夜裡', () => {
  it('傷勢帶進下一場，兩場之間能做一件事', () => {
    const first = settle(go(go(seated(), 'dawn'), 'bout'), true);
    first.life.delve = { ...delveOf(first), health: 0.4 };
    expect(assemblyOptions(first, delveOf(first)).map(({ type }) => type)).toEqual(expect.arrayContaining(['treat', 'scout', 'bout']));
    const treated = go(first, 'treat');
    expect(delveOf(treated)).toMatchObject({ health: 0.4 + assembly.treat, breather: false });
    expect(assemblyOptions(treated, delveOf(treated)).map(({ type }) => type)).toEqual(['bout']);
    const scouted = go(first, 'scout');
    expect(boutEncounter(scouted.life, delveOf(scouted)).foeHealth).toBe(assembly.opening.scouted);
    const { battle } = act(go(first, 'bout'), { type: 'fight' });
    expect(battle!.report.rounds[0]!.lines[0]!.hp.player).toBeLessThan(battle!.report.maxHp.player * 0.6);
  });

  it('每晚兩件事，做完只能歇下', () => {
    let now = go(seated(), 'meditate');
    now = go(now, 'scene', 'asmMarket');
    now = pick(now, '人潮');
    expect(assemblyOptions(now, delveOf(now)).map(({ type }) => type)).toEqual(['dawn']);
  });

  it('本屆規矩雙方都守', () => {
    const fighter = { skills: [{ effects: [{ type: 'summon' }] }, { effects: [] }], passives: [{ formation: {} }] } as unknown as Fighter;
    expect(underRule(fighter, undefined)).toBe(fighter);
    expect(underRule(fighter, 'noFormation').passives).toEqual([{}]);
    expect(underRule(fighter, 'noMinions').skills).toHaveLength(1);
    expect(underRule(fighter, 'fewer').skills).toHaveLength(1);
    expect(underRule(fighter, 'lean').energy).toBe(0.6);
  });

  it('全程的存檔都能往返，也都能走到散會', () => {
    for (const [stage, wins] of [[4, 4], [7, 2], [7, 0]] as const) {
      let now = sweep(seated(stage), wins);
      expect(parseSave(JSON.stringify(now))).toEqual(now);
      expect(winsOf(delveOf(now))).toBe(wins);
      now = toAward(now);
      if (now.life.adventure) now = pick(now, '低頭');
      expect(parseSave(JSON.stringify(now))).toEqual(now);
      now = go(now, 'dawn');
      expect(now.life.delve).toBeNull();
      expect(now.life.flags.filter((flag) => assembly.passing.includes(flag))).toEqual([]);
    }
  });
});

describe('頒獎', () => {
  it('兩組的魁首各讀到半面碑，湊齊旁證；不算進主線', () => {
    const golden = toAward(sweep(seated(7)));
    expect(golden.meta.clues).toContain('steleBack');
    expect(golden.life.gear.owned).toContain(delveOf(golden).prize);
    expect(golden.life.sect!.merit).toBe(assembly.rewards.merit[4]);
    const start = inCity(4, { sect: member('taibai'), flags: [championFlag('taibai')] });
    start.meta.clues.push('steleBack');
    const both = toAward(sweep(enter(start)));
    expect(both.meta.clues).toEqual(expect.arrayContaining(['steleFront', 'steleBack']));
    expect(mainClues.map(({ id }) => id)).not.toContain('championStele');
    expect(byId(gearItems, delveOf(both).prize).unique).toBe(true);
  });

  it('沒奪魁讀不到碑，也拿不到獎品', () => {
    const now = toAward(sweep(seated(7), 3));
    expect(now.meta.clues).toEqual([]);
    expect(now.life.gear.owned).not.toContain(delveOf(now).prize);
  });

  it('押注走到決賽才贏回來', () => {
    const start = seated(4, { flags: [championFlag('taibai'), 'pawnMet'] });
    const bet = pick(go(start, 'scene', 'asmPawn'), '十年壽元');
    expect(bet.life.lifespanMonths).toBe(start.life.lifespanMonths - 120);
    const gain = (wins: number) => toAward(sweep(bet, wins)).life.lifespanMonths - bet.life.lifespanMonths;
    expect([gain(3), gain(2)]).toEqual([240, 0]);
  });

  it('慶功宴上怎麼待她，會留到她的劇情裡', () => {
    const feast = toAward(sweep(seated(4), 1));
    expect(feast.life.adventure).toBe('asmFaces');
    const sold = pick(feast, '眼色');
    expect(sold.life.flags).toContain('asmAccused');
    const beat = byId(adventures, 'prEscort');
    expect(describeAdventure(sold, beat).join('')).toContain('使眼色的人');
    expect(describeAdventure(pick(feast, '低頭'), beat).join('')).toContain('這隻手你認得');
  });

  it('答應替她拓碑，奪魁那晚交給她', () => {
    const start = seated(7, { flags: [championFlag('taibai'), 'prMet', 'prSaved'] });
    let now = toAward(sweep(pick(go(start, 'scene', 'asmPromise'), '答應')));
    now = pick(now, '低頭');
    now = pick(go(now, 'scene', 'asmRubbing'), '什麼也不問');
    expect(now.life.flags).toContain('asmRubbing');
  });

  it('提前離席沒有獎，也不能再回來', () => {
    const left = living(act(seated(), { type: 'leaveRealm' }).save);
    expect(left.life.delve).toBeNull();
    expect(whyNoAssembly(left)).toBe('這一屆已經去過');
  });
});
