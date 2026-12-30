import { describe, expect, it } from 'vitest';
import { crimesAt, whyNoCrime } from '../src/core/crime';
import { adventures, byId, factionRules, locations, raidRules, ranks, sects, spoils } from '../src/core/data';
import { act, type Action } from '../src/core/game';
import { formCircle } from '../src/core/circle';
import { gatekeeper } from '../src/core/raid-rules';
import { listWait, siegeWait } from '../src/core/raids';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { freshStanding } from '../src/core/sect';
import { rollSectEnemy } from '../src/core/sect-hall';
import type { Encounter, Life, LivingSave } from '../src/core/types';
import { born, living, search } from './helpers';

function member(sect: string, rank = 0, change: Partial<Life> = {}): LivingSave {
  const { element, location, skills, art } = byId(sects, sect);
  const { minStage } = ranks[rank]!;
  const save = born(1, {
    attributes: { insight: 5, mood: 5, luck: 5 }, originId: 'martial', flags: [], lifespanMonths: 60000, ageMonths: 400, stage: minStage, maxStage: minStage,
    stones: 5000, roots: [element ?? 'fire'], location, knownSkills: [...skills], knownArts: [art],
    sect: { id: sect, rank, merit: 500, totalMerit: 5000, joinedAge: 390, ...freshStanding() },
  });
  save.life.loadout.skills = [];
  if (rank > 0) {
    formCircle(save.life, new Rng(1));
    save.life.flags.push('mentor:hermit');
  }
  Object.assign(save.life, change);
  return save;
}
const after = (save: LivingSave, ...actions: Action[]): LivingSave => actions.reduce((now, action) => living(act(now, action).save), save);
function fight(save: LivingSave, won: boolean): LivingSave {
  const copy = structuredClone(save);
  copy.life.encounter!.strength = won ? 0.01 : 50;
  return after(copy, { type: 'fight' });
}
const seeded = (save: LivingSave, rng: number): LivingSave => ({ ...structuredClone(save), rng });
const foe = (change: Partial<Encounter> = {}): Encounter => ({ enemyId: byId(sects, 'taibai').disciple, stage: 3, strength: 1, deadly: false, ...change });

describe('做過的壞事', () => {
  it('害人的奇遇、死在手上的仇家與追兵都算進惡名，正派不算', () => {
    const boy = member('xuesha', 0, { adventure: 'bloodHerbBoy' });
    expect(after(boy, { type: 'choose', index: 0 }).life.infamy).toBe(6);
    expect(after(boy, { type: 'choose', index: 1 }).life.infamy).toBe(0);
    const feud = { feuds: [{ sect: 'taibai', name: '某人' }], encounter: foe({ kind: 'feud', name: '某人', deadly: true }) };
    expect(fight(member('xuesha', 0, feud), true).life.infamy).toBe(factionRules.infamy.kills.feud);
    expect(fight(member('lieyang', 0, feud), true).life.infamy).toBe(0);
  });
});

describe('處置敗將', () => {
  const beaten = fight(member('xuesha', 0, { location: 'qixia', encounter: foe() }), true);
  it('打贏正派弟子後三選一，選完就放下這個人', () => {
    expect(beaten.life.captive).toMatchObject({ sect: 'taibai' });
    expect(byId(adventures, beaten.life.adventure!).during).toBe('captive');
    expect(living(parseSave(JSON.stringify(beaten)))).toEqual(beaten);
    const [rob, kill, spare] = [0, 1, 2].map((index) => after(beaten, { type: 'choose', index }).life);
    expect([rob, kill, spare].map((life) => life!.infamy)).toEqual([2, 4, 0]);
    expect(rob!.stones).toBeGreaterThan(beaten.life.stones);
    expect(spare).toMatchObject({ captive: null, adventure: null, stones: beaten.life.stones, cultivation: beaten.life.cultivation });
    const vengeful = search((seed) => {
      const { life } = after(seeded(beaten, seed), { type: 'choose', index: 1 });
      return life.feuds.length ? life : undefined;
    });
    expect(vengeful.feuds).toEqual([beaten.life.captive]);
  });
  it('正派弟子、散修對手與差事都不會觸發', () => {
    for (const save of [
      member('lieyang', 0, { location: 'qixia', encounter: foe({ enemyId: byId(sects, 'xuesha').disciple }) }),
      member('xuesha', 0, { location: 'qixia', encounter: foe({ enemyId: 'swordsman' }) }),
      member('xuesha', 0, { location: 'qixia', encounter: foe({ infamy: 2 }) }),
    ]) expect(fight(save, true).life.captive).toBeNull();
    expect(fight(member('xuesha', 0, { location: 'qixia', encounter: foe() }), false).life.captive).toBeNull();
  });
});

describe('作惡', () => {
  it('地點、戰利品與文案都存在', () => {
    for (const { locations: places, spoils: loot, trouble, texts } of factionRules.crimes) {
      places.forEach((id) => expect(byId(locations, id).foes).toBeDefined());
      byId(spoils, loot);
      expect(trouble === 1 || texts.length > 0).toBe(true);
    }
  });
  const extort = byId(factionRules.crimes, 'extort');
  it('無人攔阻就得手，之後要等風聲過去；換個地方不受影響', () => {
    const city = member('xuesha', 0, { location: 'city' });
    const done = search((seed) => {
      const save = after(seeded(city, seed), { type: 'crime', id: 'extort' });
      return save.life.encounter ? undefined : save;
    });
    expect(done.life.infamy).toBe(extort.infamy);
    expect(done.life.stones).toBeGreaterThan(city.life.stones);
    expect(done.life.ageMonths).toBe(city.life.ageMonths + extort.months);
    expect(() => act(done, { type: 'crime', id: 'extort' })).toThrow('風聲未過');
    expect(whyNoCrime({ ...done.life, location: 'miasma' }, extort)).toBeNull();
    expect(whyNoCrime({ ...done.life, ageMonths: done.life.ageMonths + extort.cooldownYears * 12 }, extort)).toBeNull();
    expect(living(parseSave(JSON.stringify(done)))).toEqual(done);
  });
  it('有人攔阻時打贏才算數，落敗什麼也沒有', () => {
    const caught = after(member('xuesha', 0, { location: 'city' }), { type: 'crime', id: 'vault' });
    expect(caught.life.encounter).toMatchObject({ kind: 'crime' });
    expect(fight(caught, true).life).toMatchObject({ infamy: 5, captive: null });
    expect(fight(caught, false).life.infamy).toBe(0);
  });
  it('正派不能作惡，境界太高的看不上小地方', () => {
    expect(() => act(member('lieyang', 0, { location: 'city' }), { type: 'crime', id: 'extort' })).toThrow('不是魔宗弟子');
    expect(whyNoCrime(member('xuesha', 2, { location: 'city' }).life, extort)).toContain('看不上');
    expect(whyNoCrime(member('xuesha', 2, { location: 'voidPost', stage: 20 }).life, extort)).toBeNull();
    // 每個大境界都有地方下手
    for (const stage of [0, 3, 6, 9, 12, 15, 18, 21]) {
      expect(locations.some(({ id }) => crimesAt(id).some((crime) => whyNoCrime(member('xuesha', 0, { location: id, stage }).life, crime) === null))).toBe(true);
    }
  });
});

describe('獵名榜', () => {
  const posted = after(member('xuesha', 3), { type: 'postList' });
  it('只有魔宗長老能揭榜，十年一換', () => {
    expect(posted.life.raids.marks.map(({ tier }) => tier)).toEqual(['heir', 'elder', 'master']);
    expect(posted.life.raids.marks.every(({ sect }) => byId(sects, sect).faction === 'righteous')).toBe(true);
    expect(() => act(posted, { type: 'postList' })).toThrow('換榜');
    expect(listWait({ ...posted.life, ageMonths: posted.life.ageMonths + 120 })).toBe(0);
    expect(() => act(member('xuesha', 2), { type: 'postList' })).toThrow('長老');
    expect(() => act(member('lieyang', 3), { type: 'postList' })).toThrow('長老');
  });
  it('得手拿到他身上的東西並結仇，名字劃去', () => {
    const hunting = after(posted, { type: 'pursueMark', index: 0, way: 'force' });
    expect(hunting.life.encounter).toMatchObject({ kind: 'quarry', deadly: true, name: posted.life.raids.marks[0]!.name });
    expect(living(parseSave(JSON.stringify(hunting)))).toEqual(hunting);
    const { life } = fight(hunting, true);
    expect(life.infamy).toBe(raidRules.list.marks[0]!.infamy);
    expect(life.feuds).toHaveLength(1);
    expect(life.gear.owned).toContain(posted.life.raids.marks[0]!.gear);
    expect(life.raids).toMatchObject({ chasing: null, marks: [{ gone: true }, { gone: false }, { gone: false }] });
    expect(() => act({ ...hunting, life }, { type: 'pursueMark', index: 0, way: 'force' })).toThrow('榜上沒有');
  });
  it('逃離之後這個人躲了起來', () => {
    const fled = after(posted, { type: 'pursueMark', index: 1, way: 'scheme' }, { type: 'avoid' });
    expect(fled.life.raids).toMatchObject({ chasing: null, marks: [{ gone: false }, { gone: true }, { gone: false }] });
    expect(fled.life.infamy).toBe(0);
  });
});

describe('血洗山門', () => {
  const started = after(member('xuesha', 3), { type: 'siege' });
  it('連打三場，打穿後選一種收場', () => {
    let save = started;
    for (let bout = 1; bout <= 3; bout++) {
      expect(save.life.encounter).toMatchObject({ kind: 'siege', name: raidRules.siege.bouts[bout - 1]!.name });
      save = fight(save, true);
      expect(save.life.adventure).toBe(`siege${bout}`);
      expect(living(parseSave(JSON.stringify(save)))).toEqual(save);
      if (bout < 3) save = after(save, { type: 'choose', index: 0 });
    }
    const ends = [0, 1, 2].map((index) => after(save, { type: 'choose', index }).life);
    expect(ends.map(({ infamy }) => infamy)).toEqual([10, 10, 22]);
    expect(ends.every(({ raids }) => raids.siege === null)).toBe(true);
    expect(siegeWait(ends[0]!)).toBe(raidRules.siege.cooldownYears * 12);
    expect(() => act({ ...save, life: ends[0]! }, { type: 'siege' })).toThrow('養好傷');
  });
  it('可以中途帶著東西撤走，落敗或臨陣退走則空手', () => {
    const { life } = after(fight(started, true), { type: 'choose', index: 1 });
    expect(life).toMatchObject({ infamy: 5, encounter: null, raids: { siege: null } });
    expect(life.stones).toBeGreaterThan(started.life.stones);
    expect(fight(started, false).life).toMatchObject({ infamy: 0, raids: { siege: null, grudge: null } });
    expect(after(started, { type: 'avoid' }).life).toMatchObject({ infamy: 0, encounter: null, raids: { siege: null } });
  });
  it('傷勢帶到下一場', () => {
    expect(gatekeeper(started.life, { sect: 'taibai', wins: 1, health: 0.6 }).ownHealth).toBe(0.6);
  });
  it('被攻打的那一宗十年內更常找上門', () => {
    const { life } = after(fight(started, true), { type: 'choose', index: 1 });
    const visits = (who: Life) => Array.from({ length: 2000 }, (_, seed) => rollSectEnemy({ ...who, feuds: [] }, new Rng(seed))).filter(Boolean).length;
    expect(visits(life)).toBeGreaterThan(visits({ ...life, raids: { ...life.raids, grudge: null } }) + 150);
  });
});

it('第 38 版的存檔補上新的欄位', () => {
  const save = member('xuesha', 3);
  const old = JSON.parse(JSON.stringify(save));
  old.version = 38;
  for (const key of ['captive', 'crimes', 'raids']) delete old.life[key];
  expect(living(parseSave(JSON.stringify(old)))).toEqual(save);
});
