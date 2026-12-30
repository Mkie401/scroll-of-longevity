import { describe, expect, it } from 'vitest';
import { describeAdventure, openChoices } from '../src/core/adventure';
import { assemblyOptions, attendance, boutEncounter, isCompeting, isDark, opponentOf, whyNoAssembly, winsOf } from '../src/core/assembly';
import { underRule } from '../src/core/assembly-rules';
import { formCircle } from '../src/core/circle';
import { simulateBattle, type BattleReport, type Fighter } from '../src/core/battle';
import { adventures, assembly, byId, gearItems, mainClues, sects, skills, type Skill } from '../src/core/data';
import { playerFighter } from '../src/core/fighter';
import { act } from '../src/core/game';
import { describePassive, rollGear } from '../src/core/gear';
import { stakeable } from '../src/core/mastery';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { freshStanding } from '../src/core/sect';
import { startTribulation } from '../src/core/tribulation';
import type { AssemblyDelve, Life, LivingSave } from '../src/core/types';
import { born, living, search } from './helpers';

const member = (rank: number, merit = 0) => ({ id: 'taibai', rank, merit, totalMerit: merit, joinedAge: 0, ...freshStanding() });
const inCity = (stage: number, change: Partial<Life> = {}, worldMonths = 360): LivingSave => {
  const save = born(1, { location: 'city', stage, maxStage: stage, lifespanMonths: 60_000, stones: 500, sect: member(2), ...change });
  save.worldMonths = worldMonths;
  if (save.life.sect && save.life.sect.rank >= 1) formCircle(save.life, new Rng(3));
  return save;
};
const enter = (save: LivingSave) => living(act(save, { type: 'assembly' }).save);
const delveOf = ({ life }: LivingSave) => life.delve as AssemblyDelve;
const typesOf = (save: LivingSave) => assemblyOptions(save, delveOf(save)).map(({ type }) => type);
const go = (save: LivingSave, type: string, scene?: string) => {
  const index = assemblyOptions(save, delveOf(save)).findIndex((o) => o.type === type && (!scene || (o.type === 'scene' && o.scene.id === scene)));
  if (index < 0) throw new Error(`沒有 ${scene ?? type}`);
  return living(act(save, { type: 'explore', index }).save);
};
const sceneIds = (save: LivingSave) => assemblyOptions(save, delveOf(save)).flatMap((option) => (option.type === 'scene' ? [option.scene.id] : []));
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
/** 走到自己上臺的那一夜，打到底 */
const sweep = (save: LivingSave, wins: number) => {
  let now = save;
  while (delveOf(now).night) now = go(now, 'dawn');
  for (let i = 0; i < 3 && isCompeting(delveOf(now)); i++) now = settle(go(now, 'bout'), i < wins);
  return now;
};
const toAward = (save: LivingSave) => {
  let now = save;
  while (delveOf(now).day < 4) now = go(now, 'dawn');
  return now;
};
const GROUPS = [[10, 'nascent', 3], [13, 'ascend', 2], [16, 'ascend', 2]] as const;

describe('高階組的賽程', () => {
  it('真傳以上直接有席位，其餘以貢獻換，散修走資格賽', () => {
    expect(delveOf(enter(inCity(10))).seat).toBe('held');
    expect(typesOf(enter(inCity(10, { sect: member(1, 100) })))).toEqual(['merit', 'contend', 'watch']);
    const rogue = enter(inCity(13, { sect: null }));
    expect(typesOf(rogue)).toEqual(['contend', 'watch']);
    expect(delveOf(settle(go(rogue, 'contend'), true)).seat).toBe('held');
  });

  it('元嬰組八席、問道組四席；問道組的對手與你同一個大境界，煉虛以上各有領域', () => {
    for (let seed = 1; seed < 25; seed++) {
      for (const [stage, , rounds] of GROUPS) {
        for (const sect of [member(2), null]) {
          const { entrants, self } = delveOf(enter({ ...inCity(stage, { sect }), rng: seed * 7919 }));
          expect(entrants).toHaveLength(2 ** rounds);
          const others = entrants.filter((_, index) => index !== self);
          expect(others.every((one) => Math.floor(one.stage / 3) === Math.floor(stage / 3) && Boolean(one.domain) === stage >= 15)).toBe(true);
          const houses = entrants.flatMap((one) => (one.sect ? [one.sect] : []));
          expect(new Set(houses).size).toBe(houses.length);
          if (stage === 10) expect(houses).toHaveLength(6);
          expect(new Set(entrants.map(({ name }) => name)).size).toBe(entrants.length);
        }
      }
    }
  });

  it('白天辦兩件事，入夜才上臺，比完只剩歇下', () => {
    let now = enter(inCity(10));
    expect(isDark(delveOf(now))).toBe(false);
    now = go(go(now, 'meditate'), 'scout');
    expect(typesOf(now)).toEqual(['dawn']);
    now = go(now, 'dawn');
    expect(delveOf(now)).toMatchObject({ day: 2, night: true, acts: 2 });
    now = go(now, 'dawn');
    expect(delveOf(now)).toMatchObject({ day: 2, night: false });
    expect(typesOf(now)).toEqual(['bout']);
    now = settle(go(now, 'bout'), false);
    expect(delveOf(now)).toMatchObject({ day: 2, seat: 'done', acts: 0 });
    expect(isDark(delveOf(now))).toBe(true);
    now = go(now, 'dawn');
    expect(delveOf(now)).toMatchObject({ day: 3, night: true, acts: 2 });
  });

  it('全程的存檔都能往返，也都能走到散會', () => {
    for (const [stage, , rounds] of GROUPS) {
      for (const wins of [0, 1, rounds]) {
        let now = sweep(enter(inCity(stage)), wins);
        expect(winsOf(delveOf(now))).toBe(wins);
        expect(parseSave(JSON.stringify(now))).toEqual(now);
        now = toAward(now);
        if (now.life.adventure) now = pick(now, '喝了它');
        now = go(now, 'dawn');
        expect(now.life.delve).toBeNull();
        expect(now.life.flags.filter((flag) => assembly.passing.includes(flag))).toEqual([]);
        expect(parseSave(JSON.stringify(now))).toEqual(now);
      }
    }
    // 不下場的人也看得完，沒有名次獎勵
    const out = go(enter(inCity(10, { sect: null })), 'watch');
    expect(toAward(out).life.stones).toBe(out.life.stones);
  });

  it('同一組一世只能奪魁一次，之後坐貴賓席；升上去還能再比另一組；也可以自己選貴賓席', () => {
    const champion = toAward(sweep(enter(inCity(10)), 3));
    const later = inCity(10, { flags: champion.life.flags, lastAssembly: 0 }, 1080);
    expect(attendance(later.life)).toBe('guest');
    expect(attendance({ ...later.life, stage: 13 })).toBe('contest');
    const guest = living(act(inCity(13), { type: 'assembly', guest: true }).save);
    expect(guest.life).toMatchObject({ adventure: 'asmGuest', delve: null });
    expect(describeAdventure(guest, byId(adventures, 'asmGuest'))[0]).toContain('你沒有下場');
    expect(describeAdventure(inCity(21), byId(adventures, 'asmGuest'))[0]).toContain('欺負人');
    expect(() => act(inCity(7), { type: 'assembly', guest: true })).toThrow('貴賓席');
  });

  it('魔修元嬰以上仍不能潛入', () => {
    const demon = sects.find(({ faction }) => faction === 'demonic')!.id;
    expect(whyNoAssembly(inCity(10, { sect: { ...member(2), id: demon } }))).toContain('藏不住氣息');
  });
});

describe('頒獎與九聲鐘', () => {
  it('元嬰組魁首在閉幕時敲鐘，得到第一片；不算進主線', () => {
    const award = toAward(sweep(enter(inCity(10)), 3));
    expect(award.meta.clues).toEqual([]);
    expect(award.life.gear.owned).toContain(delveOf(award).prize);
    expect(award.life.sect!.merit).toBe(assembly.rewards.merit[4]);
    const index = assemblyOptions(award, delveOf(award)).findIndex(({ type }) => type === 'dawn');
    const { save, story } = act(award, { type: 'explore', index });
    expect(living(save).meta.clues).toContain('bellTower');
    expect(story!.text).toContain('沒有鐘槌');
    expect(story!.readings![0]!.text).toContain('鐘是涼的');
    expect(mainClues.map(({ id }) => id)).not.toContain('nineBells');
  });

  it('問道組魁首領完獎面對那杯酒，喝與不喝都得到第二片，渡劫前各有一句', () => {
    const award = toAward(sweep(enter(inCity(13)), 2));
    expect(award.life.adventure).toBe('asmCup');
    for (const [label, word] of [['喝了它', '還沒有涼'], ['放回去', '正著放']] as const) {
      const after = pick(award, label);
      expect(after.meta.clues).toContain('bellWine');
      const { life } = born(1, { stage: 23, maxStage: 23, flags: after.life.flags });
      life.cultivation = 1e12;
      startTribulation(life, after.meta);
      expect(life.log.map((entry) => entry.text).join()).toContain(word);
    }
  });

  it('輸了沒有線索；亞軍得破境丹', () => {
    const now = toAward(sweep(enter(inCity(13)), 1));
    expect(now.life.adventure).toBeNull();
    expect(now.life.pills.length).toBeGreaterThan(0);
    expect(go(now, 'dawn').meta.clues).toEqual([]);
  });
});

describe('白天的人', () => {
  it('低階組最後交手的人，到了元嬰組首輪再遇一次', () => {
    const low = settle(go(lowBout(), 'bout'), true);
    const { oldFoe } = low.life;
    expect(oldFoe).toMatchObject({ past: 'won' });
    for (const past of ['won', 'lost'] as const) {
      const now = enter(inCity(10, { oldFoe: { ...oldFoe!, past } }));
      expect(delveOf(now).entrants[opponentOf(delveOf(now))]).toMatchObject({ name: oldFoe!.name, past });
      expect(sceneIds(now)).toContain(past === 'won' ? 'asmOldWon' : 'asmOldLost');
    }
    expect(delveOf(enter(inCity(13, { oldFoe: oldFoe! }))).entrants.some(({ past }) => past)).toBe(false);
  });

  it('當主押技法：奪魁翻倍，否則剩一半；提早離席也算輸', () => {
    const skill = 'fireball';
    const start = inCity(10, { flags: ['pawnMet'], knownSkills: [skill], mastery: { [skill]: 40 } });
    start.life.loadout.skills = [skill];
    const bet = pick(go(enter(start), 'scene', 'asmStake'), '最拿手');
    expect(delveOf(bet).stake).toBe(skill);
    // 途中的交手也會練到，結算前設回同一個數字
    const settled = (wins: number) => {
      const now = sweep(bet, wins);
      now.life.mastery[skill] = 40;
      return toAward(now).life.mastery[skill];
    };
    expect([settled(3), settled(1)]).toEqual([80, 20]);
    expect(living(act(bet, { type: 'leaveRealm' }).save).life.mastery[skill]).toBe(20);
    expect(sceneIds(enter(inCity(10, { flags: ['pawnMet', 'pawnBroken'] })))).not.toContain('asmStake');
    expect(stakeable({ ...start.life, mastery: {} })).toEqual([]);
  });

  it('澄雲畫的步子讓對手開場落後；道侶另有一段；指點過的後輩在頒獎時走得更遠', () => {
    const second = go(enter(inCity(13, { flags: ['cyMet'] })), 'dawn');
    const steps = pick(go(second, 'scene', 'asmParapet'), '壓住');
    expect(boutEncounter(steps.life, delveOf(steps)).foeHealth).toBe(assembly.opening.steps);
    const mate = go(enter(inCity(13, { flags: ['cyMet', 'cyDaoMate'] })), 'dawn');
    expect(sceneIds(mate)).toContain('asmParapetTwo');
    expect(sceneIds(mate)).not.toContain('asmParapet');
    const taught = pick(go(second, 'scene', 'asmJunior'), '只教一招');
    const index = (save: LivingSave) => assemblyOptions(save, delveOf(save)).findIndex(({ type }) => type === 'dawn');
    let now = sweep(taught, 0);
    while (delveOf(now).day < 3) now = go(now, 'dawn');
    expect(act(now, { type: 'explore', index: index(now) }).story!.text).toContain('你指點過的那個後輩');
  });
});

function lowBout(): LivingSave {
  let now = enter(inCity(7, { sect: member(1, 100) }));
  now = go(now, 'merit');
  while (delveOf(now).night) {
    now = go(now, 'dawn');
    if (now.life.adventure) now = pick(now, openChoices(now, byId(adventures, now.life.adventure)).at(-1)!.choice.label);
  }
  return now;
}

const fighter = (change: Partial<Fighter> = {}): Fighter => ({
  name: '甲', stats: { hp: 1000, qi: 1000, attack: 100, defense: 50, speed: 100, spirit: 50 }, elements: [], skills: [], passives: [], realm: 5, stage: 16, luck: 5, attackName: '拳', ...change,
});
const jab: Skill = { ...byId(skills, 'fireball'), cooldown: 0, qiCost: 0, effects: [{ type: 'damage', power: 1, hits: 1 }] };
const linesOf = (report: BattleReport, round: number) => report.rounds[round - 1]!.lines.map(({ text }) => text).join('\n');

describe('高階組的規矩', () => {
  it('臺上無域、一炷香、先讓三招', () => {
    expect(underRule(fighter({ domain: 'swordDomain' }), 'noDomain').domain).toBeUndefined();
    const stout = { stats: { ...fighter().stats, hp: 100_000 } };
    const incense = simulateBattle(underRule(fighter(stout), 'incense'), underRule(fighter({ ...stout, name: '乙' }), 'incense'), new Rng(3));
    expect(incense.rounds).toHaveLength(10);
    expect(incense.timeout).toBe(true);
    const higher = underRule(fighter({ ...stout, skills: [jab], stage: 17 }), 'yield');
    const lower = underRule(fighter({ ...stout, skills: [jab], name: '乙' }), 'yield');
    const report = simulateBattle(higher, lower, new Rng(3));
    const casts = (side: string) => report.rounds.flatMap(({ number, lines }) => (lines.some((line) => line.side === side && line.action.type === 'skill') ? [number] : []))[0];
    expect([casts('player'), casts('enemy')]).toEqual([4, 1]);
    const even = simulateBattle({ ...higher, stage: 16 }, lower, new Rng(3));
    expect(even.rounds[0]!.lines.filter(({ action }) => action.type === 'skill')).toHaveLength(2);
  });

  it('臺上無域只有煉虛以上抽得到，低階組抽不到新規矩', () => {
    const rules = (stage: number) => new Set(Array.from({ length: 24 }, (_, i) => delveOf(enter(inCity(stage, { sect: member(2, 100) }, 360 + i * 720))).rule));
    expect(rules(7).size).toBe(4);
    expect([...rules(13)]).toEqual(expect.arrayContaining(['incense', 'yield']));
    expect(rules(13)).not.toContain('noDomain');
    expect(rules(16)).toContain('noDomain');
  });
});

describe('六件獎品', () => {
  const prizes = assembly.groups.filter(({ high }) => high).flatMap((group) => group.prizes).map((id) => byId(gearItems, id));
  const rule = (id: string) => byId(gearItems, id).passive;
  const stout = { stats: { ...fighter().stats, hp: 5000 } };
  const fight = (id: string, own: Partial<Fighter> = {}, foe: Partial<Fighter> = {}, seed = 5) =>
    simulateBattle(fighter({ ...stout, ...own, passives: [rule(id), ...(own.passives ?? [])] }), fighter({ ...stout, name: '乙', ...foe }), new Rng(seed));

  it('只從論道會得到，說明裡的數字和規則一致', () => {
    expect(prizes.map(({ tier }) => tier)).toEqual([4, 4, 4, 5, 5, 5]);
    for (let seed = 0; seed < 200; seed++) expect(prizes).not.toContain(rollGear(inCity(16).life, new Rng(seed), undefined, false, 5));
    for (const { passive } of prizes) {
      const signature = passive.signature!;
      expect(describePassive(passive)).toContain(signature.description);
      const has = (...numbers: (number | string)[]) => numbers.forEach((value) => expect(signature.description).toContain(String(value)));
      if (signature.type === 'myriad') has(signature.max, `${signature.power * 100}%`);
      if (signature.type === 'tally') has(`${signature.share * 100}%`);
      if (signature.type === 'gong') has(signature.round);
      if (signature.type === 'oath') has(...signature.vows.map(({ rounds, attack }) => `${rounds} 回合內${rounds === 3 ? '取勝' : ''}，攻擊 +${Math.round(attack * 100)}%`), `${signature.after * 100}%`);
    }
  });

  it('萬象絕劍：勝過幾宗的人就斬出幾道，至多十二道', () => {
    const slashes = (houses: number) => fight('myriadSword', { houses }).rounds.flatMap(({ lines }) => lines).filter(({ text }) => text.includes('道劍勢')).length;
    expect([slashes(0), slashes(3), slashes(18)]).toEqual([0, 3, 12]);
    const save = inCity(10, { beatenSects: ['taibai', 'lieyang'] });
    expect(playerFighter(save.life).houses).toBe(2);
    let now = sweep(enter(inCity(10)), 3);
    expect(now.life.beatenSects!.length).toBeGreaterThan(0);
    now = living(parseSave(JSON.stringify(now)));
    expect(new Set(now.life.beatenSects).size).toBe(now.life.beatenSects!.length);
  });

  it('千戰不侵袍：這回合佔上風才還手', () => {
    const strong = fight('thousandRobe', { stats: { ...stout.stats, attack: 200 } });
    const weak = fight('thousandRobe', {}, { stats: { ...stout.stats, attack: 300 } });
    expect(linesOf(strong, 1)).toContain('還回');
    expect(weak.rounds.some((_, i) => linesOf(weak, i + 1).includes('還回'))).toBe(false);
  });

  it('震嶽定勝鑼：第六回合落後時對調氣血比例', () => {
    const report = fight('peakGong', {}, { stats: { ...stout.stats, attack: 180 } });
    const before = report.rounds[4]!.lines.at(-1)!.hp;
    const after = report.rounds[5]!.lines.find(({ text }) => text.includes('對調'))!.hp;
    expect([after.player, after.enemy]).toEqual([before.enemy, before.player]);
    expect(linesOf(fight('peakGong', { stats: { ...stout.stats, attack: 180 } }), 6)).toContain('鑼聲便散了');
  });

  it('三刻斬天劍：時限內更強，過了更弱；誓言在整備時選', () => {
    const dealt = (vow: number, round: number) => {
      const report = fight('oathSword', { vow }, {}, 11);
      const hits = report.rounds[round - 1]!.lines.filter(({ side, hit }) => side === 'player' && hit);
      return hits.reduce((sum, { hit }) => sum + hit!.amount, 0);
    };
    expect(dealt(0, 1)).toBeGreaterThan(dealt(2, 1));
    expect(dealt(0, 6)).toBeLessThan(dealt(2, 6));
    const save = inCity(13);
    const armed = living(act(save, { type: 'equip', loadout: { ...save.life.loadout, vow: 2 } }).save);
    expect(playerFighter(armed.life).vow).toBe(2);
    expect(parseSave(JSON.stringify(armed))).toEqual(armed);
    expect(() => act(save, { type: 'equip', loadout: { ...save.life.loadout, vow: 5 } })).toThrow('誓言');
  });

  it('天外無拘袍：對方的領域只罰他自己；沒有領域時擋下陣法；自己的領域照樣受約束', () => {
    const first = (own: Partial<Fighter>, foe: Partial<Fighter>, id = 'skyRobe') => {
      const report = fight(id, own, foe, 7);
      return report.rounds[0]!.lines.filter(({ side, hit }) => side === 'enemy' && hit).reduce((sum, { hit }) => sum + hit!.amount, 0);
    };
    const bare = { ...rule('skyRobe') };
    delete bare.signature;
    const naked = simulateBattle(fighter({ ...stout, passives: [bare] }), fighter({ ...stout, name: '乙', domain: 'swordDomain' }), new Rng(7));
    const exposed = naked.rounds[0]!.lines.filter(({ side, hit }) => side === 'enemy' && hit).reduce((sum, { hit }) => sum + hit!.amount, 0);
    expect(first({}, { domain: 'swordDomain' })).toBeLessThan(exposed);
    expect(first({ domain: 'swordDomain' }, {})).toBeGreaterThan(first({}, { domain: 'swordDomain' }));
    const array = { passives: [{ formation: { name: '劍陣', start: 2, max: 5, power: 0.4 } }] } as Partial<Fighter>;
    const acts = (report: BattleReport) => report.rounds.some(({ lines }) => lines.some(({ side, action }) => side === 'enemy' && action.type === 'formation'));
    expect(acts(fight('skyRobe', {}, array))).toBe(false);
    expect(acts(fight('skyRobe', {}, { ...array, domain: 'swordDomain' }))).toBe(true);
    expect(acts(fight('thousandRobe', {}, array))).toBe(true);
  });

  it('碧落不歸盞：雙方每回合出手兩次，由自己先動，冷卻快一倍', () => {
    const report = fight('returnCup', { stats: { ...stout.stats, speed: 10 } });
    const { lines } = report.rounds[1]!;
    expect(lines.filter(({ action }) => action.type === 'attack').map(({ side }) => side)).toEqual(['player', 'enemy', 'player', 'enemy']);
    const slow = { ...jab, cooldown: 3 };
    const casts = (id: string) => fight(id, { skills: [slow] }).rounds.slice(0, 8).flatMap(({ lines: all }) => all).filter(({ side, action }) => side === 'player' && action.type === 'skill').length;
    expect(casts('returnCup')).toBeGreaterThan(casts('peakGong'));
  });
});
