import { describe, expect, it } from 'vitest';
import { arenaFoe, arenaPause, whyNoArena } from '../src/core/blood-arena';
import { byId, factionRules, ranks, sects } from '../src/core/data';
import { formCircle } from '../src/core/circle';
import { loseSeat } from '../src/core/demonic';
import { act, type Action } from '../src/core/game';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { freshStanding } from '../src/core/sect';
import { billOf, cutOf, owesTithe, titheWait } from '../src/core/tithe';
import type { Life, LivingSave } from '../src/core/types';
import { born, living } from './helpers';

const { arena, tithe } = factionRules;
const TOP = arena.strengths.length;
/** 大比與血擂開放的時候 */
const OPEN = 60;

function member(sect: string, rank = 0, change: Partial<Life> = {}): LivingSave {
  const { element, location, skills, art } = byId(sects, sect);
  const { minStage } = ranks[rank]!;
  const save = born(1, {
    attributes: { insight: 5, mood: 5, luck: 5 }, originId: 'martial', flags: [], lifespanMonths: 60000, ageMonths: 400, stage: minStage, maxStage: minStage,
    stones: 5000, roots: [element ?? 'fire'], location, knownSkills: [...skills], knownArts: [art],
    sect: { id: sect, rank, merit: 500, totalMerit: 5000, joinedAge: 390, ...freshStanding() },
  });
  save.worldMonths = OPEN;
  save.life.loadout.skills = [];
  if (rank > 0) {
    formCircle(save.life, new Rng(1));
    save.life.flags.push('mentor:hermit');
  }
  Object.assign(save.life, change);
  return save;
}

const after = (save: LivingSave, ...actions: Action[]): LivingSave => actions.reduce((now, action) => living(act(now, action).save), save);
function fight(save: LivingSave, won: boolean): LivingSave {
  const copy = structuredClone(save);
  copy.life.encounter!.strength = won ? 0.01 : 50;
  return after(copy, { type: 'fight' });
}
/** 連勝幾場，停在處置最後一個對手的時候 */
function winning(bouts: number, way: 'spare' | 'cripple' = 'spare', sect = 'xuesha'): LivingSave {
  let save = after(member(sect), { type: 'arena' });
  for (let i = 1; i < bouts; i++) save = after(fight(save, true), { type: 'arenaFate', way }, { type: 'arenaNext' });
  return fight(save, true);
}
const due = (sect: string, rank = 0, change: Partial<Life> = {}): LivingSave => {
  const save = member(sect, rank, change);
  save.life.sect!.joinedAge = save.life.ageMonths - tithe.periodMonths;
  return save;
};

describe('血擂', () => {
  it('六個魔宗開血擂、不辦大比，正派相反，每屆一次', () => {
    for (const { id, faction } of sects) {
      const save = member(id);
      const [own, other]: Action[] = faction === 'demonic' ? [{ type: 'arena' }, { type: 'tournament' }] : [{ type: 'tournament' }, { type: 'arena' }];
      expect(after(save, own!).life.encounter?.kind, id).toBe(own!.type);
      expect(() => act(save, other!), id).toThrow();
    }
    expect(whyNoArena({ ...member('xuesha'), worldMonths: 0 })).toBe('尚未開擂');
    const done = after(winning(1), { type: 'arenaFate', way: 'spare' }, { type: 'arenaLeave' });
    expect(() => act(done, { type: 'arena' })).toThrow('已經打過');
  });

  it('彩頭留在碗裡，收手才到手；等著決定時不能做別的事，存檔讀得回來', () => {
    const save = winning(2);
    expect(save.life).toMatchObject({ stones: 5000, cultivation: 0, encounter: null, sect: { merit: 500, pass: true, arena: { wins: 2, merit: 35 } } });
    expect(living(parseSave(JSON.stringify(save)))).toEqual(save);
    for (const action of [{ type: 'rest' }, { type: 'arenaLeave' }, { type: 'arenaNext' }, { type: 'retire' }, { type: 'leaveSect', way: 'betray' }] as Action[]) expect(() => act(save, action)).toThrow();
    const rested = after(save, { type: 'arenaFate', way: 'spare' });
    expect(() => act(rested, { type: 'arenaFate', way: 'spare' })).toThrow('沒有等你處置');
    const paid = after(rested, { type: 'arenaLeave' }).life;
    expect(paid.sect).toMatchObject({ merit: 535, arena: null });
    expect(paid.stones).toBeGreaterThan(5000);
    expect(paid.cultivation).toBeGreaterThan(0);
  });

  it('傷勢帶進下一場，饒人多回復氣血，廢人多得彩頭與惡名', () => {
    const save = winning(1);
    save.life.sect!.arena!.health = 0.4;
    const spared = after(save, { type: 'arenaFate', way: 'spare' });
    const crippled = after(save, { type: 'arenaFate', way: 'cripple' });
    expect(spared.life.sect!.arena!.health).toBeCloseTo(0.4 + arena.spare.recover);
    expect(spared.life.infamy).toBe(0);
    expect(crippled.life.sect!.arena).toMatchObject({ health: 0.4, merit: Math.round(15 * 1.5) + 0 });
    expect(crippled.life.infamy).toBe(arena.cripple.infamy);
    expect(after(crippled, { type: 'arenaNext' }).life.encounter).toMatchObject({ ownHealth: 0.4, strength: arena.strengths[1], deadly: false });
    expect(arenaFoe(crippled.life).strength).toBe(arena.strengths[1]);
  });

  it('落敗失去彩頭並經脈受損，棄戰只失去彩頭，都不損修為', () => {
    const save = after(winning(2), { type: 'arenaFate', way: 'spare' }, { type: 'arenaNext' });
    save.life.cultivation = 10;
    const beaten = fight(save, false).life;
    expect(beaten).toMatchObject({ cultivation: 10, stones: 5000, encounter: null, sect: { merit: 500, arena: null, pass: true } });
    expect(beaten.afflictions.map(({ id }) => id)).toEqual(['meridian']);
    const fled = after(save, { type: 'avoid' }).life;
    expect(fled).toMatchObject({ afflictions: [], stones: 5000, sect: { merit: 500, arena: null } });
  });

  it('連勝七場處置完就直接下臺，另得大境界的破境丹藥', () => {
    const save = winning(TOP);
    expect(arenaPause(save.life)).toMatchObject({ wins: TOP });
    expect(parseSave(JSON.stringify(save))).toEqual(save);
    const { life } = after(save, { type: 'arenaFate', way: 'spare' });
    expect(life.sect).toMatchObject({ arena: null, merit: 500 + arena.pot.reduce((sum, { merit }) => sum + merit, 0) });
    expect(life.pills).toHaveLength(1);
  });

  it('被廢的人可能記仇，記的是同門與他的名字', () => {
    const save = winning(1);
    const name = save.life.sect!.arena!.fallen!;
    const feuds = Array.from({ length: 60 }, (_, seed) => after({ ...save, rng: seed * 7919 }, { type: 'arenaFate', way: 'cripple' }).life.feuds).filter((list) => list.length);
    expect(feuds.length).toBeGreaterThan(0);
    expect(feuds[0]).toEqual([{ sect: 'xuesha', name }]);
  });
});

describe('血稅', () => {
  it('魔道弟子每十年一次，正派與長老不用繳', () => {
    expect(titheWait(member('xuesha').life)).toBe(tithe.periodMonths - 10);
    expect(owesTithe(due('xuesha').life)).toBe(true);
    expect(owesTithe(due('lieyang').life)).toBe(false);
    expect(owesTithe(due('xuesha', 3).life)).toBe(false);
    expect(() => act(member('xuesha'), { type: 'tithe', way: 'stones' })).toThrow('還沒到');
  });

  it('可以繳靈石、氣血或壽元，階級愈高繳得愈多', () => {
    for (const rank of [0, 1, 2]) {
      const save = due('xuesha', rank);
      const bill = billOf(save.life);
      expect(after(save, { type: 'tithe', way: 'stones' }).life.stones).toBe(5000 - bill.stones);
      const bled = after(save, { type: 'tithe', way: 'blood' }).life;
      expect(bled.training.body.hp).toBeCloseTo(-0.03 * (rank + 1));
      expect(bled.sect).toMatchObject({ merit: 500 + 100 * (rank + 1), lastTithe: 400, titheNoted: -1 });
      const aged = after(save, { type: 'tithe', way: 'lifespan' }).life;
      expect(aged.lifespanMonths).toBe(60000 - 36 * (rank + 1));
      expect(aged.sect!.merit).toBe(500 + 150 * (rank + 1));
      expect(owesTithe(aged)).toBe(false);
    }
    expect(() => act(due('xuesha', 0, { stones: 0 }), { type: 'tithe', way: 'stones' })).toThrow('靈石不足');
    expect(() => act(due('xuesha', 0, { lifespanMonths: 440 }), { type: 'tithe', way: 'lifespan' })).toThrow('壽元');
  });

  it('抓正派弟子抵數，勝則免繳並添惡名，敗則仍然欠著', () => {
    const save = after(due('xuesha'), { type: 'tithe', way: 'captive' });
    expect(save.life.encounter).toMatchObject({ kind: 'tithe', deadly: false });
    expect(byId(sects, sects.find(({ disciple }) => disciple === save.life.encounter!.enemyId)!.id).faction).toBe('righteous');
    const won = fight(save, true).life;
    expect(owesTithe(won)).toBe(false);
    expect(won.infamy).toBe(tithe.captive.infamy);
    expect(owesTithe(fight(save, false).life)).toBe(true);
    expect(owesTithe(after(save, { type: 'avoid' }).life)).toBe(true);
  });

  it('抗稅勝了免繳；敗了或低頭都加倍收走，不夠的用血來抵', () => {
    const save = after(due('xuesha'), { type: 'tithe', way: 'refuse' });
    expect(save.life.encounter).toMatchObject({ kind: 'enforcer', deadly: false });
    const { stones } = billOf(save.life, tithe.enforcer.penalty);
    const won = fight(save, true).life;
    expect(won.stones).toBeGreaterThanOrEqual(5000);
    expect(owesTithe(won)).toBe(false);
    for (const life of [fight(save, false).life, after(save, { type: 'avoid' }).life]) {
      expect(life.stones).toBe(5000 - stones);
      expect(owesTithe(life)).toBe(false);
    }
    save.life.stones = 0;
    expect(after(save, { type: 'avoid' }).life).toMatchObject({ stones: 0, training: { body: { hp: -0.06 } } });
  });

  it('在山門到期時先送帳紙並打斷打坐，拖過寬限執法弟子就上門，不在山門則不會', () => {
    const save = due('xuesha');
    save.life.cultivation = 0;
    const noted = after(save, { type: 'sit', months: 12 });
    expect(noted.life).toMatchObject({ ageMonths: 401, encounter: null, sect: { titheNoted: 401 } });
    expect(noted.life.log.some(({ text }) => text === tithe.noticeText)).toBe(true);
    noted.life.sect!.titheNoted -= tithe.graceMonths;
    expect(after(noted, { type: 'rest' }).life.encounter).toMatchObject({ kind: 'enforcer' });
    const away = due('xuesha', 0, { location: 'village' });
    expect(after(away, { type: 'rest' }).life.sect!.titheNoted).toBe(-1);
  });

  it('成為長老後改為收帳，被奪位降階則從頭起算', () => {
    const save = member('xuesha', 2, { stage: 9, maxStage: 9 });
    const elder = fight(after(save, { type: 'challenge' }), true);
    expect(elder.life.sect).toMatchObject({ rank: 3, lastTithe: 400 });
    expect(elder.life.log.some(({ text }) => text === tithe.elderText)).toBe(true);
    expect(() => act(elder, { type: 'collectTithe' })).toThrow('還沒繳上來');
    elder.life.ageMonths += 500;
    const { months, stones } = cutOf(elder.life);
    expect(months).toBe(tithe.periodMonths);
    elder.life.adventure = null;
    expect(after(elder, { type: 'collectTithe' }).life.stones).toBe(elder.life.stones + stones);
    loseSeat(elder.life);
    expect(titheWait(elder.life)).toBe(tithe.periodMonths);
    expect(() => act(member('lieyang', 3), { type: 'collectTithe' })).toThrow('帳紙不是你寫的');
  });
});

describe('第 35 版存檔', () => {
  it('血稅從讀檔時起算，還沒比完的大比照舊比完', () => {
    const save = member('xuesha', 0, { tournament: 1, lastTournament: 1, encounter: { enemyId: byId(sects, 'xuesha').disciple, stage: 3, strength: 0.05, deadly: false, kind: 'tournament' } });
    const old = JSON.parse(JSON.stringify(save));
    old.version = 33;
    for (const key of ['arena', 'lastTithe', 'titheNoted']) delete old.life.sect[key];
    const now = living(parseSave(JSON.stringify(old)));
    expect(now.life.sect).toMatchObject({ arena: null, lastTithe: 400, titheNoted: -1 });
    // 血擂的試玩檔標成第 34 版，沒有人名紀錄，血稅的進度要留著
    const trial = JSON.parse(JSON.stringify(member('xuesha')));
    trial.version = 34;
    trial.life.sect.lastTithe = 321;
    delete trial.life.metNames;
    delete trial.meta.pastNames;
    expect(living(parseSave(JSON.stringify(trial))).life).toMatchObject({ metNames: [trial.life.name], sect: { lastTithe: 321 } });
    expect(after(now, { type: 'avoid' }).life).toMatchObject({ tournament: null, encounter: null });
    now.life.sect!.arena = { wins: 9, merit: 0, stones: 0, months: 0, health: 1, fallen: null };
    expect(() => parseSave(JSON.stringify(now))).toThrow('arena');
  });
});
