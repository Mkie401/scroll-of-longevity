import { describe, expect, it } from 'vitest';
import { improveCost } from '../src/core/abode';
import { brewRate, superbRate } from '../src/core/alchemy';
import { simulateBattle, type Fighter } from '../src/core/battle';
import { formCircle } from '../src/core/circle';
import { abodeRules, byId, expeditions, factionRules, gearItems, missions, perkBranches, perks, sectRules, skills, type Passive } from '../src/core/data';
import { canWaive, infamyReward, takeWrit, whyNoWrit } from '../src/core/demonic';
import { playerFighter } from '../src/core/fighter';
import { act, newSave } from '../src/core/game';
import { rollGear } from '../src/core/gear';
import { leaveWith } from '../src/core/haul';
import { stageStats } from '../src/core/life';
import { fullWater } from '../src/core/maze';
import { lockedUpgrades, routeOf } from '../src/core/perks';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { departSect, enterSect, huntersFor, raise } from '../src/core/sect';
import { missionMerit } from '../src/core/sect-hall';
import { trialPrice } from '../src/core/sect-trial';
import { enterTower, fullVigor } from '../src/core/tower';
import type { Encounter, Life, LivingSave, Save } from '../src/core/types';
import { fullLamp } from '../src/core/voyage';
import { lostShare } from '../src/ui/format';
import { born, living, run } from './helpers';

const blessed = (upgrades: Record<string, number>, change: Partial<Life> = {}): LivingSave => born(1, { upgrades, ...change });
const trees = (...levels: Record<string, number>[]) => levels;
const joined = (upgrades: Record<string, number>, sect: string, lineage: string | null = null): LivingSave => {
  const save = blessed(upgrades, { stage: 12, roots: ['fire'] });
  save.meta.lineage = lineage;
  enterSect(save.life, save.meta, byId(sectRules.sects, sect), new Rng(3));
  save.life.location = byId(sectRules.sects, sect).location;
  return save;
};

describe('百業', () => {
  it('入宗自帶貢獻，升內門時三人已有幾分情誼', () => {
    const { life } = joined({ oldTies: 2, worldlyWise: 2 }, 'lieyang');
    expect(life.sect).toMatchObject({ merit: 120, totalMerit: 120 });
    raise(life, new Rng(1));
    expect(life.sect!.circle!.bond).toEqual({ mentor: 20, rival: 20, elder: 20 });
    const plain = joined({}, 'lieyang').life;
    formCircle(plain, new Rng(1));
    expect(plain.sect!.circle!.bond.mentor).toBe(0);
  });

  it('頭一次進宗門秘境免貢獻，之後照價', () => {
    const { life } = joined({ trialAcquaintance: 1 }, 'lieyang');
    life.sect!.rank = 1;
    expect(trialPrice(life)).toBe(0);
    life.sect!.lastTrial = 2;
    expect(trialPrice(life)).toBeGreaterThan(0);
  });

  it('回到上一世終老的宗門，差事貢獻提高三成；中途離開的不算', () => {
    const mission = missions.find(({ merit, minRank }) => merit >= 10 && minRank === 0)!;
    const [plain, heir, other] = [joined({}, 'lieyang', 'lieyang'), joined({ mantleHeir: 1 }, 'lieyang', 'lieyang'), joined({ mantleHeir: 1 }, 'lieyang', 'gengjin')]
      .map(({ life }) => missionMerit(life, mission));
    expect(heir).toBe(Math.round(mission.merit * 1.3));
    expect(other).toBe(plain);

    const settled = joined({}, 'lieyang');
    settled.life.sect!.rank = 2;
    settled.life.recipes = [abodeRules.recipes[0]!.id];
    expect(run(settled, { type: 'retire' }).meta).toMatchObject({ lineage: 'lieyang', lastRecipes: settled.life.recipes });
    departSect(settled.life, false);
    expect(run(settled, { type: 'retire' }).meta.lineage).toBeNull();
  });

  it('洞府較便宜，煉丹較穩，極品較多', () => {
    const abode = { array: 1, furnace: 1, chamber: 1 };
    const [plain, skilled] = trees({}, { emberWarmth: 2, pureFlame: 3, finestTouch: 2 }).map((upgrades) => blessed(upgrades, { abode }).life);
    expect(improveCost(skilled!, 'array')).toBe(Math.round(improveCost(plain!, 'array')! * 0.7));
    const recipe = abodeRules.recipes.at(-1)!;
    expect(brewRate(skilled!, recipe)).toBeCloseTo(brewRate(plain!, recipe) + 0.12);
    expect(superbRate(skilled!, recipe) / brewRate(skilled!, recipe)).toBeCloseTo(1.6 * superbRate(plain!, recipe) / brewRate(plain!, recipe));
  });

  it('投胎帶一張舊丹方與一件黃階舊物', () => {
    const save = newSave(5);
    const recipe = abodeRules.recipes[0]!.id;
    Object.assign(save.meta, { upgrades: { oldRecipe: 1, oldCompanion: 1 }, lastRecipes: [recipe] });
    const { life } = living(run(save, { type: 'reincarnate' }));
    expect(life.recipes).toEqual([recipe]);
    expect(life.gear.owned.map((id) => byId(gearItems, id).tier)).toContain(1);
  });

  it('隨機得到的裝備多半合自己的靈根', () => {
    const share = (upgrades: Record<string, number>) => {
      const { life } = blessed(upgrades, { roots: ['fire'], stage: 9 });
      const found = Array.from({ length: 400 }, (_, seed) => rollGear(life, new Rng(seed * 991))!);
      return found.filter(({ passive }) => passive.elementDamage && !passive.elementDamage.fire).length / 400;
    };
    expect(share({ chosenBlade: 1 })).toBeLessThan(share({}) / 2);
  });

  it('秘境裡多帶一些，失手時少掉一些，出手更重', () => {
    const { life } = blessed({ oldPath: 2, tightPack: 2, wardenBane: 2 });
    expect([fullVigor(life), fullWater(life), fullLamp(life)]).toEqual([6, 18, 12]);
    expect(trees({}, { tightPack: 1 }, { tightPack: 2 }).map((upgrades) => lostShare(blessed(upgrades).life))).toEqual(['一半', '三成五', '兩成']);
    const kept = (upgrades: Record<string, number>) => {
      const save = blessed(upgrades);
      const delve = enterTower(save.life, new Rng(1));
      delve.haul = Array<string>(10).fill(expeditions.loot[0]!.id);
      save.life.delve = delve;
      const notes = leaveWith(save, new Rng(1), { text: '', half: true });
      return 10 - Number(notes.at(-1)!.split(' ')[0]);
    };
    expect([kept({}), kept({ tightPack: 1 }), kept({ tightPack: 2 })]).toEqual([5, 7, 8]);
    const foe: Encounter = { enemyId: 'x', stage: 3, strength: 1, deadly: false };
    const damage = (change: Partial<Life>) => playerFighter({ ...life, ...change }).passives.reduce((sum, passive) => sum + (passive.damage ?? 0), 0);
    expect(damage({ encounter: foe, delve: { kind: 'cave', floor: 0, cleared: false } }) - damage({ encounter: foe })).toBeCloseTo(0.16);
  });
});

describe('本命道途', () => {
  it('頭一次點亮就定下道途，可以改走點亮過的另一條，投胎只帶選定的那條', () => {
    let save: Save = newSave(1);
    save.meta.points = 200;
    save = run(save, { type: 'unlockPerk', id: 'bladeBond' }, { type: 'unlockPerk', id: 'deepSea' }, { type: 'unlockPerk', id: 'oldTies' });
    expect(save.meta.route).toBe('sword');
    expect(() => act(save, { type: 'chooseRoute', id: 'dark' })).toThrow('還沒點亮');
    save = run(save, { type: 'chooseRoute', id: 'spell' });
    expect(lockedUpgrades(save.meta)).toEqual({ deepSea: 1, oldTies: 1 });
    expect(living(run(save, { type: 'reincarnate' })).life.upgrades).toEqual({ deepSea: 1, oldTies: 1 });
  });

  it('四條道途的節點數與花費一致', () => {
    const totals = perkBranches.filter(({ route }) => route).map(({ route }) => {
      const own = perks.filter((perk) => routeOf(perk) === route);
      return [own.length, own.reduce((sum, { costs }) => sum + costs.reduce((a, b) => a + b, 0), 0)];
    });
    expect(new Set(totals.map(String))).toEqual(new Set(['3,225']));
  });

  it('佩著劍才有暴擊', () => {
    const critical = ({ life }: LivingSave) => playerFighter(life).passives.reduce((sum, passive) => sum + (passive.critical ?? 0), 0);
    const bare = blessed({ bladeBond: 3 });
    const armed = blessed({ bladeBond: 3 });
    const sword = gearItems.find(({ slot, passive }) => slot === 'sword' && !passive.critical)!;
    armed.life.gear = { owned: [sword.id], worn: { sword: sword.id, robe: null, treasure: null } };
    expect(critical(armed) - critical(bare)).toBeCloseTo(0.08);
  });

  const fighter = (passive: Passive = {}, change: Partial<Fighter> = {}): Fighter => ({
    name: '甲', stats: stageStats(6), elements: [], skills: [], passives: [passive], realm: 2, luck: 5, attackName: '拳掌', ...change,
  });
  const fight = (passive: Passive, change: Partial<Fighter> = {}, foe: Partial<Fighter> = {}) =>
    simulateBattle(fighter(passive, change), fighter({}, { name: '乙', ...foe }), new Rng(11));
  const cast = (id: string, change: object = {}) => ({ ...byId(skills, id), cooldown: 0, qiCost: 0.3, ...change });

  it('頭兩次劍技不耗靈力，其他屬性照算', () => {
    const spent = (skill: ReturnType<typeof cast>) => fight({ freeSwords: 2 }, { skills: [skill] }).rounds.slice(0, 3)
      .map(({ lines }) => lines.at(-1)!.qi.player / fight({}).maxQi.player);
    expect(spent(cast('fireball', { element: 'sword' })).map((ratio) => Math.round(ratio * 10))).toEqual([10, 10, 7]);
    expect(Math.round(spent(cast('fireball'))[0]! * 10)).toBe(7);
  });

  it('開戰有護盾，第一回合破防，重傷時減傷', () => {
    const plain = fight({});
    const shielded = fight({ openingShield: 0.15 });
    expect(shielded.rounds[0]!.lines[0]!.text).toContain('化為護盾');
    expect(shielded.rounds[0]!.lines.at(-1)!.hp.player).toBeGreaterThan(plain.rounds[0]!.lines.at(-1)!.hp.player);
    const after = (passive: Passive, round: number) => fight(passive).rounds[round]!.lines.at(-1)!.hp;
    expect(after({ openingPierce: 0.3 }, 0).enemy).toBeLessThan(after({}, 0).enemy);
    const wounded = (passive: Passive) => fight(passive, { health: 0.4 }).rounds[0]!.lines.at(-1)!.hp.player;
    expect(wounded({ grit: 0.15 })).toBeGreaterThan(wounded({}));
    expect(after({ grit: 0.15 }, 0)).toEqual(after({}, 0));
  });

  it('靈力見底時回復一次，只有一次', () => {
    const { rounds } = fight({ wellspring: 0.3 }, { skills: [cast('fireball')] });
    expect(rounds.flatMap(({ lines }) => lines).filter(({ text }) => text.includes('枯泉'))).toHaveLength(1);
  });

  it('毒發更重，對手的破綻愈多打得愈痛', () => {
    const venom = (passive: Passive) => fight({ openingPoison: 30, ...passive }).rounds[0]!.lines.find(({ text }) => text.includes('層毒發作'))!.hit!.amount;
    expect(venom({ ailmentDamage: 0.15 }) / venom({})).toBeCloseTo(1.15, 1);
    const blow = (passive: Passive) => fight({ openingPoison: 1, ...passive }).rounds[0]!.lines.find(({ side, hit }) => side === 'player' && hit)!.hit!.amount;
    expect(blow({ exploit: 0.04 }) / blow({})).toBeCloseTo(1.04, 1);
  });
});

describe('魔途', () => {
  it('血鬥、位階與惡名讓出手更重，只在魔宗算位階', () => {
    const { life } = joined({ bloodStage: 2, demonLord: 1, killingAura: 2, illFame: 2 }, 'xuesha');
    const sum = (key: 'damage') => playerFighter(life).passives.reduce((total, passive) => total + (passive[key] ?? 0), 0);
    const base = sum('damage');
    life.sect!.rank = 3;
    expect(sum('damage') - base).toBeCloseTo(0.09);
    life.encounter = { enemyId: 'x', stage: 3, strength: 1, deadly: true, kind: 'blood' };
    expect(sum('damage') - base).toBeCloseTo(0.21);
    life.infamy = 50;
    expect(playerFighter(life).passives).toContainEqual({ stats: { attack: 0.05 } });
    expect(infamyReward(life)).toBeCloseTo(1 + 50 * factionRules.infamy.rewardPerPoint * 2);
    const righteous = joined({ demonLord: 1 }, 'lieyang').life;
    const before = playerFighter(righteous).passives.length;
    righteous.sect!.rank = 3;
    expect(playerFighter(righteous).passives).toHaveLength(before);
  });

  it('舊令每世只抵一次貢獻', () => {
    const { life } = joined({ oldWrit: 1 }, 'xuesha');
    const plain = joined({}, 'xuesha').life;
    expect(whyNoWrit(plain)).toContain('累計貢獻');
    expect(whyNoWrit(life)).toBeNull();
    takeWrit(life, new Rng(1), 'caravan');
    life.sect!.writ = null;
    expect(canWaive(life)).toBe(false);
    expect(whyNoWrit(life)).toContain('累計貢獻');
  });

  it('貢獻已足時不耗舊令；追兵少一批', () => {
    const { life } = joined({ oldWrit: 1, shedShell: 1 }, 'xuesha');
    life.sect!.totalMerit = 5000;
    takeWrit(life, new Rng(1), 'caravan');
    expect(canWaive(life)).toBe(true);
    expect(huntersFor(life)).toBe(sectRules.pursuit.hunters - 1);
    departSect(life, true);
    expect(life.pursuit!.huntersLeft).toBe(sectRules.pursuit.hunters - 1);
  });
});

describe('第 30 版存檔', () => {
  it('補上道途、舊宗門與丹方；亂填的讀不進來', () => {
    const save = born(2);
    const old = JSON.parse(JSON.stringify(save));
    old.version = 28;
    for (const key of ['route', 'lineage', 'lastRecipes']) delete old.meta[key];
    expect(parseSave(JSON.stringify(old))).toEqual(save);
    for (const change of [{ route: 'nope' }, { lineage: 'nope' }, { lastRecipes: ['nope'] }]) {
      expect(() => parseSave(JSON.stringify({ ...save, meta: { ...save.meta, ...change } })), JSON.stringify(change)).toThrow();
    }
  });
});
