import { describe, expect, it } from 'vitest';
import { adventures, byId, gearItems, goods, locations, townRules } from '../src/core/data';
import { act } from '../src/core/game';
import { parseSave } from '../src/core/save';
import { bountiesAt, hasFreshBoard, payableAt, takeBounty, tellRumor, whyNoGossip } from '../src/core/town';
import { barterItems, canSeeThrough, saleValue, whyCannotSell } from '../src/core/town-trade';
import type { Bounty, Life, LivingSave } from '../src/core/types';
import { born, living, run, search } from './helpers';

/** 人在某座城裡，榜與存貨都已備好 */
function inTown(location: string, stage = 1, seed = 1, change: Partial<Life> = {}): LivingSave {
  const save = born(seed, { location, stage, stones: 5000, adventure: null, encounter: null, ...change });
  // 送出一個不花時間的行動，讓城裡換上存貨
  save.life.town.bounties.push(errand());
  return living(run(save, { type: 'dropBounty', index: 0 }));
}
const errand = (change: Partial<Bounty> = {}): Bounty =>
  ({ kind: 'search', town: 'market', target: 'village', stage: 1, stones: 50, extra: null, name: '沈舟', deadline: 100_000, ...change });

describe('坊市存貨', () => {
  it('每座城都貼得出榜文，目標走得到，境界與酬勞都合理', () => {
    for (const { id } of townRules.towns) {
      const { minStage } = byId(locations, id);
      for (const stage of [Math.max(minStage, 1), 23]) {
        const { life } = inTown(id, stage);
        const { board, stall, barter } = life.town.stocks[id]!;
        expect(board.length, id).toBeGreaterThan(0);
        for (const bounty of board) {
          expect(Number.isInteger(bounty.stage)).toBe(true);
          expect(bounty.stones).toBeGreaterThan(0);
          expect(bounty.target).not.toBe(id);
        }
        const { feature } = townRules.towns.find((town) => town.id === id)!;
        expect([stall.length > 0, barter.length > 0]).toEqual([feature === 'stall', feature === 'barter']);
      }
    }
  });

  it('五年一換，換批之前不變；換了以後地圖知道有新榜', () => {
    const save = inTown('market');
    expect(hasFreshBoard(save, 'market')).toBe(false);
    expect(hasFreshBoard(save, 'city')).toBe(true);
    const same = living(run(save, { type: 'sellGear', id: giveGear(save) }));
    expect(same.life.town.stocks.market!.board).toEqual(save.life.town.stocks.market!.board);
    save.worldMonths += townRules.edition.years * 12;
    expect(hasFreshBoard(save, 'market')).toBe(true);
  });

  it('只在一座城賣的東西，別處買不到；藥典每批限一次', () => {
    for (const good of goods.filter(({ town }) => town)) {
      const elsewhere = good.town === 'market' ? 'city' : 'market';
      expect(() => run(inTown(elsewhere), { type: 'buy', id: good.id })).toThrow('不賣');
    }
    const { id, town } = goods.find(({ perEdition }) => perEdition)!;
    const bought = run(inTown(town!, 9), { type: 'buy', id });
    expect(() => run(bought, { type: 'buy', id })).toThrow('等下一批貨');
  });
});

const giveGear = (save: LivingSave, item = gearItems.find(({ unique, sect }) => !unique && !sect)!): string => {
  save.life.gear.owned.push(item.id);
  return item.id;
};

describe('茶館', () => {
  it('打聽到的事都還沒遇過，到了那裡遊歷必定遇上，遇上就從清單劃掉', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const save = inTown('market', 2, seed);
      const heard = living(run(save, { type: 'gossip' }));
      const rumor = heard.life.town.rumors[0]!;
      expect(heard.life.stones).toBeLessThan(save.life.stones);
      expect(tellRumor(rumor)).toContain(byId(locations, rumor.location).name);
      expect(tellRumor(rumor)).not.toMatch(/[{}]/);
      heard.life.location = rumor.location;
      // 同一個地方若另有人物的劇情等著，會先遇上那一段
      let met = living(run(heard, { type: 'travel' }));
      for (let i = 0; i < 3 && !met.life.adventures.includes(rumor.adventure); i++) {
        expect(byId(adventures, met.life.adventure!).during).toBe('story');
        met.life.adventure = met.life.encounter = null;
        met = living(run(met, { type: 'travel' }));
      }
      expect(met.life.adventures).toContain(rumor.adventure);
      expect(met.life.town.rumors.some(({ adventure }) => adventure === rumor.adventure)).toBe(false);
    }
  });

  it('最多記三件，沒錢也聽不到', () => {
    const full = living(run(inTown('market', 2), { type: 'gossip' }, { type: 'gossip' }, { type: 'gossip' }));
    expect(whyNoGossip(full)).toBe(townRules.gossip.full);
    expect(whyNoGossip(inTown('market', 2, 1, { stones: 0 }))).toBe('靈石不足');
  });

  it('每一段打聽得到的劇情都存在，每一類奇遇都有說法', () => {
    for (const id of Object.keys(townRules.gossip.stories)) expect(byId(adventures, id).during).toBe('story');
  });
});

describe('懸賞榜', () => {
  it('揭榜後榜上少一張，最多同時接三張，期限過了就作廢', () => {
    const save = inTown('market');
    const count = save.life.town.stocks.market!.board.length;
    const taken = living(run(save, { type: 'takeBounty', index: 0 }));
    expect(taken.life.town.stocks.market!.board).toHaveLength(count - 1);
    expect(taken.life.town.bounties).toHaveLength(1);
    taken.life.town.bounties.push(errand(), errand());
    expect(() => takeBounty(taken.life, 0)).toThrow('最多');
    const late = inTown('market');
    late.life.town.bounties.push(errand({ deadline: late.life.ageMonths }));
    const after = living(run(late, { type: 'sellGear', id: giveGear(late) }));
    expect(after.life.town.bounties).toEqual([]);
    expect(after.life.log.some(({ text }) => text === townRules.board.texts.expired)).toBe(true);
  });

  it('追獵要打一場不致死的仗，勝了回城領賞；人不在貼榜的城領不到', () => {
    const done = search((seed) => {
      const save = born(seed, { location: 'bamboo', stage: 2, adventure: null, encounter: null });
      save.life.town.bounties.push(errand({ kind: 'capture', target: 'bamboo', enemyId: 'bandit', stage: 0 }));
      const met = living(run(save, { type: 'pursueBounty', index: 0 }));
      expect(met.life.encounter).toMatchObject({ kind: 'bounty', deadly: false, name: '沈舟' });
      expect(parseSave(JSON.stringify(met))).toEqual(met);
      const after = living(run(met, { type: 'fight' }));
      return after.life.town.bounties[0]?.done ? after : undefined;
    }, 50);
    expect(bountiesAt(done.life)).toEqual([]);
    expect(() => run(done, { type: 'claimBounty', index: 0 })).toThrow('還不能領賞');
    done.life.location = 'market';
    done.life.encounter = done.life.adventure = null;
    expect(payableAt(done.life)).toHaveLength(1);
    const paid = living(run(done, { type: 'claimBounty', index: 0 }));
    expect(paid.life.stones).toBe(done.life.stones + 50);
    expect(paid.life.town.bounties).toEqual([]);
  });

  it('護送到了就付錢，尋人可能要多找幾次，只找到遺物酬勞減半', () => {
    const attempt = (kind: Bounty['kind']) => (seed: number) => {
      const save = born(seed, { location: 'village', adventure: null, encounter: null });
      save.life.town.bounties.push(errand({ kind }));
      return { save, after: living(run(save, { type: 'pursueBounty', index: 0 })) };
    };
    search((seed) => {
      const { save, after } = attempt('escort')(seed);
      return !after.life.encounter && after.life.stones === save.life.stones + 50 && !after.life.town.bounties.length ? true : undefined;
    }, 50);
    // 遇劫時丟下箱子就走，榜也作廢，不能重來到平安為止
    const ambushed = search((seed) => {
      const { after } = attempt('escort')(seed);
      return after.life.encounter?.enemyId === townRules.board.robber ? after : undefined;
    }, 50);
    expect(living(run(ambushed, { type: 'avoid' })).life.town.bounties).toEqual([]);
    const ends = new Set(Array.from({ length: 60 }, (_, seed) => attempt('search')(seed + 1).after.life.town.bounties[0]!).map(({ done, stones }) => `${done ?? false}:${stones}`));
    expect(ends).toEqual(new Set(['false:50', 'true:50', 'true:25']));
  });
});

describe('各城特色', () => {
  it('賣裝備依品階計價，瘴市較高也敢收宗門之物；奇物不能賣，賣掉就脫下', () => {
    const plain = gearItems.find(({ unique, sect }) => !unique && !sect)!;
    const save = inTown('market');
    giveGear(save, plain);
    save.life.gear.worn[plain.slot] = plain.id;
    const sold = living(run(save, { type: 'sellGear', id: plain.id }));
    expect(sold.life.stones - save.life.stones).toBe(saleValue(save.life, plain));
    expect(sold.life.gear.owned).not.toContain(plain.id);
    expect(sold.life.gear.worn[plain.slot]).not.toBe(plain.id);
    const dark = inTown('miasma', 4);
    expect(saleValue(dark.life, plain)).toBeGreaterThan(saleValue(save.life, plain));
    const issued = gearItems.find(({ unique, sect }) => sect && !unique)!;
    expect(whyCannotSell(save.life, issued)).not.toBeNull();
    expect(whyCannotSell(dark.life, issued)).toBeNull();
    expect(whyCannotSell(dark.life, gearItems.find(({ unique }) => unique)!)).not.toBeNull();
  });

  it('舊貨攤：眼力夠才看得穿，買過就賣掉了，每一種貨都結算得了', () => {
    const save = inTown('market');
    save.life.attributes.insight = 11;
    expect(save.life.town.stocks.market!.stall.every((item) => canSeeThrough(save.life, item))).toBe(true);
    for (const { id, effects } of townRules.stall.wares) {
      expect(effects.some(({ type }) => type === 'pill')).toBe(false);
      save.life.town.stocks.market!.stall[0] = { look: 'box', ware: id, depth: 11, sold: false };
      const bought = living(run(save, { type: 'buyCurio', index: 0 }));
      expect(bought.life.stones).toBeLessThan(save.life.stones);
      expect(() => run(bought, { type: 'buyCurio', index: 0 })).toThrow('賣掉');
    }
  });

  it('消息行的情報一座秘境賣一次，進去就生效', () => {
    const save = inTown('sandCity', 7);
    const bought = living(run(save, { type: 'buyIntel', id: 'tower' }));
    expect(() => run(bought, { type: 'buyIntel', id: 'tower' })).toThrow('已經問過');
    bought.life.location = 'tower';
    expect(living(run(bought, { type: 'delve', oil: 0 })).life.delve).toMatchObject({ informed: true });
  });

  it('以物易物：交出一件，換得一樣，每一種都結算得了', () => {
    const save = inTown('voidPost', 13);
    const item = gearItems.find(({ tier, unique, sect }) => tier === 4 && !unique && !sect)!;
    giveGear(save, item);
    for (const { id } of townRules.barter.gives) {
      save.life.town.stocks.voidPost!.barter[0] = { ask: 'gear', give: id, done: false };
      expect(barterItems(save.life, save.life.town.stocks.voidPost!.barter[0]!)).toHaveLength(1);
      const traded = living(run(save, { type: 'tradeAway', index: 0, id: item.id }));
      expect(traded.life.gear.owned.includes(item.id) && id !== 'gear').toBe(false);
      expect(traded.life.town.stocks.voidPost!.barter[0]!.done).toBe(true);
    }
  });
});

it('城鎮的狀態存得進讀得回，第 40 版補上空白的，壞掉的會被拒絕', () => {
  const save = living(run(inTown('market', 2), { type: 'gossip' }, { type: 'takeBounty', index: 0 }));
  expect(parseSave(JSON.stringify(save))).toEqual(save);
  const old = JSON.parse(JSON.stringify(save));
  old.version = 40;
  delete old.life.town;
  expect(living(parseSave(JSON.stringify(old))).life.town).toEqual({ bounties: [], rumors: [], intel: [], stocks: {} });
  const broken = JSON.parse(JSON.stringify(save));
  broken.life.town.bounties[0].target = 'nowhere';
  expect(() => parseSave(JSON.stringify(broken))).toThrow();
});

it('重新整理不會換掉榜文：同一份存檔做同一件事，結果相同', () => {
  const save = born(9, { location: 'reedFerry', stage: 1, stones: 100, adventure: null, encounter: null });
  const once = act(save, { type: 'move', to: 'market' }).save;
  expect(act(save, { type: 'move', to: 'market' }).save).toEqual(once);
});
