import { describe, expect, it } from 'vitest';
import { boostedStats, simulateBattle } from '../src/core/battle';
import { innateSkills, physiqueGrades, physiqueRules, physiques, routes, talents } from '../src/core/data';
import { act, newSave } from '../src/core/game';
import { drawPhysiques, isMatched, physiquePassive, routeOf } from '../src/core/physique';
import { Rng } from '../src/core/rng';
import { activeTalents, playerFighter } from '../src/core/travel';
import { born, living, run } from './helpers';

const offered = (id: string, change = {}) => born(1, { physiqueDraw: { options: [id], redraws: 0 }, ...change });

describe('體質資料', () => {
  it('只管防禦、氣血與壽元，不碰攻擊與修練', () => {
    const allowed = ['stats', 'regen', 'guard', 'healing', 'ward', 'poisonImmune'];
    for (const { name, passive, innate, route } of physiques) {
      expect(Object.keys(passive).filter((key) => !allowed.includes(key)), name).toEqual([]);
      expect(Object.keys(passive.stats ?? {}).filter((key) => !['hp', 'defense', 'speed'].includes(key)), name).toEqual([]);
      expect(passive.stats?.speed ?? 0, name).toBeLessThanOrEqual(0);
      expect(innate.effects.some((e) => e.type === 'damage'), name).toBe(false);
      if (route) expect(routes.map((r) => r.id)).toContain(route);
    }
    expect(new Set(innateSkills.map((s) => s.id)).size).toBe(physiques.length);
  });

  it('每個品階都有體質，抽到的三種不重複，機率接近設定', () => {
    const rng = new Rng(7);
    const counts = new Map<string, number>();
    for (let i = 0; i < 4000; i++) {
      const drawn = drawPhysiques(rng);
      expect(new Set(drawn).size).toBe(physiqueRules.choices);
      const { grade } = physiques.find((p) => p.id === drawn[0])!;
      counts.set(grade, (counts.get(grade) ?? 0) + 1);
    }
    for (const { id, weight } of physiqueGrades) expect((counts.get(id) ?? 0) / 40).toBeCloseTo(weight, -1);
  });
});

describe('抽選與重抽', () => {
  it('投胎時給三種體質，選定後不能再換', () => {
    const { save } = act(newSave(3), { type: 'reincarnate' });
    const { options } = living(save).life.physiqueDraw!;
    expect(options).toHaveLength(3);
    const other = physiques.find((p) => !options.includes(p.id))!;
    expect(() => run(save, { type: 'choosePhysique', id: other.id })).toThrow();
    const chosen = living(run(save, { type: 'choosePhysique', id: options[1]! }));
    expect(chosen.life).toMatchObject({ physique: options[1], physiqueDraw: null });
    expect(() => run(chosen, { type: 'choosePhysique', id: options[0]! })).toThrow();
    expect(() => run(chosen, { type: 'redrawPhysique' })).toThrow();
  });

  it('第一次重抽免費，之後花費輪迴點數，次數有限', () => {
    let save = offered('stoneBone');
    save = living(run(save, { type: 'redrawPhysique' }));
    expect(save.life.physiqueDraw!.redraws).toBe(1);
    expect(save.meta.points).toBe(0);
    expect(() => run(save, { type: 'redrawPhysique' })).toThrow('輪迴點數不足');
    save.meta.points = 100;
    save = living(run(save, { type: 'redrawPhysique' }, { type: 'redrawPhysique' }, { type: 'redrawPhysique' }));
    expect(save.meta.points).toBe(100 - 5 - 10 - 20);
    expect(() => run(save, { type: 'redrawPhysique' })).toThrow('不能再重抽');
  });
});

describe('體質的效果', () => {
  it('壽元倍率只影響餘下的日子', () => {
    const save = living(run(offered('tortoise', { ageMonths: 600, lifespanMonths: 1000 }), { type: 'choosePhysique', id: 'tortoise' }));
    expect(save.life.lifespanMonths).toBe(600 + 540);
  });

  it('路線相合時加成放大，副作用不變', () => {
    const { life } = born(1, { physique: 'darkIron', roots: ['earth'] });
    life.loadout = { art: null, second: null, formation: null, skills: [] };
    expect(routeOf(life)).toBeNull();
    expect(physiquePassive(life)!.stats).toEqual({ hp: 0.12, defense: 0.2, speed: -0.06 });
    life.loadout.art = 'zhenyueArt';
    life.loadout.skills = ['earthSpike'];
    expect(isMatched(life, physiques.find((p) => p.id === 'darkIron')!)).toBe(true);
    expect(physiquePassive(life)!.stats!.hp).toBeCloseTo(0.156);
    expect(physiquePassive(life)!.stats!.speed).toBe(-0.06);
  });

  it('加成進入戰鬥屬性，神通每場只施展一次，不計入熟練度', () => {
    const { life } = born(1, { physique: 'starlight' });
    const fighter = playerFighter(life);
    expect(boostedStats(fighter).hp).toBeGreaterThan(fighter.stats.hp);
    const enemy = { ...fighter, name: '木人', innate: undefined };
    const { rounds } = simulateBattle(fighter, enemy, new Rng(5));
    const casts = rounds.flatMap((r) => r.lines).filter(({ action }) => action.type === 'skill' && action.skillId === 'starlightInnate');
    expect(casts).toHaveLength(1);
    expect(casts[0]!.side).toBe('player');
  });
});

describe('靈根天賦', () => {
  it('每種靈根都有進攻天賦，愈駁雜單項愈淡', () => {
    expect(talents).toHaveLength(9);
    const fire = (roots: string[]) => activeTalents(born(1, { roots }).life).find((t) => t.root === 'fire')!.passive.elementDamage!.fire!;
    expect(fire(['fire'])).toBeGreaterThan(fire(['fire', 'wood']));
    expect(fire(['fire', 'wood'])).toBeGreaterThan(fire(['fire', 'wood', 'water', 'metal', 'earth']));
  });
});
