import { describe, expect, it } from 'vitest';
import { simulateBattle, type Fighter } from '../src/core/battle';
import { byId, domains, enemies, immortal, skills } from '../src/core/data';
import { secondDomainOf } from '../src/core/domains';
import { playerFighter } from '../src/core/fighter';
import { act, newSave, type Action } from '../src/core/game';
import { IMMORTAL, dueSeal, immortalChance, powerChoice, rollImmortal } from '../src/core/immortal';
import { stageStats, traitsOf } from '../src/core/life';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { describeToxicity, isTurbid } from '../src/core/toxicity';
import type { LivingSave, Save } from '../src/core/types';
import { born, living, run } from './helpers';

const { seals } = immortal;

/** 解開 unsealed 道封印的仙體，每道都選第 side 種能力 */
function immortalLife(stage = 0, unsealed = 0, side: 0 | 1 = 0): LivingSave {
  const save = born(1, { roots: ['fire'] });
  save.life.physiqueDraw = { options: [IMMORTAL], redraws: 0 };
  const awake = living(run(save, { type: 'choosePhysique', id: IMMORTAL }));
  const { life } = awake;
  Object.assign(life, { stage, maxStage: stage, lifespanMonths: 200_000 });
  if (unsealed) life.roots = life.bodyState.sealedRoots;
  if (unsealed) life.bodyState.sealedRoots = [];
  Object.assign(life.bodyState, { unsealed, powers: seals.slice(0, unsealed).map(({ powers }) => powers[side]!.id) });
  return awake;
}
const passiveOf = (id: string) => seals.flatMap(({ powers }) => powers).find((power) => power.id === id)!.passive!;
const fighter = (change: Partial<Fighter> = {}): Fighter => ({
  name: '甲', stats: stageStats(12), elements: ['fire'], skills: [], passives: [], realm: 4, luck: 5, attackName: '拳掌', ...change,
});
const texts = (a: Fighter, b: Fighter, seed = 1) => simulateBattle(a, b, new Rng(seed)).rounds.map(({ lines }) => lines.map(({ text }) => text).join('\n'));
const foe = (change: Partial<Fighter> = {}) => fighter({ name: '乙', skills: [byId(skills, 'fireball')], ...change });

describe('仙體的覺醒', () => {
  it('落空會提高下一世的機率，遇上後歸零，無靈根不會遇上', () => {
    const { life, meta } = born();
    expect(immortalChance({ immortalMisses: 0 })).toBeCloseTo(0.03);
    let met = false;
    for (let seed = 0; !met; seed++) {
      const before = meta.immortalMisses;
      met = rollImmortal(life, meta, new Rng(seed));
      expect(meta.immortalMisses).toBe(met ? 0 : before + 1);
    }
    expect(rollImmortal({ ...life, roots: [] }, { ...meta, immortalMisses: 100 }, new Rng(1))).toBe(false);
  });

  it('靈根封起，有不拘靈根的功法與技法可用，存檔讀得回來', () => {
    const save = immortalLife();
    expect(save.life).toMatchObject({ roots: [], bodyState: { unsealed: 0, sealedRoots: ['fire'], powers: [] } });
    expect(save.life.loadout.skills.length).toBeGreaterThan(0);
    expect(traitsOf(save.life).rootsSealed).toBe(true);
    expect(parseSave(JSON.stringify(save))).toEqual(save);
  });
});

describe('天罰', () => {
  const facing = (unsealed: number, change: object = {}) => {
    const save = immortalLife(3 * (unsealed + 1) + 2, unsealed);
    Object.assign(save.life, { cultivation: 1e9 }, change);
    return save;
  };

  it('不勝過天罰就不能衝擊大境界，也可以先暫退', () => {
    const save = facing(0);
    expect(() => act(save, { type: 'breakthrough' })).toThrow();
    const met = living(run(save, { type: 'summonScourge' }));
    expect(met.life.encounter).toMatchObject({ kind: 'scourge', deadly: true });
    const back = living(run(met, { type: 'avoid' }));
    expect(dueSeal(back.life)).toBeDefined();
    expect(back.worldMonths).toBe(save.worldMonths);
  });

  it('勝則靈根歸位並二選一，選定之前不能做別的事', () => {
    const save = living(run(facing(0), { type: 'summonScourge' }));
    save.life.encounter!.strength = 0.01;
    const won = living(run(save, { type: 'fight' }));
    expect(won.life).toMatchObject({ roots: ['fire'], bodyState: { unsealed: 1, sealedRoots: [], powers: [] } });
    expect(powerChoice(won.life)!.map(({ id }) => id)).toEqual(['trueSight', 'borrowedForm']);
    expect(parseSave(JSON.stringify(won))).toEqual(won);
    for (const action of [{ type: 'rest' }, { type: 'travel' }, { type: 'choosePower', id: 'fiat' }] as Action[]) expect(() => act(won, action)).toThrow();
    const chosen = living(run(won, { type: 'choosePower', id: 'borrowedForm' }));
    expect(powerChoice(chosen.life)).toBeNull();
    expect(chosen.life.bodyState.powers).toEqual(['borrowedForm']);
    expect(() => act(chosen, { type: 'choosePower', id: 'trueSight' })).toThrow();
  });

  it('敗則此世終結，蛻殼也救不了', () => {
    const save = living(run(facing(4), { type: 'summonScourge' }));
    expect(save.life.bodyState.powers).toContain('shedShell');
    save.life.encounter!.strength = 50;
    const lost: Save = run(save, { type: 'fight' });
    expect(lost.phase === 'settlement' && lost.settlement.endingId).toBe('scourged');
  });
});

describe('仙人能力', () => {
  it('仙瞳讓對手第一門技法落空，每場一次', () => {
    const report = texts(fighter({ passives: [passiveOf('trueSight')] }), foe()).join('\n');
    expect(report.match(/早已看在眼裡/g)).toHaveLength(1);
  });

  it('借形把對手的技法帶進這一場，不留在身上', () => {
    const save = immortalLife(5, 1, 1);
    const enemy = enemies.find((other) => other.kind === 'human' && other.minRealm <= 1 && other.skills.length && !save.life.knownSkills.includes(other.skills[0]!))!;
    save.life.encounter = { enemyId: enemy.id, stage: 5, strength: 1, deadly: false, kind: 'normal' } as never;
    const known = [...save.life.knownSkills];
    const { battle, save: after } = act(save, { type: 'fight' });
    expect(battle!.report.rounds[0]!.lines[0]!.text).toContain('借來了');
    expect(living(after).life.loadout.skills.every((id) => known.includes(id))).toBe(true);
  });

  it('劫骨只減輕第二次起的同一招', () => {
    const rounds = texts(fighter({ stats: { ...stageStats(12), hp: 1e6 }, passives: [passiveOf('temperedBone')] }), foe({ stats: { ...stageStats(12), hp: 1e6 } }));
    const casts = rounds.join('\n').split('\n').filter((line) => line.includes('乙施展'));
    expect(casts.length).toBeGreaterThan(1);
    expect(casts[0]).not.toContain('骨頭記得');
    expect(casts[1]).toContain('骨頭記得');
  });

  it('吞雷存滿後打回去', () => {
    expect(texts(fighter({ passives: [passiveOf('swallowThunder')] }), foe()).join('\n')).toContain('一併還了回去');
  });

  it('言出法隨封住最強的一門三回合', () => {
    const rounds = texts(fighter({ passives: [passiveOf('fiat')] }), foe());
    expect(rounds[0]).toContain('只說了一個字');
    expect(rounds.slice(0, 3).join('\n')).not.toContain('乙施展');
  });

  it('逆五行只擋剋制本命靈根的屬性', () => {
    const passives = [passiveOf('counterflow')];
    const water = foe({ skills: skills.filter(({ element, effects }) => element === 'water' && effects.some(({ type }) => type === 'damage')).slice(0, 1), elements: ['water'] });
    expect(texts(fighter({ passives }), water).join('\n')).toContain('五行逆流');
    expect(texts(fighter({ passives, elements: ['wood'] }), water).join('\n')).not.toContain('五行逆流');
    expect(texts(fighter({ passives, elements: [] }), water).join('\n')).not.toContain('五行逆流');
  });

  it('反客為主讓雷罰只認對手', () => {
    const rounds = texts(fighter({ realm: 6, stats: { ...stageStats(12), hp: 1e6 }, passives: [passiveOf('turnedGuest')] }), foe({ laws: ['thunderCountdown'], stats: { ...stageStats(12), hp: 1e6 } })).join('\n');
    expect(rounds).toContain('認定乙');
    expect(rounds).not.toContain('認定甲');
  });

  it('雙域多展開一座，可以自選；神識被壓碎時一座也不剩', () => {
    const save = immortalLife(20, 6, 1);
    const [main, other] = [playerFighter(save.life).domain, secondDomainOf(save.life)!.id];
    expect(other).not.toBe(main);
    const last = domains.filter(({ id }) => id !== main).at(-1)!.id;
    const chosen = living(run(save, { type: 'chooseSecondDomain', id: last }));
    expect(playerFighter(chosen.life).secondDomain).toBe(last);
    expect(parseSave(JSON.stringify(chosen))).toEqual(chosen);
    const [a, b, c] = domains.map(({ id }) => id);
    const field = (enemy: Partial<Fighter>) => simulateBattle(fighter({ domain: a, secondDomain: b }), foe(enemy), new Rng(1)).field!.domains;
    expect(field({})).toEqual([a, b]);
    expect(field({ domain: c })).toEqual([a, c, b]);
    expect(field({ domain: c, stats: { ...stageStats(12), spirit: 1e6 } })).toEqual([c]);
  });

  it('仙軀歸位讓對手展不開領域，前三回合不受負面狀態', () => {
    const report = simulateBattle(fighter({ passives: [passiveOf('returned')] }), foe({ domain: domains[0]!.id, passives: [{ openingPoison: 3 }] }), new Rng(1));
    expect(report.field!.domains).toEqual([]);
    expect(report.opening.statuses!.player.some(({ id }) => id === 'poison')).toBe(false);
  });

  it('化毒去掉丹毒的壞處並換成攻擊', () => {
    const save = immortalLife(11, 3, 0);
    const calm = playerFighter(save.life);
    save.life.toxicity = 100;
    expect(isTurbid(save.life)).toBe(false);
    expect(describeToxicity(save.life)).toContain('攻擊 +40%');
    expect(playerFighter(save.life).passives.length).toBe(calm.passives.length + 1);
  });

  it('奪歲每個大境界五次', () => {
    let save = immortalLife(11, 3, 1);
    for (let i = 0; i < 7; i++) {
      save.life.encounter = { enemyId: enemies.find(({ kind }) => kind === 'human')!.id, stage: 11, strength: 0.01, deadly: true, kind: 'normal' } as never;
      save = living(run(save, { type: 'fight' }));
      Object.assign(save.life, { adventure: null, encounter: null });
    }
    expect(save.life.bodyState.reaped).toEqual({ realm: 3, used: 5 });
  });

  it('蛻殼在尋常死鬥救一命，同一大境界不能再用', () => {
    const save = immortalLife(14, 4, 0);
    const doomed = (from: LivingSave) => {
      from.life.encounter = { enemyId: enemies.find(({ kind }) => kind === 'human')!.id, stage: 14, strength: 50, deadly: true, kind: 'normal' } as never;
      return run(from, { type: 'fight' });
    };
    const saved = living(doomed(save));
    expect(saved.life.bodyState.shedRealm).toBe(4);
    expect(doomed(saved).phase).toBe('settlement');
  });

  it('分身在閉關後帶回靈石', () => {
    const save = immortalLife(12, 4, 1);
    save.life.lifespanMonths = 200_000;
    const after = living(run(save, { type: 'sit', months: 60 }));
    expect(after.life.stones).toBeGreaterThan(save.life.stones);
    expect(after.life.log.some(({ text }) => text.includes('分身'))).toBe(true);
  });

  it('踏天直接從第二劫開始', () => {
    const save = immortalLife(23, 7, 1);
    save.life.cultivation = 1e9;
    expect(living(run(save, { type: 'startTribulation' })).life.delve).toMatchObject({ kind: 'tribulation', step: 2 });
  });
});

it('新的一世存檔可讀', () => expect(() => parseSave(JSON.stringify(newSave(1)))).not.toThrow());
