import { describe, expect, it } from 'vitest';
import { freshStanding } from '../src/core/sect';
import { isEligible } from '../src/core/adventure';
import { adventureCategories, adventures, arts, byId, consequences, enemies, goods, locations, map, realms, spoils, type Effect } from '../src/core/data';
import { act } from '../src/core/game';
import { LAST_STAGE, realmIndex, requiredCultivation, stageName, stageRange } from '../src/core/stages';
import { gapReward } from '../src/core/travel';
import { monthlyGain } from '../src/core/life';
import { foesMet, threatOf, travelMonths } from '../src/core/map';
import type { Life, LivingSave } from '../src/core/types';
import { born, living, run, search } from './helpers';

const calm = { attributes: { insight: 5, mood: 5, luck: 5 }, birthMood: 5, lifespanMonths: 6000 };
const at = (location: string, change: Partial<Life> = {}, seed = 1) => born(seed, { ...calm, location, ...change });

describe('地圖', () => {
  it('道路相連，每個地點都走得到', () => {
    const { life } = at('village', { stage: LAST_STAGE });
    for (const { id } of locations) expect(travelMonths(life, id)).toBeGreaterThanOrEqual(0);
  });

  it('移動依路程花費時間，境界不足的地點不能去也不能穿越', () => {
    const save = at('village');
    const moved = living(run(save, { type: 'move', to: 'ridge' }));
    expect(moved.life).toMatchObject({ location: 'ridge', ageMonths: save.life.ageMonths + 2 });
    expect(() => act(save, { type: 'move', to: 'qixia' })).toThrow('無法前往');
    expect(() => act(save, { type: 'move', to: 'village' })).toThrow('無法前往');
    expect(travelMonths(at('village', { stage: 2 }).life, 'secretRealm')).toBe(3);
  });

  it('打坐速度受靈氣影響', () => {
    expect(monthlyGain(at('bamboo').life)).toBeCloseTo(monthlyGain(at('village').life) * 1.05);
  });

  it('遊歷只會遇到當地的敵人，青石村沒有死鬥', () => {
    for (const { id, enemies: pool, kind, dangerFactor, minStage } of locations) {
      if (kind === 'secretRealm' || kind === 'sect') continue;
      for (let seed = 0; seed < 300; seed++) {
        const { life } = living(act(at(id, { stage: Math.max(3, minStage) }, seed), { type: 'travel' }).save);
        if (!life.encounter) continue;
        expect(pool).toContain(life.encounter.enemyId);
        if (dangerFactor === 0) expect(life.encounter.deadly).toBe(false);
      }
    }
  }, 20_000);
});

describe('敵人境界', () => {
  const wanderable = locations.filter(({ kind }) => kind !== 'sect' && kind !== 'secretRealm');

  it('遊歷的地點都標了範圍，遇到的敵人不會超出範圍，也不會超出畫面上寫的', () => {
    for (const place of wanderable) {
      const [low, high] = place.foes!;
      expect(low, place.name).toBeLessThanOrEqual(high);
      for (const stage of new Set([place.minStage, low, high, LAST_STAGE])) {
        for (let seed = 0; seed < 80; seed++) {
          const { life } = living(act(at(place.id, { stage: Math.max(stage, place.minStage), roots: ['fire'] }, seed), { type: 'travel' }).save);
          if (!life.encounter) continue;
          const met = foesMet(life, place)!;
          expect(life.encounter.stage, place.name).toBeGreaterThanOrEqual(Math.max(low, met[0]));
          expect(life.encounter.stage, place.name).toBeLessThanOrEqual(Math.min(high, met[1]));
        }
      }
    }
  }, 20_000);

  it('每一州對應一個大境界，敵人與進出門檻都落在其中', () => {
    for (const { id, realm } of map.regions) {
      const places = locations.filter(({ region }) => region === id);
      for (const { name, foes } of places) if (foes) {
        // 天外古域是最高的一州，化神到大乘都在這裡走動
        const [low, high] = foes.map(realmIndex);
        const top = id === 'outerVoid' ? realms.length - 1 : realm;
        expect(low, name).toBeGreaterThanOrEqual(realm);
        expect(high, name).toBeLessThanOrEqual(top);
        if (top === realm) expect(low, name).toBe(realm);
      }
      // 宗門與通往宗門的城，築基就能去；雲夢古洞、問天塔等秘境各有門檻，但不離開所在州的境界
      for (const { name, kind, minStage } of places) {
        if (kind === 'sect' || name === '寒關城') expect(minStage, name).toBe(3);
        else if (id === 'outerVoid') expect(realmIndex(minStage), name).toBeGreaterThanOrEqual(realm);
        else expect(realmIndex(minStage), name).toBe(realm);
      }
    }
  });

  it('築基就走得到每一個宗門', () => {
    const { life } = at('village', { stage: 3 });
    for (const { id, kind, name } of locations) if (kind === 'sect') expect(travelMonths(life, id), name).not.toBeNull();
  });

  it('身在修為不足的地方時能退出來，但不能再往深處走', () => {
    const { life } = at('shipGrave', { stage: 5 });
    expect(travelMonths(life, 'city')).toBeGreaterThan(0);
    expect(travelMonths(life, 'mirage')).toBeNull();
  });

  it('每個境界至少有三處敵人相當的地點可去', () => {
    for (let stage = 0; stage < 12; stage++) {
      const { life } = at('village', { stage });
      const even = wanderable.filter((place) => place.minStage <= stage && threatOf(life, place) === 'even');
      expect(even.length, stageName(stage)).toBeGreaterThanOrEqual(3);
    }
  });

  it('化神到大乘在天外古域找得到對手，至多低自己一階', () => {
    for (let stage = 12; stage <= LAST_STAGE; stage++) {
      const { life } = at('voidPost', { stage });
      const fair = wanderable.filter((place) => place.minStage <= stage && ['even', 'easy'].includes(threatOf(life, place)!));
      expect(fair.length, stageName(stage)).toBeGreaterThan(0);
    }
  });

  it('對手愈弱所得愈少，越階取勝所得更多', () => {
    const { life } = at('village', { stage: 6 });
    expect([0, 3, 4, 5, 6, 7, 8, 11].map((stage) => gapReward(life, stage))).toEqual([0.2, 0.4, 0.6, 1, 1, 1, 1.25, 2]);
  });

  it('境界範圍的寫法', () => {
    expect([[3, 5], [1, 2], [0, 1], [4, 4], [4, 6], [3, 8]].map(([a, b]) => stageRange(a!, b!)))
      .toEqual(['築基期', '練氣中後期', '練氣前中期', '築基中期', '築基中至金丹前', '築基至金丹']);
  });
});

describe('坊市', () => {
  it('買賣扣靈石並立即生效，用不上或買不起則拒絕', () => {
    const rich = at('market', { stones: 200, stage: 2, cultivation: 0 });
    const bought = living(run(rich, { type: 'buy', id: 'gather' }));
    expect(bought.life.stones).toBe(175);
    expect(bought.life.cultivation).toBeGreaterThan(0);
    expect(() => act(rich, { type: 'buy', id: 'nourish' })).toThrow('目前用不上');
    expect(() => act(at('market'), { type: 'buy', id: 'gather' })).toThrow('靈石不足');
    expect(() => act(at('village', { stones: 200 }), { type: 'buy', id: 'gather' })).toThrow('這裡沒有坊市');
    const older = living(run(rich, { type: 'buy', id: 'longevity' }));
    expect(older.life.lifespanMonths).toBe(rich.life.lifespanMonths + 36);
    expect(() => act(older, { type: 'buy', id: 'longevity' })).toThrow('已經用過');
  });
});

describe('奇遇', () => {
  const facing = (id: string, change: Partial<Life> = {}, seed = 1) => {
    const { locations: places, minStage = 0, sect, minRank = 0, during, kinds, flags = [] } = byId(adventures, id);
    const member = sect && !['none', 'recruitable'].includes(sect);
    return at(places?.[0] ?? 'village', {
      ...(member && { sect: { id: sect === 'demonic' ? 'wuxiang' : 'lieyang', rank: minRank, merit: 50, totalMerit: 50, joinedAge: 200, ...freshStanding(), ...(during === 'writ' && { writ: { task: 'caravan', sect: 'taibai', name: '沈長風', approach: 'force' } }) } }),
      adventure: id, flags: [...flags, 'elder:conservative', ...(during === 'writ' ? ['mentor:hermit'] : [])], stage: minStage, cultivation: during === 'settle' ? requiredCultivation(minStage) : 50, stones: 500, ...(kinds?.includes('wild') && { location: 'ridge' }), ...change }, seed);
  };

  it('每個奇遇的每個選項都能順利結算，並引用存在的資料', () => {
    const check = (effect: Effect) => {
      if (effect.type === 'fight') {
        if (!effect.enemyId.startsWith('@')) byId(enemies, effect.enemyId);
        if (effect.spoils) byId(spoils, effect.spoils);
      }
      if (effect.type === 'affliction') byId(consequences, effect.id);
      if (effect.type === 'art' && effect.id) byId(arts, effect.id);
    };
    [...spoils, ...goods].forEach(({ effects }) => effects.forEach(check));
    map.secretRealm.floors.forEach(({ rewards }) => rewards.forEach(check));
    for (const adventure of adventures) {
      byId(adventureCategories, adventure.category);
      adventure.locations?.forEach((id) => byId(locations, id));
      expect(Boolean(adventure.choices) !== Boolean(adventure.outcomes)).toBe(true);
      // 至少有一個不花靈石的選項，玩家才不會卡住
      if (adventure.choices) expect(adventure.choices.some((choice) => !choice.stones && !choice.price)).toBe(true);
      for (const [index, choice] of (adventure.choices ?? []).entries()) {
        choice.outcomes.forEach(({ effects }) => effects.forEach(check));
        for (let seed = 0; seed < 20; seed++) {
          const before = facing(adventure.id, {}, seed);
          // 有些選項要先有線頭，或上一世留下的約定才看得到
          before.life.flags.push(...choice.flags ?? []);
          before.meta.echoes.push(...choice.echoes ?? []);
          if (choice.boon) before.life.upgrades.upg_unfinished_karma = 1;
          if (choice.sect === 'demonic') before.life.sect = { id: 'wuxiang', rank: 0, merit: 0, totalMerit: 0, joinedAge: 0, ...freshStanding() };
          if (choice.abode) before.life.abode = { chamber: 1, array: 1, furnace: 1, garden: 1 } as unknown as Life['abode'];
          if (choice.gear) before.life.gear = { owned: ['frostRiver'], worn: { sword: 'frostRiver', robe: null, treasure: null } };
          if (choice.holds) before.life.gear.owned.push(choice.holds);
          const { years = 0, renown } = choice.price ?? {};
          before.life.lifespanMonths += years * 12;
          if (renown) before.life.sect ??= { id: 'gengjin', rank: 0, merit: 0, totalMerit: 0, joinedAge: 0, ...freshStanding(), renown };
          const { save, story } = act(before, { type: 'choose', index });
          expect(story?.text).toBeTruthy();
          // 走進下一進的，眼前就是下一段
          const deeper = choice.outcomes.flatMap(({ effects }) => effects.flatMap((effect) => (effect.type === 'next' && !effect.anyFlags ? [effect.id] : [])))[0] ?? null;
          expect(living(save).life.adventure).toBe(deeper);
        }
      }
    }
  }, 20_000);

  it('連鎖用到的線頭都有奇遇會給', () => {
    const effects = adventures.flatMap((a) => (a.choices ?? []).flatMap((c) => c.outcomes)).flatMap((o) => o.effects);
    const given = new Set(effects.flatMap((e) => (e.type === 'flag' ? [e.id] : [])));
    // 長老的立場在進內門時抽定
    given.add('elder:conservative').add('elder:radical');
    // 魔令中放過的人
    given.add('spared');
    // 論道會奪魁，由比試結果給
    given.add('asmChampion');
    for (const a of adventures) {
      for (const flag of [...(a.flags ?? []), ...(a.anyFlags ?? []), ...(a.without ?? [])]) expect(given).toContain(flag);
    }
  });

  it('依地點、境界、輪迴次數與前因決定能不能遇到', () => {
    const can = (save: LivingSave, id: string) => isEligible(save, byId(adventures, id));
    expect(can(at('temple'), 'soulJade')).toBe(true);
    expect(can(at('village'), 'soulJade')).toBe(false);
    expect(can(at('temple', { adventures: ['soulJade'] }), 'soulJade')).toBe(false);
    expect(can(at('village', { stage: 3 }), 'soulBlood')).toBe(false);
    expect(can(at('village', { stage: 3, flags: ['soul'] }), 'soulBlood')).toBe(true);
    expect(can(at('village', { stage: 4, flags: ['soul'] }), 'soulEnd')).toBe(false);
    expect(can(at('village', { stage: 4, flags: ['soul', 'soulWary'] }), 'soulEnd')).toBe(true);
    expect(can(at('village'), 'bell')).toBe(false);
    const again = at('village');
    again.meta.lives = 1;
    expect(can(again, 'bell')).toBe(true);
  });

  it('遊歷會觸發奇遇，記入跨世圖鑑；選擇前不能做別的事', () => {
    const met = search((seed) => {
      const save = living(act(at('ridge', {}, seed), { type: 'travel' }).save);
      return save.life.adventure ? save : undefined;
    });
    expect(met.meta.adventuresSeen).toEqual([met.life.adventure]);
    expect(() => act(met, { type: 'sit', months: 1 })).toThrow('奇遇當前');
    expect(() => act(met, { type: 'choose', index: 9 })).toThrow('沒有這個選項');
  });

  it('需要靈石的選項付得起才能選', () => {
    expect(() => act(facing('auction', { stones: 5 }), { type: 'choose', index: 0 })).toThrow('靈石不足');
    expect(living(act(facing('auction', { stones: 20 }), { type: 'choose', index: 0 }).save).life.stones).toBe(0);
  });

  it('奇遇引發的戰鬥得勝後有額外戰利品，並了結前因', () => {
    const duel = living(act(facing('feudArrive', { flags: ['feud'] }), { type: 'choose', index: 2 }).save);
    expect(duel.life.encounter).toMatchObject({ deadly: true, spoils: 'feud' });
    duel.life.encounter!.strength = 0.1;
    const won = living(act(duel, { type: 'fight' }).save);
    expect(won.life.flags).toEqual([]);
    expect(won.life.stones).toBeGreaterThanOrEqual(duel.life.stones + 20);
  });

  it('救過的道友能在死鬥落敗時相助一次', () => {
    const lost = { enemyId: 'fox', stage: 0, strength: 10, deadly: true };
    const { save, battle } = act(at('ridge', { flags: ['ally'], cultivation: 50, encounter: lost }), { type: 'fight' });
    expect(battle).toMatchObject({ rescued: true });
    expect(living(save).life).toMatchObject({ flags: [], cultivation: 35 });
    living(save).life.encounter = lost;
    expect(act(save, { type: 'fight' }).save.phase).toBe('settlement');
  });

  it('等待途中壽盡會進入結算', () => {
    const save = facing('plague', { ageMonths: 5999 });
    expect(act(save, { type: 'choose', index: 0 }).save.phase).toBe('settlement');
  });
});

describe('秘境', () => {
  const entered = (seed = 1, change: Partial<Life> = {}) => {
    return living(run(at('secretRealm', { stage: 2, ...change }, seed), { type: 'delve' }));
  };
  const win = (save: LivingSave) => {
    save.life.encounter!.strength = 0.05;
    return living(run(save, { type: 'fight' }));
  };

  it('每一世只能進去一次，中途離開也算，下一世可以再去', () => {
    const left = living(run(win(entered()), { type: 'leaveRealm' }));
    expect(() => act(left, { type: 'delve' })).toThrow('這一世已經進去過');
    const next = living(run(left, { type: 'retire' }, { type: 'nextLife' }, { type: 'reincarnate' }));
    expect(next.life.realmsVisited).toEqual([]);
  });

  it('逐層深入，打通三層取得雲夢心經', () => {
    let save = win(entered());
    expect(save.life).toMatchObject({ delve: { floor: 0, cleared: true } });
    expect(save.life.stones).toBeGreaterThanOrEqual(20);
    expect(() => act(save, { type: 'travel' })).toThrow('身在秘境');
    save = win(living(run(save, { type: 'explore', index: 0 })));
    save = living(run(save, { type: 'explore', index: 0 }));
    expect(save.life.encounter?.deadly).toBe(true);
    save = win(save);
    expect(save.life.delve).toBeNull();
    expect(save.life.knownArts).toContain('cloudDream');
  });

  it('前兩層落敗只會受傷退出，最深處落敗則葬身秘境，信符也救不了', () => {
    const lose = (save: LivingSave) => {
      save.life.encounter!.strength = 20;
      return act(save, { type: 'fight' }).save;
    };
    expect(living(lose(entered())).life.delve).toBeNull();
    let save = win(entered(1, { flags: ['ally'] }));
    save = win(living(run(save, { type: 'explore', index: 0 })));
    const dead = lose(living(run(save, { type: 'explore', index: 0 })));
    expect(dead.phase === 'settlement' && dead.settlement.endingId).toBe('realmSlain');
  });

  it('雲夢心經不會從其他途徑取得', () => {
    for (let seed = 0; seed < 200; seed++) {
      const save = at('market', { stones: 1000 }, seed);
      const { life } = living(run(save, { type: 'buy', id: 'artCopy' }, { type: 'buy', id: 'artCopy' }));
      expect(life.knownArts).not.toContain('cloudDream');
    }
  });
});
