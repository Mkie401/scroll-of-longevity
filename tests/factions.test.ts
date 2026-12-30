import { describe, expect, it } from 'vitest';
import { meetAdventure, isEligible } from '../src/core/adventure';
import { adventures, byId, factionRules, missions, ranks, sects } from '../src/core/data';
import { addFeud, addInfamy, canAscend, closeWrit, holderOf, infamyName, infamyReward, stirUsurper, whyNoWrit } from '../src/core/demonic';
import { atone, offenseOf, stipendOf, stirCliff } from '../src/core/discipline';
import { act, type Action } from '../src/core/game';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { canPromote, freshStanding } from '../src/core/sect';
import { formCircle } from '../src/core/circle';
import { missionMerit, rollSectEnemy } from '../src/core/sect-hall';
import { estimateWinRate } from '../src/core/travel';
import { prepareGuard } from '../src/core/tribulation';
import type { Life, LivingSave } from '../src/core/types';
import { born, collectionOf, living, search, sectTrialFile } from './helpers';

const demons = sects.filter(({ faction }) => faction === 'demonic');

/** 某一階的弟子，境界與貢獻都夠升下一階 */
function member(sect: string, rank: number, change: Partial<Life> = {}): LivingSave {
  const { element, location, skills, art } = byId(sects, sect);
  const next = ranks[rank + 1] ?? ranks[rank]!;
  const save = born(1, {
    attributes: { insight: 5, mood: 5, luck: 5 }, originId: 'martial', flags: [], lifespanMonths: 60000, ageMonths: 400, stage: next.minStage, maxStage: next.minStage,
    stones: 5000, roots: [element ?? 'fire'], location, knownSkills: [...skills], knownArts: [art],
    sect: { id: sect, rank, merit: 500, totalMerit: next.merit, joinedAge: 200, ...freshStanding() },
  });
  save.life.loadout.skills = [];
  if (rank > 0) {
    formCircle(save.life, new Rng(1));
    save.life.flags.push('mentor:hermit');
  }
  Object.assign(save.life, change);
  return save;
}

const after = (save: LivingSave, action: Action): LivingSave => living(act(save, action).save);
/** 把眼前的對手換成必勝或必敗的 */
function rigged(save: LivingSave, won: boolean): LivingSave {
  const copy = structuredClone(save);
  copy.life.encounter!.strength = won ? 0.01 : 50;
  copy.life.encounter!.deadly = won ? copy.life.encounter!.deadly : false;
  return copy;
}
const fight = (save: LivingSave, won: boolean): LivingSave => after(rigged(save, won), { type: 'fight' });

/** 領令、動身並得手，停在決定目標下場的時候 */
function atMercy(sect: string, rank: number, task: string, approach = 'force'): LivingSave {
  return fight(after(after(member(sect, rank), { type: 'takeWrit', id: task }), { type: 'pursueWrit', approach }), true);
}

describe('魔道奪位', () => {
  it('貢獻不能直接換到晉升，正派不受影響', () => {
    const save = member('wanhun', 0);
    expect(canPromote(save.life)).toBe(false);
    expect(canAscend(save.life)).toBe(true);
    expect(() => act(save, { type: 'promote' })).toThrow('還不能晉升');
    expect(canPromote(member('lieyang', 0).life)).toBe(true);
    expect(() => act(member('lieyang', 0), { type: 'challenge' })).toThrow('沒有可爭的位子');
  });

  it('正派關押同門、推舉真傳的共用劇情不會落到魔道頭上', () => {
    const inner = { stage: 6, maxStage: 6 };
    const met = (sect: string, id: string, during: 'sit' | 'circle') => {
      const save = member(sect, 1, inner);
      save.life.flags.push('rival:met');
      return isEligible(save, byId(adventures, id), { during });
    };
    for (const { id } of demons) expect([met(id, 'lostJunior', 'sit'), met(id, 'rivalSeat', 'circle')], id).toEqual([false, false]);
    expect([met('canglan', 'lostJunior', 'sit'), met('canglan', 'rivalSeat', 'circle')]).toEqual([true, true]);
  });

  it('血鬥只看境界；勝則接下位子並當場拜師，敗則身死', () => {
    const save = member('wanhun', 0);
    save.life.sect!.totalMerit = 0;
    const facing = after(save, { type: 'challenge' });
    expect(facing.life.encounter).toMatchObject({ kind: 'blood', deadly: true });
    const won = fight(facing, true).life;
    expect(won.sect).toMatchObject({ rank: 1, renown: factionRules.bloodDuel.renown });
    expect(won.adventure).toBe('chooseMentor');
    facing.life.encounter!.strength = 50;
    expect(act(facing, { type: 'fight' }).save.phase).toBe('settlement');
    save.life.stage = 3;
    expect(() => act(save, { type: 'challenge' })).toThrow('須達到');
  });

  it('對手停在門檻附近，境界愈高勝算愈大', () => {
    const early = member('wanhun', 1);
    const late = member('wanhun', 1, { stage: 8, maxStage: 8 });
    expect(holderOf(early.life).stage).toBe(6);
    expect(holderOf(late.life).stage).toBe(7);
    expect(estimateWinRate(late.life, holderOf(late.life))).toBeGreaterThanOrEqual(estimateWinRate(early.life, holderOf(early.life)));
  });

  it('退出血臺後要等兩年才能再戰', () => {
    const fled = after(after(member('wanhun', 1), { type: 'challenge' }), { type: 'avoid' });
    expect(() => act(fled, { type: 'challenge' })).toThrow('血臺未乾');
    fled.life.ageMonths += factionRules.bloodDuel.cooldownMonths;
    expect(after(fled, { type: 'challenge' }).life.encounter).not.toBeNull();
  });

  it('真傳以上每隔數年會有人奪位：守住得聲望，落敗或讓位都降一階', () => {
    const save = member('xuesha', 3, { stage: 10 });
    save.life.sect!.duty = { hall: 'elixir', since: 0, paidAt: 0, countedAt: 0, stock: 1, dispatch: null };
    expect(stirUsurper(structuredClone(save.life), new Rng(1), 1000)).toBe(true);
    save.life.sect!.lastUsurped = save.life.ageMonths - 1;
    expect(stirUsurper(save.life, new Rng(1), 1000)).toBe(false);
    save.life.sect!.lastUsurped = -1;
    stirUsurper(save.life, new Rng(1), 1000);
    expect(save.life.encounter).toMatchObject({ kind: 'usurper', stage: 9 });
    expect(fight(save, true).life.sect).toMatchObject({ rank: 3, renown: factionRules.usurpers.renown });
    expect(fight(save, false).life.sect).toMatchObject({ rank: 2, duty: null });
    expect(after(save, { type: 'avoid' }).life).toMatchObject({ encounter: null, sect: { rank: 2 } });
    expect(stirUsurper(member('lieyang', 3).life, new Rng(1), 1000)).toBe(false);
  });
});

describe('魔令', () => {
  it('貢獻達標才能領，每階各有兩道，退還扣貢獻', () => {
    const save = member('wanhun', 1);
    expect(() => act(save, { type: 'takeWrit', id: 'caravan' })).toThrow('不是給你的');
    const taken = after(save, { type: 'takeWrit', id: 'assassinate' });
    expect(byId(sects, taken.life.sect!.writ!.sect).faction).toBe('righteous');
    expect(parseSave(JSON.stringify(taken))).toEqual(taken);
    expect(after(taken, { type: 'dropWrit' }).life.sect).toMatchObject({ writ: null, merit: 500 - factionRules.writs.dropMerit });
    save.life.sect!.totalMerit = 0;
    expect(whyNoWrit(save.life)).toContain('累計貢獻');
    for (const rank of [0, 1, 2]) expect(factionRules.writs.tasks.filter((task) => task.rank === rank)).toHaveLength(2);
  });

  it('六個魔宗都能走完三階，三種下場都會晉升，文案不留代號', () => {
    for (const { id } of demons) {
      for (const task of factionRules.writs.tasks) {
        const save = atMercy(id, task.rank, task.id);
        expect(save.life.adventure).toBe(`writ_${id}`);
        for (let index = 0; index < 3; index++) {
          const { save: done, story } = act(save, { type: 'choose', index });
          expect(living(done).life.sect).toMatchObject({ rank: task.rank + 1, writ: null });
          expect(story!.text + living(done).life.log.map(({ text }) => text).join('')).not.toMatch(/[{}]|undefined/);
          expect(parseSave(JSON.stringify(done))).toEqual(done);
        }
      }
    }
  });

  it('了結增加惡名並結仇，放過則不增惡名、日後有人還情', () => {
    const save = atMercy('canjian', 1, 'assassinate');
    const killed = after(save, { type: 'choose', index: 0 }).life;
    expect(killed.infamy).toBe(factionRules.writs.infamy[1]);
    expect(killed.feuds).toHaveLength(1);
    const spared = after(save, { type: 'choose', index: 2 });
    expect(spared.life).toMatchObject({ infamy: 0, feuds: [] });
    expect(spared.life.flags).toContain('spared');
    spared.life.location = 'village';
    expect(isEligible(spared, byId(adventures, 'oldDebt'))).toBe(true);
    expect(after(save, { type: 'choose', index: 1 }).life.infamy).toBeGreaterThan(killed.infamy);
  });

  it('放過的事有機率被查出', () => {
    const caught = search((seed) => {
      const { life } = atMercy('canjian', 1, 'assassinate');
      const notes = closeWrit(life, new Rng(seed), { type: 'writ', infamy: 0, feud: false, spared: true });
      return notes.includes(factionRules.writs.spare.text) ? life : undefined;
    });
    expect(caught.sect!.merit).toBeLessThan(500);
  });

  it('偷襲先傷對手，被察覺則先傷自己；設局花靈石並削弱對手', () => {
    const taken = after(member('hehuan', 1), { type: 'takeWrit', id: 'assassinate' });
    const ambush = (spotted: boolean) => search((seed) => {
      const { encounter } = after({ ...taken, rng: seed }, { type: 'pursueWrit', approach: 'ambush' }).life;
      return Boolean(encounter!.ownHealth) === spotted ? encounter! : undefined;
    });
    expect(ambush(false)).toMatchObject({ foeHealth: 0.72 });
    expect(ambush(true).foeHealth).toBeUndefined();
    const schemed = after(taken, { type: 'pursueWrit', approach: 'scheme' }).life;
    expect(schemed.stones).toBeLessThan(taken.life.stones);
    expect(schemed.encounter!.strength).toBeLessThan(1);
    taken.life.stones = 0;
    expect(() => act(taken, { type: 'pursueWrit', approach: 'scheme' })).toThrow('靈石不足');
  });

  it('設局後可能有同門搶功：勝則照常了結，讓出則魔令作廢', () => {
    const taken = after(member('hehuan', 1), { type: 'takeWrit', id: 'assassinate' });
    const claimed = search((seed) => {
      const save = fight(after({ ...taken, rng: seed }, { type: 'pursueWrit', approach: 'scheme' }), true);
      return save.life.encounter?.kind === 'writClaim' ? save : undefined;
    });
    expect(fight(claimed, true).life.adventure).toBe('writ_hehuan');
    for (const lost of [fight(claimed, false), after(claimed, { type: 'avoid' })]) expect(lost.life.sect).toMatchObject({ rank: 1, writ: null });
  });

  it('失手交回令牌：盜功會被追殺，暗殺會結仇；得手的盜功學會一門技法', () => {
    const facing = (task: string) => after(after(member('wuxiang', 1), { type: 'takeWrit', id: task }), { type: 'pursueWrit', approach: 'force' });
    expect(fight(facing('infiltrate'), false).life).toMatchObject({ pursuit: { huntersLeft: 3 }, sect: { rank: 1, writ: null } });
    expect(fight(facing('assassinate'), false).life.feuds).toHaveLength(1);
    const thief = search((seed) => {
      const taken = after({ ...member('wuxiang', 1, { roots: ['metal', 'wood', 'water', 'fire', 'earth'] }), rng: seed }, { type: 'takeWrit', id: 'infiltrate' });
      const { life } = fight(after(taken, { type: 'pursueWrit', approach: 'force' }), true);
      return life.knownSkills.length > taken.life.knownSkills.length ? life : undefined;
    });
    expect(thief.adventure).toBe('writ_wuxiang');
  });
});

describe('惡名與仇家', () => {
  it('惡名有上限與稱號，提高魔道的報酬與被正派找上的機會', () => {
    const { life } = member('wanhun', 1);
    const calm = missionMerit(life, byId(missions, 'prey'));
    const met = () => Array.from({ length: 400 }, (_, seed) => rollSectEnemy(life, new Rng(seed))).filter(Boolean).length;
    const before = met();
    expect(infamyName(life)).toBe('無名之輩');
    addInfamy(life, 500);
    expect(life.infamy).toBe(factionRules.infamy.max);
    expect(infamyName(life)).toBe('人人得誅');
    expect(missionMerit(life, byId(missions, 'prey'))).toBeGreaterThan(calm);
    expect(met()).toBeGreaterThan(before);
    expect(infamyReward({ ...member('lieyang', 1).life, infamy: 100 })).toBe(1);
  });

  it('仇家會找上門，擊敗後了結', () => {
    const save = member('wanhun', 1, { location: 'village' });
    addFeud(save.life, new Rng(1), 'taibai');
    save.life.encounter = search((seed) => {
      const foe = rollSectEnemy(save.life, new Rng(seed));
      return foe?.kind === 'feud' ? foe : undefined;
    });
    expect(save.life.encounter).toMatchObject({ enemyId: byId(sects, 'taibai').disciple, deadly: true });
    expect(fight(save, true).life.feuds).toEqual([]);
    for (let i = 0; i < 9; i++) addFeud(save.life, new Rng(i), 'taibai');
    expect(save.life.feuds).toHaveLength(factionRules.feuds.max);
  });

  it('正派與魔道的差事完全分開，各階都有事可做，報酬相當', () => {
    const jobs = (side: string, rank: number) => missions.filter(({ faction, minRank, maxRank }) => faction === side && minRank <= rank && rank <= maxRank);
    expect(missions.every(({ faction }) => faction)).toBe(true);
    for (const rank of [0, 1, 2]) {
      const best = (side: string) => Math.max(...jobs(side, rank).map(({ merit }) => merit));
      expect(jobs('demonic', rank).length, `${rank}`).toBeGreaterThanOrEqual(3);
      expect(best('demonic')).toBeGreaterThanOrEqual(best('righteous'));
    }
    for (const id of ['archive', 'patrol']) expect(() => act(member('xuesha', 0), { type: 'mission', id })).toThrow('沒有這件差事');
    expect(fight(after(member('xuesha', 0), { type: 'mission', id: 'tribute' }), true).life).toMatchObject({ infamy: 1, sect: { merit: 518 } });
  });

  it('劫掠只有魔道有，除患只有正派有', () => {
    expect(() => act(member('lieyang', 1), { type: 'mission', id: 'raid' })).toThrow('沒有這件差事');
    expect(() => act(member('wanhun', 1), { type: 'mission', id: 'hunt' })).toThrow('沒有這件差事');
    expect(fight(after(member('wanhun', 1), { type: 'mission', id: 'raid' }), true).life.infamy).toBe(2);
  });

  it('惡名夠高才有人找上門', () => {
    const save = member('wanhun', 1, { location: 'village' });
    const market = byId(adventures, 'nightMarket');
    expect(isEligible(save, market)).toBe(false);
    save.life.infamy = 20;
    expect(isEligible(save, market)).toBe(true);
  });
});

describe('正派的門規與庇護', () => {
  it('月俸依階級按月累積，領過後重新計算，魔宗不發', () => {
    const save = member('lieyang', 1);
    expect(stipendOf(save.life).months).toBe(factionRules.stipend.capMonths);
    const paid = after(save, { type: 'stipend' });
    expect(paid.life.stones).toBe(save.life.stones + stipendOf(save.life).stones);
    expect(paid.life.cultivation).toBeGreaterThan(save.life.cultivation);
    expect(() => act(paid, { type: 'stipend' })).toThrow('還沒到');
    expect(() => act(member('wanhun', 1), { type: 'stipend' })).toThrow('魔宗不發');
  });

  it('被追殺或仇家逼上門時，正派可付貢獻退回山門', () => {
    const save = member('lieyang', 1, { location: 'village', pursuit: { sect: 'wanhun', huntersLeft: 2 } });
    save.life.encounter = { enemyId: byId(sects, 'wanhun').disciple, stage: 5, strength: 1, deadly: true, kind: 'pursuit' };
    const home = after(save, { type: 'refuge' }).life;
    expect(home).toMatchObject({ encounter: null, pursuit: null, location: 'lieyang', sect: { merit: 500 - factionRules.refuge.merit[1]! } });
    save.life.sect!.merit = 0;
    expect(() => act(save, { type: 'refuge' })).toThrow('貢獻不足');
    save.life.encounter.deadly = false;
    expect(() => act(save, { type: 'refuge' })).toThrow('不能退回');
    const demon = member('wanhun', 1, { location: 'village', encounter: { ...save.life.encounter, deadly: true } });
    expect(() => act(demon, { type: 'refuge' })).toThrow('不能退回');
  });

  it('傷害凡人、修魔功或身帶魔氣會上思過崖，罰過就了結', () => {
    const { life } = member('lieyang', 1);
    expect(offenseOf(life)).toBeNull();
    const [skill] = byId(sects, 'wanhun').skills;
    life.knownSkills.push(skill!);
    life.loadout.skills = [skill!];
    expect(offenseOf(life)).toContain('私修魔道');
    expect(offenseOf({ ...life, crossSkill: skill! })).toBeNull();
    life.flags.push('slaughter', 'demon');
    atone(life, new Rng(1));
    expect(offenseOf(life)).toBeNull();
    expect(life.loadout.skills).toEqual([]);
    expect(offenseOf(member('wanhun', 1, { flags: ['slaughter'] }).life)).toBeNull();
  });

  it('面壁花去半年到三年', () => {
    const save = member('lieyang', 1);
    save.life.flags.push('slaughter');
    expect(stirCliff(save, new Rng(1), 1000)).toBe(true);
    for (const index of [0, 1]) {
      const { life } = after(save, { type: 'choose', index });
      const months = life.ageMonths - save.life.ageMonths;
      expect(months).toBeGreaterThanOrEqual(6);
      expect(months).toBeLessThanOrEqual(36);
      expect(offenseOf(life)).toBeNull();
    }
  });

  it('魔令與思過崖不會在遊歷時抽到', () => {
    const save = member('wanhun', 1, { location: 'village', infamy: 100 });
    for (let seed = 0; seed < 200; seed++) {
      const copy = structuredClone(save);
      meetAdventure(copy, new Rng(seed));
      expect(copy.life.adventure ?? '').not.toMatch(/^writ_|^cliff$/);
    }
  });

  it('前兩份試玩檔的存檔補上缺的欄位', () => {
    const save = member('wanhun', 1);
    // 血稅從讀檔的這一刻起算
    save.life.sect!.lastTithe = save.life.ageMonths;
    expect(living(parseSave(sectTrialFile(save, ['infamy', 'feuds'], ['writ', 'lastDuel', 'lastUsurped', 'lastStipend'])))).toEqual({ ...save, meta: { ...save.meta, collection: collectionOf(save.life) } });
    save.life.sect!.writ = { task: 'nothing', sect: 'taibai', name: '甲', approach: null };
    expect(() => parseSave(JSON.stringify(save))).toThrow('nothing');
  });
});

describe('魔宗宗主', () => {
  const texts = ({ life }: LivingSave) => life.log.map(({ text }) => text);

  it('每次晉升都在鐘聲之後留下該階的一句', () => {
    for (const { id, leader } of demons) {
      for (const rank of [0, 1, 2]) {
        const log = texts(fight(after(member(id, rank), { type: 'challenge' }), true));
        const bell = log.findIndex((text) => text.startsWith('鐘聲三響'));
        expect(bell).toBeGreaterThanOrEqual(0);
        expect(log[bell + 1]).toBe(leader!.promotionLines[rank + 1]);
      }
    }
  });

  it('叛門時留下宗主最後的表態，沒有宗主的宗門照舊', () => {
    for (const { id, leader } of demons) {
      expect(texts(after(member(id, 1), { type: 'leaveSect', way: 'betray' })).at(-1)).toBe(leader!.leaveLine);
    }
    expect(texts(after(member('canglan', 1), { type: 'leaveSect', way: 'betray' })).at(-1)).toContain('追殺令');
  });

  it('立護道大陣時宗主表態，花費也寫在同一則', () => {
    const guarded = (id: string) => {
      const save = member(id, 3, { stage: 21, maxStage: 21 });
      save.life.sect!.merit = 9000;
      prepareGuard(save.life, 'sect');
      return texts(save).at(-1)!;
    };
    for (const { id, leader } of demons) {
      expect(guarded(id)).toContain('貢獻 -');
      expect(guarded(id).endsWith(leader!.guardLine)).toBe(true);
    }
    expect(guarded('lieyang')).not.toContain('undefined');
  });

  it('元嬰真傳才會遇上自家宗主，兩個選項都能走完', () => {
    for (const { id, leader } of demons) {
      const own = adventures.find((a) => a.id === `leader${id[0]!.toUpperCase()}${id.slice(1)}`)!;
      expect(own.speaker).toBe(leader!.name);
      const ready = member(id, 2, { stage: 9, maxStage: 9 });
      expect(isEligible(ready, own, { during: 'sit' })).toBe(true);
      expect(isEligible(member(id, 2, { stage: 8, maxStage: 8 }), own, { during: 'sit' })).toBe(false);
      expect(isEligible(member(id, 1, { stage: 9, maxStage: 9 }), own, { during: 'sit' })).toBe(false);
      for (const other of demons.filter((sect) => sect.id !== id)) {
        expect(isEligible(member(other.id, 2, { stage: 9, maxStage: 9 }), own, { during: 'sit' })).toBe(false);
      }
      own.choices!.forEach(({ outcomes }, index) => {
        const { life } = after(member(id, 2, { stage: 9, maxStage: 9, adventure: own.id }), { type: 'choose', index });
        expect(life.adventure).toBeNull();
        for (const effect of outcomes[0]!.effects) if (effect.type === 'flag') expect(life.flags).toContain(effect.id);
      });
    }
  });
});
