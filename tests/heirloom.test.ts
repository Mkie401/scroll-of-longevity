import { describe, expect, it } from 'vitest';
import { simulateBattle, type BattleLine, type BattleReport, type Fighter } from '../src/core/battle';
import { arts, balance, byId, clueEntries, clues, heirlooms, minions, sects, skills, type Passive } from '../src/core/data';
import { describePassive } from '../src/core/gear';
import { act } from '../src/core/game';
import { activeHeirlooms, conditionsOf, heirloomOf, trialRate } from '../src/core/heirloom';
import { stageStats } from '../src/core/life';
import { learnableArts, learnableSkills } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { championFlag, freshStanding } from '../src/core/sect';
import { playerFighter } from '../src/core/fighter';
import type { Life, LivingSave } from '../src/core/types';
import { born, living, outdated, search } from './helpers';
import { hasStatusIcon } from '../src/ui/status-icon';

const heirloom = (id: string) => byId(heirlooms, id);
const fighter = (change: Partial<Fighter> = {}): Fighter => ({
  name: '甲', stats: stageStats(6), elements: ['fire'], skills: [], passives: [], realm: 2, luck: 5, attackName: '拳掌', ...change,
});
const withPassive = (passive: Passive, change: Partial<Fighter> = {}) => fighter({ passives: [passive], ...change });
const fight = (a: Fighter, b: Fighter = fighter({ name: '乙' }), seed = 1): BattleReport => simulateBattle(a, b, new Rng(seed));
const linesOf = (report: BattleReport): BattleLine[] => report.rounds.flatMap(({ lines }) => lines);
const names = (line: Pick<BattleLine, 'statuses'>, side: 'player' | 'enemy') => line.statuses[side].map(({ name }) => name);

/** 某宗的真傳弟子，其餘條件都已滿足 */
function ready(sectId: string, change: Partial<Life> = {}, seed = 1): LivingSave {
  const sect = byId(sects, sectId);
  return born(seed, {
    roots: [sect.element ?? 'fire'], stage: 7, maxStage: 7, location: sect.location, ageMonths: 1200, lifespanMonths: 6000,
    sect: { id: sectId, rank: 2, merit: 0, totalMerit: 500, joinedAge: 200, ...freshStanding() },
    knownSkills: [...sect.skills], mastery: { [sect.skills[2]!]: 200 }, loadout: { art: null, second: null, formation: null, domain: null, skills: [], conditions: {} },
    flags: [championFlag(sectId)], pills: ['barrier', 'goldenPill', 'nascentPill'], stones: 9999, ...change,
  });
}

describe('狀態框', () => {
  it('每一種狀態都有自己的圖示', () => {
    const seen = new Set<string>();
    for (const skill of skills) {
      for (let seed = 0; seed < 4; seed++) {
        const caster = fighter({ skills: [skill], elements: [skill.element], stats: { ...stageStats(6), hp: 4000 } });
        for (const line of linesOf(fight(caster, fighter({ name: '乙', stats: { ...stageStats(6), hp: 4000 } }), seed))) {
          for (const { id } of [...line.statuses.player, ...line.statuses.enemy]) seen.add(id);
        }
      }
    }
    expect(seen.size).toBeGreaterThan(12);
    for (const id of seen) expect(hasStatusIcon(id), id).toBe(true);
  });

  it('增益與減益記在承受的一方，附上剩餘回合', () => {
    const lines = linesOf(fight(fighter({ skills: [byId(skills, 'blazingBody'), byId(skills, 'fireball')] })));
    const cast = lines.find(({ action }) => action.type === 'skill' && action.skillId === 'blazingBody')!;
    expect(cast.statuses.player).toContainEqual(expect.objectContaining({ name: '攻擊 +30%', good: true, rounds: 3 }));
    const burning = lines.find(({ action, side }) => side === 'player' && action.type === 'skill' && action.skillId === 'fireball')!;
    expect(burning.statuses.enemy).toContainEqual(expect.objectContaining({ id: 'burn', good: false, rounds: 3 }));
    expect(burning.statuses.player.some(({ id }) => id === 'burn')).toBe(false);
  });

  it('控制、中毒、封技、護身與全屬性削弱都看得到，增益排在前面', () => {
    const seen = (id: string, side: 'player' | 'enemy', prefix: string) => {
      const all = linesOf(fight(fighter({ skills: [byId(skills, id)] }), fighter({ name: '乙', skills: [byId(skills, 'fireball')] })));
      return all.some((line) => names(line, side).some((name) => name.startsWith(prefix)));
    };
    expect(seen('petrify', 'enemy', '石化')).toBe(true);
    expect(seen('venomSwarm', 'enemy', '中毒 x5')).toBe(true);
    expect(seen('vineBind', 'enemy', '封．火球術')).toBe(true);
    expect(seen('woodenPuppet', 'player', '護身')).toBe(true);
    expect(seen('soulLock', 'enemy', '全屬性 -15%')).toBe(true);
    expect(seen('ironWall', 'player', '減傷 40%')).toBe(true);
    for (const line of linesOf(fight(fighter({ skills: [byId(skills, 'blazingBody')] }), fighter({ name: '乙', skills: [byId(skills, 'boneVenom')] })))) {
      const order = line.statuses.player.map(({ good }) => good);
      expect(order).toEqual([...order].sort((a, b) => Number(b) - Number(a)));
    }
  });

  it('到期後就消失，開戰時已有的狀態記在開場', () => {
    const lines = linesOf(fight(fighter({ skills: [byId(skills, 'tyrantBody')] }), fighter({ name: '乙' })));
    expect(lines.some((line) => names(line, 'player').includes('不受控制'))).toBe(true);
    expect(lines.some((line) => !names(line, 'player').includes('不受控制'))).toBe(true);
    expect(names(fight(withPassive({ ward: true })).opening, 'player')).toEqual(['護身']);
  });
});

describe('秘傳的資料', () => {
  it('五個正派各一份，帶來各自的線索，內容齊全', () => {
    expect(heirlooms.map(({ sect }) => sect).sort()).toEqual(['changqing', 'danding', 'gengjin', 'lieyang', 'taibai']);
    expect(heirlooms.map(({ clue }) => clue)).toEqual(byId(clues, 'righteous').fragments!.map(({ id }) => id));
    for (const { sect, clue, passive, skill, art, requires } of heirlooms) {
      expect(byId(sects, sect).faction).toBe('righteous');
      byId(clueEntries, clue);
      expect(requires.length).toBeGreaterThan(0);
      expect([passive, skill, art].filter(Boolean)).toHaveLength(1);
      if (passive) expect(describePassive(passive)).not.toBe('');
      if (skill) expect(byId(skills, skill).rank).toBe('secret');
      if (art) expect(byId(arts, art).secret).toBe(true);
      if (passive?.companion) byId(minions, passive.companion);
    }
  });

  it('不會從遊歷、奇遇或前世得到', () => {
    const { life } = born(1, { roots: ['metal', 'wood', 'water', 'fire', 'earth'], knownSkills: [], knownArts: [] });
    expect(learnableSkills(life).some(({ rank }) => rank === 'secret')).toBe(false);
    expect(learnableArts(life).some(({ id }) => id === 'witherBloom')).toBe(false);
  });
});

describe('求取秘傳', () => {
  it('缺任何一項條件都不能求取，也不能在別處求取', () => {
    const lacking: [string, Partial<Life>][] = [
      ['taibai', { mastery: { oneSword: 59 } }], ['lieyang', { knownSkills: ['fireball'] }], ['gengjin', { flags: [] }],
      ['changqing', { sect: { id: 'changqing', rank: 2, merit: 0, totalMerit: 500, joinedAge: 1000, ...freshStanding() } }],
      ['danding', { pills: ['barrier'] }], ['danding', { stones: 0 }],
      ['taibai', { sect: { id: 'taibai', rank: 1, merit: 0, totalMerit: 500, joinedAge: 200, ...freshStanding() } }],
    ];
    for (const [id, change] of lacking) expect(() => act(ready(id, change), { type: 'seekHeirloom' })).toThrow('條件未足');
    for (const { sect } of heirlooms) expect(conditionsOf(ready(sect).life, heirloomOf(ready(sect).life)!).every(({ met }) => met)).toBe(true);
    expect(() => act(ready('taibai', { location: 'city' }), { type: 'seekHeirloom' })).toThrow('山門');
    expect(() => act(ready('canglan'), { type: 'seekHeirloom' })).toThrow('沒有秘傳');
  });

  it('劍陣須勝過守陣的同門，到手後自動佈下', () => {
    const start = ready('taibai');
    const facing = living(act(start, { type: 'seekHeirloom' }).save);
    expect(facing.life.encounter).toMatchObject({ kind: 'heirloom', enemyId: 'taibaiDisciple', stage: 8, deadly: false });
    expect(facing.life.ageMonths).toBe(start.life.ageMonths + 6);
    expect(facing.life.heirlooms).toEqual([]);
    facing.life.encounter!.strength = 0.05;
    const won = living(act(facing, { type: 'fight' }).save);
    expect(won.life).toMatchObject({ heirlooms: ['swordArray'], clues: ['taibai'], loadout: { formation: 'swordArray' } });
    expect(won.meta.clues).toEqual(['taibai']);
    expect(() => act(won, { type: 'seekHeirloom' })).toThrow('已得到');
    // 避開試煉只是白花時間，可以再來
    expect(living(act(facing, { type: 'avoid' }).save).life.heirlooms).toEqual([]);
  });

  it('異火看心境，失敗受傷但可以再試', () => {
    const calm = ready('lieyang', { attributes: { insight: 5, mood: 10, luck: 5 } });
    const uneasy = ready('lieyang', { attributes: { insight: 5, mood: 2, luck: 5 } });
    const ember = heirloom('crowEmber');
    expect(trialRate(calm.life, ember)).toBeCloseTo(0.9);
    expect(trialRate(uneasy.life, ember)).toBeCloseTo(0.1);
    const failed = search((seed) => {
      const { save } = act({ ...uneasy, rng: seed }, { type: 'seekHeirloom' });
      return living(save).life.heirlooms.length ? undefined : living(save);
    });
    expect(failed.life.afflictions.map(({ id }) => id)).toContain('meridian');
    expect(failed.life.clues).toEqual([]);
    const gained = search((seed) => {
      const { save } = act({ ...calm, rng: seed }, { type: 'seekHeirloom' });
      return living(save).life.heirlooms.length ? living(save) : undefined;
    });
    expect(activeHeirlooms(gained.life)).toEqual([ember]);
    expect(playerFighter(gained.life).passives).toContainEqual(ember.passive);
  });

  it('功法與丹靈不會失敗；丹靈獻出最尋常的兩枚丹藥與靈石', () => {
    const wood = living(act(ready('changqing', { knownArts: [] }), { type: 'seekHeirloom' }).save).life;
    expect(wood).toMatchObject({ knownArts: ['witherBloom'], heirlooms: ['witherBloom'], ageMonths: 1236 });
    const before = ready('danding', { pills: ['nascentPill', 'barrier', 'goldenPill'] });
    const after = living(act(before, { type: 'seekHeirloom' }).save).life;
    expect(after.pills).toEqual(['nascentPill']);
    expect(after.stones).toBe(9999 - 80 * balance.stones.realmScale[2]!);
    expect(after.heirlooms).toEqual(['ninefoldSpirit']);
  });

  it('同一條線索跨世只得一次，得到的那一世結算給點', () => {
    const first = living(act(ready('changqing'), { type: 'seekHeirloom' }).save);
    const { save } = act(first, { type: 'retire' });
    if (save.phase !== 'settlement') throw new Error('沒有結算');
    expect(save.settlement.lines).toContainEqual({ label: '線索：正派秘辛．其四', points: balance.points.clue });
    const again = ready('changqing', {}, 5);
    again.meta.clues = ['changqing'];
    const second = living(act(again, { type: 'seekHeirloom' }).save);
    expect(second.life).toMatchObject({ heirlooms: ['witherBloom'], clues: [] });
    expect(second.meta.clues).toEqual(['changqing']);
  });
});

describe('秘傳在戰鬥中', () => {
  it('劍陣每回合出手，劍數逐回合增加到上限', () => {
    const { formation } = heirloom('swordArray').passive!;
    const sturdy = fighter({ name: '乙', stats: { ...stageStats(6), hp: 1e6, attack: 1 } });
    const report = fight(withPassive(heirloom('swordArray').passive!), sturdy);
    expect(names(report.opening, 'player')).toEqual(['周天劍陣．3劍']);
    const counts = linesOf(report).flatMap(({ action }) => (action.type === 'formation' ? [action.blades] : []));
    expect(counts.slice(0, 7)).toEqual([3, 4, 5, 6, 7, 8, 9]);
    expect(Math.max(...counts)).toBe(formation!.max);
  });

  it('異火讓每次命中都附上灼燒，重複命中不會疊成好幾份', () => {
    const sturdy = fighter({ name: '乙', stats: { ...stageStats(6), hp: 1e6 } });
    const lines = linesOf(fight(withPassive({ ember: { power: 0.1, rounds: 2 } }), sturdy));
    const hit = lines.find(({ side, action }) => side === 'player' && action.type === 'attack')!;
    expect(hit.statuses.enemy).toContainEqual(expect.objectContaining({ id: 'burn', rounds: 2 }));
    // 每回合只發作一次
    expect(lines.filter(({ action }) => action.type === 'ailment').length).toBeLessThanOrEqual(30);
  });

  it('不動斬的威力隨防禦提高', () => {
    const cut = byId(skills, 'unyieldingEdge');
    const total = (defense: number) => linesOf(fight(
      fighter({ skills: [cut], stats: { ...stageStats(6), defense } }), fighter({ name: '乙', stats: { ...stageStats(6), hp: 1e6 } }),
    )).find(({ action }) => action.type === 'skill')!.hit!.amount;
    expect(total(100)).toBeGreaterThan(total(10) * 1.3);
  });

  it('枯榮長青經每場只重生一次', () => {
    const frail = withPassive({ undying: 0.25 }, { stats: { ...stageStats(6), attack: 1 } });
    const report = fight(frail);
    expect(names(report.opening, 'player')).toEqual(['生機不絕']);
    const reborn = linesOf(report).filter(({ text }) => text.includes('不肯散去'));
    expect(reborn).toHaveLength(1);
    expect(reborn[0]!.hp.player).toBe(Math.round(report.maxHp.player * 0.25));
    expect(report.winner).toBe('enemy');
    expect(names(linesOf(report).at(-1)!, 'player')).toEqual([]);
  });

  it('九轉丹靈開戰就在場，倒下後隔四回合重新凝聚', () => {
    const report = search((seed) => {
      const result = fight(withPassive({ companion: 'ninefoldSpirit' }, { stats: { ...stageStats(6), hp: 5000 } }), fighter({ name: '乙', stats: { ...stageStats(6), hp: 1e5, attack: 400 } }), seed);
      return linesOf(result).some(({ text }) => text.includes('重新凝聚')) ? result : undefined;
    });
    expect(report.opening.minions.player).toEqual([{ id: 'ninefoldSpirit', ratio: 1 }]);
    const presence = report.rounds.map(({ lines }) => lines.at(-1)!.minions.player.length);
    const gone = presence.indexOf(0);
    expect(presence.indexOf(1, gone) - gone).toBe(byId(minions, 'ninefoldSpirit').reform);
  });
});

describe('陣法欄位與存檔', () => {
  it('只能佈下已得到的陣法，可以收起', () => {
    const save = born(1, { heirlooms: ['swordArray', 'crowEmber'], loadout: { art: null, second: null, formation: 'swordArray', domain: null, skills: [], conditions: {} } });
    const put = (formation: string | null) => living(act(save, { type: 'equip', loadout: { ...save.life.loadout, formation } }).save).life;
    expect(activeHeirlooms(put(null)).map(({ id }) => id)).toEqual(['crowEmber']);
    expect(() => put('crowEmber')).toThrow('陣法');
    save.life.heirlooms = [];
    expect(() => put('swordArray')).toThrow('陣法');
  });

  it('第 10 版存檔補上新欄位，入門年月與奪魁從大事紀找回', () => {
    const save = ready('gengjin', { flags: [], chronicle: [
      { age: 640, text: '拜入庚金宗，成為外門弟子。', kind: 'milestone' }, { age: 900, text: '庚金宗大比奪魁。', kind: 'milestone' },
    ] });
    const old = outdated(save, 10);
    delete old.meta.clues;
    for (const key of ['heirlooms', 'clues']) delete old.life[key];
    delete old.life.loadout.formation;
    delete old.life.sect.joinedAge;
    const upgraded = living(parseSave(JSON.stringify(old)));
    expect(upgraded).toMatchObject({
      version: 25, meta: { clues: [] },
      life: { heirlooms: [], clues: [], loadout: { formation: null }, sect: { joinedAge: 640 }, flags: expect.arrayContaining([championFlag('gengjin')]) },
    });
    expect(() => parseSave(JSON.stringify({ ...upgraded, life: { ...upgraded.life, loadout: { ...upgraded.life.loadout, formation: 'swordArray' } } }))).toThrow('loadout');
  });
});
