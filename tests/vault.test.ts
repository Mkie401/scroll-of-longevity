import { describe, expect, it } from 'vitest';
import { settlingMonthsLeft } from '../src/core/breakthrough';
import { simulateBattle, type BattleReport, type Fighter } from '../src/core/battle';
import { byId, commons, gearItems, sects, skills, vaultRules, type Skill } from '../src/core/data';
import { describePassive, rollGear } from '../src/core/gear';
import { scalePassive } from '../src/core/passive';
import { formCircle } from '../src/core/circle';
import { duesOf } from '../src/core/duty';
import { costOf } from '../src/core/facility';
import { act } from '../src/core/game';
import { demonFighter, demonWinRate, fightDemon } from '../src/core/inner-demon';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { enterSect, freshStanding } from '../src/core/sect';
import { settle } from '../src/core/settlement';
import { requirementOf } from '../src/core/life';
import type { Life, LivingSave, VaultItem } from '../src/core/types';
import { vaultOffer } from '../src/core/vault';
import { born, living, run, search } from './helpers';

const at = (sect: string, rank = 0, change: Partial<Life> = {}, seed = 1): LivingSave => {
  const { element, location } = byId(sects, sect);
  const save = born(seed, {
    originId: 'martial', flags: [], lifespanMonths: 60000, stage: [4, 5, 7, 10][rank]!, maxStage: 10, roots: [element ?? 'fire'], location,
    attributes: { insight: 5, mood: 5, luck: 5 }, sect: { id: sect, rank, merit: 9000, totalMerit: 9000, joinedAge: 200, ...freshStanding() }, ...change,
  });
  if (rank > 0) formCircle(save.life, new Rng(1));
  return living(act(save, { type: 'equip', loadout: { ...save.life.loadout, skills: [] } }).save);
};
const shelve = (save: LivingSave, ...items: Omit<VaultItem, 'sold'>[]): LivingSave => {
  save.life.sect!.vault!.items = items.map((item) => ({ ...item, sold: false }));
  return save;
};

describe('宗門寶庫', () => {
  it('回到山門就擺出一批六件：兩件裝備、兩件消耗品、一件陣盤或丹方、一件珍品，不重複', () => {
    for (let seed = 1; seed < 20; seed++) {
      const { items } = at('lieyang', 0, {}, seed).life.sect!.vault!;
      expect(items.map(({ kind }) => (kind === 'plate' ? 'recipe' : kind))).toEqual(['gear', 'gear', 'ware', 'ware', 'recipe', 'rare']);
      expect(new Set(items.map(({ kind, id }) => `${kind}:${id}`)).size).toBe(6);
    }
    expect(at('lieyang', 0, { location: 'city' }).life.sect!.vault).toBeNull();
  });

  it('十年內是同一批，過後換新；請執事換一批每批限一次', () => {
    const save = at('lieyang');
    const next = living(run(save, { type: 'reshuffle' }));
    expect(next.life.sect!).toMatchObject({ merit: 9000 - vaultRules.reshuffle.merit, vault: { edition: save.life.sect!.vault!.edition, reshuffled: true } });
    expect(() => run(next, { type: 'reshuffle' })).toThrow('換過');
    next.worldMonths += vaultRules.periodMonths;
    expect(living(run(next, { type: 'rest' })).life.sect!.vault).toMatchObject({ edition: save.life.sect!.vault!.edition + 1, reshuffled: false });
  });

  it('付貢獻換得東西，累計貢獻不減，換過的不能再換', () => {
    const save = shelve(at('lieyang', 1), { kind: 'gear', id: gearItems.find(({ tier }) => tier === 1)!.id }, { kind: 'ware', id: 'rareHerb' }, { kind: 'plate', id: 'guardPlate' }, { kind: 'recipe', id: 'essence' });
    const after = living(run(save, ...[0, 1, 2, 3].map((index) => ({ type: 'redeem' as const, index }))));
    expect(after.life.sect!).toMatchObject({ merit: 9000 - 60 - 40 - 120 - 100, totalMerit: 9000 });
    expect(after.life).toMatchObject({ ingredients: save.life.ingredients + 3, plates: ['guardPlate'], recipes: ['essence'] });
    expect(after.life.gear.owned).toContain(save.life.sect!.vault!.items[0]!.id);
    expect(() => run(after, { type: 'redeem', index: 0 })).toThrow('已換走');
  });

  it('珍品看階級，鑄器帖自選部位並高一階，一世一次的不再擺出', () => {
    const items = vaultRules.rares.map(({ id }) => ({ kind: 'rare' as const, id }));
    const index = (id: string) => items.findIndex((item) => item.id === id);
    expect(() => run(shelve(at('lieyang', 0), ...items), { type: 'redeem', index: index('forge') })).toThrow('內門');
    const save = shelve(at('lieyang', 2), ...items);
    expect(() => run(save, { type: 'redeem', index: index('forge') })).toThrow('部位');
    const forged = living(run(save, { type: 'redeem', index: index('forge'), slot: 'robe' }));
    expect(byId(gearItems, forged.life.gear.owned.at(-1)!)).toMatchObject({ slot: 'robe', tier: 3 });
    expect(living(run(save, { type: 'redeem', index: index('pass') })).life.sect!.pass).toBe(true);
    expect(living(run(save, { type: 'redeem', index: index('pillBox') })).life).toMatchObject({ pills: ['nascentPill'], sect: { merit: 9000 - 256 } });
    const wise = living(run(save, { type: 'redeem', index: index('notes') }));
    expect(wise.life.attributes.insight).toBe(6);
    wise.life.sect!.vault!.items[index('notes')]!.sold = false;
    expect(vaultOffer(wise.life, wise.life.sect!.vault!.items[index('notes')]!).blocked).toBe('目前用不上');
  });

  it('贓庫打八折，換裝備可能結仇，正派不會', () => {
    const id = gearItems.find(({ tier }) => tier === 1)!.id;
    const buy = (sect: string, seed: number) => {
      const save = shelve(at(sect), { kind: 'gear', id });
      save.rng = seed * 7919;
      return living(run(save, { type: 'redeem', index: 0 })).life;
    };
    expect(buy('xuesha', 1).sect!.merit).toBe(9000 - 48);
    expect(search((seed) => (buy('xuesha', seed).feuds.length ? true : undefined), 200)).toBe(true);
    for (let seed = 0; seed < 60; seed++) expect(buy('lieyang', seed).feuds).toEqual([]);
  });
});

describe('長老的用度', () => {
  const elder = (change: Partial<Life> = {}) => at('lieyang', 3, change);

  it('執掌堂口每年積六十貢獻，最多十年，改換堂口不會歸零', () => {
    const save = living(run(elder(), { type: 'takeHall', hall: 'elixir' }));
    expect(() => run(save, { type: 'collectDues' })).toThrow('功勞');
    save.life.ageMonths += 24;
    expect(living(run(save, { type: 'collectDues' })).life.sect!).toMatchObject({ merit: 9120, totalMerit: 9120 });
    save.life.ageMonths += 600;
    const moved = living(run(save, { type: 'takeHall', hall: 'justice' }));
    expect(duesOf(moved.life).merit).toBe(600);
  });

  it('鎮宗之寶提高心魔戰的勝算，心魔學不去，打完歸還；每個大境界限兩次', () => {
    const save = elder();
    const held = living(run(save, { type: 'borrowRegalia', id: 'sword' }));
    expect(held.life.sect!).toMatchObject({ regalia: 'sword', merit: 8400 });
    expect(demonWinRate(held.life)).toBeGreaterThan(demonWinRate(save.life));
    expect(demonFighter(held.life)).toEqual(demonFighter(save.life));
    expect(() => run(held, { type: 'borrowRegalia', id: 'bell' })).toThrow('已請出');
    expect(fightDemon(held.life, new Rng(1)).battle.notes.join()).toContain('歸還');
    expect(held.life.sect!.regalia).toBeNull();
    const again = living(run(held, { type: 'borrowRegalia', id: 'bell' }));
    again.life.sect!.regalia = null;
    expect(() => run(again, { type: 'borrowRegalia', id: 'bell' })).toThrow('不能再請');
    expect(() => run(save, { type: 'borrowRegalia', id: 'lamp' })).toThrow('化神');
    expect(() => run(at('lieyang', 2), { type: 'borrowRegalia', id: 'bell' })).toThrow('長老');
  });

  it('鎮宗之寶只在道標強敵等大戰用掉，尋常戰鬥不動用', () => {
    const save = elder({ stage: 12, maxStage: 12 });
    save.life.sect!.regalia = 'bell';
    const fight = (kind?: 'boss') => {
      const next = structuredClone(save);
      next.life.encounter = { enemyId: 'bandit', stage: 3, strength: 0.5, deadly: false, ...(kind && { kind }) };
      return next;
    };
    expect(living(run(fight(), { type: 'fight' })).life.sect!.regalia).toBe('bell');
  });

  it('祖地閉關修為三倍、坐滿出關，並讓沉澱多累積十個月；每個大境界一次', () => {
    const save = elder();
    const option = commons.find(({ id }) => id === 'ancestralRetreat')!;
    expect(costOf(save.life, option)).toEqual({ months: 120, merit: 500 });
    const after = living(run(save, { type: 'useFacility', option: option.id }));
    expect(after.life.cultivation).toBeGreaterThan(save.life.cultivation);
    expect(after.life.sect!.merit).toBe(8500);
    after.life.adventure = null;
    expect(() => run(after, { type: 'useFacility', option: option.id })).toThrow('不能再用');
    const full = elder({ stage: 11, settledMonths: 0 });
    full.life.cultivation = requirementOf(full.life);
    const rested = living(run(full, { type: 'useFacility', option: option.id }));
    expect(rested.life.ageMonths).toBe(full.life.ageMonths);
    expect(settlingMonthsLeft(rested.life)).toBe(settlingMonthsLeft(full.life) + 10);
  });

  it('留功後世：兩成功勞與一件裝備，再拜入同一宗才取回，只取一次', () => {
    const gear = { owned: ['greenSteel'], worn: { sword: null, robe: null, treasure: null } };
    const save = living(run(elder({ gear }), { type: 'bequeath' }, { type: 'bequeath' }, { type: 'bequeathGear', id: 'greenSteel' }));
    expect(save.life.sect!).toMatchObject({ merit: 7500, bequest: { merit: 1500, gear: 'greenSteel' } });
    expect(() => run(save, { type: 'bequeath' })).toThrow('刻滿');
    settle(save.life, save.meta, 'lifespan');
    expect(save.meta.bequest).toEqual({ sect: 'lieyang', merit: 1500, gear: 'greenSteel' });

    const next = born(3, { stage: 3, maxStage: 3 });
    next.meta.bequest = save.meta.bequest;
    enterSect(next.life, next.meta, byId(sects, 'gengjin'), new Rng(1));
    expect(next.meta.bequest).not.toBeNull();
    enterSect(next.life, next.meta, byId(sects, 'lieyang'), new Rng(1));
    expect(next.life.sect).toMatchObject({ merit: 300, inherited: 'greenSteel' });
    expect(next.meta.bequest).toBeNull();
    next.life.location = 'lieyang';
    const got = living(run(next, { type: 'reclaimBequest' }));
    expect(got.life.gear.owned).toContain('greenSteel');
    expect(got.life.sect!.inherited).toBeNull();
  });
});

describe('第 38 版存檔', () => {
  it('補上寶庫與長老用度的欄位，堂口從現在起算', () => {
    const save = living(run(at('lieyang', 3), { type: 'takeHall', hall: 'elixir' }));
    const old = JSON.parse(JSON.stringify(save));
    old.version = 38;
    delete old.meta.bequest;
    delete old.life.urn;
    for (const key of ['vault', 'regalia', 'bequest', 'inherited']) delete old.life.sect[key];
    delete old.life.sect.duty.paidAt;
    save.life.sect!.vault = null;
    expect(parseSave(JSON.stringify(old))).toEqual(save);
    const broken = { ...save, life: { ...save.life, sect: { ...save.life.sect!, vault: { edition: 1, items: [{ kind: 'gear', id: 'nothing', sold: false }], reshuffled: false } } } };
    expect(() => parseSave(JSON.stringify(broken))).toThrow();
  });
});

describe('各宗獨特寶物', () => {
  const unique = gearItems.filter(({ signature }) => signature);
  const rule = (id: string) => byId(gearItems, id).passive;
  const fighter = (change: Partial<Fighter> = {}): Fighter => ({
    name: '甲', stats: { hp: 1000, qi: 1000, attack: 100, defense: 50, speed: 100, spirit: 50 }, elements: [], skills: [], passives: [], realm: 4, luck: 5, attackName: '拳', ...change,
  });
  const fight = (id: string, own: Partial<Fighter> = {}, foe: Partial<Fighter> = {}, seed = 5) =>
    simulateBattle(fighter({ ...own, passives: [rule(id), ...(own.passives ?? [])] }), fighter({ name: '乙', ...foe }), new Rng(seed));
  const textOf = (report: BattleReport) => report.rounds.flatMap(({ lines }) => lines.map(({ text }) => text)).join('\n');
  const punch = { cooldown: 2, qiCost: 0.05 };
  const jab: Skill = { ...byId(skills, 'fireball'), ...punch, effects: [{ type: 'damage', power: 1, hits: 1 }] };

  it('十八宗各一件，真傳才能換，不會隨機得到，效果不隨開鋒縮放', () => {
    expect(new Set(unique.map(({ sect }) => sect)).size).toBe(sects.length);
    expect(unique).toHaveLength(18);
    for (const { sect, id, passive } of unique) {
      const save = at(sect!, 2);
      expect(living(run(save, { type: 'claimSignature' })).life.gear.owned).toContain(id);
      expect(scalePassive(passive, 2).signature).toEqual(passive.signature);
      expect(describePassive(passive)).toContain(passive.signature!.description);
    }
    expect(() => run(at('lieyang', 1), { type: 'claimSignature' })).toThrow('真傳');
    for (let seed = 0; seed < 300; seed++) expect(rollGear(at('lieyang').life, new Rng(seed), undefined, false, 4)?.signature).toBeFalsy();
  });

  it('說明裡的回合與比例和規則一致', () => {
    for (const { passive: { signature } } of unique) {
      const { type, description, ...values } = signature!;
      // 相思結的倍數以中文書寫，藏鋒石與斷刃另有一併計入的說法
      if (type === 'knot') continue;
      const digits = [...description.matchAll(/\d+/g)].map(([n]) => Number(n));
      for (const value of Object.values(values) as number[]) if (!(type === 'tide' && value === 1)) expect(digits.some((n) => n === value || n === Math.round(value * 100) || n === Math.round((1 - value) * 100)), `${type} ${value}`).toBe(true);
    }
  });

  it('藏鋒石首回合不出手，第一擊無視防禦與護盾', () => {
    const report = fight('hiddenEdge', {}, { passives: [{ openingShield: 0.5 }], stats: { hp: 5000, qi: 100, attack: 1, defense: 5000, speed: 1, spirit: 50 } });
    expect(report.rounds[0]!.lines.some(({ side, hit }) => side === 'player' && hit)).toBe(false);
    const [first, second] = [1, 2].map((i) => report.rounds[i]!.lines.find(({ side, hit }) => side === 'player' && hit)!.hit!.amount);
    expect(first).toBeGreaterThan(second! * 10);
  });

  it('閉天門關著的兩回合誰也傷不到誰', () => {
    const report = fight('sealedGate', {}, { stats: { hp: 1000, qi: 1000, attack: 150, defense: 50, speed: 50, spirit: 50 } });
    const shut = report.rounds.findIndex(({ lines }) => lines.some(({ text }) => text.includes('石門自')));
    expect(shut).toBeGreaterThan(-1);
    for (const { lines } of report.rounds.slice(shut + 1, shut + 3)) expect(lines.every(({ hit }) => !hit?.amount)).toBe(true);
    expect(report.rounds[shut + 3]!.lines.some(({ hit }) => hit?.amount)).toBe(true);
  });

  it('斷刃撐過一回合，殺得了對方就活下來，否則倒下', () => {
    const lose = fight('brokenBlade', {}, { stats: { hp: 100000, qi: 1, attack: 400, defense: 50, speed: 1, spirit: 1 } });
    expect(lose.winner).toBe('enemy');
    expect(textOf(lose)).toContain('最後一步也走完了');
    const won = search((seed) => {
      const report = fight('brokenBlade', {}, { stats: { hp: 900, qi: 1, attack: 160, defense: 50, speed: 200, spirit: 1 } }, seed);
      return report.winner === 'player' && textOf(report).includes('沒有倒下') ? report : undefined;
    }, 300);
    expect(won.rounds.at(-1)!.lines.at(-1)!.hp).toMatchObject({ player: 1, enemy: 0 });
  });

  it('焚獄鼎把灼燒存起來，存夠了當場燒盡', () => {
    const blaze: Skill = { ...jab, effects: [{ type: 'dot', status: 'burn', power: 1, rounds: 3 }] };
    expect(textOf(fight('emberCauldron', { skills: [blaze] }))).toContain('燒了個乾淨');
  });

  it('金缽分期還傷，回復的氣血抵去還沒扣的份', () => {
    const steady = fight('almsBowl');
    expect(textOf(steady)).toContain('先前化去的傷還回來一份');
    const paid = (report: BattleReport) => report.rounds.flatMap(({ lines }) => lines).filter(({ text }) => text.includes('金缽')).reduce((sum, { hit }) => sum + (hit?.amount ?? 0), 0) / report.rounds.length;
    expect(paid(fight('almsBowl', { passives: [{ regen: 0.03 }] }))).toBeLessThan(paid(steady));
  });

  it('其餘各件都會在合適的場面發動', () => {
    const report = (id: string) => ({
      ironSeal: () => fight(id), evergreenTwig: () => fight(id, { passives: [{ regen: 0.02 }] }), tideConch: () => fight(id, { skills: [jab] }),
      thunderNeedle: () => fight(id, {}, { skills: [jab] }), frostWarmer: () => fight(id), founderSpoon: () => fight(id), drybrush: () => fight(id, { stats: { ...fighter().stats, spirit: 90 } }, { skills: [jab] }),
      guTube: () => fight(id, { passives: [{ attackPoison: 3 }] }), blankMask: () => fight(id, {}, { mainArt: { name: '借來的功法', passive: { guard: 0.5 } } }),
      soulUrn: () => fight(id, { soul: { name: '舊敵', stage: 12, might: 100 } }), bloodBowl: () => fight(id), longingKnot: () => fight(id, {}, { passives: [{ attackPoison: 1, regen: 0.02 }] }), coffinNail: () => fight(id),
    }[id]!());
    const marks: Record<string, string[]> = {
      ironSeal: ['鐵印錘滿3下'], evergreenTwig: ['結出一顆青果'], tideConch: ['漲潮了', '又推來一浪', '潮水退去'], thunderNeedle: ['鐵針一顫'], frostWarmer: ['打開手爐', '應聲碎裂'],
      founderSpoon: ['第一匙藥', '第二匙藥', '第三匙藥'], drybrush: ['只剩尋常一擊'], guTube: ['蠱蟲爬了出來'], blankMask: ['借來的功法也學了'], soulUrn: ['舊敵之魂'], bloodBowl: ['一口飲盡'],
      longingKnot: ['同樣的苦楚也落到乙', '甲也回復'], coffinNail: ['屍傀又從地上爬了起來'],
    };
    for (const [id, words] of Object.entries(marks)) for (const word of words) expect(textOf(report(id)), id).toContain(word);
    // 換上對方的功法，傷害也跟著減半
    const taken = (r: BattleReport) => r.rounds[0]!.lines.find(({ side, hit }) => side === 'enemy' && hit)!.hit!.amount;
    expect(taken(report('blankMask'))).toBeLessThan(taken(simulateBattle(fighter(), fighter({ name: '乙' }), new Rng(5))) * 0.7);
  });

  it('收魂甕裝下死鬥的對手，再勝一人可以換', () => {
    const item = byId(gearItems, 'soulUrn');
    const save = at('wanhun', 2, { stage: 20, maxStage: 20, location: 'city', gear: { owned: [item.id], worn: { sword: null, robe: null, treasure: item.id } } });
    const beat = (from: LivingSave) => living(run({ ...from, life: { ...from.life, encounter: { enemyId: 'bandit', stage: 5, strength: 0.5, deadly: true } } }, { type: 'fight' }));
    const once = beat(save);
    expect(once.life.urn).toMatchObject({ held: { stage: 5 }, found: null });
    const twice = beat(once);
    expect(twice.life.urn.found).toMatchObject({ stage: 5 });
    expect(living(run(twice, { type: 'swapSoul' })).life.urn).toEqual({ held: twice.life.urn.found, found: null });
    expect(() => run(once, { type: 'swapSoul' })).toThrow('甕口');
    expect(living(parseSave(JSON.stringify(twice))).life.urn).toEqual(twice.life.urn);
  });
});
