import { describe, expect, it } from 'vitest';
import { clashDomains, elementMultiplier, simulateBattle, type Fighter } from '../src/core/battle';
import { arts, byId, elements, enemies, minions, skills } from '../src/core/data';
import { act } from '../src/core/game';
import { stageStats } from '../src/core/life';
import { Rng } from '../src/core/rng';
import { estimateWinRate } from '../src/core/travel';
import type { Encounter } from '../src/core/types';
import { born, living, search } from './helpers';

const fighter = (change: Partial<Fighter> = {}): Fighter => ({
  name: '甲', stats: stageStats(0), elements: ['fire'], skills: [], passives: [],
  realm: 0, luck: 5, attackName: '拳掌', ...change,
});
const skill = (id: string) => byId(skills, id);
const winRate = (a: Fighter, b: Fighter, total = 400) =>
  Array.from({ length: total }, (_, seed) => simulateBattle(a, b, new Rng(seed * 977)).winner)
    .filter((winner) => winner === 'player').length / total;
const linesOf = (a: Fighter, b: Fighter, seed = 1) =>
  simulateBattle(a, b, new Rng(seed)).rounds.map((round) => round.lines);

describe('五行相剋', () => {
  it('依設計文件的相剋關係加減傷害', () => {
    const pairs = [['metal', 'wood'], ['wood', 'earth'], ['earth', 'water'], ['water', 'fire'], ['fire', 'metal']] as const;
    for (const [strong, weak] of pairs) {
      expect(elementMultiplier(strong, [weak])).toBe(1.25);
      expect(elementMultiplier(weak, [strong])).toBe(0.8);
    }
    expect(elementMultiplier('fire', ['wood'])).toBe(1);
  });

  it('特殊靈根不參與相剋，多靈根取平均', () => {
    expect(elementMultiplier('thunder', ['metal'])).toBe(1);
    expect(elementMultiplier('fire', ['ice'])).toBe(1);
    expect(elementMultiplier('water', ['fire', 'wood'])).toBeCloseTo(1.125);
  });
});

describe('戰鬥規則', () => {
  it('條件相同時雙方勝率接近一半，並在回合上限內結束', () => {
    expect(Math.abs(winRate(fighter(), fighter()) - 0.5)).toBeLessThan(0.08);
    for (const a of skills) {
      for (const b of skills) {
        const { rounds, maxHp } = simulateBattle(fighter({ skills: [a] }), fighter({ skills: [b] }), new Rng(7));
        expect(rounds.length).toBeLessThanOrEqual(30);
        for (const line of rounds.flatMap((round) => round.lines)) {
          for (const side of ['player', 'enemy'] as const) {
            expect(line.hp[side]).toBeGreaterThanOrEqual(0);
            expect(line.hp[side]).toBeLessThanOrEqual(maxHp[side]);
            expect(line.qi[side]).toBeGreaterThanOrEqual(0);
          }
        }
      }
    }
  }, 20_000);

  it('每行戰報都附有與內容相符的動作，供畫面演出', () => {
    for (const a of skills) {
      const lines = linesOf(fighter({ skills: [a] }), fighter({ skills: [skill('petrify')], passives: [{ regen: 0.02 }] })).flat();
      for (const { action, side, hit, text } of lines) {
        // 木人替身擋下的攻擊沒有傷害
        if (text.includes('應聲碎裂')) {
          expect(hit).toBeUndefined();
          continue;
        }
        const damaging = ['attack', 'ailment', 'minion'].includes(action.type) || (action.type === 'skill' && action.hits > 0);
        expect(hit !== undefined).toBe(damaging);
        expect(side === null).toBe(action.type === 'ailment' || action.type === 'recover');
        if (action.type === 'skill') expect(text).toContain(skill(action.skillId).name);
      }
    }
  });

  it('速度高者先出手', () => {
    const fast = fighter({ stats: { ...stageStats(0), speed: 50 } });
    for (let seed = 0; seed < 20; seed++) {
      expect(linesOf(fighter(), fast, seed)[0]?.[0]?.side).toBe('enemy');
    }
  });

  it('技法依順序施放並遵守冷卻，靈力不足時改用普通攻擊', () => {
    const tough = { ...stageStats(0), hp: 100000 };
    const rounds = linesOf(
      fighter({ stats: tough, skills: [skill('fireball')] }),
      fighter({ stats: tough }),
    );
    const cast = rounds.map((lines) => lines.some((l) => l.side === 'player' && l.text.includes('火球術')));
    expect(cast.slice(0, 7)).toEqual([true, false, false, true, false, false, true]);
    expect(cast.filter(Boolean)).toHaveLength(10);
  });

  it('石化讓對方跳過一次行動', () => {
    const slow = { ...stageStats(0), hp: 100000, speed: 1 };
    const rounds = linesOf(fighter({ skills: [skill('petrify')], stats: { ...slow, speed: 99 } }), fighter({ stats: slow }));
    expect(rounds[0]?.some((l) => l.side === 'enemy' && l.text.includes('無法行動'))).toBe(true);
    expect(rounds[1]?.some((l) => l.side === 'enemy' && l.text.includes('無法行動'))).toBe(false);
  });

  it('封技期間對方不能施放該技法', () => {
    const stats = { ...stageStats(0), hp: 100000 };
    const rounds = linesOf(
      fighter({ stats: { ...stats, speed: 99 }, skills: [skill('vineBind')] }),
      fighter({ stats, skills: [skill('swordQi')] }),
    );
    expect(rounds[0]?.some((l) => l.side === 'enemy' && l.text.includes('劍氣斬'))).toBe(false);
  });

  it('毒層持續疊加，毒靈根免疫', () => {
    const attacker = fighter({ skills: [skill('boneVenom')] });
    const text = (target: Fighter) => linesOf(attacker, target).flat().map((l) => l.text).join('');
    expect(text(fighter())).toContain('4層毒');
    const immune = text(fighter({ passives: [{ poisonImmune: true }] }));
    expect(immune).toContain('不受毒侵');
    expect(immune).not.toContain('層毒發作');
  });

  it('差一個大境界時低階方全屬性降低 15%', () => {
    const report = simulateBattle(fighter(), fighter({ realm: 1, stats: stageStats(3) }), new Rng(1));
    expect(report.maxHp).toEqual({ player: 85, enemy: 250 });
  });

  it('回合上限時以剩餘氣血比例判勝負', () => {
    const wall = { ...stageStats(0), hp: 100000 };
    const report = simulateBattle(fighter({ stats: { ...wall, attack: 100 } }), fighter({ stats: wall }), new Rng(1));
    expect(report).toMatchObject({ timeout: true, winner: 'player' });
    expect(report.rounds).toHaveLength(30);
  });

  it('相剋的技法明顯提高勝率', () => {
    const attacker = fighter({ skills: [skill('waterArrows')] });
    expect(winRate(attacker, fighter({ elements: ['fire'] })))
      .toBeGreaterThan(winRate(attacker, fighter({ elements: ['earth'] })) + 0.2);
  });
});

describe('遊歷', () => {
  const facing = (encounter: Partial<Encounter>, change = {}, seed = 1) =>
    born(seed, { cultivation: 50, encounter: { enemyId: 'fox', stage: 0, strength: 1, deadly: false, ...encounter }, ...change });

  it('花三個月，可能遇敵；遇敵時不能做別的事', () => {
    const met = search((seed) => {
      const save = living(act(born(seed), { type: 'travel' }).save);
      return save.life.encounter ? save : undefined;
    });
    expect(met.life.ageMonths).toBe(16 * 12 + 3);
    expect(() => act(met, { type: 'sit', months: 1 })).toThrow('敵人當前');
    expect(living(act(met, { type: 'avoid' }).save).life.encounter).toBeNull();
  });

  it('避開普通敵人沒有損失，逃離死鬥要付代價', () => {
    const avoided = living(act(facing({}), { type: 'avoid' }).save);
    expect(avoided.life.cultivation).toBe(50);
    const escaped = living(act(facing({ deadly: true }), { type: 'avoid' }).save);
    expect(escaped.life.cultivation).toBeCloseTo(42.5);
    expect(escaped.life.afflictions.map((a) => a.id)).toEqual(['unsettled']);
  });

  it('普通戰敗只損失修為，死鬥戰敗直接結束這一世', () => {
    const lost = act(facing({ strength: 10 }), { type: 'fight' });
    expect(lost.battle?.report.winner).toBe('enemy');
    expect(living(lost.save).life.cultivation).toBeCloseTo(47.5);
    for (const [enemyId, endingId] of [['fox', 'beastSlain'], ['bandit', 'humanSlain']] as const) {
      const { save } = act(facing({ enemyId, strength: 10, deadly: true }), { type: 'fight' });
      expect(save.phase === 'settlement' && save.settlement.endingId).toBe(endingId);
      expect(save.meta.timesSlain).toBe(1);
    }
  });

  it('死鬥得勝必定習得尚未學會、且符合靈根的技法或功法', () => {
    for (let seed = 0; seed < 100; seed++) {
      const before = facing({ strength: 0.1, deadly: true }, { attributes: { insight: 5, mood: 5, luck: 5 } }, seed);
      const { life } = living(act(before, { type: 'fight' }).save);
      expect(life.knownSkills.length + life.knownArts.length).toBe(2);
      for (const id of life.knownSkills) expect(life.roots).toContain(skill(id).element);
    }
  });

  it('越一個大境界取勝會解鎖成就', () => {
    const won = living(act(facing({ stage: 3, strength: 0.1 }), { type: 'fight' }).save);
    const { save } = act(won, { type: 'retire' });
    expect(save.meta.achievements).toContain('overcomeRealm');
  });

  it('勝算估計與實際勝率接近', () => {
    const save = facing({});
    const wins = Array.from({ length: 1000 }, (_, i) => act({ ...save, rng: i * 7919 }, { type: 'fight' }))
      .filter((r) => r.battle?.report.winner === 'player').length;
    expect(Math.abs(wins / 1000 - estimateWinRate(save.life, save.life.encounter!))).toBeLessThan(0.12);
  });

  it('戰鬥結果記錄開戰當下的配置，不含戰後習得的功法', () => {
    const won = search((seed) => {
      const result = act(facing({ strength: 0.1, deadly: true }, {}, seed), { type: 'fight' });
      return living(result.save).life.knownArts.length ? result : undefined;
    });
    expect(living(won.save).life.loadout.art).not.toBeNull();
    expect(won.battle?.arts).toEqual([]);
    expect(won.battle?.skills).toHaveLength(1);
  });

  it('整備只接受已習得且不超過欄位的配置', () => {
    const save = born(1, { knownSkills: ['fireball', 'earthSpike', 'swordQi'], knownArts: ['galeStep'], roots: ['fire', 'earth', 'metal'] });
    const equip = (list: string[], art: string | null = null) =>
      living(act(save, { type: 'equip', loadout: { art, second: null, formation: null, domain: null, skills: list, conditions: {} } }).save).life.loadout;
    expect(equip(['earthSpike', 'fireball'], 'galeStep')).toEqual({ art: 'galeStep', second: null, formation: null, domain: null, skills: ['earthSpike', 'fireball'], conditions: {} });
    expect(() => equip(['fireball', 'earthSpike', 'swordQi'])).toThrow();
    expect(() => equip(['fireball', 'fireball'])).toThrow();
    expect(() => equip(['petrify'])).toThrow();
    expect(() => equip([], 'wandererNotes')).toThrow();
  });
});

it('資料互相引用的 id 都存在，每種靈根都有入門技法', () => {
  for (const enemy of enemies) {
    byId(elements, enemy.element);
    enemy.skills.forEach((id) => byId(skills, id));
  }
  for (const element of elements) {
    expect(skills.some((s) => s.starter && s.element === element.id)).toBe(true);
  }
  expect(arts.length).toBeGreaterThan(0);
});

describe('問天人', () => {
  const asker = (id = 'skyAsker') => fighter({ asking: byId(enemies, id).asking, skills: [skill('palmThunder')] });
  const wall = fighter({ stats: { ...stageStats(0), hp: 100000 }, attackName: '拳掌' });
  const foeLines = (a: Fighter, b: Fighter, seed = 1) => linesOf(a, b, seed).map((lines) => lines.filter(({ side }) => side === 'enemy').map(({ action }) => action));

  it('每三回合停手問天，下一回合才重擊，期間看得到蓄勢', () => {
    const acts = foeLines(wall, { ...asker(), stats: { ...stageStats(0), hp: 100000 } });
    expect(acts[2]).toEqual([{ type: 'ask' }]);
    expect(acts[3]![0]).toMatchObject({ type: 'skill', skillId: 'skyAskerAnswer' });
    expect(acts[5]).toEqual([{ type: 'ask' }]);
    const asked = linesOf(wall, asker())[2]!.find(({ action }) => action.type === 'ask')!;
    expect(asked.statuses.enemy.map(({ id }) => id)).toContain('asked');
    expect(foeLines(wall, { ...asker('skyAskerHopeful'), stats: { ...stageStats(0), hp: 100000 } })[1]).toEqual([{ type: 'ask' }]);
  });

  it('氣血跌破門檻後不再問天，冷卻一回合比一回合短', () => {
    const tired = { ...asker(), stats: { ...stageStats(0), hp: 100000 }, health: 0.4 };
    const rounds = linesOf(wall, tired);
    expect(rounds.flat().some(({ action }) => action.type === 'ask')).toBe(false);
    expect(rounds[0]![0]!.text).toContain('不問了');
    expect(rounds[3]!.at(-1)!.statuses.enemy.map(({ id }) => id)).toContain('hasty');
    const casts = (foe: Fighter) => foeLines(wall, foe).slice(0, 10).flat().filter(({ type }) => type === 'skill').length;
    expect(casts(tired)).toBeGreaterThan(casts({ ...tired, asking: undefined }));
  });

  it('「敵方起勢」把問天那一刻算在內', () => {
    const waiting = fighter({ stats: { ...stageStats(0), hp: 100000, speed: 1 }, skills: [{ ...skill('ironWall'), condition: 'enemyBuffed' }] });
    const casts = linesOf(waiting, { ...asker(), stats: { ...stageStats(0), hp: 100000 } }).findIndex((lines) => lines.some(({ side, action }) => side === 'player' && action.type === 'skill'));
    expect(casts).toBe(2);
  });
});

describe('秘境的守關者', () => {
  const huge = { ...stageStats(0), hp: 100000 };
  const warden = (id: string, extra: Partial<Fighter> = {}) => fighter({ stats: huge, warden: byId(enemies, id).warden, ...extra });
  const wall = fighter({ stats: huge });
  /** 指定回合裡玩家出手的行 */
  const blows = (a: Fighter, b: Fighter, when: (round: number) => boolean) =>
    Array.from({ length: 30 }, (_, seed) => linesOf(a, b, seed).filter((__, i) => when(i + 1))).flat(2).filter(({ side, action }) => side === 'player' && action.type !== 'still');
  const missed = (lines: ReturnType<typeof blows>) => lines.filter(({ hit }) => !hit?.amount).length / lines.length;

  it('無影城主是幻影時多半打空，現出真身時打得中也打得重', () => {
    const { every, elude } = byId(enemies, 'shadowlessLord').warden!.phantom!;
    const foe = warden('shadowlessLord');
    const [ghost, real] = [blows(wall, foe, (n) => n % every !== 0), blows(wall, foe, (n) => n % every === 0)];
    expect(missed(ghost)).toBeGreaterThan(elude - 0.12);
    expect(missed(real)).toBeLessThan(0.05);
    const average = (lines: typeof real) => { const hits = lines.flatMap(({ hit }) => hit?.amount || []); return hits.reduce((sum, n) => sum + n, 0) / hits.length; };
    expect(average(real)).toBeGreaterThan(average(ghost) * 1.7);
    expect(real[0]!.statuses.enemy.map(({ id }) => id)).toContain('bared');
  });

  it('「敵方起勢」會等到真身現形才出手', () => {
    const waiting = fighter({ stats: huge, skills: [{ ...skill('earthSpike'), condition: 'enemyBuffed' }] });
    const casts = linesOf(waiting, warden('shadowlessLord')).flatMap((lines, i) => (lines.some(({ side, action }) => side === 'player' && action.type === 'skill') ? [i + 1] : []));
    expect(casts.length).toBeGreaterThan(2);
    expect(casts.every((n) => n % byId(enemies, 'shadowlessLord').warden!.phantom!.every === 0)).toBe(true);
  });

  it('夢主睡著時不出手也不太會受傷，醒來先出重擊；受了重傷會提早醒', () => {
    const { rounds, guard, blow } = byId(enemies, 'dreamLord').warden!.slumber!;
    const acts = linesOf(wall, warden('dreamLord')).map((lines) => lines.filter(({ side }) => side === 'enemy').map(({ action }) => action));
    for (let i = 0; i < rounds; i++) expect(acts[i]).toEqual([{ type: 'still' }]);
    expect(acts[rounds]![0]).toMatchObject({ type: 'skill', skillId: blow.id });
    const dealt = (when: (n: number) => boolean) => { const lines = blows(wall, warden('dreamLord'), when); return lines.reduce((sum, { hit }) => sum + (hit?.amount ?? 0), 0) / lines.length; };
    expect(dealt((n) => n <= rounds) / dealt((n) => n > rounds + 1)).toBeCloseTo(1 - guard, 1);
    const frail = linesOf({ ...wall, stats: { ...huge, attack: huge.attack * 4 } }, warden('dreamLord', { stats: stageStats(0) }));
    expect(frail.findIndex((lines) => lines.some(({ action }) => action.type === 'guise'))).toBeLessThan(rounds);
  });

  it('滅燈人每隔幾回合吹滅燈火，燈火愈多愈不容易打空，神識不受影響', () => {
    const { every, miss } = byId(enemies, 'lampQuencher').warden!.snuff!;
    const dark = (n: number) => n % every === 0;
    const foe = warden('lampQuencher');
    const [empty, full] = [0, 1].map((light) => missed(blows({ ...wall, light }, foe, dark)));
    expect(empty).toBeGreaterThan(miss[1] - 0.12);
    expect(full).toBeLessThan(miss[0] + 0.12);
    expect(missed(blows({ ...wall, light: 0 }, foe, (n) => !dark(n)))).toBeLessThan(0.05);
    const seer = fighter({ stats: huge, light: 0, passives: [{ mindful: 1 }] });
    expect(missed(blows(seer, foe, dark))).toBeLessThan(0.05);
  });
});

describe('流派機制', () => {
  // 不受運氣波動影響的比較，都取多場平均
  const all = (a: Fighter, b: Fighter, total = 40) => Array.from({ length: total }, (_, seed) => linesOf(a, b, seed)).flat(2);
  const averageHit = (a: Fighter, b: Fighter, id: string) => {
    const hits = all(a, b).flatMap(({ action, side, hit }) => (action.type === 'skill' && action.skillId === id && side === 'player' && hit ? [hit.amount] : []));
    return hits.reduce((sum, n) => sum + n, 0) / hits.length;
  };
  const wall = (spirit: number) => fighter({ stats: { ...stageStats(0), defense: 60, spirit } });

  it('召喚物會自己出手，會替主人擋招，數量不超過上限', () => {
    const lines = all(fighter({ skills: [skill('corpseTide'), skill('raiseCorpse')] }), fighter());
    expect(lines.some(({ action, side }) => action.type === 'minion' && action.minion === 'corpse' && side === 'player')).toBe(true);
    expect(Math.max(...lines.map((line) => line.minions.player.length))).toBe(byId(minions, 'corpse').cap);
    expect(lines.every((line) => line.minions.enemy.length === 0)).toBe(true);
    expect(lines.some(({ side, action, hit }) => side === 'enemy' && action.type === 'attack' && hit?.amount === 0)).toBe(true);
  });

  it('神識高於對手時神識攻擊無視防禦', () => {
    const mind = fighter({ skills: [skill('mindSpike')], stats: { ...stageStats(0), spirit: 50 } });
    expect(averageHit(mind, wall(10), 'mindSpike')).toBeGreaterThan(averageHit(mind, wall(200), 'mindSpike') * 1.5);
  });

  it('血修以氣血換取威力，但不會把自己燒死', () => {
    const blood = fighter({ skills: [skill('bloodBlade'), skill('bloodRite'), skill('bloodRiver')] });
    const mute = fighter({ stats: { ...stageStats(0), attack: 0 } });
    for (let seed = 0; seed < 40; seed++) {
      const { rounds } = simulateBattle(blood, mute, new Rng(seed));
      expect(rounds.flatMap((r) => r.lines).every((line) => line.hp.player > 0)).toBe(true);
    }
  });

  it('魅惑讓對手無法出手，霸體期間不受影響', () => {
    const charmer = fighter({ skills: [skill('ruinousBeauty')] });
    const count = (enemy: Fighter) => all(charmer, enemy).filter(({ text }) => text.includes('魅惑')).length;
    expect(count(fighter())).toBeGreaterThan(0);
    expect(winRate(charmer, fighter())).toBeGreaterThan(winRate(fighter(), fighter()));
  });

  it('毒爆要先疊毒，毒層愈多傷害愈高', () => {
    const alone = all(fighter({ skills: [skill('venomBurst')] }), fighter());
    expect(alone.some(({ action }) => action.type === 'skill')).toBe(false);
    const paired = all(fighter({ skills: [skill('venomBurst'), skill('boneVenom')] }), fighter());
    expect(paired.some(({ action }) => action.type === 'skill' && action.skillId === 'venomBurst')).toBe(true);
  });

  it('先手加成與吸血都提高勝率', () => {
    for (const passive of [{ firstStrike: 0.3 }, { leech: 0.2 }, { bodyAttack: 0.05 }]) {
      expect(winRate(fighter({ passives: [passive] }), fighter()), JSON.stringify(passive)).toBeGreaterThan(0.55);
    }
  });
});

describe('領域與殘界法則', () => {
  const stats = { ...stageStats(15), hp: 100_000 };
  const master = (change: Partial<Fighter> = {}) => fighter({ stats, realm: 5, ...change });
  const allLines = (a: Fighter, b: Fighter, seed = 1) => linesOf(a, b, seed).flat();
  const blows = (a: Fighter, b: Fighter) => allLines(a, b).filter(({ side, action, hit }) => side === 'player' && action.type === 'attack' && hit).map(({ hit }) => hit!.amount);
  const average = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length;

  it('單方持有就直接展開，寫在第一條戰報', () => {
    const report = simulateBattle(master({ domain: 'swordDomain' }), master(), new Rng(1));
    expect(report.field).toEqual({ domains: ['swordDomain'], laws: [] });
    expect(report.rounds[0]!.lines[0]).toMatchObject({ action: { type: 'domain', ids: ['swordDomain'], crushed: false } });
    expect(report.rounds[0]!.lines[0]!.text).toContain('斷岳劍域');
    expect(simulateBattle(master(), master(), new Rng(1)).field).toEqual({ domains: [], laws: [] });
  });

  it('神識高出 15% 壓碎對手，差距以內雙域並立', () => {
    const clash = (own: number, foe: number) => clashDomains({ domain: 'swordDomain', spirit: own }, { domain: 'soulDomain', spirit: foe });
    expect(clash(115, 100)).toEqual({ active: ['swordDomain'], crushedBy: 'player' });
    expect(clash(100, 115)).toEqual({ active: ['soulDomain'], crushedBy: 'enemy' });
    expect(clash(114, 100)).toEqual({ active: ['swordDomain', 'soulDomain'], crushedBy: null });
    expect(clashDomains({ domain: 'soulDomain', spirit: 1 }, { domain: 'soulDomain', spirit: 9 })).toEqual({ active: ['soulDomain'], crushedBy: null });
    const crushed = simulateBattle(master({ domain: 'swordDomain', stats: { ...stats, spirit: stats.spirit * 2 } }), master({ domain: 'soulDomain' }), new Rng(1));
    expect(crushed.rounds[0]!.lines[0]!.text).toContain('以神識壓碎對方法域');
  });

  it('法則不受領域與神識壓制', () => {
    const { field } = simulateBattle(master({ domain: 'swordDomain', stats: { ...stats, spirit: stats.spirit * 9 } }), master({ domain: 'soulDomain', laws: ['qiDrought', 'karmaMirror'] }), new Rng(1));
    expect(field).toEqual({ domains: ['swordDomain'], laws: ['qiDrought', 'karmaMirror'] });
  });

  it('斷岳劍域：防禦歸零，閃避無效', () => {
    const wall = master({ stats: { ...stats, defense: stats.defense * 4 } });
    expect(average(blows(master({ domain: 'swordDomain' }), wall))).toBeGreaterThan(average(blows(master(), wall)) * 1.5);
    const ghost = master({ passives: [{ dodge: 1 }] });
    expect(blows(master(), ghost).every((amount) => amount === 0)).toBe(true);
    expect(blows(master({ domain: 'swordDomain' }), ghost).every((amount) => amount > 0)).toBe(true);
  });

  it('寂滅靈域：技法耗靈加倍，也不自然回靈', () => {
    const { qiCost } = byId(skills, 'fireball');
    const caster = (change: Partial<Fighter> = {}) => master({ skills: [skill('fireball')], ...change });
    const spent = (a: Fighter) => {
      const report = simulateBattle(a, master(), new Rng(1));
      const cast = report.rounds[0]!.lines.find(({ side, action }) => side === 'player' && action.type === 'skill')!;
      return report.maxQi.player - cast.qi.player;
    };
    expect(spent(caster({ domain: 'silenceDomain' }))).toBeCloseTo(spent(caster()) * 2, -1);
    expect(spent(caster())).toBeGreaterThanOrEqual(qiCost * 0.5);
    const breathing = allLines(caster({ domain: 'silenceDomain', passives: [{ qiRegen: 5 }] }), master());
    breathing.reduce((before, { qi }) => {
      expect(qi.player).toBeLessThanOrEqual(before);
      return qi.player;
    }, Infinity);
  });

  it('枯榮界域：治療減半，每回合末的毒多結算 35%', () => {
    const healed = (a: Fighter) => {
      const regen = allLines(a, master({ stats: { ...stats, attack: stats.attack * 40 } })).filter(({ action }) => action.type === 'recover').map(({ text }) => Number(/回復(\d+)點/.exec(text)?.[1] ?? 0));
      return Math.max(...regen);
    };
    expect(healed(master({ passives: [{ regen: 0.02 }], domain: 'witherDomain' }))).toBe(healed(master({ passives: [{ regen: 0.02 }] })) / 2);
    const poisoned = (change: Partial<Fighter>) => allLines(master({ passives: [{ openingPoison: 5 }], ...change }), master()).find(({ action }) => action.type === 'ailment')!.hit!.amount;
    expect(poisoned({ domain: 'witherDomain' }) / poisoned({})).toBeCloseTo(1.35, 1);
  });

  it('鎮魂識域：冷卻多一回合', () => {
    const casts = (change: Partial<Fighter>) => linesOf(master({ skills: [{ ...skill('fireball'), qiCost: 0, cooldown: 1 }], ...change }), master()).map((round) => round.some(({ side, action }) => side === 'player' && action.type === 'skill'));
    const gap = (list: boolean[]) => list.indexOf(true, list.indexOf(true) + 1) - list.indexOf(true);
    expect(gap(casts({ domain: 'soulDomain' }))).toBe(gap(casts({})) + 1);
  });

  it('無相倒域：每兩回合反轉一次相剋，並互換增益', () => {
    const flame = { ...skill('fireball'), qiCost: 0, cooldown: 0 };
    const fired = (domain?: 'formlessDomain') => {
      const sums = [0, 0];
      for (let seed = 0; seed < 60; seed++) {
        linesOf(master({ skills: [flame], ...(domain && { domain }) }), master({ elements: ['metal'] }), seed).slice(0, 4).forEach((round, i) => {
          sums[i < 2 ? 0 : 1]! += round.find(({ side, action }) => side === 'player' && action.type === 'skill')?.hit?.amount ?? 0;
        });
      }
      return sums[1]! / sums[0]!;
    };
    expect(fired()).toBeGreaterThan(0.9);
    expect(fired('formlessDomain')).toBeLessThan(0.75);
    const boost = { ...skill('fireball'), id: 'fireball', qiCost: 0, cooldown: 5, effects: [{ type: 'modifier', target: 'self', stat: 'attack', value: 0.5, rounds: 4 }] } as unknown as typeof flame;
    const shifted = allLines(master({ skills: [boost], domain: 'formlessDomain' }), master()).filter(({ action }) => action.type === 'shift');
    expect(shifted[0]!.text).toContain('換到了');
  });

  it('雷罰倒數：每三回合劈向境界較高的一方，同境劈向氣血比例較高的', () => {
    const struck = (a: Fighter, b: Fighter) => linesOf(a, b).flatMap((round, i) => round.filter(({ action }) => action.type === 'thunder').map(({ hit }) => [i + 1, hit!.target, hit!.amount] as const));
    const higher = struck(master(), master({ realm: 4, laws: ['thunderCountdown'] }));
    expect(higher.slice(0, 3).map(([round]) => round)).toEqual([3, 6, 9]);
    expect(higher.every(([, target, amount]) => target === 'player' && amount > 0)).toBe(true);
    const frail = master({ stats: { ...stats, attack: 1 }, laws: ['thunderCountdown'] });
    expect(struck(master(), frail)[0]![1]).toBe('player');
    // 無視防禦：防禦再高，劫雷一樣重
    const armoured = struck(master({ stats: { ...stats, defense: stats.defense * 50 } }), master({ realm: 4, laws: ['thunderCountdown'] }));
    expect(armoured[0]![2]).toBe(higher[0]![2]);
  });

  it('靈氣斷流：第五回合起每回合末損失 8% 氣血，最低留一點', () => {
    const drained = linesOf(master({ laws: ['qiDrought'] }), master()).flatMap((round, i) => round.filter(({ action }) => action.type === 'ailment' && action.status === 'drought').map(({ hit }) => [i + 1, hit!.amount] as const));
    expect(drained[0]).toEqual([5, 8000]);
    const final = allLines(master({ stats: { ...stats, attack: 1 }, laws: ['qiDrought'] }), master({ stats: { ...stats, attack: 1 } }));
    const dry = final.filter(({ action }) => action.type === 'ailment' && action.status === 'drought');
    expect(dry.every(({ hp, hit }) => hp[hit!.target] >= 1)).toBe(true);
    expect(dry.some(({ hp, hit }) => hp[hit!.target] === 1)).toBe(true);
    const caster = simulateBattle(master({ laws: ['qiDrought'], passives: [{ qiRegen: 5 }], skills: [skill('fireball')] }), master(), new Rng(1));
    const late = caster.rounds.slice(4).flatMap(({ lines }) => lines.map(({ qi }) => qi.player));
    late.reduce((before, now) => (expect(now).toBeLessThanOrEqual(before), now), Infinity);
  });

  it('因果鏡面：單次傷害最多打掉四分之一，超出的照回出手的人，最低留一點', () => {
    const giant = master({ stats: { ...stats, hp: 1000, attack: 1_000_000 } });
    const [first] = allLines(giant, master({ stats: { ...stats, hp: 1000, speed: 1 }, laws: ['karmaMirror'] })).filter(({ side, hit }) => side === 'player' && hit);
    expect(first!.hit!.amount).toBe(250);
    expect(first!.hp.player).toBe(1);
    expect(first!.text).toContain('因果如鏡');
  });

  it('衰朽界域：回復反轉為一半的損耗', () => {
    const lost = allLines(master({ passives: [{ regen: 0.02 }], laws: ['decayingLife'] }), master()).filter(({ action }) => action.type === 'ailment' && action.status === 'decay');
    expect(lost.length).toBeGreaterThan(0);
    expect(lost.every(({ hit }) => hit!.target === 'player' && hit!.amount === 1000)).toBe(true);
  });
});
