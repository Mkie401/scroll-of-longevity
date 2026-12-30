import { describe, expect, it } from 'vitest';
import { formCircle } from '../src/core/circle';
import { underRule } from '../src/core/assembly-rules';
import { PIECES, awardPiece, isComplete, pieceLimit, sectFormationOf } from '../src/core/formation';
import type { ArrayRule } from '../src/core/formation-rules';
import { simulateBattle } from '../src/core/battle';
import { byId, enemies, expeditions, formations, plates, ranks, sectTrials, sects, type Passive } from '../src/core/data';
import type { Fighter } from '../src/core/battle';
import { playerFighter } from '../src/core/fighter';
import { act } from '../src/core/game';
import { describePassive } from '../src/core/gear';
import { canLay } from '../src/core/heirloom';
import { scalePassive } from '../src/core/passive';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { freshStanding } from '../src/core/sect';
import type { LivingSave, TrialDelve } from '../src/core/types';
import { born, living } from './helpers';

function disciple(sect: string, rank = 1, seed = 1): LivingSave {
  const { element, location } = byId(sects, sect);
  const save = born(seed, {
    stage: 10, maxStage: 10, originId: 'martial', flags: [], lifespanMonths: 60000, roots: [element ?? 'fire'], location,
    sect: { id: sect, rank, merit: 500, totalMerit: ranks[rank]!.merit, joinedAge: 200, ...freshStanding() },
  });
  if (rank > 0) formCircle(save.life, new Rng(seed));
  return save;
}
const inside = (save: LivingSave, change: Partial<TrialDelve> = {}): LivingSave => {
  save.worldMonths = sectTrials.schedule.offsetMonths;
  const entered = living(act(save, { type: 'trial' }).save);
  Object.assign(entered.life.delve!, change);
  return entered;
};
/** 演武最後一場，對手弱到必勝 */
const lastBout = (save: LivingSave): LivingSave => {
  const entered = inside(save, { disputed: true, step: sectTrials.templates.arena.steps, options: [{ tier: 'final', way: 0, loot: [] }] });
  const facing = living(act(entered, { type: 'explore', index: 0 }).save);
  Object.assign(facing.life.encounter!, { stage: 0 });
  return living(act(facing, { type: 'fight' }).save);
};

describe('殘陣的取得', () => {
  it('從殘陣一依序補起，階級決定最多幾片，到頂改給貢獻', () => {
    const { life } = disciple('taibai', 1);
    const id = sectFormationOf('taibai')!.id;
    for (const [rank, pieces] of [[1, 1], [1, 1], [2, 2], [2, 2], [3, 3], [3, 3]] as const) {
      life.sect!.rank = rank;
      const [merit, held] = [life.sect!.merit, life.formations[id] ?? 0];
      awardPiece(life);
      expect(life.formations).toEqual({ [id]: pieces });
      expect(life.sect!.merit - merit).toBe(held === pieces ? sectTrials.sparePiece : 0);
    }
    expect([0, 1, 2, 3].map(pieceLimit)).toEqual([0, 1, 2, 3]);
  });

  it('剛升長老而一片都沒有的，先拿殘陣一；外門通關只有貢獻', () => {
    const { life: elder } = disciple('gengjin', 3);
    awardPiece(elder);
    expect(elder.formations).toEqual({ goldArray: 1 });
    const { life: outer } = disciple('gengjin', 0);
    awardPiece(outer);
    expect([outer.formations, outer.sect!.merit]).toEqual([{}, 500 + sectTrials.sparePiece]);
  });

  it('走完全程才給，第一片自動佈下；半途離開沒有', () => {
    const done = lastBout(disciple('gengjin'));
    expect(done.life.delve).toBeNull();
    expect(done.life.formations).toEqual({ goldArray: 1 });
    expect(done.life.loadout.formation).toBe('goldArray');
    const left = living(act(inside(disciple('gengjin')), { type: 'leaveRealm' }).save);
    expect(left.life.formations).toEqual({});
  });

  it('三片合成記進圖鑑，沒集滿的不記', () => {
    const save = disciple('gengjin', 3);
    save.life.formations = { goldArray: 1 };
    const second = lastBout(save);
    expect(second.meta.collection.formations).toEqual([]);
    const near = disciple('gengjin', 3);
    near.life.formations = { goldArray: 2 };
    const third = lastBout(near);
    expect(isComplete(third.life, 'goldArray')).toBe(true);
    expect(third.meta.collection.formations).toEqual(['goldArray']);
    expect(third.life.chronicle.some(({ text }) => text.includes('天罡裂金大陣'))).toBe(true);
  });

  it('換了宗門，舊陣仍能佈，新宗門從殘陣一集起，不能混搭', () => {
    const { life } = disciple('taibai', 3);
    life.formations = { goldArray: 2 };
    expect(canLay(life, 'goldArray')).toBe(true);
    expect(canLay(life, 'scarArray')).toBe(false);
    awardPiece(life);
    expect(life.formations).toEqual({ goldArray: 2, scarArray: 1 });
  });

  it('四種舊陣盤不再產出，手上的照樣能佈', () => {
    const loot = JSON.stringify(sectTrials);
    expect(loot).not.toContain('"plate"');
    expect(expeditions.loot.some(({ id }) => id === 'plate')).toBe(true);
    for (let seed = 0; seed < 60; seed++) expect(living(act(disciple('taibai', 2, seed), { type: 'rest' }).save).life.sect!.vault!.items.some(({ kind }) => kind === 'plate')).toBe(false);
    const { life } = disciple('taibai');
    life.plates = plates.map(({ id }) => id);
    expect(plates.every(({ id }) => canLay(life, id))).toBe(true);
  });

  it('試玩檔的第 42 版沒有坊市，讀取時補上', () => {
    const old = JSON.parse(JSON.stringify(disciple('taibai')));
    old.version = 42;
    delete old.life.town;
    expect(living(parseSave(JSON.stringify(old))).life.town).toBeTruthy();
  });

  it('第 40 與 41 版的存檔補上空白紀錄，壞掉的片數會被拒絕', () => {
    for (const version of [40, 41]) {
      const old = JSON.parse(JSON.stringify(disciple('taibai')));
      old.version = version;
      delete old.life.formations;
      if (version === 40) delete old.life.town;
      delete old.meta.collection.formations;
      expect(parseSave(JSON.stringify(old))).toMatchObject({ version: 43, life: { formations: {} }, meta: { collection: { formations: [] } } });
    }
    for (const bad of [{ goldArray: 4 }, { goldArray: 0 }, { nothing: 1 }]) {
      const save = disciple('taibai');
      save.life.formations = bad as unknown as Record<string, number>;
      expect(() => parseSave(JSON.stringify(save))).toThrow();
    }
  });
});

describe('陣法的機制', () => {
  const fighter = (sect: string, array?: ArrayRule, change: Partial<Fighter> = {}): Fighter => {
    const { life } = disciple(sect, 3);
    const { art, skills } = byId(sects, sect);
    Object.assign(life, { knownArts: [art], knownSkills: skills, mastery: Object.fromEntries(skills.map((id) => [id, 200])) });
    life.loadout = { ...life.loadout, art, second: null, formation: null, skills: [...skills].reverse() };
    const base = playerFighter(life);
    return { ...base, ...(array && { passives: [...base.passives, { array }] }), ...change };
  };

  it('十八宗各一套，三種機制各不相同，說明裡的數字與規則一致', () => {
    expect(formations.map(({ sect }) => sect).sort()).toEqual(sects.map(({ id }) => id).sort());
    expect(new Set(formations.map(({ levels }) => levels[0]!.type)).size).toBe(sects.length);
    for (const { name, levels } of formations) {
      expect(levels.map(({ full }) => Boolean(full))).toEqual([false, false, true]);
      expect(levels).toHaveLength(PIECES);
      for (const { type, description, full: _, name: __, ...values } of levels) {
        const digits = [...description.matchAll(/\d+/g)].map(([n]) => Number(n));
        const spoken = [...description.matchAll(/([一兩二三四五])(成?)/g)].map(([, n, tenth]) => (n === '兩' ? 2 : ' 一二三四五'.indexOf(n!)) / (tenth ? 10 : 1));
        for (const [key, value] of Object.entries(values) as [string, number][]) {
          // 99 是「不再離開」，0 是還沒開啟的效果
          if (value === 99 || value === 0) continue;
          const told = digits.some((n) => n === value || n === Math.round(value * 100)) || spoken.includes(value);
          expect.soft(told, `${name} ${type} ${key}=${value}：${description}`).toBe(true);
        }
      }
    }
  });

  it('每一套每一階都會在戰鬥中發動', () => {
    for (const { sect, name, levels } of formations) {
      for (const array of levels) {
        // 找到一場不同就夠了
        const fires = (seed: number) => {
          const [own, bare] = [fighter(sect, array), fighter(sect)].map((one) => simulateBattle(one, fighter(sects[(seed * 5) % sects.length]!.id), new Rng(seed)));
          return JSON.stringify(own!.rounds.map(({ lines }) => lines)) !== JSON.stringify(bare!.rounds.map(({ lines }) => lines));
        };
        expect(Array.from({ length: 12 }, (_, seed) => seed).some(fires), `${name} ${array.description}`).toBe(true);
      }
    }
  });

  it('每一套完整陣法對上三座秘境的 BOSS 都打得完', () => {
    const bosses = enemies.filter(({ warden }) => warden);
    expect(bosses).toHaveLength(3);
    for (const { sect, name, levels } of formations) {
      for (const { warden } of bosses) {
        const { winner, rounds } = simulateBattle({ ...fighter(sect, levels[2]), light: 0.5 }, { ...fighter('gengjin'), warden }, new Rng(5));
        expect(['player', 'enemy', 'draw'], name).toContain(winner);
        expect(JSON.stringify(rounds)).not.toContain('NaN');
      }
    }
  });

  it('不得佈陣的規矩下失效；加成不放大機制，改為多一分傷害', () => {
    const passive: Passive = { array: byId(formations, 'goldArray').levels[2]! };
    expect(underRule({ ...fighter('gengjin'), passives: [passive] }, 'noFormation').passives).toEqual([{}]);
    expect(scalePassive(passive, 2).array).toEqual(passive.array);
    expect(describePassive(passive)).toContain('金戈');
    const { life } = disciple('gengjin');
    life.formations = { goldArray: 3 };
    life.loadout.formation = 'goldArray';
    const damage = () => playerFighter(life).passives.reduce((sum, item) => sum + (item.damage ?? 0), 0);
    const before = damage();
    life.upgrades.arrayHeart = 2;
    expect(damage() - before).toBeCloseTo(0.1);
    expect(playerFighter(life).passives.filter(({ array }) => array)).toHaveLength(1);
  });

  it('大日金剛陣合成後，同一門技法第三次起打不進來', () => {
    const only = (sect: string, array?: ArrayRule) => { const one = fighter(sect, array); return { ...one, skills: one.skills.slice(-1), stats: { ...one.stats, hp: one.stats.hp * 30 } }; };
    const report = simulateBattle(only('jingang', byId(formations, 'dharmaArray').levels[2]), only('gengjin'), new Rng(3));
    expect(JSON.stringify(report.rounds)).toContain('大日金剛大陣');
  });
});
