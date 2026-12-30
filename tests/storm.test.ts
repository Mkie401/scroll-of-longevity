import { describe, expect, it } from 'vitest';
import { simulateBattle, type BattleReport, type Fighter } from '../src/core/battle';
import { previewBreakthrough } from '../src/core/breakthrough';
import { balance, byId, locations, skills } from '../src/core/data';
import { act } from '../src/core/game';
import { closedMonths } from '../src/core/late-rules';
import { sittingGain, stageStats } from '../src/core/life';
import { travelMonths } from '../src/core/map';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { freshStanding } from '../src/core/sect';
import { requiredCultivation } from '../src/core/stages';
import { cheatDeath, gatherCloud, mustShelter, outlook, settleBolt, shelter, sheltersFor, stepMonths, stormFront, surface, townFee } from '../src/core/storm';
import { isShrouded, scarred, storms, type BoltKind, type Storm } from '../src/core/storm-rules';
import type { Encounter, Life, LivingSave } from '../src/core/types';
import { born, living, run, search } from './helpers';

const sky = (change: Partial<Storm> = {}): Storm => ({ cloud: 1, clear: 0, drift: 0, stayed: 0, kind: 'white', scars: 0, falling: false, shunned: {}, ...change });
const scorned = (storm: Partial<Storm> = {}, change: Partial<Life> = {}, seed = 1): LivingSave =>
  born(seed, { physique: 'heavenScorned', storm: sky(storm), roots: ['fire'], stage: 6, maxStage: 6, ageMonths: 1000, lifespanMonths: 9000, stones: 9000, location: 'city', sect: null, ...change });
const wait = (life: Life, months: number, seed = 1) => {
  const rng = new Rng(seed);
  for (let i = 0; i < months; i++) gatherCloud(life, rng, 'travel');
};
const wolf = (change: Partial<Encounter> = {}): Encounter => ({ enemyId: 'bandit', stage: 6, strength: 1, deadly: false, ...change });

describe('頭頂那片雲', () => {
  it('選了天忌劫體就有一層雲，別的體質沒有', () => {
    const choose = (id: string) => living(run(born(1, { physiqueDraw: { options: [id], redraws: 0 } }), { type: 'choosePhysique', id })).life.storm;
    expect(choose('heavenScorned')).toMatchObject({ cloud: storms.start, scars: 0 });
    expect(choose('stoneBone')).toBeNull();
  });

  it('第一步多一層，留在原地之後每步多兩層', () => {
    const { life } = scorned({ cloud: 0 });
    wait(life, stepMonths(life));
    expect(life.storm!.cloud).toBe(1);
    wait(life, stepMonths(life));
    expect(life.storm!.cloud).toBe(3);
    wait(life, stepMonths(life) * 9);
    expect([life.storm!.cloud, life.storm!.falling].includes(true) || life.storm!.cloud === 6).toBe(true);
  });

  it('滿六層必定落雷，天青時不聚雲，秘境裡也不聚', () => {
    for (let seed = 0; seed < 10; seed++) {
      const { life } = scorned({ cloud: 5 });
      wait(life, stepMonths(life), seed);
      expect(life.storm!).toMatchObject({ cloud: 6, falling: true });
    }
    const clear = scorned({ cloud: 0, clear: 5 }).life;
    wait(clear, 5);
    expect(clear.storm).toMatchObject({ cloud: 0, clear: 0, drift: 0 });
    const { life } = scorned({ cloud: 1 });
    surface(life, new Rng(1));
    expect(life.storm!.cloud).toBe(1 + storms.surface);
  });

  it('按鈕上的預告與實際走一趟相符', () => {
    const months = stepMonths(scorned().life) * 2;
    const { cloud, chance } = outlook(scorned({ cloud: 3 }).life, months, true);
    let struck = 0;
    for (let seed = 0; seed < 600; seed++) {
      const { life } = scorned({ cloud: 3 });
      wait(life, months, seed);
      if (life.storm!.falling) struck += 1;
      else expect(life.storm!.cloud).toBe(cloud);
    }
    expect(struck / 600).toBeCloseTo(chance, 1);
    expect(outlook(scorned({ cloud: 0, clear: months + 1 }).life, months)).toEqual({ cloud: 0, chance: 0, clear: 1 });
  });

  it('天青時打坐加倍、突破較易，焦痕壓低氣血', () => {
    expect(sittingGain(scorned({ cloud: 0, clear: 9 }).life) / sittingGain(scorned().life)).toBeCloseTo(storms.clear.sit);
    const rate = (storm: Partial<Storm>) => previewBreakthrough(scorned(storm, { stage: 7, attributes: { insight: 1, mood: 1, luck: 5 } }).life).rate;
    expect(rate({ cloud: 0, clear: 9 }) - rate({})).toBeCloseTo(storms.clear.breakthrough);
    expect(scarred(scorned({ scars: 2 }).life)).toBeCloseTo(1 - 2 * storms.scars.hp);
  });

  it('雲滿三層才能越境，秘境仍照門檻', () => {
    const months = (cloud: number, to: string, change: Partial<Life> = {}) => travelMonths(scorned({ cloud }, { stage: 5, maxStage: 5, ...change }).life, to);
    expect(isShrouded(scorned({ cloud: storms.trespass }).life)).toBe(true);
    expect(months(storms.trespass - 1, 'quicksand')).toBeNull();
    expect(months(storms.trespass, 'quicksand')).not.toBeNull();
    expect(months(storms.trespass, 'whiteSand')).toBeNull();
    for (const { id } of locations.filter(({ kind, minStage }) => kind === 'secretRealm' && minStage > 5)) expect(months(6, id)).toBeNull();
  });
});

describe('收場', () => {
  const falling = (storm: Partial<Storm> = {}, change: Partial<Life> = {}) => scorned({ cloud: 4, falling: true, ...storm }, change);

  it('雷成形後非收場不可，整備仍然可以', () => {
    const save = falling();
    expect(mustShelter(save.life)).toBe(true);
    expect(() => act(save, { type: 'travel' })).toThrow();
    expect(() => act(save, { type: 'move', to: 'village' })).toThrow();
    expect(() => act(save, { type: 'equip', loadout: save.life.loadout })).not.toThrow();
  });

  it('硬接留一道焦痕、換來多一步天青；雲頂的雷沒有這一步', () => {
    const { storm } = living(run(falling(), { type: 'shelter', way: 'face' })).life;
    const step = stepMonths(scorned().life);
    expect(storm).toMatchObject({ cloud: 0, scars: 1, falling: false, clear: step * (storms.clear.steps + storms.clear.faced) });
    expect(living(run(falling({ cloud: 6 }), { type: 'shelter', way: 'face' })).life.storm!.clear).toBe(step * storms.clear.steps);
  });

  it('再拖一程雲多一層，壓滿了就不能再拖', () => {
    expect(living(run(falling(), { type: 'shelter', way: 'strain' })).life.storm).toMatchObject({ cloud: 5, falling: false });
    expect(() => run(falling({ cloud: 6 }), { type: 'shelter', way: 'strain' })).toThrow('壓滿');
  });

  it('躲進坊市要賠錢，那座城多年不讓進', () => {
    const save = falling();
    const { life } = living(run(save, { type: 'shelter', way: 'town' }));
    expect(life.stones).toBe(save.life.stones - townFee(save.life));
    expect(closedMonths(life, 'city')).toBe(storms.town.years * 12);
    expect(life.storm).toMatchObject({ cloud: storms.town.cloud, scars: 0, clear: 0 });
    expect(sheltersFor({ ...life, storm: sky({ cloud: 4, falling: true, shunned: life.storm!.shunned }) }).find(({ way }) => way === 'town')!.barred).toBeTruthy();
    expect(() => run(falling({}, { stones: 0 }), { type: 'shelter', way: 'town' })).toThrow('靈石不足');
  });

  it('自家宗門的大陣接得住，扣貢獻', () => {
    const sect: Life['sect'] = { id: 'taibai', rank: 1, merit: 500, totalMerit: 500, joinedAge: 0, ...freshStanding() };
    const home = locations.find(({ id }) => id === 'taibai') ?? byId(locations, 'taibai');
    const { life } = living(run(falling({}, { sect, location: home.id }), { type: 'shelter', way: 'sect' }));
    expect(life.sect!.merit).toBe(500 - storms.sect.merit[2]!);
    expect(life.storm!.cloud).toBe(storms.sect.cloud);
  });

  it('三道焦痕再中雷，這一世結束；保命的東西照樣替得了', () => {
    const { save } = act(falling({ scars: storms.scars.most }), { type: 'shelter', way: 'face' });
    expect(save.phase).toBe('settlement');
    if (save.phase === 'settlement') expect(save.settlement.endingId).toBe('cloudBound');
    const guarded = falling({ scars: storms.scars.most }, { flags: ['pawnDoll'] }).life;
    expect(shelter(guarded, new Rng(1), 'face')).toBe(false);
    expect(guarded.storm!.scars).toBe(storms.scars.most);
    expect(cheatDeath(guarded)).toBeNull();
  });

  it('靜養消一道焦痕', () => {
    const { life } = living(run(scorned({ cloud: 0, clear: 99, scars: 2 }), { type: 'rest' }));
    expect(life.storm!.scars).toBe(1);
    expect(life.ageMonths).toBe(1000 + Math.max(balance.rest.months, storms.scars.restMonths[2]!));
  });
});

describe('把雷引進戰場', () => {
  const dummy = (change: Partial<Fighter> = {}): Fighter => ({
    name: '木人', stats: stageStats(6, { hp: 4 }), elements: ['fire'], skills: [], passives: [], realm: 2, luck: 5, attackName: '拳掌', ...change,
  });
  const front = (kind: BoltKind, change = {}) => ({ kind, round: 4, foe: 0.35, self: 0.3, fatal: false, holds: [], ...change });
  const fight = (storm: Fighter['storm'], mine: Partial<Fighter> = {}, foe: Partial<Fighter> = {}) => simulateBattle(dummy({ name: '主角', ...mine, ...(storm && { storm }) }), dummy(foe), new Rng(3));
  const strikes = ({ rounds }: BattleReport) => rounds.flatMap(({ lines }, i) => lines.filter(({ text }) => /[白青赤]雷/.test(text)).map(() => i + 1));

  it('三層以上才引得來，層數愈高落得愈早；秘境與渡劫不算', () => {
    const at = (cloud: number, change: Partial<Encounter> = {}) => stormFront(scorned({ cloud }).life, wolf(change));
    expect([at(2), at(3)?.round, at(6)?.round]).toEqual([undefined, 6, 3]);
    expect(at(3, { kind: 'tribulation' })).toBeUndefined();
    expect(at(3, { kind: 'boss' })!.foe).toBe(storms.battle.strong);
  });

  it('只在那一回合落一次；沒有劫雲就不落', () => {
    expect(fight(front('white')).bolt).toBeDefined();
    expect(new Set(strikes(fight(front('white'))))).toEqual(new Set([4]));
    expect(fight(undefined).bolt).toBeUndefined();
  });

  it('白雷挑出手重的，青雷挑先動的，赤雷挑氣血薄的', () => {
    const [mighty, weak] = [stageStats(6, { hp: 9, attack: 1 }), stageStats(6, { hp: 9, attack: -0.5 })];
    const [fast, slow] = [stageStats(6, { hp: 9, speed: 2 }), stageStats(6, { hp: 9, speed: -0.5 })];
    const hit = (kind: BoltKind, mine: Fighter['stats'], foe: Fighter['stats']) => fight(front(kind), { stats: mine }, { stats: foe }).bolt!.target;
    expect([hit('white', weak, mighty), hit('white', mighty, weak)]).toEqual(['enemy', 'player']);
    expect([hit('blue', slow, fast), hit('blue', fast, slow)]).toEqual(['enemy', 'player']);
    expect([hit('red', mighty, weak), hit('red', weak, mighty)]).toEqual(['enemy', 'player']);
  });

  it('雷前收招：落雷前一回合不施放勾選的技法', () => {
    const skill = { ...byId(skills, 'fireball'), cooldown: 0, cost: 0 };
    const casts = (holds: string[]) => fight(front('white', { holds }), { skills: [skill], roots: ['fire'] } as Partial<Fighter>).rounds
      .map(({ lines }) => lines.some(({ side, action }) => side === 'player' && action.type === 'skill'));
    expect(casts([])[2]).toBe(true);
    expect(casts(['fireball'])[2]).toBe(false);
    expect(casts(['fireball'])[1]).toBe(true);
  });

  it('雷一落，雲就散；劈中自己多一道焦痕，合體起劈中對手看出一處破綻', () => {
    const report = (target: 'player' | 'enemy', fatal = false) => ({ bolt: { target, fatal } }) as BattleReport;
    const { life } = scorned({ cloud: 4 });
    settleBolt(life, report('player'));
    expect(life.storm).toMatchObject({ cloud: 0, scars: 1 });
    const late = scorned({ cloud: 4 }, { stage: 18, maxStage: 18 }).life;
    settleBolt(late, report('enemy'));
    expect(late.storm!.scars).toBe(0);
    expect(late.heaven.breaches).toBe(1);
  });

  it('三道焦痕時被雷劈中，點到為止的交手也會死', () => {
    const died = search((seed) => {
      const { save } = act(scorned({ cloud: 6, scars: 3, kind: 'red' }, { encounter: wolf({ strength: 1.2 }) }, seed), { type: 'fight' });
      return save.phase === 'settlement' ? save.settlement.endingId : undefined;
    }, 200);
    expect(died).toBe('cloudBound');
  });
});

describe('閉關與舊存檔', () => {
  it('頂著雲衝擊大境界，雷落在關中；天青時不落，出關都有三層雲', () => {
    const enter = (storm: Partial<Storm>) => search((seed) => {
      const { save, outcome } = act(scorned(storm, { stage: 5, maxStage: 5, cultivation: requiredCultivation(5) * 9, attributes: { insight: 9, mood: 9, luck: 9 } }, seed + 1), { type: 'breakthrough' });
      return save.phase === 'life' && outcome?.type === 'success' ? { storm: save.life.storm!, bolt: outcome.bolt } : undefined;
    }, 300);
    expect(enter({ cloud: 2 })).toMatchObject({ storm: { cloud: storms.afterSeclusion, scars: 1 }, bolt: expect.any(String) });
    const clear = enter({ cloud: 0, clear: 24 });
    expect(clear.storm).toMatchObject({ cloud: storms.afterSeclusion, scars: 0 });
    expect(clear.bolt).toBeUndefined();
  });

  it('第 42 版的存檔從一層雲開始，鎖住的運氣放開；別的體質沒有雲', () => {
    const old = JSON.parse(JSON.stringify(scorned({}, { attributes: { insight: 5, mood: 5, luck: 1 } })));
    old.version = 42;
    delete old.life.storm;
    const { life } = living(parseSave(JSON.stringify(old)));
    expect(life.storm).toMatchObject({ cloud: storms.start, scars: 0 });
    expect(life.attributes.luck).toBe(5);
    old.life.physique = 'stoneBone';
    expect(living(parseSave(JSON.stringify(old))).life.storm).toBeNull();
    const kept = scorned({ cloud: 4, scars: 2, kind: 'blue', shunned: { city: 1200 } });
    expect(living(parseSave(JSON.stringify(kept))).life.storm).toEqual(kept.life.storm);
  });
});
