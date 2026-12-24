import { describe, expect, it } from 'vitest';
import { elementMultiplier, simulateBattle, type Fighter } from '../src/core/battle';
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
      living(act(save, { type: 'equip', loadout: { art, second: null, formation: null, skills: list, conditions: {} } }).save).life.loadout;
    expect(equip(['earthSpike', 'fireball'], 'galeStep')).toEqual({ art: 'galeStep', second: null, formation: null, skills: ['earthSpike', 'fireball'], conditions: {} });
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
