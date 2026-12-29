import { describe, expect, it } from 'vitest';
import { simulateBattle, type Fighter } from '../src/core/battle';
import { adventures, byId, gearItems, legendRules, legends, locations, skills, type Passive } from '../src/core/data';
import { playerFighter } from '../src/core/fighter';
import { act } from '../src/core/game';
import { legendEncounter, legendsAt, perceives, restedHunt, storyOf, wagerStones, wagerYears } from '../src/core/legends';
import { stageStats } from '../src/core/life';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { estimateWinRate } from '../src/core/travel';
import type { Life, LivingSave } from '../src/core/types';
import { born, living, run, search } from './helpers';

const at = (stage: number, change: Partial<Life> = {}, seed = 1) => born(seed, {
  stage, maxStage: stage, roots: ['fire'], attributes: { insight: 5, mood: 5, luck: 5 }, birthMood: 5, stones: 1_000_000,
  ageMonths: 60_000, lifespanMonths: 200_000, lifespanWarned: false, location: 'voidPost', ...change,
});
const legend = (id: string) => byId(legends, id);
/** 站到強敵面前；strong 讓對手弱到必敗或強到必勝 */
function facing(id: string, strength: number, change: Partial<Life> = {}, seed = 1): LivingSave {
  const save = at(23, { location: legend(id).location, ...change }, seed);
  save.life.encounter = { ...legendEncounter(save.life, save.meta, legend(id)), strength };
  if (legend(id).kind === 'elder') save.life.encounter.stake = { kind: 'years' };
  return save;
}
const fighter = (passive: Passive = {}, change: Partial<Fighter> = {}): Fighter => ({
  name: '甲', stats: stageStats(18), elements: ['fire'], skills: [], passives: [passive], realm: 6, luck: 5, attackName: '拳掌', ...change,
});
const duel = (a: Fighter, b: Fighter, seed = 1) => simulateBattle(a, b, new Rng(seed));
const textOf = (report: ReturnType<typeof duel>, round: number) => report.rounds[round - 1]?.lines.map(({ text }) => text).join('') ?? '';

describe('後期強敵的名冊', () => {
  it('三類各三名，守在各自的地點，規則與所得都寫了說明', () => {
    expect(legends.map(({ kind }) => kind)).toEqual(['elder', 'elder', 'elder', 'beast', 'beast', 'beast', 'remnant', 'remnant', 'remnant']);
    for (const { id, kind, location, minStage, craft, core, page, stake } of legends) {
      expect(byId(locations, location).minStage, id).toBeLessThanOrEqual(minStage);
      expect(Boolean(craft && stake), id).toBe(kind === 'elder');
      expect(Boolean(core), id).toBe(kind === 'beast');
      expect(Boolean(page), id).toBe(kind === 'remnant');
      if (kind !== 'beast') expect(adventures.some((story) => story.id === storyOf(id)), id).toBe(true);
    }
  });

  it('合體以上在新地點遇得到同階的尋常敵人', () => {
    for (const [stage, location] of [[19, 'beastGrave'], [22, 'thunderPlain']] as const) {
      const met = search((seed) => living(act(at(stage, { location }, seed), { type: 'travel' }).save).life.encounter ?? undefined);
      expect(Math.abs(met.stage - stage)).toBeLessThanOrEqual(1);
      expect(met.kind).toBeUndefined();
    }
  });
});

describe('挑戰', () => {
  it('神識不夠就認不出老祖，修為不到不會列出', () => {
    const { life } = at(18, { location: 'bamboo' });
    const strong = { ...life, stage: 23 };
    expect(perceives(strong, legend('chessElder'))).toBe(true);
    const dim = { ...life, afflictions: [], stage: 18 };
    expect(perceives(dim, { ...legend('chessElder'), sense: 9 })).toBe(false);
    expect(legendsAt({ ...life, stage: 17 }, 'bamboo')).toEqual([]);
    expect(legendsAt({ ...life, legends: { ...life.legends, met: ['chessElder'] } }, 'bamboo')).toEqual([]);
  });

  it('老祖要先押東西，女冠還要先借一門技法；動手前可以不花代價退開', () => {
    const save = at(23, { location: 'frozenAbyss', knownSkills: ['fireball', 'skySword'] });
    save.life.loadout.skills = ['skySword'];
    expect(() => act(save, { type: 'challengeLegend', id: 'silentNun' })).toThrow('押');
    expect(() => act(save, { type: 'challengeLegend', id: 'silentNun', stake: { kind: 'stones' } })).toThrow('技法');
    expect(() => act({ ...save, life: { ...save.life, stones: 0 } }, { type: 'challengeLegend', id: 'silentNun', stake: { kind: 'stones' }, lent: 'skySword' })).toThrow('靈石');
    const met = living(run(save, { type: 'challengeLegend', id: 'silentNun', stake: { kind: 'stones' }, lent: 'skySword' }));
    expect(met.life.encounter).toMatchObject({ kind: 'elder', deadly: false, lent: 'skySword' });
    expect(parseSave(JSON.stringify(met))).toEqual(met);
    const { battle } = act(met, { type: 'fight' });
    const lines = battle!.report.rounds.flatMap((round) => round.lines);
    const name = byId(skills, 'skySword').name;
    expect(lines.some(({ side, text }) => side === 'enemy' && text.includes(name))).toBe(true);
    expect(lines.some(({ side, text }) => side === 'player' && text.includes(name))).toBe(false);
    const left = living(run(met, { type: 'avoid' }));
    expect(left.life).toMatchObject({ encounter: null, stones: save.life.stones, ageMonths: save.life.ageMonths });
    expect(left.life.legends.met).toEqual([]);
  });

  it('輸給老祖只失去押注，不能再打；押裝備時連嵌好的獸核一起輸', () => {
    const lost = living(act(facing('chessElder', 50), { type: 'fight' }).save);
    expect(lost.life.lifespanMonths).toBe(200_000 - wagerYears * 12);
    expect(lost.life.afflictions).toEqual([]);
    expect(lost.life.legends).toMatchObject({ met: ['chessElder'], beaten: [] });
    const { id } = gearItems.find(({ tier, slot }) => tier === 5 && slot === 'sword')!;
    const bet = facing('chessElder', 50, { gear: { owned: [id], worn: { sword: id, robe: null, treasure: null } } });
    bet.life.legends.cores = { [id]: 'nineHeads' };
    bet.life.encounter!.stake = { kind: 'gear', id };
    const { life } = living(act(bet, { type: 'fight' }).save);
    expect(life.gear).toMatchObject({ owned: [], worn: { sword: null } });
    expect(life.legends.cores).toEqual({});
    const stones = facing('chessElder', 50);
    stones.life.encounter!.stake = { kind: 'stones' };
    expect(living(act(stones, { type: 'fight' }).save).life.stones).toBe(1_000_000 - wagerStones(stones.life));
  });

  it('勝過老祖，收下押注或學看家本領，一世只學得到一門', () => {
    const won = living(act(facing('debtElder', 0.05), { type: 'fight' }).save);
    expect(won.life.adventure).toBe(storyOf('debtElder'));
    expect(won.life.legends.beaten).toEqual(['debtElder']);
    const learned = living(run(won, { type: 'choose', index: 1 }));
    expect(learned.life.legends.craft).toBe('debtElder');
    expect(playerFighter(learned.life).passives.some(({ ledger }) => ledger)).toBe(true);
    expect(parseSave(JSON.stringify(learned))).toEqual(learned);
    const taken = living(run(won, { type: 'choose', index: 0 }));
    expect(taken.life.lifespanMonths).toBe(won.life.lifespanMonths + 2000 * 12);
    const again = living(act(facing('chessElder', 0.05, { legends: learned.life.legends, flags: learned.life.flags }), { type: 'fight' }).save);
    expect(() => act(again, { type: 'choose', index: 1 })).toThrow();
  });
});

describe('兇獸的三次交手', () => {
  it('打滿回合就各自退開，傷勢留到下一次，休整後雙方都會復原', () => {
    const parted = search((seed) => {
      const again = act({ ...facing('swallowKun', 0.6), rng: seed * 77 }, { type: 'fight' });
      return again.battle!.parted ? again : undefined;
    }, 200);
    const { life } = living(parted.save);
    expect(parted.battle!.report.rounds).toHaveLength(legendRules.hunt.rounds);
    const [hunt] = life.legends.hunts;
    expect(hunt).toMatchObject({ id: 'swallowKun', bout: 2 });
    expect(hunt!.health).toBeLessThan(1);
    expect(life.legends.met).toEqual([]);
    expect(legendEncounter(life, parted.save.meta, legend('swallowKun'))).toMatchObject({ bout: 2, foeHealth: hunt!.foe, ownHealth: hunt!.health });
    const rested = restedHunt({ ...life, ageMonths: life.ageMonths + 5 }, 'swallowKun');
    expect(rested.health - hunt!.health).toBeGreaterThan(0);
    expect(rested.foe).toBeGreaterThanOrEqual(hunt!.foe);
    expect(parseSave(JSON.stringify(parted.save))).toEqual(parted.save);
  });

  it('勝了得到獸核，嵌進裝備後生效，每件只容得下一枚', () => {
    const [sword, robe] = ['sword', 'robe'].map((slot) => gearItems.find((item) => item.tier === 5 && item.slot === slot)!.id);
    const gear = { owned: [sword!, robe!], worn: { sword: sword!, robe: robe!, treasure: null } };
    const won = living(act(facing('nineHeads', 0.05, { gear }), { type: 'fight' }).save);
    expect(won.life.legends.spare).toEqual(['nineHeads']);
    const set = living(run(won, { type: 'embedCore', core: 'nineHeads', gear: sword! }));
    expect(set.life.legends).toMatchObject({ spare: [], cores: { [sword!]: 'nineHeads' } });
    expect(playerFighter(set.life).passives.some(({ heads }) => heads)).toBe(true);
    expect(playerFighter({ ...set.life, gear: { ...gear, worn: { ...gear.worn, sword: null } } }).passives.some(({ heads }) => heads)).toBe(false);
    set.life.legends.spare = ['skyTurtle'];
    expect(() => act(set, { type: 'embedCore', core: 'skyTurtle', gear: sword! })).toThrow('嵌過');
    expect(parseSave(JSON.stringify(set))).toEqual(set);
  });

  it('負天龜從不出手，最後一次打滿還沒破殼便翻身壓下', () => {
    const save = facing('skyTurtle', 8);
    save.life.encounter = { ...save.life.encounter!, bout: 3 };
    const { battle, save: after } = act(save, { type: 'fight' });
    expect(battle!.report.rounds).toHaveLength(4);
    expect(battle!.report.winner).toBe('enemy');
    expect(battle!.report.rounds.slice(0, 3).flatMap(({ lines }) => lines).every(({ side, hit }) => side !== 'enemy' || !hit)).toBe(true);
    expect(after.phase).toBe('settlement');
  });

  it('預估勝算不動存檔', () => {
    const save = facing('swallowKun', 1);
    const before = JSON.stringify(save);
    expect(estimateWinRate(save.life, save.life.encounter!, 10)).toBeGreaterThanOrEqual(0);
    expect(JSON.stringify(save)).toBe(before);
  });
});

describe('強敵的規則', () => {
  const tough = { ...stageStats(18), hp: stageStats(18).hp * 6 };

  it('悔棋把雙方退回三回合前，次數有限', () => {
    const report = duel(fighter({}, { stats: { ...stageStats(18), attack: stageStats(18).attack * 1.5 } }), fighter({ undo: { times: 2, rounds: 3, under: 0.45 } }, { name: '乙' }), 3);
    const undone = report.rounds.flatMap(({ lines }) => lines).filter(({ text }) => text.includes('這幾手不算'));
    expect(undone).toHaveLength(2);
    expect(undone[0]!.hp.enemy / report.maxHp.enemy).toBeGreaterThan(0.45);
  });

  it('賒帳前三回合不還手，之後逐筆奉還', () => {
    const report = duel(fighter({}, { stats: tough }), fighter({ ledger: { rounds: 3, ratio: 0.6, idle: true } }, { name: '乙', stats: tough }));
    for (const round of [1, 2, 3]) expect(report.rounds[round - 1]!.lines.some(({ side, hit }) => side === 'enemy' && hit)).toBe(false);
    expect([4, 5, 6].map((round) => textOf(report, round).includes('翻開帳簿'))).toEqual([true, true, true]);
    expect(textOf(report, 7)).not.toContain('翻開帳簿');
  });

  it('數雷劈向這三回合出手較輕的一方', () => {
    const weak = fighter({}, { stats: { ...tough, attack: tough.attack / 4 } });
    const report = duel(weak, fighter({ tally: { every: 3, power: 0.2 } }, { name: '乙', stats: tough }));
    expect(textOf(report, 3)).toContain('劫雷劈向出手較輕的甲');
    const dodged = duel({ ...weak, passives: [{ sidestep: true }] }, fighter({ tally: { every: 3, power: 0.2 } }, { name: '乙', stats: tough }));
    expect(textOf(dodged, 3)).toContain('雷落在空處');
    expect(textOf(dodged, 6)).toContain('劈去');
  });

  it('半步仙倒下後再出一招才真的倒下', () => {
    const { lastStand } = legend('halfImmortal').rule;
    const report = duel(fighter({}, { stats: { ...tough, attack: tough.attack * 3 } }), fighter({ lastStand }, { name: '乙' }));
    const texts = report.rounds.flatMap(({ lines }) => lines).map(({ text }) => text).join('');
    expect(texts).toContain('又慢慢站了起來');
    expect(texts).toContain('半步');
    expect(report.winner).toBe('player');
  });

  it('九首斷首後少一招，速度更快', () => {
    const report = duel(fighter({}, { stats: { ...tough, attack: tough.attack * 1.5 } }), fighter({ heads: { count: 9, speed: 0.05, every: 3, lose: true } }, { name: '乙', skills: legend('nineHeads').enemy.skills.map((id) => byId(skills, id)) }));
    expect(report.rounds.flatMap(({ lines }) => lines).some(({ text }) => text.includes('又斷一首'))).toBe(true);
  });
});

describe('渡劫殘魂', () => {
  it('超度讀到遺言、天痕變淡，煉化則天痕加深', () => {
    const won = living(act(facing('thunderCounter', 0.05, { heaven: { ...at(23).life.heaven, trace: 60 } }), { type: 'fight' }).save);
    // 對戰時展開領域也會留下一點痕跡
    const { trace } = won.life.heaven;
    const freed = living(run(won, { type: 'choose', index: 0 }));
    expect(freed.meta.pages).toContain('remnantCounter');
    expect(freed.life.heaven.trace).toBeCloseTo(trace + legendRules.free.trace);
    const refined = living(run(won, { type: 'choose', index: 1 }));
    expect(refined.life.heaven.trace).toBeCloseTo(trace + legendRules.refine.trace);
    expect(refined.meta.pages).not.toContain('remnantCounter');
  });

  it('敗在天劫下的那一世，下一世會站在落雷原', () => {
    const fallen = at(23, { name: '沈無歸', delve: { kind: 'tribulation', step: 1, health: 0.01, qi: 0.01 }, knownSkills: ['fireball'] });
    fallen.life.loadout.skills = ['fireball'];
    const { save } = act(fallen, { type: 'advanceTribulation' });
    expect(save.phase).toBe('settlement');
    expect(save.meta.past).toMatchObject({ name: '沈無歸', roots: ['fire'], skills: [{ id: 'fireball' }] });
    expect(parseSave(JSON.stringify(save))).toEqual(save);
    const next = { ...at(22, { location: 'thunderPlain' }), meta: save.meta };
    const met = living(run(next, { type: 'challengeLegend', id: 'pastSelf' }));
    expect(met.life.encounter!.name).toBe('沈無歸');
    expect(act(met, { type: 'fight' }).battle!.report.rounds.flatMap(({ lines }) => lines).some(({ side, text }) => side === 'enemy' && text.includes('沈無歸'))).toBe(true);
  });
});
