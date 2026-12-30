import { describe, expect, it } from 'vitest';
import { begin, chooseOption, isEligible } from '../src/core/adventure';
import { canUseSkill } from '../src/core/arts';
import { attemptBreakthrough, previewBreakthrough } from '../src/core/breakthrough';
import { simulateBattle } from '../src/core/battle';
import { adventures, arts, balance, byId, clues, commons, consequences, enemies, gearItems, locations, origins, ranks, sects, skills } from '../src/core/data';
import { playerFighter } from '../src/core/fighter';
import { act, newSave } from '../src/core/game';
import { coreParts } from '../src/core/golden-core';
import { demonFighter } from '../src/core/inner-demon';
import { auraOf, monthlyGain, requirementOf, rootGrade, rootMultiplier, rootName } from '../src/core/life';
import { originPrice, specialChance, specialOrigins } from '../src/core/origins';
import { applyEffects, inflict, learnableSkills, whyUseless } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { whyCannotUse } from '../src/core/facility';
import { canPromote, fitsSect, freshStanding, rankMerit, rankStage, whyCannotJoin } from '../src/core/sect';
import { avoidEncounter, fightEncounter, travel } from '../src/core/travel';
import type { Life, LivingSave, Save } from '../src/core/types';
import { born, living, run, search } from './helpers';

const calm = { insight: 5, mood: 5, luck: 5 };
/** 指定出身的一世，屬性固定 */
const as = (originId: string, change: Partial<Life> = {}, seed = 1): LivingSave =>
  born(seed, { originId, attributes: { ...calm }, lifespanMonths: 9000, ...change });
/** 沒有靈根的一世 */
const mortal = (change: Partial<Life> = {}, seed = 1): LivingSave => as('farmer', {
  roots: [], knownArts: ['piledriving'], knownSkills: ['crushingFist'], loadout: { art: 'piledriving', second: null, formation: null, domain: null, skills: ['crushingFist'], conditions: {} }, ...change,
}, seed);
const birth = (save: Save): LivingSave => living(run(save, { type: 'reincarnate' }));
const destined = (id: string, seed = 1): LivingSave => {
  const save = newSave(seed);
  save.meta.destined = { id, paid: 0 };
  return birth(save);
};

describe('特殊出身的取得', () => {
  it('偶爾會隨機遇上，觸類旁通提高機率', () => {
    const count = (upgrades: Record<string, number>) => Array.from({ length: 4000 }, (_, seed) => {
      const save = newSave(seed * 31);
      save.meta.upgrades = upgrades;
      return birth(save).life.originId;
    }).filter((id) => byId(origins, id).special).length / 4000;
    expect(Math.abs(count({}) - specialChance({}))).toBeLessThan(0.02);
    expect(specialChance({ upgrades: { upg_broad_destiny: 2 } }) / specialChance({})).toBeCloseTo(1.35);
  });

  it('以輪迴點指定，改選或取消都全額退還，投胎後用掉', () => {
    const save = newSave(1);
    save.meta.points = 45;
    const pick = (id: string) => ({ type: 'destineOrigin', id }) as const;
    expect(() => act(save, pick('farmer'))).toThrow('只有特殊出身');
    const chosen = run(save, pick('reincarnator'));
    expect(chosen.meta).toMatchObject({ points: 5, destined: { id: 'reincarnator', paid: 40 } });
    const changed = run(chosen, pick('halfYao'));
    expect(changed.meta).toMatchObject({ points: 20, destined: { id: 'halfYao', paid: 25 } });
    expect(run(changed, pick('halfYao')).meta).toMatchObject({ points: 45, destined: null });
    const alive = birth(changed);
    expect(alive.life.originId).toBe('halfYao');
    expect(alive.meta.destined).toBeNull();
    save.meta.points = 10;
    expect(() => act(save, pick('halfYao'))).toThrow('輪迴點數不足');
    save.meta.upgrades = { upg_broad_destiny: 2 };
    expect(originPrice(save.meta, byId(origins, 'reincarnator'))).toBe(28);
  });

  it('第 17 版存檔補上欄位；指定的只能是特殊出身', () => {
    const old = JSON.parse(JSON.stringify(born(1)));
    old.version = 17;
    delete old.meta.destined;
    expect(parseSave(JSON.stringify(old)).meta.destined).toBeNull();
    const save = newSave(1);
    save.meta.destined = { id: 'farmer', paid: 0 };
    expect(() => parseSave(JSON.stringify(save))).toThrow('destined');
  });

  it('每種特殊出身都生得出來，存檔讀得回來', () => {
    expect(specialOrigins).toHaveLength(6);
    for (const { id } of specialOrigins) {
      const save = destined(id);
      expect(save.life.originId).toBe(id);
      expect(parseSave(JSON.stringify(save))).toEqual(save);
    }
  });
});

describe('轉世大能', () => {
  it('自帶秘境功法；只有練氣期修為加快；心魔較強', () => {
    const { life } = destined('reincarnator');
    expect(byId(arts, life.loadout.art!).secret).toBe(true);
    const ratio = (stage: number) => monthlyGain(as('reincarnator', { stage }).life) / monthlyGain(as('orphan', { stage }).life);
    expect(ratio(0)).toBeCloseTo(1.6);
    expect(ratio(3)).toBeCloseTo(1);
    expect(demonFighter(as('reincarnator', { stage: 6 }).life).stats.hp).toBeGreaterThan(demonFighter(as('orphan', { stage: 6 }).life).stats.hp);
  });

  it('金丹與元嬰各有一次前世仇家，拖到中期就躲不掉，打坐也會找上門', () => {
    for (const [stage, id] of [[7, 'nemesisGolden'], [10, 'nemesisNascent']] as const) {
      for (const action of [{ type: 'travel' }, { type: 'sit', months: 12 }] as const) {
        const met = living(act(as('reincarnator', { stage, location: 'coldPass' }), action).save);
        expect(met.life.adventure).toBe(id);
        const facing = living(run(met, { type: 'choose', index: 0 }));
        expect(facing.life.encounter).toMatchObject({ enemyId: 'nemesis', deadly: true });
        facing.life.encounter = null;
        expect(isEligible(facing, byId(adventures, id), { during: 'fate' })).toBe(false);
      }
    }
    expect(living(act(as('orphan', { stage: 7 }), { type: 'sit', months: 12 }).save).life.adventure).not.toBe('nemesisGolden');
  });

  it('不論怎麼選都是死鬥', () => {
    for (const { id, choices } of adventures.filter(({ during }) => during === 'fate')) {
      for (const { outcomes } of choices!) for (const { effects } of outcomes) expect(effects.some((e) => e.type === 'fight' && e.deadly), id).toBe(true);
    }
  });
});

describe('魔種寄生', () => {
  it('氣血跌破門檻時爆發一次，與體質的神通並存', () => {
    const { life } = as('demonSeed', { stage: 6, physique: 'innateSword' });
    const fighter = playerFighter(life);
    expect(fighter.innates!.map(({ skill }) => skill.id)).toContain('demonBurst');
    expect(fighter.innates).toHaveLength(2);
    const strong = { ...playerFighter(as('orphan', { stage: 7 }).life), name: '對手' };
    const bursts = Array.from({ length: 20 }, (_, seed) => simulateBattle(fighter, strong, new Rng(seed)).rounds
      .flatMap(({ lines }) => lines).filter(({ action }) => action.type === 'skill' && action.skillId === 'demonBurst').length);
    expect(Math.max(...bursts)).toBe(1);
  });

  it('突破失敗更常走火入魔，正派晉升要更多貢獻，魔道不受影響', () => {
    const deviated = (originId: string) => Array.from({ length: 1500 }, (_, seed) => {
      const save = as(originId, { stage: 4, roots: ['fire', 'wood', 'earth'] });
      save.life.cultivation = requirementOf(save.life);
      return attemptBreakthrough(save, new Rng(seed)).consequence?.id;
    }).filter((id) => id === 'deviation').length;
    expect(deviated('demonSeed')).toBeGreaterThan(deviated('orphan') * 2);
    const { life } = as('demonSeed');
    expect(rankMerit(life, byId(sects, 'jingang'), ranks[1]!)).toBe(156);
    expect(rankMerit(life, byId(sects, 'canjian'), ranks[1]!)).toBe(120);
  });
});

describe('天機之子', () => {
  it('壽元少十五到二十年；逃離死鬥不損修為', () => {
    const short = Array.from({ length: 60 }, (_, seed) => destined('heavenChild', seed).life).filter((l) => l.roots.length).map((l) => 100 - l.lifespanMonths / 12);
    expect(Math.min(...short)).toBe(15);
    expect(Math.max(...short)).toBe(20);
    const encounter = { enemyId: 'bandit', stage: 1, strength: 1, deadly: true };
    const flee = (originId: string) => {
      const save = as(originId, { cultivation: 50, encounter });
      avoidEncounter(save, new Rng(1));
      return save.life.cultivation;
    };
    expect(flee('heavenChild')).toBe(50);
    expect(flee('orphan')).toBeLessThan(50);
  });
});

/** 某個選項得到較好結果的比例；第一個結果是看屬性的那個 */
function fortune(originId: string, id: string, location: string): number {
  const { text } = byId(adventures, id).choices![0]!.outcomes[0]!;
  let good = 0;
  for (let seed = 0; seed < 1200; seed++) {
    const save = as(originId, { adventure: id, location, stage: 6 });
    if (chooseOption(save, new Rng(seed), 0).story.text === text) good += 1;
  }
  return good / 1200;
}

describe('奇遇檢定', () => {
  it('天機之子處處偏向吉兆，上古遺族只在遺跡', () => {
    expect(fortune('heavenChild', 'facelessStatue', 'caves')).toBeGreaterThan(fortune('orphan', 'facelessStatue', 'caves') + 0.05);
    expect(fortune('ancientClan', 'facelessStatue', 'caves')).toBeGreaterThan(fortune('orphan', 'facelessStatue', 'caves') + 0.05);
    expect(Math.abs(fortune('ancientClan', 'nameOnStele', 'village') - fortune('orphan', 'nameOnStele', 'village'))).toBeLessThan(0.05);
  });
});

describe('仙人遺骨', () => {
  it('第一次得到殘缺碑文，已經有的不重複計點', () => {
    const save = destined('immortalBone');
    expect(save.meta.clues).toEqual(['stele']);
    expect(save.life.clues).toEqual(['stele']);
    const again = newSave(2);
    again.meta.clues = ['stele'];
    again.meta.destined = { id: 'immortalBone', paid: 0 };
    expect(birth(again).life.clues).toEqual([]);
  });

  it('五座秘境各有一段隱藏敘事，別的出身看不到', () => {
    for (const { id, minStage } of locations.filter(({ kind, sealed }) => kind === 'secretRealm' && !sealed)) {
      const enter = (originId: string) => act(as(originId, { location: id, stage: minStage, maxStage: minStage }), { type: 'delve' });
      const { save, story } = enter('immortalBone');
      expect(story?.name, id).toContain('遺骨');
      expect(living(save).life.delve, id).not.toBeNull();
      expect(enter('orphan').story, id).toBeUndefined();
    }
  });

  it('遊歷更容易遇上劫修死鬥', () => {
    const robbed = (originId: string) => Array.from({ length: 3000 }, (_, seed) => {
      const save = as(originId, { location: 'qixia', stage: 4 });
      travel(save, new Rng(seed));
      return save.life.encounter;
    }).filter((e) => e?.deadly && e.enemyId === 'bandit').length;
    expect(robbed('orphan')).toBe(0);
    expect(robbed('immortalBone')).toBeGreaterThan(10);
  });
});

describe('人妖混血', () => {
  it('妖獸有時不動手，甚至另有際遇；人不會放行', () => {
    const outcomes = Array.from({ length: 800 }, (_, seed) => {
      const save = as('halfYao', { location: 'beasts', stage: 7 });
      travel(save, new Rng(seed));
      return save.life;
    });
    expect(outcomes.some(({ adventure }) => adventure && byId(adventures, adventure).during === 'kin')).toBe(true);
    const met = (originId: string) => Array.from({ length: 800 }, (_, seed) => {
      const save = as(originId, { location: 'beasts', stage: 7 });
      travel(save, new Rng(seed));
      return save.life.encounter;
    }).filter((e) => e && byId(enemies, e.enemyId).kind === 'beast').length;
    expect(met('halfYao') / met('orphan')).toBeCloseTo(0.65, 1);
  });

  it('正派入門與晉升都高一個小階段，貢獻也較多；魔道照常', () => {
    const { life } = as('halfYao', { stage: 3 });
    expect(whyCannotJoin(life, byId(sects, 'jingang'))).toContain('戒備');
    expect(whyCannotJoin(life, byId(sects, 'canjian'))).toBeNull();
    expect(whyCannotJoin({ ...life, stage: 4 }, byId(sects, 'jingang'))).toBeNull();
    expect(rankStage(life, byId(sects, 'jingang'), ranks[2]!)).toBe(ranks[2]!.minStage + 1);
    const inside = (stage: number, totalMerit: number) => canPromote({ ...life, stage, sect: { id: 'jingang', rank: 0, merit: 0, totalMerit, joinedAge: 200, ...freshStanding() } });
    expect([inside(4, 200), inside(5, 149), inside(5, 150)]).toEqual([false, false, true]);
    // 還進不去時，執事不會來邀人
    const fire = { ...life, roots: ['fire'] };
    expect(fitsSect(fire, { sect: 'recruitable' } as never)).toBe(false);
    expect(fitsSect({ ...fire, stage: 1 }, { sect: 'recruitable' } as never)).toBe(true);
    expect(fitsSect({ ...fire, stage: 4 }, { sect: 'recruitable' } as never)).toBe(true);
  });
});

describe('上古遺族', () => {
  it('用古姓，帶著一件靈寶；靈寶與陣法較強，其他裝備不變', () => {
    const { life } = destined('ancientClan');
    expect(byId(origins, 'ancientClan').surnames).toContain(life.name[0]);
    expect(byId(gearItems, life.gear.worn.treasure!).tier).toBe(0);
    const passives = (originId: string) => playerFighter(as(originId, {
      stage: 6, heirlooms: ['swordArray'], loadout: { art: null, second: null, formation: 'swordArray', domain: null, skills: [], conditions: {} },
      gear: { owned: ['jade', 'x'], worn: { sword: null, robe: null, treasure: gearItems.find(({ name }) => name === '山河圖')!.id } },
    }).life).passives;
    const damage = (originId: string) => passives(originId).reduce((sum, p) => sum + (p.damage ?? 0), 0);
    expect(damage('ancientClan') - damage('orphan')).toBeCloseTo(0.08 * 0.4);
    const array = (originId: string) => passives(originId).find((p) => p.formation)!.formation!;
    expect(array('ancientClan')).toMatchObject({ start: 3, max: 9 });
    expect(array('ancientClan').power).toBeCloseTo(array('orphan').power * 1.4);
  });
});

describe('無靈根', () => {
  it('極少自然出現；凡軀求道必定如此，自帶體修功法與技法', () => {
    const rare = Array.from({ length: 4000 }, (_, seed) => birth(newSave(seed)).life).filter(({ roots }) => !roots.length).length;
    expect(rare).toBeGreaterThan(0);
    expect(rare).toBeLessThan(100);
    for (let seed = 0; seed < 60; seed++) {
      const save = newSave(seed);
      Object.assign(save.meta, { scenarios: ['scn_mortal_body'], scenariosOn: ['scn_mortal_body'] });
      const alive = birth(save);
      expect(alive.life).toMatchObject({ roots: [], loadout: { art: 'piledriving' } });
      expect(alive.life.knownSkills).toContain('crushingFist');
      expect(alive.life.sect && byId(sects, alive.life.sect.id).element).toBeNull();
      expect(parseSave(JSON.stringify(alive))).toEqual(alive);
    }
    expect(rootName({ roots: [], graft: null, heavenly: false })).toBe('無靈根');
    expect(rootGrade([]).id).toBe('none');
  });

  it('與殘軀問道同開也能起步', () => {
    for (let seed = 0; seed < 30; seed++) {
      const save = newSave(seed);
      Object.assign(save.meta, { scenarios: ['scn_mortal_body', 'scn_broken_vessel'], scenariosOn: ['scn_mortal_body', 'scn_broken_vessel'] });
      const { life } = birth(save);
      expect(life.loadout.skills.every((id) => canUseSkill(life, byId(skills, id)))).toBe(true);
      expect(life.loadout.skills.length).toBeGreaterThan(0);
    }
  });

  it('打坐、丹藥、奇遇與設施都不增長修為，築基後也不會自己增長', () => {
    const save = mortal({ stage: 9 });
    expect(() => act(save, { type: 'sit', months: 12 })).toThrow('打坐無益');
    expect(() => act(save, { type: 'sitUntilFull' })).toThrow('打坐無益');
    expect(living(act(save, { type: 'rest' }).save).life.cultivation).toBe(0);
    const { notes } = applyEffects(save, new Rng(1), [{ type: 'cultivation', months: 8 }]);
    expect(save.life.cultivation).toBe(0);
    expect(notes).toEqual(['沒有靈根，留不住這份修為']);
    expect(whyUseless(save.life, [{ type: 'cultivation', months: 8 }])).toContain('沒有靈根');
    const inside = mortal({ stage: 9, location: 'jingang', stones: 9999, sect: { id: 'jingang', rank: 3, merit: 9000, totalMerit: 9000, joinedAge: 200, ...freshStanding() } });
    expect(auraOf(inside.life)).toBe(1);
    for (const option of commons.filter(({ effect }) => ['vein', 'lecture', 'retreat'].includes(effect.type))) expect(whyCannotUse(inside.life, option), option.label).toContain('沒有靈根');
  });

  it('打贏才有修為，以戰養道的加成打折；修為滿後勝場抵沉澱', () => {
    const win = (change: Partial<Life> = {}, scenarios: string[] = []) => {
      const save = mortal({ stage: 3, scenarios, ...change });
      save.life.encounter = { enemyId: 'bandit', stage: 3, strength: 0.05, deadly: false };
      expect(fightEncounter(save, new Rng(2)).report.winner).toBe('player');
      return save.life;
    };
    const plain = win().cultivation;
    expect(plain).toBeGreaterThan(0);
    expect(win({}, ['scn_battle_cultivation']).cultivation / plain).toBeCloseTo(1 + balance.rootless.battlePathShare);
    const full = requirementOf(mortal({ stage: 3 }).life);
    expect(win().settledMonths).toBe(0);
    expect(win({ cultivation: full }).settledMonths).toBe(balance.rootless.settlePerWin);
    expect([0, 3, 6, 9, 12, 15, 18, 21].map((stage) => rootMultiplier(mortal({ stage }).life))).toEqual(balance.rootless.winGain);
  });

  it('打坐途中的事改在靜養時遇到，只得修為的感悟不會出現', () => {
    let met = 0;
    for (let seed = 0; seed < 300; seed++) {
      const { save, story } = act(mortal({ stage: 0 }, seed), { type: 'rest' });
      if (story || living(save).life.adventure) met += 1;
    }
    expect(met).toBeGreaterThan(5);
    const idle = adventures.filter(({ outcomes }) => outcomes?.every(({ effects }) => effects.length && effects.every(({ type }) => type === 'cultivation')));
    expect(idle.length).toBeGreaterThan(0);
    for (const a of idle) expect(isEligible(mortal({ stage: a.minStage ?? 0 }), a, { during: a.during, satMonths: 999 }), a.name).toBe(false);
  });

  it('癱瘓與筋脈俱損的人仍有靈根，照常打坐', () => {
    for (const id of ['paralysis', 'severed']) {
      const save = as('farmer', { roots: ['fire'], afflictions: [{ id }] });
      expect(living(act(save, { type: 'sit', months: 1 }).save).life.cultivation).toBeGreaterThan(0);
    }
  });

  it('只能學不拘靈根與流派的技法，只能拜入不挑靈根的宗門', () => {
    const { life } = mortal({ stage: 6, knownArts: ['piledriving', 'wuxiangArt'], loadout: { art: 'wuxiangArt', second: null, formation: null, domain: null, skills: [], conditions: {} } });
    for (const skill of skills) {
      const rooted = ['metal', 'wood', 'water', 'fire', 'earth', 'thunder', 'ice', 'poison', 'sword'].includes(skill.element) && !skill.anyRoot;
      expect(canUseSkill(life, skill), skill.name).toBe(!rooted);
    }
    expect(learnableSkills(mortal().life).map(({ id }) => id)).toEqual(['brokenSlash']);
    expect(whyUseless(mortal({ knownSkills: ['crushingFist', 'brokenSlash'] }).life, [{ type: 'skill' }])).not.toBeNull();
    for (const sect of sects) expect(whyCannotJoin(life, sect) === null, sect.name).toBe(sect.element === null);
  });

  it('不受五行相剋所制，突破失敗不會靈根受損', () => {
    const { life } = mortal({ stage: 6 });
    const fighter = { ...playerFighter(life), passives: [], skills: [{ ...byId(skills, 'crushingFist'), element: 'fire', cooldown: 0, qiCost: 0 }] };
    const foe = (element: string) => ({ ...fighter, skills: [], elements: [element] });
    const dealt = (element: string) => simulateBattle(fighter, foe(element), new Rng(3)).rounds[0]!.lines.find(({ side }) => side === 'player')!.hit!.amount;
    // 火被水剋，對沒有靈根的人來說與打木石無異
    expect(dealt('water')).toBe(dealt('thunder'));
    const { severity } = previewBreakthrough(mortal({ stage: 5 }).life);
    expect(severity.medium).toBeGreaterThan(0);
    for (let seed = 0; seed < 1500; seed++) {
      const save = mortal({ stage: 4 });
      save.life.cultivation = requirementOf(save.life);
      expect(attemptBreakthrough(save, new Rng(seed)).consequence?.id).not.toBe('rootDamage');
      expect(save.life.roots).toEqual([]);
    }
    expect(byId(consequences, 'rootDamage').tier).toBe('medium');
  });

  it('結丹看負山樁練到幾重，每重 6 分', () => {
    const base = (years: number) => coreParts(mortal({ stage: 5, artMonths: { piledriving: years * 12 } }).life)[0];
    expect(base(0)).toMatchObject({ value: 6, max: 30 });
    expect(base(70)).toMatchObject({ value: 30, max: 30 });
  });

  it('首次結嬰必定想通凡軀之證，並另計境界點數', () => {
    const { save, outcome } = search((seed) => {
      const ready = mortal({ stage: 8, maxStage: 8, attributes: { insight: 10, mood: 10, luck: 5 }, settledMonths: 30 });
      ready.life.cultivation = requirementOf(ready.life);
      const result = attemptBreakthrough(ready, new Rng(seed));
      return result.type === 'success' ? { save: ready, outcome: result } : undefined;
    });
    expect(outcome.clue).toBe('mortal');
    expect(byId(clues, 'mortal').text).toContain('這片天根本不在乎一個不曾借過靈氣的凡人');
    const settled = run(save, { type: 'retire' });
    if (settled.phase !== 'settlement') throw new Error('尚未結算');
    expect(settled.settlement.lines.filter(({ label }) => label.startsWith('無靈根首次')).map(({ points }) => points)).toEqual([2, 3, 5]);
    expect(parseSave(JSON.stringify(settled)).phase).toBe('settlement');
  });

  it('受傷與奇遇照常', () => {
    const save = mortal({ stage: 6, location: 'caves', originId: 'ancientClan' });
    expect(inflict(save, new Rng(1), 'meridian')).toContain('經脈受損');
    begin(save, new Rng(1), byId(adventures, 'clanDoor'));
    expect(() => chooseOption(save, new Rng(1), 0)).not.toThrow();
  });
});
