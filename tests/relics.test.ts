import { describe, expect, it } from 'vitest';
import { simulateBattle, type Fighter } from '../src/core/battle';
import { previewBreakthrough } from '../src/core/breakthrough';
import { abodeRules, adventures, balance, byId, relicPairs, relics, skills } from '../src/core/data';
import { pastCause } from '../src/core/birth';
import { canUseSkill } from '../src/core/arts';
import { demonWinRate, fightDemon } from '../src/core/inner-demon';
import { keepsakesOf } from '../src/core/keepsake';
import { COMPASS } from '../src/core/relics';
import { chargesLeft, describeRelic, relicPassives } from '../src/core/relic-effects';
import { journeyMonths } from '../src/core/map';
import { parseSave } from '../src/core/save';
import { streakFactor } from '../src/core/pace';
import { advanceMonth } from '../src/core/time';
import { addCultivation, cultivationMultiplier, requirementOf, stageStats } from '../src/core/life';
import { claimRelic, relicSlots, unclaimed } from '../src/core/relics';
import { applyEffects } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { act } from '../src/core/game';
import type { Life } from '../src/core/types';
import { born, living, outdated, run, search } from './helpers';

describe('飾品', () => {
  it('每一件只會得到一次，全都有了改給其他獎勵', () => {
    const save = born(1);
    const rng = new Rng(3);
    const got = relics.map(() => claimRelic(save, rng)!.id);
    expect(new Set(got).size).toBe(relics.length);
    expect(unclaimed(save.meta)).toEqual([]);
    expect(claimRelic(save, rng)).toBeNull();
    const before = save.life.stones;
    expect(applyEffects(save, rng, [{ type: 'relic' }]).notes.length).toBeGreaterThan(0);
    expect(save.life.stones).toBeGreaterThan(before);
    expect(save.meta.relics).toHaveLength(relics.length);
  });

  it('格子有空才當場戴上，下一世帶選定的幾件', () => {
    const save = born(1, { roots: ['fire'] });
    const rng = new Rng(3);
    while (claimRelic(save, rng));
    expect(save.life.relics).toHaveLength(2);
    expect(save.meta.equipped).toEqual(save.life.relics);

    const [first, second] = save.meta.equipped as [string, string];
    const other = relics.find(({ id }) => id !== first && id !== second)!.id;
    const settled = run(save, { type: 'retire' });
    expect(() => act(settled, { type: 'toggleRelic', id: other })).toThrow();
    const next = living(run(settled, { type: 'toggleRelic', id: first }, { type: 'toggleRelic', id: other }, { type: 'nextLife' }, { type: 'reincarnate' }));
    expect(next.life.relics).toEqual([second, other]);
    expect(living(run(next, { type: 'toggleRelic', id: other })).life.relics).toEqual([second, other]);
  });

  it('福澤綿長每級多帶一件，滿級四件', () => {
    const { meta } = born(1);
    expect([0, 1, 2].map((level) => relicSlots({ ...meta, upgrades: level ? { upg_lasting_blessing: level } : {} }))).toEqual([2, 3, 4]);
  });

  it('每一件都有效果說明', () => {
    for (const relic of relics) {
      expect(describeRelic(relic).length).toBeGreaterThan(8);
      expect(relic.passive ?? relic.rules ?? relic.past).toBeDefined();
    }
    expect(relicPairs.flatMap(({ relics: pair }) => pair).sort()).toEqual(relics.map(({ id }) => id).sort());
  });
});

const fighter = (change: Partial<Fighter> = {}): Fighter => ({
  name: '甲', stats: { ...stageStats(0), hp: 100_000 }, elements: ['fire'], skills: [], passives: [], realm: 0, luck: 5, attackName: '拳掌', ...change,
});
const wearing = (...worn: string[]) => relicPassives(born(1, { relics: worn }).life);
const fight = (a: Fighter, b: Fighter, seed = 1) => simulateBattle(a, b, new Rng(seed)).rounds;
const texts = (rounds: ReturnType<typeof fight>) => rounds.flatMap(({ lines }) => lines.map(({ text }) => text)).join('');
const skill = (id: string) => byId(skills, id);

describe('戰鬥飾品', () => {
  it('斷鋒墜三次沒有暴擊後，下一次攻擊技法必定暴擊', () => {
    const rounds = fight(fighter({ skills: [{ ...skill('fireball'), cooldown: 6 }], passives: wearing('brokenTassel') }), fighter({ name: '乙' }));
    const honed = rounds.flatMap(({ lines }) => lines).filter(({ text }) => text.includes('劍意盡數出鞘'));
    expect(honed.length).toBeGreaterThan(1);
    for (const { action } of honed) expect(action).toMatchObject({ type: 'skill', critical: true });
  });

  it('星砂漏第四回合清空冷卻，成對時劍意存滿', () => {
    const slow = { ...skill('fireball'), cooldown: 20 };
    const casts = (...worn: string[]) => fight(fighter({ skills: [slow], passives: wearing(...worn) }), fighter({ name: '乙' }))
      .flatMap(({ lines }, i) => (lines.some(({ action, side }) => side === 'player' && action.type === 'skill') ? [i + 1] : []));
    expect(casts()).toEqual([1, 22]);
    expect(casts('starSand')[1]).toBe(4);
    const quick = fighter({ skills: [skill('fireball')], passives: wearing('starSand', 'brokenTassel') });
    expect(texts(fight(quick, fighter({ name: '乙' })))).toContain('劍意存滿');
  });

  it('護心鱗只擋過重的一擊，每場三次；成對時洗去負面狀態', () => {
    const brute = fighter({ name: '乙', stats: { ...stageStats(0), hp: 100_000, attack: 2000, speed: 50 }, skills: [skill('fireball')] });
    const frail = { ...stageStats(0), hp: 2000 };
    const count = (text: string) => text.split('護心鱗一燙').length - 1;
    const texted = Array.from({ length: 30 }, (_, seed) => texts(fight(fighter({ stats: frail, passives: wearing('heartScale') }), brute, seed)));
    expect(Math.max(...texted.map(count))).toBeGreaterThan(0);
    expect(Math.max(...texted.map(count))).toBeLessThanOrEqual(3);
    expect(count(texts(fight(fighter({ passives: wearing('heartScale') }), fighter({ name: '乙' }))))).toBe(0);
    const calm = Array.from({ length: 30 }, (_, seed) => texts(fight(fighter({ stats: frail, passives: wearing('heartScale', 'seaSand') }), brute, seed)));
    expect(calm.some((text) => text.includes('風平浪靜'))).toBe(true);
  });

  it('鎮魂小印免去第一次控制並封住對手技法，只此一次', () => {
    const foe = fighter({ name: '乙', skills: [skill('petrify')] });
    const text = texts(fight(fighter({ passives: wearing('stillSeal') }), foe));
    expect(text.split('鎮魂小印').length - 1).toBe(1);
    expect(text).toContain('反將乙的');
    expect(text).toContain('無法行動');
  });

  it('定海砂每三回合洗去一種負面狀態', () => {
    const rounds = fight(fighter({ passives: wearing('seaSand') }), fighter({ name: '乙', skills: [skill('boneVenom')] }));
    const calmed = rounds.flatMap(({ lines }, i) => (lines.some(({ text }) => text.includes('定海砂')) ? [i + 1] : []));
    expect(calmed.length).toBeGreaterThan(2);
    for (const round of calmed) expect(round % 3).toBe(0);
  });
});

describe('修行飾品', () => {
  it('聚靈環每坐滿一段加成一次，有上限，遠行歸零', () => {
    const save = born(1, { relics: ['auraRing'], roots: ['fire'] });
    const rng = new Rng(1);
    const unit = balance.pace[0]!.sit.at(-1)!.months;
    expect(streakFactor(save.life)).toBe(1);
    for (let i = 0; i < unit; i++) advanceMonth(save, rng, 'sit');
    expect(streakFactor(save.life)).toBeCloseTo(1.04);
    save.life.relicState.satMonths = unit * 50;
    expect(streakFactor(save.life)).toBeCloseTo(1.2);
    advanceMonth(save, rng, 'travel');
    expect(streakFactor(save.life)).toBe(1);
  });

  it('打坐被打斷歸零，周天只減半', () => {
    const broken = (...worn: string[]) => search((seed) => {
      const save = born(1, { relics: worn, roots: ['fire'], stage: 3, maxStage: 3 });
      save.life.relicState.satMonths = 1000;
      save.rng = seed;
      const { life } = living(act(save, { type: 'sit', months: 12 }).save);
      return life.adventure || life.encounter ? life.relicState.satMonths : undefined;
    });
    expect(broken('auraRing')).toBe(0);
    expect(broken('auraRing', 'rivulet')).toBeGreaterThanOrEqual(500);
  });

  it('納元珠存下溢出的一半，最多半階，突破後放還', () => {
    const save = born(1, { relics: ['rivulet'], roots: ['fire'] });
    const { life } = save;
    const need = requirementOf(life);
    expect(addCultivation(life, need + 20)).toBe(need);
    expect(life.relicState.pearl).toBe(10);
    addCultivation(life, need * 9);
    expect(life.relicState.pearl).toBe(need / 2);
    const risen = search((seed) => {
      const { life: next } = living(act({ ...structuredClone(save), rng: seed }, { type: 'breakthrough' }).save);
      return next.stage > life.stage ? next : undefined;
    });
    expect(risen.cultivation).toBe(need / 2);
    expect(risen.relicState.pearl).toBe(0);
  });

  it('長明燈芯在壽盡時再燃三年，成對五年，只燃一次', () => {
    for (const [worn, years] of [[['everWick'], 3], [['everWick', 'returnLamp'], 5]] as const) {
      const save = born(1, { relics: [...worn] });
      const { life } = save;
      life.ageMonths = life.lifespanMonths - 1;
      expect(advanceMonth(save, new Rng(1), 'rest')).toBe(false);
      expect(life.lifespanMonths - life.ageMonths).toBe(years * 12);
      expect(previewBreakthrough(life).factors).toContainEqual({ label: '燈芯', value: 0.15 });
      life.ageMonths = life.lifespanMonths - 1;
      expect(advanceMonth(save, new Rng(1), 'rest')).toBe(true);
    }
  });

  it('問心鏡輸了再戰一場，勝率較高，每世一次', () => {
    const change = { stage: 5, maxStage: 5, relics: ['askingMirror'] };
    const { life } = born(1, change);
    expect(demonWinRate(life)).toBeGreaterThan(demonWinRate(born(1, { ...change, relics: [] }).life));
    const won = search((seed) => {
      const trial = structuredClone(life);
      const result = fightDemon(trial, new Rng(seed));
      return result.retried ? { trial, result } : undefined;
    });
    expect(won.result.won).toBe(true);
    expect(won.trial.relicState.demonRetried).toBe(true);
    expect(won.result.battle.report.rounds[0]!.lines[0]!.text).toContain('問心鏡');
    expect(demonWinRate(won.trial)).toBeCloseTo(demonWinRate({ ...life, relics: [] }));
  });

  it('含靈玉蟬依上一世的死因給能力', () => {
    const { life } = born(1, { relics: ['cicada'], roots: ['fire'] });
    const cicada = byId(relics, 'cicada');
    const as = (past: string | null): Life => ({ ...life, relicState: { ...life.relicState, past } });
    expect(relicPassives(as('beast'))[0]).toHaveProperty('defiance');
    expect(relicPassives(as('tribulation'))[0]).toHaveProperty('lawWard');
    expect(relicPassives(as(null))[0]).toHaveProperty('stats');
    const dusk = { ...as('lifespan'), ageMonths: life.lifespanMonths - 10 };
    expect(cultivationMultiplier(dusk) / cultivationMultiplier({ ...dusk, relics: [] })).toBeCloseTo(1.3);
    expect(describeRelic(cicada, 'daoDeath')).toContain('走火入魔');
    expect(pastCause({ lastCause: 'daoDeath' })).toBe('daoDeath');
    expect(pastCause({ lastCause: null })).toBeNull();
  });
});

describe('遊歷飾品', () => {
  const deadly = { enemyId: 'fox', stage: 3, strength: 1, deadly: true };

  it('逐風鈴每個大境界能白白離開一次死鬥，秘境裡無效', () => {
    const save = born(1, { relics: ['windChime'], stage: 3, maxStage: 3, cultivation: 100, encounter: { ...deadly } });
    const once = living(act(save, { type: 'avoid' }).save).life;
    expect(once).toMatchObject({ cultivation: 100, encounter: null });
    expect(chargesLeft(once, 'bells')).toBe(0);
    const twice = living(act({ ...save, life: { ...once, encounter: { ...deadly } } }, { type: 'avoid' }).save).life;
    expect(twice.cultivation).toBeLessThan(100);
    expect(chargesLeft({ ...once, stage: 6 }, 'bells')).toBe(1);
  });

  it('聞風而行在鈴響之後遇上羅盤所指的奇遇', () => {
    const save = born(1, { relics: ['windChime', 'wayfinder'], stage: 3, maxStage: 3, encounter: { ...deadly } });
    const { save: after, story } = act(run(save, { type: 'setCompass', category: 'people' }), { type: 'avoid' });
    expect(story ?? living(after).life.adventure).toBeTruthy();
  });

  it('羅盤讓指定的奇遇變多，沒帶或亂指會被拒絕', () => {
    const save = born(1, { relics: ['wayfinder'], stage: 3, maxStage: 3 });
    expect(() => act(save, { type: 'setCompass', category: 'sect' })).toThrow();
    expect(() => act(born(1), { type: 'setCompass', category: 'people' })).toThrow();
    expect(COMPASS.length).toBeGreaterThan(4);
    const share = (category: string | null) => {
      const set = run(save, { type: 'setCompass', category });
      let met = 0;
      for (let seed = 0; seed < 600; seed++) {
        const { save: after, story } = act({ ...set, rng: seed * 7919 }, { type: 'travel' });
        const { adventure } = living(after).life;
        const found = adventures.find(({ id, name }) => id === adventure || name === story?.name);
        if (found?.category === 'treasure') met += 1;
      }
      return met;
    };
    expect(share('treasure')).toBeGreaterThan(share(null) * 1.4);
  });

  it('前塵銅錢在失手時重來，用完為止；舊債多一次', () => {
    const lucky = adventures.find(({ id, choices, during }) => id && !during && choices?.some(({ outcomes }) => outcomes.some(({ favors }) => favors) && outcomes.some(({ favors }) => !favors)))!;
    expect(lucky).toBeDefined();
    const { life } = born(1, { relics: ['oldCoin'], stage: 3 });
    expect(chargesLeft(life, 'coins')).toBe(1);
    expect(chargesLeft({ ...life, relics: ['oldCoin', 'patchPurse'] }, 'coins')).toBe(2);
    const index = lucky.choices!.findIndex(({ outcomes }) => outcomes.some(({ favors }) => favors) && outcomes.some(({ favors }) => !favors));
    const notes = search((seed) => {
      const save = born(1, { relics: ['oldCoin'], stage: 3, maxStage: 3, stones: 9999, adventure: lucky.id });
      const result = act({ ...save, rng: seed }, { type: 'choose', index });
      return result.story?.notes.some((note) => note.includes('前塵銅錢')) ? { result } : undefined;
    });
    expect(chargesLeft(living(notes.result.save).life, 'coins')).toBe(0);
  });

  it('歸舟燈一步回到洞府，不花時間', () => {
    const abode = { ...born(1).life.abode, level: 1 } as unknown as Life['abode'];
    const save = born(1, { relics: ['returnLamp'], stage: 9, maxStage: 9, abode });
    const from = save.life.location;
    expect(from).not.toBe(abodeRules.site);
    expect(journeyMonths(save.life, abodeRules.site)).toBe(0);
    const { life } = living(act(save, { type: 'move', to: abodeRules.site }).save);
    expect(life.location).toBe(abodeRules.site);
    expect(life.ageMonths).toBe(save.life.ageMonths);
    expect(() => act({ ...save, life }, { type: 'move', to: abodeRules.site })).toThrow();
  });

  it('百納錢袋帶上前一世的一成靈石，最多兩百', () => {
    const left = (stones: number, worn: string[]) => {
      const save = born(1, { stones });
      Object.assign(save.meta, { relics: worn, equipped: worn });
      return living(run(save, { type: 'retire' }, { type: 'nextLife' }, { type: 'reincarnate' })).life.stones;
    };
    expect(left(500, ['patchPurse']) - left(500, [])).toBe(50);
    expect(left(90_000, ['patchPurse']) - left(90_000, [])).toBe(200);
  });
});

describe('無字玉簡', () => {
  const outer = skills.filter(({ rank }) => rank === 'outer').map(({ id }) => id);
  const [first, second] = outer.filter((id) => skill(id).element !== 'fire') as [string, string];
  const holding = (...worn: string[]) => {
    const save = born(1, { relics: ['blankSlip', ...worn], roots: ['fire'], knownSkills: [] });
    save.life.loadout.skills = [];
    save.life.relicState.seen = [first, second];
    Object.assign(save.meta, { relics: ['blankSlip', ...worn], equipped: ['blankSlip', ...worn] });
    return save;
  };

  it('勝過對手後看得見可抄的外門技法', () => {
    const seen = search((seed) => {
      const save = born(1, { relics: ['blankSlip'], stage: 5, maxStage: 5, encounter: { enemyId: 'rogue', stage: 3, strength: 0.5, deadly: false } });
      const found = living(act({ ...save, rng: seed }, { type: 'fight' }).save).life.relicState.seen;
      return found.length ? found : undefined;
    }, 200);
    for (const id of seen) expect(skill(id).rank).toBe('outer');
  });

  it('抄下就能用，抄新的蓋掉舊的，不能刻成遺物', () => {
    const save = living(run(holding(), { type: 'copySkill', id: first }));
    expect(canUseSkill(save.life, skill(first))).toBe(true);
    expect(keepsakesOf(save.life).some(({ id }) => id === first)).toBe(false);
    const { life } = living(run(save, { type: 'copySkill', id: second }));
    expect(life.knownSkills).toEqual([second]);
    expect(life.relicState.copied).toBe(second);
    expect(() => act(save, { type: 'copySkill', id: 'noSuch' })).toThrow();
    expect(parseSave(JSON.stringify(save))).toEqual(save);
  });

  it('前塵再讀才會留到下一世', () => {
    const next = (...worn: string[]) => living(run(holding(...worn), { type: 'copySkill', id: first }, { type: 'retire' }, { type: 'nextLife' }, { type: 'reincarnate' })).life.relicState.copied;
    expect(next()).toBeNull();
    expect(next('cicada')).toBe(first);
  });
});

it('第 30 版的存檔補上飾品狀態，壞掉的狀態會被拒絕', () => {
  const save = born(1, { relics: ['cicada'] });
  save.meta.lastCause = 'daoDeath';
  const old = JSON.parse(JSON.stringify(save));
  old.version = 30;
  delete old.life.relicState;
  delete old.meta.purse;
  delete old.meta.slip;
  const loaded = living(parseSave(JSON.stringify(old)));
  expect(loaded).toMatchObject({ version: 37, meta: { purse: 0, slip: null }, life: { relicState: { past: 'daoDeath', wick: 'unlit' } } });
  expect(parseSave(JSON.stringify(outdated(save, 13))).version).toBe(37);
  loaded.life.relicState.compass = 'nothing';
  expect(() => parseSave(JSON.stringify(loaded))).toThrow('relicState');
});

it('第 32 版的輪迴樹試玩檔補上飾品狀態，已有的不動', () => {
  const save = born(1, { relics: ['cicada'] });
  const trial = JSON.parse(JSON.stringify(save));
  trial.version = 32;
  trial.meta.route = 'sword';
  delete trial.life.relicState;
  delete trial.meta.purse;
  delete trial.meta.slip;
  expect(living(parseSave(JSON.stringify(trial)))).toMatchObject({ version: 37, meta: { purse: 0, slip: null, route: 'sword' }, life: { relicState: { wick: 'unlit' } } });

  const whole = JSON.parse(JSON.stringify(save));
  whole.version = 32;
  whole.meta.purse = 7;
  expect(living(parseSave(JSON.stringify(whole)))).toMatchObject({ version: 37, meta: { purse: 7 } });

  const relicTrial = JSON.parse(JSON.stringify(whole));
  relicTrial.version = 31;
  for (const key of ['route', 'lineage', 'lastRecipes']) delete relicTrial.meta[key];
  expect(living(parseSave(JSON.stringify(relicTrial)))).toMatchObject({ version: 37, meta: { purse: 7, route: null, lineage: null, lastRecipes: [] } });
});
