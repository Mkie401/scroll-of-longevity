import { describe, expect, it } from 'vitest';
import { freshStanding } from '../src/core/sect';
import { simulateBattle, type Fighter } from '../src/core/battle';
import { adventures, gearItems, gearRules, missions, spoils, type Effect, type Passive } from '../src/core/data';
import { describePassive, rollGear } from '../src/core/gear';
import { act } from '../src/core/game';
import { applyEffects } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { playerFighter } from '../src/core/fighter';
import { enemyFighter } from '../src/core/travel';
import type { Encounter } from '../src/core/types';
import { born, living, run, search } from './helpers';

const fighter = (passive: Passive = {}, change: Partial<Fighter> = {}): Fighter => ({
  name: '甲', stats: { hp: 1000, qi: 100, attack: 50, defense: 50, speed: 10, spirit: 10 },
  elements: [], skills: [], passives: [passive], realm: 0, luck: 5, attackName: '拳', ...change,
});
const weakling: Encounter = { enemyId: 'fox', stage: 0, strength: 0.1, deadly: false };

describe('裝備資料', () => {
  it('每個欄位的每一階都有裝備，說明不會是空的', () => {
    for (const { id } of gearRules.slots) {
      gearRules.tiers.forEach((_, tier) => expect(gearItems.some((i) => i.slot === id && i.tier === tier)).toBe(true));
    }
    expect(new Set(gearItems.map((i) => i.id)).size).toBe(gearItems.length);
    for (const item of gearItems) {
      expect(describePassive(item.passive)).not.toBe('');
      expect(item.look.shape !== undefined).toBe(item.slot === 'treasure');
    }
  });

  it('差事的機率都對應到存在的差事，奇遇中三種裝備都有機會得到', () => {
    expect(Object.keys(gearRules.rules.mission).sort()).toEqual(missions.map((m) => m.id).sort());
    const effects: Effect[] = [
      ...adventures.flatMap((a) => [...(a.outcomes ?? []), ...(a.choices ?? []).flatMap((c) => c.outcomes)]), ...spoils,
    ].flatMap((o) => o.effects);
    const slots = new Set(effects.flatMap((e) => (e.type === 'gear' && e.slot ? [e.slot] : [])));
    expect(slots.size).toBe(3);
  });
});

describe('取得與穿戴', () => {
  it('空著的欄位直接穿上，已有裝備時留給玩家決定，不會重複得到', () => {
    const save = born(1, { stage: 9, maxStage: 9 });
    const rng = new Rng(1);
    const swords = gearItems.filter((i) => i.slot === 'sword' && i.tier <= 3 && !i.sect && !i.unique).length;
    applyEffects(save, rng, [{ type: 'gear', slot: 'sword' }]);
    const first = save.life.gear.worn.sword;
    expect(first).toBe(save.life.gear.owned[0]);
    for (let i = 1; i < swords; i++) applyEffects(save, rng, [{ type: 'gear', slot: 'sword' }]);
    expect(save.life.gear.worn.sword).toBe(first);
    expect(new Set(save.life.gear.owned).size).toBe(swords);
    // 全都有了，改給靈石
    applyEffects(save, rng, [{ type: 'gear', slot: 'sword' }]);
    expect(save.life.stones).toBeGreaterThan(0);
  });

  it('一般來源不會超過目前境界，較好的來源最多高一階', () => {
    const { life } = born(1, { stage: 3, maxStage: 3 });
    const rng = new Rng(2);
    const tiers = (better: boolean) => new Set(Array.from({ length: 300 }, () => rollGear(life, rng, undefined, better)!.tier));
    expect(tiers(false)).toEqual(new Set([0, 1]));
    expect(tiers(true)).toEqual(new Set([0, 1, 2]));
  });

  it('遇敵時也能換裝，但不能穿錯欄位或穿沒有的東西', () => {
    const save = born(1, { encounter: weakling, gear: { owned: ['greenSteel', 'rustSword'], worn: { sword: 'greenSteel', robe: null, treasure: null } } });
    expect(living(run(save, { type: 'wear', slot: 'sword', id: 'rustSword' })).life.gear.worn.sword).toBe('rustSword');
    expect(living(run(save, { type: 'wear', slot: 'sword', id: null })).life.gear.worn.sword).toBeNull();
    expect(() => act(save, { type: 'wear', slot: 'robe', id: 'greenSteel' })).toThrow('不能裝備');
    expect(() => act(save, { type: 'wear', slot: 'sword', id: 'taie' })).toThrow('不能裝備');
  });

  it('遊歷的平靜路途與戰勝都可能得到裝備', () => {
    const calm = search((seed) => {
      const next = living(run(born(seed), { type: 'travel' })).life;
      return next.gear.owned.length && !next.encounter && !next.adventures.length ? next : undefined;
    });
    expect(calm.log.at(-1)?.text).toContain('得到');
    const loot = search((seed) => {
      const { save } = act(born(seed, { encounter: { ...weakling, gearChance: 0.05 } }), { type: 'fight' });
      return save.phase === 'life' && save.life.gear.owned.length ? save.life : undefined;
    });
    expect(loot.gear.owned).toHaveLength(1);
    // 沒有註明機率的戰鬥（秘境、大比、奇遇）不掉裝備
    for (let seed = 0; seed < 200; seed++) {
      expect(living(run(born(seed, { encounter: weakling }), { type: 'fight' })).life.gear.owned).toEqual([]);
    }
  });

  it('宗門差事可能帶回裝備，戰鬥差事把機率帶進遇敵', () => {
    const sect = { id: 'lieyang', rank: 2, merit: 0, totalMerit: 0, joinedAge: 200, ...freshStanding() };
    const at = (seed: number, rank = 2) => born(seed, { stage: 6, maxStage: 6, location: 'lieyang', sect: { ...sect, rank } });
    search((seed) => living(run(at(seed, 0), { type: 'mission', id: 'archive' })).life.gear.owned.length || undefined);
    expect(living(run(at(1), { type: 'mission', id: 'strike' })).life.encounter?.gearChance).toBe(gearRules.rules.mission.strike);
  });

  it('裝備不跨世保留', () => {
    const save = born(1, { gear: { owned: ['greenSteel'], worn: { sword: 'greenSteel', robe: null, treasure: null } } });
    const next = living(run(save, { type: 'retire' }, { type: 'nextLife' }, { type: 'reincarnate' }));
    expect(next.life.gear.owned).toEqual([]);
  });
});

describe('裝備的戰鬥效果', () => {
  it('穿戴的裝備進入戰鬥，普通攻擊以劍名稱呼', () => {
    const { life } = born(1, { gear: { owned: ['greenSteel', 'hideArmor'], worn: { sword: 'greenSteel', robe: null, treasure: null } } });
    const info = playerFighter(life);
    expect(info.attackName).toBe('青鋼劍');
    expect(info.passives.filter((p) => p.stats?.attack === 0.06)).toHaveLength(1);
    expect(info.passives.some((p) => p.stats?.defense === 0.09)).toBe(false);
    const { rounds } = simulateBattle({ ...info, skills: [] }, enemyFighter(weakling), new Rng(1));
    expect(rounds[0]!.lines.some((l) => l.text.includes('以青鋼劍攻擊'))).toBe(true);
  });

  it('開戰護身抵擋第一次攻擊，減傷與暴擊改變傷害', () => {
    const fight = (mine: Passive, theirs: Passive = {}) => simulateBattle(fighter(mine), fighter(theirs, { name: '乙' }), new Rng(3));
    const strikes = (report: ReturnType<typeof fight>) => report.rounds.flatMap((r) => r.lines).filter((l) => l.side === 'enemy');
    const [blocked, second] = strikes(fight({ ward: true }));
    expect(blocked!.text).toContain('護身靈光');
    expect(second!.hit!.amount).toBeGreaterThan(0);
    expect(strikes(fight({ guard: 0.5 }))[0]!.hit!.amount).toBeLessThan(strikes(fight({}))[0]!.hit!.amount * 0.6);
    const mine = fight({ critical: 1 }).rounds.flatMap((r) => r.lines).filter((l) => l.side === 'player');
    expect(mine.every((l) => l.action.type === 'attack' && l.action.critical)).toBe(true);
  });

  it('節省靈力讓技法放得更多', () => {
    const skill = { id: 'test', name: '試', element: 'none', rank: 'outer' as const, cooldown: 0, qiCost: 0.3, effects: [{ type: 'damage' as const, power: 0.1, hits: 1 }] };
    const casts = (thrift: number) => simulateBattle(fighter({ thrift }, { skills: [skill] }), fighter({}, { name: '乙' }), new Rng(1))
      .rounds.flatMap((r) => r.lines).filter((l) => l.action.type === 'skill').length;
    expect([casts(0), casts(0.2)]).toEqual([3, 4]);
  });
});
