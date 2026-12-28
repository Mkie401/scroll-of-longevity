import { describe, expect, it } from 'vitest';
import { simulateBattle, type BattleReport, type Fighter } from '../src/core/battle';
import { adventures, balance, byId, expeditions, skillConditions, skills, type Skill, type SkillConditionId } from '../src/core/data';
import { act } from '../src/core/game';
import { playerFighter } from '../src/core/fighter';
import { stageStats } from '../src/core/life';
import { MASTERY_MAX, activeBranch, canAttain, masteredSkill, ownSkill, refineSkill } from '../src/core/mastery';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import type { Life } from '../src/core/types';
import { describeSkill } from '../src/ui/skill-text';
import { hasStatusIcon } from '../src/ui/status-icon';
import { born, living, search } from './helpers';

const NEW = ['forbidArts', 'shiftAilment', 'gatherMomentum', 'shrinkStep', 'shatterWard', 'mirrorArt', 'equalizeLife', 'diceSword', 'scatterStones'];
const LONG = { hp: 1e6, qi: 1e6, attack: 100, defense: 100, speed: 20, spirit: 20 };
const fighter = (change: Partial<Fighter> = {}): Fighter => ({
  name: '甲', stats: LONG, elements: [], skills: [], passives: [], realm: 0, luck: 5, attackName: '拳', ...change,
});
const slow = (change: Partial<Fighter> = {}): Fighter => fighter({ name: '乙', stats: { ...LONG, speed: 10 }, ...change });
const skill = (id: string, change: Partial<Skill> = {}): Skill => ({ ...byId(skills, id), ...change });
const fight = (a: Fighter, b: Fighter = slow(), seed = 1): BattleReport => simulateBattle(a, b, new Rng(seed));
const branched = (id: string, index: 0 | 1): Skill => masteredSkill(id, MASTERY_MAX, byId(skills, id).branches![index].id);
/** 甲在哪幾回合施放了這門技法 */
const casts = ({ rounds }: BattleReport, id: string, side = 'player'): number[] =>
  rounds.filter(({ lines }) => lines.some((l) => l.side === side && l.action.type === 'skill' && l.action.skillId === id)).map(({ number }) => number);
const lineOf = ({ rounds }: BattleReport, id: string) => rounds.flatMap(({ lines }) => lines).find((l) => l.action.type === 'skill' && l.action.skillId === id)!;
const has = (report: BattleReport, side: 'player' | 'enemy', id: string) => report.rounds.flatMap(({ lines }) => lines).some((l) => l.statuses[side].some((s) => s.id === id));
/** 只在第一回合出手一次 */
const once = (id: string, change: Partial<Skill> = {}) => skill(id, { cooldown: 99, ...change });

describe('施放條件', () => {
  const when = (condition: SkillConditionId, a: Partial<Fighter> = {}, b: Partial<Fighter> = {}, id = 'swordQi') =>
    casts(fight(fighter({ skills: [skill(id, { condition, cooldown: 1 }), ...(a.skills ?? [])], ...(a.stats && { stats: a.stats }), ...(a.health && { health: a.health }) }), slow(b)), id);

  it('共七種，預設就緒即放', () => {
    expect(skillConditions.map(({ id }) => id)).toEqual(['always', 'opening', 'selfHpLow', 'enemyHpLow', 'selfDebuffed', 'enemyBuffed', 'otherOnCd']);
    expect(when('always')).toEqual(casts(fight(fighter({ skills: [skill('swordQi')] })), 'swordQi'));
  });

  it('開場首用只在頭兩回合', () => {
    expect(when('opening')).toEqual([1]);
    expect(casts(fight(fighter({ skills: [skill('swordQi', { condition: 'opening', cooldown: 0 })] })), 'swordQi')).toEqual([1, 2]);
  });

  it('看雙方氣血', () => {
    expect(when('selfHpLow')).toEqual([]);
    expect(when('selfHpLow', { health: 0.4 })[0]).toBe(1);
    expect(when('enemyHpLow')).toEqual([]);
    expect(when('enemyHpLow', {}, { health: 0.35 })[0]).toBe(1);
  });

  it('看身上的狀態', () => {
    expect(when('selfDebuffed')).toEqual([]);
    expect(when('selfDebuffed', {}, { skills: [once('venomSwarm')] })[0]).toBe(2);
    expect(when('enemyBuffed')).toEqual([]);
    expect(when('enemyBuffed', {}, { skills: [once('goldenBell')] })).toEqual([2]);
    expect(when('enemyBuffed', {}, { passives: [{ ward: true }] })[0]).toBe(1);
  });

  it('銜接空窗要有其他技法正在冷卻，條件不符時順延到下一格', () => {
    expect(when('otherOnCd')).toEqual([]);
    const report = fight(fighter({ skills: [skill('swordQi', { condition: 'otherOnCd' }), skill('goldSlash')] }));
    expect(casts(report, 'goldSlash')[0]).toBe(1);
    expect(casts(report, 'swordQi')[0]).toBe(2);
  });

  it('寫在整備裡，不合法的會被拒絕，就緒即放不必記', () => {
    const save = born(1, { roots: ['fire'], knownSkills: ['fireball'] });
    const base = { art: null, second: null, formation: null, domain: null, skills: ['fireball'] };
    const { life } = living(act(save, { type: 'equip', loadout: { ...base, conditions: { fireball: 'opening' } } }).save);
    expect(playerFighter(life).skills[0]!.condition).toBe('opening');
    expect(living(act(save, { type: 'equip', loadout: { ...base, conditions: { fireball: 'always' } } }).save).life.loadout.conditions).toEqual({});
    expect(() => act(save, { type: 'equip', loadout: { ...base, conditions: { fireball: 'whenever' as never } } })).toThrow('施放條件');
    expect(() => act(save, { type: 'equip', loadout: { ...base, conditions: { swordQi: 'opening' } } })).toThrow('施放條件');
  });
});

describe('五重化境', () => {
  const own = (change: Partial<Life> = {}) => born(1, {
    roots: ['fire'], knownSkills: ['fireball'], mastery: { fireball: 1000 }, loadout: { art: null, second: null, formation: null, domain: null, skills: ['fireball'], conditions: {} }, ...change,
  });

  it('每門技法都有兩條，說明完整、確實改變了效果，而且都能打完一場', () => {
    for (const s of skills) {
      expect(s.branches, s.id).toHaveLength(2);
      const plain = refineSkill(s, MASTERY_MAX);
      const [first, second] = s.branches!;
      expect(first.id).not.toBe(second.id);
      for (const branch of s.branches!) {
        const evolved = masteredSkill(s.id, MASTERY_MAX, branch.id);
        expect(describeSkill(evolved), `${s.id} ${branch.id}`).not.toBe(describeSkill(plain));
        expect(describeSkill(evolved)).not.toContain('undefined');
        expect(masteredSkill(s.id, MASTERY_MAX - 1, branch.id)).toEqual(refineSkill(s, MASTERY_MAX - 1));
        const stats = stageStats(6);
        const { rounds, maxHp } = fight(
          fighter({ stats, stones: 999, skills: [evolved, byId(skills, 'boneVenom'), byId(skills, 'fireball'), byId(skills, 'raiseCorpse')] }),
          slow({ stats, skills: [byId(skills, 'iceSpike'), byId(skills, 'goldenBell'), byId(skills, 'raiseCorpse')] }), 3);
        for (const line of rounds.flatMap(({ lines }) => lines)) {
          for (const side of ['player', 'enemy'] as const) {
            expect(line.hp[side]).toBeGreaterThanOrEqual(0);
            expect(line.hp[side]).toBeLessThanOrEqual(maxHp[side]);
            expect(line.qi[side]).toBeGreaterThanOrEqual(0);
            for (const { id, rounds: left } of line.statuses[side]) {
              expect(hasStatusIcon(id), id).toBe(true);
              if (left !== undefined) expect(left, `${branch.id} ${id}: ${line.text}`).toBeGreaterThan(0);
            }
          }
          expect(line.text).not.toMatch(/undefined|NaN/);
        }
      }
    }
  });

  it('輔助技法練熟後也有成長', () => {
    const at = (id: string) => refineSkill(byId(skills, id), MASTERY_MAX).effects[0]!;
    expect(at('goldenBell')).toMatchObject({ value: 0.5 * 1.12 });
    expect(at('ironWall')).toMatchObject({ value: 0.4 * 1.12 });
    expect(at('soulSeize')).toMatchObject({ chance: 0.5 * 1.12 });
    expect(at('petrify')).toMatchObject({ chance: 1, grip: 1.12 });
  });

  it('五重才能選，選定後不能更改，並用在戰鬥裡', () => {
    const choose = (save: ReturnType<typeof own>, branchId = 'volley') => living(act(save, { type: 'chooseMasteryBranch', skillId: 'fireball', branchId }).save);
    expect(() => choose(own({ mastery: { fireball: 999 } }))).toThrow('參悟');
    expect(() => choose(own({ knownSkills: [] }))).toThrow('參悟');
    expect(() => choose(own(), 'nothing')).toThrow();
    expect(canAttain(own().life, 'fireball')).toBe(true);
    const save = choose(own());
    expect(save.life.masteryBranches).toEqual({ fireball: 'volley' });
    expect(canAttain(save.life, 'fireball')).toBe(false);
    expect(() => choose(save, 'kindle')).toThrow('已經選定');
    expect(ownSkill(save.life, 'fireball').effects[0]).toMatchObject({ hits: 2 });
    expect(playerFighter(save.life).skills[0]).toEqual(ownSkill(save.life, 'fireball'));
    // 熟練度退回去之後暫時失效，選擇仍在
    save.life.mastery.fireball = 500;
    expect(activeBranch(save.life, 'fireball')).toBeUndefined();
    expect(ownSkill(save.life, 'fireball').effects[0]).toMatchObject({ hits: 1 });
  });

  it('火球術：連珠疊兩層灼燒，引燃讓舊的灼燒提前發作', () => {
    const volley = lineOf(fight(fighter({ skills: [branched('fireball', 0)] })), 'fireball');
    expect(volley.statuses.enemy.find(({ id }) => id === 'burn')).toMatchObject({ count: 2 });
    const kindle = fight(fighter({ skills: [branched('fireball', 1)] })).rounds.flatMap(({ lines }) => lines).filter((l) => l.action.type === 'skill');
    expect(kindle[0]!.text).not.toContain('提前發作');
    expect(kindle[1]!.text).toContain('灼燒性提前發作');
  });

  it('金鐘罩：震鐘反彈傷害，清音洗去一項減益', () => {
    expect(fight(fighter({ skills: [branched('goldenBell', 0)] })).rounds[0]!.lines.some(({ text }) => text.includes('反震之力彈回，乙受到'))).toBe(true);
    const cleansed = fight(fighter({ skills: [{ ...branched('goldenBell', 1), condition: 'selfDebuffed' }] }), slow({ skills: [once('soulBite')] }));
    expect(lineOf(cleansed, 'goldenBell').statuses.player.some(({ good }) => !good)).toBe(false);
  });

  it('水箭連珠：透骨疊破防，綿流回靈力', () => {
    const [pierce, flow] = [0, 1].map((i) => lineOf(fight(fighter({ skills: [branched('waterArrows', i as 0 | 1)], stats: { ...LONG, qi: 1000 } })), 'waterArrows'));
    expect(pierce!.statuses.enemy.find(({ id }) => id === 'defense:down')!.name).toContain('15%');
    expect(flow!.qi.player - pierce!.qi.player).toBe(60);
  });

  it('毒爆：殘毒留下七成，毒瘴壓低攻擊', () => {
    const after = (index: 0 | 1) => lineOf(fight(fighter({ skills: [once('venomSwarm', { effects: [{ type: 'poison', stacks: 10 }] }), branched('venomBurst', index)] })), 'venomBurst');
    expect(after(0).statuses.enemy.find(({ id }) => id === 'poison')).toMatchObject({ count: 7 });
    expect(after(1).statuses.enemy.find(({ id }) => id === 'poison')).toMatchObject({ count: 5 });
    expect(after(1).statuses.enemy.some(({ id }) => id === 'attack:down')).toBe(true);
  });

  it('屍傀自爆與替身反擊', () => {
    const blasts = search((seed) => fight(fighter({ skills: [branched('raiseCorpse', 0)] }), slow(), seed).rounds.flatMap(({ lines }) => lines).find(({ text }) => text.includes('炸開')));
    expect(blasts.hp.enemy).toBeLessThan(LONG.hp);
    expect(fight(fighter({ skills: [branched('woodenPuppet', 1)] })).rounds[0]!.lines.some(({ text }) => text.includes('碎裂的替身反撲乙'))).toBe(true);
  });
});

describe('九門野外技法', () => {
  it('都是不拘靈根的罕見技法，奇遇與秘境能指名取得', () => {
    for (const id of NEW) expect(byId(skills, id)).toMatchObject({ rank: 'wander', element: 'none' });
    const named = JSON.stringify([adventures, expeditions.loot]);
    for (const id of ['scatterStones', 'forbidArts', 'equalizeLife', 'diceSword', 'mirrorArt']) expect(named).toContain(`"id":"${id}"`);
    const met = (known: string[]) => search((seed) => {
      const { life } = living(act(born(seed, { location: 'market', adventure: 'stoneRain', stones: 500, knownSkills: known }), { type: 'choose', index: 0 }).save);
      return life.knownSkills.length > known.length ? life.knownSkills.at(-1)! : undefined;
    });
    expect(met([])).toBe('scatterStones');
    expect(byId(skills, met(['scatterStones'])).rank).toBe('wander');
  });

  it('畫地為牢：接下來兩回合雙方都不能施展技法', () => {
    const cage = (index?: 0 | 1) => fight(fighter({ skills: [{ ...(index === undefined ? skill('forbidArts') : branched('forbidArts', index)), cooldown: 99 }, skill('swordQi', { cooldown: 0 })] }), slow({ skills: [skill('swordQi', { cooldown: 0 })] }));
    const report = cage();
    expect(casts(report, 'swordQi').slice(0, 2)).toEqual([4, 5]);
    expect(casts(report, 'swordQi', 'enemy').slice(0, 2)).toEqual([1, 4]);
    expect(has(report, 'enemy', 'forbid')).toBe(true);
    const normal = (r: BattleReport) => r.rounds[1]!.lines.find((l) => l.side === 'player')!.hit!.amount;
    expect(normal(cage(0))).toBeGreaterThan(normal(report));
    const finale = cage(1).rounds[2]!.lines;
    expect(finale.at(-1)!.text).toContain('牢籠崩散');
    const dealt = cage(1).rounds.slice(1, 3).flatMap(({ lines }) => lines).filter((l) => l.action.type === 'attack' && !l.text.includes('牢籠')).reduce((sum, l) => sum + l.hit!.amount, 0);
    expect(finale.at(-1)!.hit!.amount).toBe(Math.round(dealt * 0.3));
  });

  it('移花接木：轉走減益與半數毒火；身上乾淨時驅散對方增益，都沒有就不施放', () => {
    const shift = (index?: 0 | 1) => (index === undefined ? skill('shiftAilment') : branched('shiftAilment', index));
    const foe = slow({ skills: [once('venomSwarm', { effects: [{ type: 'poison', stacks: 10 }, { type: 'weaken', value: 0.2, rounds: 9 }] })] });
    const line = lineOf(fight(fighter({ skills: [shift()] }), foe), 'shiftAilment');
    expect(line.statuses.player.find(({ id }) => id === 'poison')).toMatchObject({ count: 5 });
    expect(line.statuses.enemy.find(({ id }) => id === 'poison')).toMatchObject({ count: 5 });
    expect(line.statuses.enemy.some(({ id }) => id.startsWith('all:'))).toBe(true);
    expect(line.statuses.player.some(({ id }) => id.startsWith('all:'))).toBe(false);
    expect(lineOf(fight(fighter({ skills: [shift(1)] }), foe), 'shiftAilment').statuses.player.some(({ id }) => id === 'poison')).toBe(false);
    expect(lineOf(fight(fighter({ skills: [shift(0)] }), foe), 'shiftAilment').text).toContain('甲回復');
    expect(lineOf(fight(fighter({ skills: [shift()] }), slow({ passives: [{ ward: true }] })), 'shiftAilment').text).toContain('驅散');
    expect(casts(fight(fighter({ skills: [shift()] })), 'shiftAilment')).toEqual([]);
  });

  it('凝氣蓄勢：下一門傷害技法更重且不耗靈力，沒有技法可接時不施放', () => {
    const hit = (skills: Skill[]) => lineOf(fight(fighter({ skills, stats: { ...LONG, qi: 1000 } })), 'goldSlash');
    const plain = hit([skill('goldSlash')]);
    const gathered = hit([once('gatherMomentum', { qiCost: 0 }), skill('goldSlash')]);
    expect(gathered.hit!.amount / plain.hit!.amount).toBeGreaterThan(1.6);
    expect(plain.qi.player).toBe(800);
    expect(gathered.qi.player).toBe(1000);
    expect(gathered.statuses.player.some(({ id }) => id === 'momentum')).toBe(false);
    expect(hit([{ ...branched('gatherMomentum', 1), cooldown: 99 }, skill('goldSlash')]).text).toContain('正中要害');
    expect(casts(fight(fighter({ skills: [skill('gatherMomentum')] })), 'gatherMomentum')).toEqual([]);
  });

  it('縮地成寸：其他技法冷卻減二，下回合先手', () => {
    const report = fight(fighter({ stats: { ...LONG, speed: 5 }, skills: [skill('goldSlash'), skill('shrinkStep')] }));
    expect(casts(fight(fighter({ skills: [skill('goldSlash')] })), 'goldSlash').slice(0, 2)).toEqual([1, 7]);
    expect(casts(report, 'goldSlash').slice(0, 2)).toEqual([1, 5]);
    expect(report.rounds[2]!.lines[0]!.side).toBe('player');
  });

  it('破法一指：擊碎護體並暈眩，沒有護體時不暈', () => {
    for (const shield of [{ passives: [{ ward: true }] }, { skills: [once('goldenBell')], stats: { ...LONG, speed: 99 } }, { skills: [once('goldenBell', { effects: [{ type: 'shield', ratio: 0.5, reflect: 1 }] })], stats: { ...LONG, speed: 99 } }]) {
      const line = lineOf(fight(fighter({ skills: [skill('shatterWard')] }), slow(shield)), 'shatterWard');
      expect(line.hit!.amount).toBeGreaterThan(0);
      expect(line.statuses.enemy.map(({ id }) => id)).toEqual(['stun']);
    }
    expect(lineOf(fight(fighter({ skills: [skill('shatterWard')] })), 'shatterWard').statuses.enemy).toEqual([]);
  });

  it('鏡影摹形：照搬對方最近的技法，沒得照搬時改為攻擊', () => {
    const mirror = fighter({ stats: { ...LONG, speed: 5 }, skills: [skill('mirrorArt')] });
    const copied = fight(mirror, slow({ skills: [skill('fireball')] }));
    expect(casts(copied, 'fireball')[0]).toBe(1);
    expect(copied.rounds[0]!.lines.filter((l) => l.side === 'player').map((l) => l.action)).toMatchObject([{ skillId: 'mirrorArt', hits: 0 }, { skillId: 'fireball', hits: 1 }]);
    const fallback = (foe: Fighter) => lineOf(fight(mirror, foe), 'mirrorArt').hit;
    expect(fallback(slow())!.amount).toBeGreaterThan(0);
    // 對方用的也是鏡影、灑不起的靈石、沒有屍傀可炸，都不會照搬
    expect(fallback(slow({ skills: [skill('mirrorArt')] }))).toBeDefined();
    expect(casts(fight(mirror, slow({ stones: 999, skills: [skill('scatterStones')] })), 'scatterStones')).toEqual([]);
    expect(casts(fight(mirror, slow({ skills: [skill('raiseCorpse'), skill('corpseBlast')] })), 'corpseBlast')).toEqual([]);
    // 照搬不受原主人的施放條件限制，封住後對方用不了
    expect(casts(fight(mirror, slow({ skills: [skill('fireball', { condition: 'opening' })] })), 'fireball').length).toBeGreaterThan(2);
    expect(lineOf(fight({ ...mirror, skills: [branched('mirrorArt', 1)] }, slow({ skills: [skill('fireball')] })), 'mirrorArt').statuses.enemy.some(({ id }) => id === 'seal:fireball')).toBe(true);
  });

  it('同歸訣：拉向平均，對方最多失去兩成五，自己佔優時不施放', () => {
    const { rounds, maxHp } = fight(fighter({ health: 0.1, skills: [skill('equalizeLife')] }));
    const line = rounds[0]!.lines[0]!;
    expect(line.hp.enemy / maxHp.enemy).toBeCloseTo(0.75);
    expect(line.hp.player / maxHp.player).toBeCloseTo(0.55);
    expect(casts(fight(fighter({ skills: [skill('equalizeLife')] }), slow({ health: 0.5 })), 'equalizeLife')).toEqual([]);
  });

  it('擲骰劍：一到五段，運氣愈高段數愈多；一段時退還靈力並可再用', () => {
    const roll = (luck: number, seed: number) => fight(fighter({ luck, stats: { ...LONG, qi: 1000 }, skills: [skill('diceSword')] }), slow(), seed);
    const hits = (luck: number) => Array.from({ length: 400 }, (_, seed) => (lineOf(roll(luck, seed), 'diceSword').action as { hits: number }).hits);
    const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
    expect(new Set(hits(5))).toEqual(new Set([1, 2, 3, 4, 5]));
    expect(mean(hits(10))).toBeGreaterThan(mean(hits(5)) + 0.2);
    expect(mean(hits(1))).toBeLessThan(mean(hits(5)));
    const single = search((seed) => { const report = roll(5, seed); return (lineOf(report, 'diceSword').action as { hits: number }).hits === 1 ? report : undefined; });
    expect(lineOf(single, 'diceSword').qi.player).toBe(1000);
    expect(casts(single, 'diceSword').slice(0, 2)).toEqual([1, 2]);
  });

  it('散財陣雨：依境界灑靈石，由戰後結算扣除；付不起就不施放', () => {
    const rain = (stones: number, realm = 0, s = skill('scatterStones')) => fight(fighter({ stones, realm, skills: [s] }), slow({ realm, health: 0.01 }));
    const times = (report: BattleReport) => casts(report, 'scatterStones').length;
    const report = rain(1000);
    expect(report.stonesSpent).toBe(times(report) * 3);
    expect(rain(1000, 3).stonesSpent).toBe(times(rain(1000, 3)) * 3 * balance.stones.realmScale[3]!);
    expect(times(rain(7))).toBe(2);
    expect(rain(2)).toMatchObject({ stonesSpent: 0 });
    expect(has(report, 'player', 'shield')).toBe(true);
    const won = rain(1000, 0, branched('scatterStones', 0));
    expect(won.winner).toBe('player');
    expect(won.stonesSpent).toBeLessThan(times(won) * 3);

    const save = born(1, { stones: 100, knownSkills: ['scatterStones'], loadout: { art: null, second: null, formation: null, domain: null, skills: ['scatterStones'], conditions: {} }, encounter: { enemyId: 'fox', stage: 0, strength: 4, deadly: false } });
    const { save: after, battle } = act(save, { type: 'fight' });
    expect(battle!.report.winner).toBe('enemy');
    expect(battle!.report.stonesSpent).toBeGreaterThan(0);
    expect(living(after).life.stones).toBe(100 - battle!.report.stonesSpent);
  });
});

describe('第 21 版存檔', () => {
  it('第 20 版補上施放條件與化境，並驗證內容', () => {
    const save = born(1, { knownSkills: ['fireball'] });
    const old = JSON.parse(JSON.stringify({ ...save, version: 20 }));
    delete old.life.loadout.conditions;
    delete old.life.masteryBranches;
    expect(parseSave(JSON.stringify(old))).toEqual({ ...save, version: 28 });
    const broken = (change: Partial<Life>) => () => parseSave(JSON.stringify({ ...save, life: { ...save.life, ...change } }));
    expect(broken({ masteryBranches: { fireball: 'nothing' } })).toThrow('masteryBranches');
    expect(broken({ masteryBranches: { swordQi: 'twin' } })).toThrow('masteryBranches');
    expect(broken({ loadout: { ...save.life.loadout, conditions: { fireball: 'nothing' as never } } })).toThrow('conditions');
    expect(broken({ masteryBranches: { fireball: 'volley' } })).not.toThrow();
  });
});
