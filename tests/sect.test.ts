import { describe, expect, it } from 'vitest';
import { freshStanding } from '../src/core/sect';
import { isEligible } from '../src/core/adventure';
import { activeArts, artLayer, canUseSkill } from '../src/core/arts';
import { simulateBattle, type Fighter } from '../src/core/battle';
import { abodeRules, adventures, arts, byId, enemies, goods, locations, map, ranks, sectRules, sects, skills } from '../src/core/data';
import { brewRate } from '../src/core/alchemy';
import { act, newSave } from '../src/core/game';
import { combatStats, monthlyGain } from '../src/core/life';
import { travelMonths } from '../src/core/map';
import { learnableArts, learnableSkills } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { offersFor, tournamentSchedule } from '../src/core/sect-hall';
import { LAST_STAGE, requiredCultivation, stageName } from '../src/core/stages';
import type { Life, LivingSave, Membership } from '../src/core/types';
import { born, living, run, search } from './helpers';

const calm = { attributes: { insight: 5, mood: 5, luck: 5 }, birthMood: 5, lifespanMonths: 60000, originId: 'martial', flags: [] };
const at = (location: string, change: Partial<Life> = {}, seed = 1): LivingSave =>
  born(seed, { ...calm, roots: ['fire'], stage: 3, maxStage: 3, knownSkills: ['fireball'], loadout: { art: null, second: null, formation: null, domain: null, skills: ['fireball'], conditions: {} }, sect: null, knownArts: [], ...change, location });
const membership = (id = 'lieyang', change: Partial<Membership> = {}): Membership => ({ id, rank: 0, merit: 0, totalMerit: 0, joinedAge: 200, ...freshStanding(), ...change });
const inSect = (change: Partial<Life> = {}, seed = 1, member = membership()) =>
  at(byId(sects, member.id).location, { sect: member, ...change }, seed);
const win = (save: LivingSave) => {
  save.life.encounter!.strength = 0.05;
  return living(act(save, { type: 'fight' }).save);
};
const lose = (save: LivingSave) => {
  save.life.encounter!.strength = 20;
  return act(save, { type: 'fight' }).save;
};

describe('宗門資料', () => {
  it('十八個宗門各有地點、三層功法、三門技法與弟子', () => {
    expect(sects.map((s) => s.name)).toEqual(['庚金宗', '長青門', '滄瀾宗', '烈陽谷', '鎮嶽門', '太白劍宮', '無相魔宗',
      '九霄雷宮', '凌霜閣', '金剛寺', '丹鼎閣', '太清神宮', '千蠱門', '殘劍谷', '萬魂殿', '血煞宗', '合歡宗', '屍陰宗']);
    for (const sect of sects) {
      expect(byId(locations, sect.location).kind).toBe('sect');
      expect(byId(arts, sect.art)).toMatchObject({ sect: sect.id });
      expect(byId(arts, sect.art).layers).toHaveLength(3);
      expect(sect.skills.map((id) => byId(skills, id).rank)).toEqual(['outer', 'inner', 'true']);
      expect(byId(enemies, sect.disciple).sect).toBe(sect.id);
    }
    sectRules.pills.forEach(({ good }) => byId(goods, good));
  });
});

describe('入門與晉升', () => {
  it('築基且靈根相合才能拜入，並學得外門技法', () => {
    const joined = living(act(at('lieyang', { knownSkills: ['skySword'], loadout: { art: null, second: null, formation: null, domain: null, skills: [], conditions: {} } }), { type: 'joinSect', id: 'lieyang' }).save);
    expect(joined.life.sect).toEqual(membership('lieyang', { joinedAge: joined.life.ageMonths, vault: joined.life.sect!.vault }));
    expect(joined.life.knownSkills).toContain('fireball');
    expect(joined.meta.sectsJoined).toEqual(['lieyang']);
    expect(() => act(at('lieyang', { stage: 2 }), { type: 'joinSect', id: 'lieyang' })).toThrow('築基後');
    expect(() => act(at('canglan'), { type: 'joinSect', id: 'canglan' })).toThrow('靈根不合');
    expect(() => act(at('city'), { type: 'joinSect', id: 'lieyang' })).toThrow('親自');
    expect(() => act(at('lieyang', { flags: ['demon'] }), { type: 'joinSect', id: 'lieyang' })).toThrow('魔氣');
    expect(living(act(at('wuxiang', { roots: ['ice'] }), { type: 'joinSect', id: 'wuxiang' }).save).life.sect?.id).toBe('wuxiang');
  });

  it('曾被宗門留意的人入門時帶著貢獻', () => {
    const { life } = living(act(at('lieyang', { flags: ['sectNoticed'] }), { type: 'joinSect', id: 'lieyang' }).save);
    expect(life.sect?.merit).toBe(sectRules.noticedMerit);
    expect(life.flags).not.toContain('sectNoticed');
  });

  it('晉升看累計貢獻與境界，兌換花掉的貢獻不影響', () => {
    const member = membership('lieyang', { totalMerit: ranks[1]!.merit });
    expect(() => act(inSect({}, 1, member), { type: 'promote' })).toThrow('還不能晉升');
    expect(living(act(inSect({ stage: 4 }, 1, member), { type: 'promote' }).save).life.sect?.rank).toBe(1);
    expect(() => act(inSect({ stage: LAST_STAGE }, 1, membership('lieyang', { rank: 3, totalMerit: 1e6 })), { type: 'promote' })).toThrow('還不能晉升');
  });

  it('兌換依階級與貢獻開放', () => {
    const save = inSect({}, 1, membership('lieyang', { merit: 500, totalMerit: 500 }));
    const learned = living(act(save, { type: 'exchange', id: 'lieyangArt' }).save);
    expect(learned.life).toMatchObject({ loadout: { art: 'lieyangArt' }, sect: { merit: 500 - sectRules.prices.art, totalMerit: 500 } });
    expect(() => act(save, { type: 'exchange', id: 'blazingBody' })).toThrow('須為內門弟子');
    expect(() => act(save, { type: 'exchange', id: 'fireball' })).toThrow('已習得');
    expect(() => act(save, { type: 'exchange', id: 'goldRend' })).toThrow('沒有這樣東西');
    expect(offersFor(at('city').life)).toEqual([]);
  });

  it('在自家山門打坐較快，階級愈高愈快，外人沒有加成', () => {
    const outsider = monthlyGain(at('lieyang').life);
    const outer = monthlyGain(inSect().life);
    expect(outer).toBeGreaterThan(outsider);
    expect(monthlyGain(inSect({}, 1, membership('lieyang', { rank: 2 })).life)).toBeGreaterThan(outer);
  });

  it('宗門少主生來就有宗門與鎮派功法', () => {
    const save = search((seed) => {
      const candidate = living(act(newSave(seed), { type: 'reincarnate' }).save);
      return candidate.life.originId === 'youngMaster' ? candidate : undefined;
    });
    const sect = byId(sects, save.life.sect!.id);
    if (sect.element) expect(save.life.roots).toContain(sect.element);
    expect(save.life.knownArts).toContain(sect.art);
    expect(save.life.location).toBe(sect.location);
    expect(save.life.stage).toBe(0);
  });
});

describe('練氣期的宗門弟子', () => {
  const young = (location: string, change = {}) => at(location, { stage: 0, maxStage: 0, sect: membership(), ...change });

  it('能領差事、累積貢獻、兌換與參加大比，晉升仍看境界', () => {
    for (const { location, id, faction } of sects) {
      const met = living(act(young(location, { sect: membership(id) }), { type: 'mission', id: faction === 'demonic' ? 'tribute' : 'patrol' }).save);
      expect(win(met).life.sect!.totalMerit).toBe(Math.round(18 * sectRules.juniorMerit));
    }
    const rich = young('lieyang', { sect: membership('lieyang', { merit: 500, totalMerit: 500 }) });
    expect(living(act(rich, { type: 'exchange', id: 'barrier' }).save).life.pills).toEqual(['barrier']);
    expect(living(act({ ...rich, worldMonths: 60 }, { type: 'tournament' }).save).life.encounter?.kind).toBe('tournament');
    expect(() => act(rich, { type: 'promote' })).toThrow('還不能晉升');
  });

  it('搭宗門飛舟往返自家山門，但去不了中洲其他地方；沒有宗門的人仍須築基', () => {
    const { life } = young('village');
    expect(travelMonths(life, 'lieyang')).toBe(1 + map.ferry.months);
    expect(travelMonths(young('lieyang').life, 'market')).toBe(map.ferry.months);
    for (const id of ['city', 'canglan', 'qixia']) expect(travelMonths(young('lieyang').life, id)).toBeNull();
    expect(travelMonths(young('village', { sect: null }).life, 'lieyang')).toBeNull();
    // 練氣期就離開宗門，最後一趟飛舟送到坊市，不會困在山門
    const gone = living(act(young('lieyang'), { type: 'leaveSect', way: 'betray' }).save).life;
    expect([gone.sect, gone.location]).toEqual([null, 'market']);
    // 築基後自己走，不再有飛舟
    expect(travelMonths(at('market', { sect: membership() }).life, 'lieyang')).toBeGreaterThan(map.ferry.months);
  });
});

describe('差事、大比與戰爭', () => {
  it('差事花時間換貢獻，戰鬥類要得勝才有', () => {
    const quiet = living(act(inSect(), { type: 'mission', id: 'archive' }).save);
    expect(quiet.life.sect!.totalMerit).toBeGreaterThanOrEqual(8);
    const met = living(act(inSect(), { type: 'mission', id: 'patrol' }).save);
    expect(met.life.encounter).toMatchObject({ merit: 18, deadly: false });
    expect(win(structuredClone(met)).life.sect!.merit).toBe(18);
    expect(living(lose(met)).life.sect!.merit).toBe(0);
    expect(() => act(inSect(), { type: 'mission', id: 'strike' })).toThrow('真傳');
    expect(() => act(at('city', { sect: membership() }), { type: 'mission', id: 'archive' })).toThrow('山門');
  });

  it('上繳靈石換貢獻', () => {
    const { life } = living(act(inSect({ stones: 60 }), { type: 'donate' }).save);
    expect(life).toMatchObject({ stones: 10, sect: { merit: 15 } });
    expect(() => act(inSect({ stones: 10 }), { type: 'donate' })).toThrow('靈石不足');
  });

  const compete = () => {
    const save = inSect({ stage: 4 });
    save.worldMonths = 60;
    return living(act(save, { type: 'tournament' }).save);
  };

  it('大比每十年一屆，連勝三場奪魁', () => {
    expect(tournamentSchedule(0)).toMatchObject({ open: false, months: 60 });
    expect(tournamentSchedule(60)).toMatchObject({ open: true, months: 24 });
    let save = compete();
    for (const round of [0, 1, 2]) {
      expect(save.life).toMatchObject({ tournament: round, encounter: { kind: 'tournament', deadly: false } });
      save = win(save);
    }
    expect(save.life).toMatchObject({ tournament: null, encounter: null, sect: { totalMerit: sectRules.tournament.merit[3] } });
    expect(() => act(save, { type: 'tournament' })).toThrow('已經比過');
  });

  it('大比落敗或認輸依勝場給貢獻，不會受傷', () => {
    const beaten = living(lose(win(compete())));
    expect(beaten.life).toMatchObject({ tournament: null, encounter: null, afflictions: [], sect: { merit: sectRules.tournament.merit[1] } });
    expect(living(act(compete(), { type: 'avoid' }).save).life.sect!.merit).toBe(sectRules.tournament.merit[0]);
  });

  it('在宗門戰爭中落敗，結局為宗門戰死', () => {
    const war = living(act(inSect({ adventure: 'sectWar' }), { type: 'choose', index: 0 }).save);
    expect(war.life.encounter).toMatchObject({ kind: 'war', deadly: true });
    expect(byId(sects, byId(enemies, war.life.encounter!.enemyId).sect!).faction).toBe('demonic');
    const dead = lose(war);
    expect(dead.phase === 'settlement' && dead.settlement.endingId).toBe('warSlain');
  });
});

describe('離開宗門', () => {
  const learned: Partial<Life> = { stage: 6, knownArts: ['lieyangArt'], loadout: { art: 'lieyangArt', second: null, formation: null, domain: null, skills: ['fireball'], conditions: {} } };

  it('正派可比試或繳納靈石離開，學過的留下，功法不再加深', () => {
    const duel = living(act(inSect(learned), { type: 'leaveSect', way: 'duel' }).save);
    expect(living(lose(structuredClone(duel))).life.sect).not.toBeNull();
    const left = win(duel).life;
    expect(left).toMatchObject({ sect: null, pursuit: null, formerSects: ['lieyang'] });
    expect(left.knownArts).toContain('lieyangArt');
    left.stage = 9;
    expect(artLayer(left, byId(arts, 'lieyangArt'))).toBe(2);
    expect(() => act(at('lieyang', left), { type: 'joinSect', id: 'lieyang' })).toThrow('不再收留');
    expect(living(act(inSect({ ...learned, stones: 1000 }), { type: 'leaveSect', way: 'pay' }).save).life).toMatchObject({ sect: null, stones: 280 });
    expect(() => act(inSect(learned), { type: 'leaveSect', way: 'pay' })).toThrow('靈石不足');
  });

  it('魔宗只能叛門，擊退三批追兵後作罷，活到壽終為叛門者', () => {
    const save = inSect({}, 1, membership('wuxiang'));
    for (const way of ['duel', 'pay'] as const) expect(() => act(save, { type: 'leaveSect', way })).toThrow('只能叛門');
    let hunted = living(act(save, { type: 'leaveSect', way: 'betray' }).save);
    expect(hunted.life.pursuit).toEqual({ sect: 'wuxiang', huntersLeft: 3 });
    for (let i = 0; i < 3; i++) {
      hunted.life.encounter = { enemyId: 'wuxiangDisciple', stage: 3, strength: 1, deadly: true, kind: 'pursuit' };
      hunted = win(hunted);
    }
    expect(hunted.life.pursuit).toBeNull();
    hunted.life.lifespanMonths = hunted.life.ageMonths + 1;
    const ended = act(hunted, { type: 'sit', months: 1 }).save;
    expect(ended.phase === 'settlement' && ended.settlement.endingId).toBe('traitor');
  });

  it('叛門後遊歷會遇上追兵', () => {
    const save = search((seed) => {
      const hunted = at('ridge', { pursuit: { sect: 'wuxiang', huntersLeft: 3 } }, seed);
      const result = living(act(hunted, { type: 'travel' }).save);
      return result.life.encounter?.kind === 'pursuit' ? result : undefined;
    });
    expect(save.life.encounter).toMatchObject({ deadly: true, enemyId: 'wuxiangDisciple' });
  });
});

describe('宗門奇遇', () => {
  it('招收只找靈根相合的散修，宗門事只找弟子', () => {
    const can = (save: LivingSave, id: string) => isEligible(save, byId(adventures, id));
    expect(can(at('market', { stage: 2 }), 'sectEnvoy')).toBe(true);
    expect(can(at('market', { stage: 2, flags: ['demon'] }), 'sectEnvoy')).toBe(false);
    expect(can(at('market', { stage: 3 }), 'sectEnvoy')).toBe(false);
    expect(can(at('city', { flags: ['sectNoticed'] }), 'sectRecruit')).toBe(true);
    expect(can(inSect(), 'masterFound')).toBe(false);
    expect(can(inSect(), 'righteousSiege')).toBe(false);
    expect(can(inSect({}, 1, membership('wuxiang')), 'righteousSiege')).toBe(true);
  });

  it('各宗共用、場景在山門的奇遇在自家山門打坐時遇到，山門外的仍在遊歷時', () => {
    const can = (save: LivingSave, id: string, during: 'sit' | 'travel') => isEligible(save, byId(adventures, id), { during });
    const demon = inSect({ stage: 9, flags: ['elder:radical'] }, 1, membership('wuxiang', { rank: 1 }));
    const inner = inSect({ stage: 9, flags: ['elder:conservative'] }, 1, membership('lieyang', { rank: 1 }));
    const home: [LivingSave, string][] = [
      ...['lostJunior', 'sectWar', 'villageAid', 'armoryFire', 'pillTrial'].map((id): [LivingSave, string] => [inSect({}, 1, membership('canglan')), id]),
      [inSect({ stage: 9 }, 1, membership('canglan', { rank: 1 })), 'scripture'], [inner, 'warTruce'], [demon, 'warMarch'], [demon, 'clueDemonic'],
    ];
    for (const [save, id] of home) {
      expect([can(save, id, 'sit'), can(save, id, 'travel')], id).toEqual([true, false]);
      expect(can({ ...save, life: { ...save.life, location: 'city' } }, id, 'sit'), id).toBe(false);
    }
    for (const id of ['righteousSiege', 'villageHerb']) {
      const { life } = id === 'villageHerb' ? inner : demon;
      expect(can({ ...inner, life: { ...life, location: 'city' } }, id, 'travel'), id).toBe(true);
    }
  });

  it('已有自己內容的宗門，不再遇到對應的共用劇情，其餘照舊', () => {
    const shared = (kind: string) => byId(sectRules.sharedStories, kind);
    for (const { stories, retiredBy } of sectRules.sharedStories) {
      for (const id of stories) expect(byId(adventures, id).only, id).toBeUndefined();
      for (const id of retiredBy) expect(byId(sects, id).id).toBe(id);
    }
    // 有專屬拜師的宗門，師父劇情都已停用；有可重複的專屬日常的，山門日常都已停用
    const ids = (own: (id: string) => boolean) => sects.map(({ id }) => id).filter(own).sort();
    expect([...shared('mentor').retiredBy].sort()).toEqual(ids((id) => byId(sects, id).mentorStory !== undefined));
    expect([...shared('daily').retiredBy].sort()).toEqual(ids((id) => adventures.some(({ during, only, repeat }) => during === 'sit' && repeat && only?.includes(id))));
    const daily = (id: string) => shared('daily').stories.filter((story) =>
      isEligible(inSect({ stage: 9 }, 1, membership(id, { rank: 1 })), byId(adventures, story), { during: 'sit' }));
    expect(daily('gengjin')).toEqual([]);
    expect(daily('taibai')).toHaveLength(5);
    // 魔道另外遇不到只給正派的失約的師弟與山下的求援
    expect(daily('xuesha')).toEqual(['scripture', 'armoryFire', 'pillTrial']);
  });

  it('接受招收即入門', () => {
    const { life } = living(act(at('city', { adventure: 'sectRecruit', flags: ['sectNoticed'] }), { type: 'choose', index: 0 }).save);
    expect(life.sect).toMatchObject({ id: 'lieyang', merit: sectRules.noticedMerit });
  });
});

describe('功法與技法', () => {
  it('內門與真傳技法不流落在外，流派技法只在宗門傳授', () => {
    const ids = (life: Life) => learnableSkills(life).map((s) => s.id);
    expect(ids(at('city', { roots: ['fire', 'water'], knownSkills: ['fireball'] }).life)).toEqual(['waterArrows']);
    expect(ids(at('city', { roots: ['ice'], knownSkills: [] }).life)).toEqual(['iceSpike']);
    expect(learnableArts(at('city').life).some((art) => art.sect)).toBe(false);
  });

  it('鎮派功法隨大境界加深', () => {
    const layerAt = (stage: number) => activeArts(at('city', { stage, knownArts: ['gengjinArt'], loadout: { art: 'gengjinArt', second: null, formation: null, domain: null, skills: [], conditions: {} } }).life)[0]?.passive.stats?.defense;
    expect([2, 3, 6, 9].map(layerAt)).toEqual([undefined, 0.15, 0.15, 0.25]);
  });

  it('走火入魔使正派功法打折、魔道功法增強', () => {
    const passive = (art: string) => activeArts(at('city', {
      stage: 6, afflictions: [{ id: 'deviation' }], knownArts: [art], loadout: { art, second: null, formation: null, domain: null, skills: [], conditions: {} },
    }).life)[0]!.passive;
    expect(passive('lieyangArt').stats?.attack).toBeCloseTo(0.05);
    expect(passive('wuxiangArt').alternate).toBeCloseTo(0.12);
    expect(passive('wuxiangArt').damage).toBeCloseTo(-0.1);
  });

  it('元嬰起可輔修第二門功法，效果減半', () => {
    const loadout = { art: 'lieyangArt', second: 'galeStep', formation: null, domain: null, skills: ['fireball'], conditions: {} };
    const change = { knownArts: ['lieyangArt', 'galeStep'] };
    expect(() => act(at('city', { ...change, stage: 8 }), { type: 'equip', loadout })).toThrow('元嬰');
    const { life } = living(act(at('city', { ...change, stage: 9 }), { type: 'equip', loadout }).save);
    // 散修功法與鎮派功法共鳴「散道歸元」，折算由五成升到六成五
    expect(activeArts(life)[1]!.passive.stats?.speed).toBeCloseTo(0.0975);
    const plain = { ...life, knownArts: ['cloudDream', 'galeStep'], loadout: { ...life.loadout, art: 'cloudDream' } };
    expect(activeArts(plain)[1]!.passive.stats?.speed).toBeCloseTo(0.075);
    expect(() => act(at('city', { ...change, stage: 9 }), { type: 'equip', loadout: { ...loadout, second: 'lieyangArt' } })).toThrow('不能輔修');
  });

  it('無相心法可駕馭任何屬性，停修後就不行', () => {
    const { life } = at('city', { knownArts: ['wuxiangArt'], knownSkills: ['fiveElements', 'waterArrows', 'skySword'] });
    const using = { art: 'wuxiangArt', second: null, formation: null, domain: null, skills: [], conditions: {} };
    for (const id of ['fiveElements', 'waterArrows']) {
      expect(canUseSkill(life, byId(skills, id))).toBe(false);
      expect(canUseSkill(life, byId(skills, id), using)).toBe(true);
    }
    expect(canUseSkill(life, byId(skills, 'skySword'))).toBe(true);
  });
});

describe('戰鬥新效果', () => {
  const fighter = (change: Partial<Fighter> = {}): Fighter => ({
    name: '甲', stats: { hp: 1000, qi: 500, attack: 50, defense: 25, speed: 50, spirit: 50 },
    elements: ['fire'], skills: [], passives: [], realm: 2, luck: 5, attackName: '拳', ...change,
  });
  const dummy = (change: Partial<Fighter> = {}) => fighter({ name: '乙', ...change, stats: { hp: 5000, qi: 0, attack: 10, defense: 25, speed: 1, spirit: 50 } });
  const average = (player: Fighter, enemy = dummy()) => {
    let total = 0;
    for (let seed = 0; seed < 300; seed++) total += simulateBattle(player, enemy, new Rng(seed)).rounds[0]!.lines.find((l) => l.side === 'player')!.hit?.amount ?? 0;
    return total / 300;
  };
  const using = (id: string, passives: Fighter['passives'] = []) => fighter({ skills: [byId(skills, id)], passives });
  const texts = (player: Fighter, enemy = dummy(), seed = 1) => simulateBattle(player, enemy, new Rng(seed)).rounds.flatMap((r) => r.lines.map((l) => l.text));

  it('冷卻長的技法、縮短冷卻與無視防禦', () => {
    expect(average(using('goldSlash', [{ heavySkill: 0.5 }])) / average(using('goldSlash'))).toBeCloseTo(1.5, 1);
    const casts = (passives: Fighter['passives']) => 
      simulateBattle(using('tideSurge', passives), dummy(), new Rng(1)).rounds.slice(0, 6).filter((r) => r.lines.some((l) => l.text.startsWith('甲施展'))).length;
    expect(casts([{ haste: 1 }])).toBeGreaterThan(casts([]));
    expect(average(using('goldRend')) / average(using('goldSlash'))).toBeGreaterThan(5 / 3);
  });

  it('御劍追擊與必定追擊', () => {
    expect(texts(fighter({ passives: [{ pursuit: 1 }] })).some((t) => t.includes('御劍追擊'))).toBe(true);
    expect(texts(fighter()).some((t) => t.includes('御劍追擊'))).toBe(false);
    expect(texts(using('oneSword'))[1]).toContain('御劍追擊');
  });

  it('無相大法自動剋制對方', () => {
    for (const target of ['fire', 'metal', 'water']) expect(texts(using('formlessArt'), dummy({ elements: [target] }))[0]).toContain('五行相剋');
  });

  it('木人替身抵擋一次攻擊，枯木逢春清除負面狀態', () => {
    const log = texts(using('woodenPuppet'), dummy());
    expect(log[1]).toContain('護身靈光');
    const poisoned = texts(using('witheredSpring', []), dummy({ skills: [byId(skills, 'venomSwarm')] }));
    expect(poisoned.some((t) => t.includes('一掃而空'))).toBe(true);
  });

  it('法相天地之後的技法不耗靈力', () => {
    const report = simulateBattle(fighter({ skills: [byId(skills, 'heavenlyForm'), byId(skills, 'fiveElements')] }), dummy(), new Rng(1));
    const qi = report.rounds.slice(0, 3).map((r) => r.lines.find((l) => l.side === 'player')!.qi.player);
    expect(qi[1]).toBe(qi[0]);
  });
});

describe('金丹與元嬰', () => {
  const breaking = (stage: number, change: Partial<Life> = {}, seed = 1) =>
    at('city', { stage, maxStage: stage, cultivation: requiredCultivation(stage), ...change }, seed);
  const succeed = (stage: number, change: Partial<Life> = {}) => search((seed) => {
    const { save, outcome } = act(breaking(stage, change, seed), { type: 'breakthrough' });
    return outcome?.type === 'success' ? living(save) : undefined;
  });

  it('境界開到大乘後期', () => {
    expect(stageName(LAST_STAGE)).toBe('大乘後期');
    expect(combatStats(at('city', { stage: 9, originId: 'orphan' }).life).hp).toBe(1563);
  });

  it('結成金丹，品級到元嬰才影響修練與戰力', () => {
    const { life } = succeed(5);
    expect(life.goldenCore).not.toBeNull();
    expect(life.flags).toContain('pureCore');
    const as = (goldenCore: string, stage: number) => ({ ...life, goldenCore, stage });
    expect(monthlyGain(as('supreme', 6))).toBeCloseTo(monthlyGain(as('lower', 6)));
    expect(monthlyGain(as('supreme', 9)) / monthlyGain(as('middle', 9))).toBeCloseTo(1.2);
    expect(combatStats(as('flawless', 9)).hp / combatStats(as('middle', 9)).hp).toBeCloseTo(1.35, 2);
    expect(succeed(5, { flags: ['pill'] }).life.flags).not.toContain('pureCore');
    expect(succeed(3).life.goldenCore).toBeNull();
  });

  it('修為盡廢時金丹破碎，並被送回去得了的地方', () => {
    const { life } = search((seed) => {
      const { save, outcome } = act(breaking(8, { goldenCore: 'upper' }, seed), { type: 'breakthrough' });
      return outcome?.consequence?.id === 'lostCultivation' ? living(save) : undefined;
    });
    expect(life).toMatchObject({ stage: 0, goldenCore: null, location: 'village' });
  });

  it('買過丹藥就算不上不假外物', () => {
    const { life } = living(run(at('city', { stones: 500 }), { type: 'buy', id: 'gather' }));
    expect(life.flags).toContain('pill');
  });
});

describe('第二批宗門', () => {
  it('每一宗都有三階技法、五階功法、專屬奇遇，且走得到', () => {
    for (const sect of sects) {
      expect(sect.skills.map((id) => byId(skills, id).rank), sect.name).toEqual(['outer', 'inner', 'true']);
      expect(byId(arts, sect.art).sect, sect.name).toBe(sect.id);
      expect(byId(locations, sect.location).kind).toBe('sect');
      expect(travelMonths(at('city').life, sect.location), sect.name).toBeGreaterThan(0);
      expect(byId(enemies, sect.disciple).sect).toBe(sect.id);
    }
    for (const { only, sect } of adventures.filter((a) => a.only)) {
      expect(['member', 'demonic']).toContain(sect);
      for (const id of only!) expect(sects.map((s) => s.id)).toContain(id);
    }
  });

  it('專屬奇遇只發生在自己的宗門', () => {
    const can = (id: string) => isEligible(inSect({}, 1, membership(id)), byId(adventures, 'thunderPlatform'), { during: 'sit' });
    expect([can('jiuxiao'), can('lieyang')]).toEqual([true, false]);
  });

  it('流派技法不看靈根，殘劍谷的劍法無劍靈根也能用', () => {
    const { life } = at('city', { knownSkills: ['crushingFist', 'mindSpike', 'brokenSlash', 'swordQi'] });
    expect(life.knownSkills.map((id) => canUseSkill(life, byId(skills, id)))).toEqual([true, true, true, false]);
  });

  it('丹鼎閣的功法提高煉丹成功率', () => {
    const change = { stage: 6, knownArts: ['dandingArt'] };
    const plain = at('city', change).life;
    const using = at('city', { ...change, loadout: { art: 'dandingArt', second: null, formation: null, domain: null, skills: [], conditions: {} } }).life;
    const [recipe] = abodeRules.recipes;
    expect(brewRate(using, { ...recipe!, rate: 0.5 })).toBeCloseTo(brewRate(plain, { ...recipe!, rate: 0.5 }) + 0.25);
  });
});
