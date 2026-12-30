import { begin, isEligible, isWelcome, type Story } from './adventure';
import { ruinedMonths } from './late-rules';
import { adventures, balance, byId, enemies, locations, townRules, type Adventure, type BountyRule, type Location, type TownRule } from './data';
import { addLog } from './life';
import { foeStage, locationOf, reachable } from './map';
import { newcomer } from './names';
import { paceOf } from './pace';
import { applyEffects, priceOf } from './rewards';
import { Rng } from './rng';
import { realmIndex } from './stages';
import { advanceMonth } from './time';
import type { Bounty, Encounter, Life, LivingSave, TownStock } from './types';

const { edition: calendar, gossip, board, stall, barter } = townRules;

/** 可以遊歷、也能託人辦事的地方 */
const OUTDOORS: Location['kind'][] = ['village', 'market', 'wild'];

export const townRule = (id: string): TownRule => byId(townRules.towns, id);
export const bountyRule = (kind: Bounty['kind']): BountyRule => byId(board.kinds, kind);
const placeName = (id: string): string => byId(locations, id).name;
const fill = (text: string, words: Record<string, string>): string => text.replace(/\{(\w+)\}/g, (_, key: string) => words[key] ?? '');

/** 現在是第幾期；每期各城換一批存貨與榜文 */
export const editionAt = (worldMonths: number): number => Math.floor(worldMonths / (calendar.years * 12));

/** 這座城換過榜，還沒去看過 */
export const hasFreshBoard = ({ life, worldMonths }: LivingSave, town: string): boolean =>
  life.town.stocks[town]?.edition !== editionAt(worldMonths);

/** 眼前這座城的存貨；人不在城裡、坊市毀了還沒重開，都是 null */
export const stockHere = (life: Life): TownStock | null =>
  (locationOf(life).kind === 'market' && !ruinedMonths(life, life.location) ? life.town.stocks[life.location] ?? null : null);

export function requireStock(life: Life): TownStock {
  const stock = stockHere(life);
  if (!stock) throw new Error('這裡沒有坊市');
  return stock;
}

/** 走得到、又能遊歷的地方，由近到遠不排序 */
function within(life: Life, reach = Infinity): Location[] {
  const months = reachable(life);
  return locations.filter(({ id, kind }) => OUTDOORS.includes(kind) && id !== life.location && (months.get(id) ?? Infinity) <= reach && months.has(id));
}

/** 當地走得到的妖獸 */
const preyAt = (life: Life, place: Location, rule: BountyRule): string[] => {
  const realm = realmIndex(foeStage(life, place, rule.offset));
  return place.enemies.filter((id) => {
    const { kind, minRealm } = byId(enemies, id);
    return kind === 'beast' && minRealm <= realm;
  });
};

/** 貼出一張榜文；附近沒有合適的地方就換一種 */
function post(life: Life, rng: Rng, near: Location[], taken: Bounty[]): Bounty | null {
  const { id: town, favors } = townRule(life.location);
  // 本州的事優先
  const local = (places: Location[]): Location[] => {
    const own = places.filter(({ region }) => region === locationOf(life).region);
    return own.length ? own : places;
  };
  const wilds = near.filter(({ kind }) => kind === 'wild');
  const targets: Record<Bounty['kind'], (rule: BountyRule) => Location[]> = {
    hunt: (rule) => local(wilds.filter((place) => preyAt(life, place, rule).length)),
    capture: () => local(wilds),
    search: () => local(wilds),
    escort: () => near.filter(({ kind }) => kind !== 'wild'),
  };
  const open = board.kinds
    .map((rule) => ({ rule, places: targets[rule.id](rule).filter(({ id }) => !taken.some((other) => other.kind === rule.id && other.target === id)) }))
    .filter(({ places }) => places.length);
  if (!open.length) return null;
  const { rule, places } = rng.weighted(open, ({ rule: { id, weight } }) => (favors?.kind === id ? weight * favors.weight : weight));
  const place = rng.pick(places);
  const stage = foeStage(life, place, rule.offset);
  const realm = realmIndex(stage);
  const pay = rule.stones * rng.vary(board.vary) * balance.stones.realmScale[realm]! * (favors?.kind === rule.id ? favors.pay : 1);
  const enemyId = rule.id === 'hunt' ? rng.pick(preyAt(life, place, rule))
    : rule.id === 'capture' ? rng.pick(board.fugitives.filter((id) => byId(enemies, id).minRealm <= realm)) : undefined;
  return {
    kind: rule.id, town, target: place.id, stage, stones: Math.round(pay),
    // 替低境界的地方辦事，只有零錢可拿
    extra: realm >= realmIndex(life.stage) && rng.chance(board.extraChance) ? rng.weighted(board.extras, ({ weight }) => weight).id : null,
    ...(enemyId && { enemyId }),
    ...((rule.id === 'capture' || rule.id === 'search') && { name: newcomer(life, rng) }),
  };
}

function restock(save: LivingSave): void {
  const { life } = save;
  const edition = editionAt(save.worldMonths);
  // 另起一組亂數，不影響這一世原本的走向；結果只看存檔，重新整理也不會變
  const rng = new Rng(save.rng ^ Math.imul(edition + 1, 0x9e3779b1) ^ Math.imul(townRules.towns.findIndex(({ id }) => id === life.location) + 1, 0x85ebca6b));
  const posts: Bounty[] = [];
  const near = within(life, board.reach);
  for (let i = 0; i < board.posts; i++) {
    const bounty = post(life, rng, near, [...posts, ...life.town.bounties]);
    if (bounty) posts.push(bounty);
  }
  const { feature } = townRule(life.location);
  const looks = feature === 'stall' ? rng.sample(stall.looks, stall.items) : [];
  life.town.stocks[life.location] = {
    edition, board: posts, bought: [],
    stall: looks.map(({ id }) => ({ look: id, ware: rng.weighted(stall.wares, ({ weight }) => weight).id, depth: rng.int(...stall.depth), sold: false })),
    barter: feature === 'barter' ? Array.from({ length: barter.offers }, () => {
      const ask = rng.weighted(barter.asks, ({ weight }) => weight).id;
      return { ask, give: rng.weighted(barter.gives.filter((give) => give.for.includes(ask)), ({ weight }) => weight).id, done: false };
    }) : [],
  };
}

/** 每次行動之後：進城看見新的榜文，過期的榜與過時的消息一併收掉 */
export function tendTown(save: LivingSave): void {
  const { life } = save;
  const { town } = life;
  if (locationOf(life).kind === 'market' && !ruinedMonths(life, life.location) && hasFreshBoard(save, life.location)) restock(save);
  const live = town.bounties.filter(({ deadline }) => life.ageMonths < deadline!);
  if (live.length < town.bounties.length) {
    // 正在交手的那一張等打完再算
    if (life.encounter?.kind === 'bounty') return;
    town.bounties = live;
    addLog(life, board.texts.expired);
  }
  const waiting = town.rumors.filter(({ adventure }) => !life.adventures.includes(adventure));
  const fresh = waiting.filter((rumor) => isWaiting(save, rumor));
  if (fresh.length < waiting.length) addLog(life, gossip.stale);
  town.rumors = fresh;
}

type Rumor = Life['town']['rumors'][number];

/** 人到了那裡，這件事是否還會發生 */
function isWaiting(save: LivingSave, { adventure, location }: Rumor): boolean {
  const event = byId(adventures, adventure);
  return isEligible({ ...save, life: { ...save.life, location } }, event, { during: event.during ?? 'travel' });
}

const TALES = adventures.filter(({ id, during, repeat, category }) =>
  during === 'story' ? gossip.stories[id] !== undefined : during === undefined && !repeat && !gossip.skip.includes(category));

/** 還沒遇上、現在去就遇得到的事，各配一個地方 */
function tidings(save: LivingSave): { event: Adventure; places: Location[] }[] {
  const { life } = save;
  const known = life.town.rumors.map(({ adventure }) => adventure);
  // 人就在這裡的事，一抬頭便看得見，不必打聽；劇情例外由抵達時觸發
  const places = within(life);
  return TALES.filter((event) => !known.includes(event.id) && !life.adventures.includes(event.id) && isWelcome(life, event))
    .map((event) => ({ event, places: places.filter(({ id }) => isWaiting(save, { adventure: event.id, location: id })) }))
    .filter((tale) => tale.places.length);
}

export const gossipPrice = (life: Life): number => priceOf(life, gossip.price);

/** 不能打聽的原因 */
export function whyNoGossip(save: LivingSave): string | null {
  const { life } = save;
  if (!stockHere(life)) return '這裡沒有坊市';
  if (life.town.rumors.length >= gossip.most) return gossip.full;
  if (!tidings(save).length) return gossip.none;
  return gossipPrice(life) > life.stones ? '靈石不足' : null;
}

/** 茶館裡聽來的那句話 */
export function tellRumor({ adventure, location }: Rumor): string {
  const { id, category } = byId(adventures, adventure);
  return fill(gossip.stories[id] ?? gossip.lines[category] ?? gossip.lines.other!, { place: placeName(location) });
}

export function hearGossip(save: LivingSave, rng: Rng): void {
  const { life } = save;
  const reason = whyNoGossip(save);
  if (reason) throw new Error(reason);
  const { story, placed, open, nearRealm } = gossip.weights;
  const own = realmIndex(life.stage);
  const depth = ({ minStage }: Location) => realmIndex(minStage);
  const { event, places } = rng.weighted(tidings(save), (tale) =>
    (tale.event.during === 'story' ? story : tale.event.locations ? placed : open) * (tale.places.some((place) => depth(place) === own) ? nearRealm : 1));
  const deepest = Math.max(...places.map(depth));
  const rumor = { adventure: event.id, location: rng.pick(places.filter((place) => depth(place) === deepest)).id };
  life.stones -= gossipPrice(life);
  life.town.rumors.push(rumor);
  addLog(life, `${gossip.open}${tellRumor(rumor)}`);
}

/** 打聽到的事就在眼前，遊歷時必定遇上 */
export function meetRumor(save: LivingSave, rng: Rng): { story?: Story } | null {
  const { life } = save;
  const rumor = life.town.rumors.find((each) => each.location === life.location && byId(adventures, each.adventure).during !== 'story' && isWaiting(save, each));
  return rumor ? { story: begin(save, rng, byId(adventures, rumor.adventure)) } : null;
}

export function describeBounty({ kind, target, enemyId, name }: Bounty): string {
  return fill(bountyRule(kind).text, { place: placeName(target), foe: enemyId ? byId(enemies, enemyId).name : '', name: name ?? '' });
}

export const extraName = ({ extra }: Bounty): string | null => (extra ? byId(board.extras, extra).name : null);

/** 揭下一張榜文；期限隨境界放寬 */
export function takeBounty(life: Life, index: number): void {
  const stock = requireStock(life);
  const bounty = stock.board[index];
  if (!bounty) throw new Error('沒有這張榜文');
  if (life.town.bounties.length >= board.held) throw new Error(`最多同時接 ${board.held} 張榜`);
  stock.board.splice(index, 1);
  life.town.bounties.push({ ...bounty, deadline: life.ageMonths + board.deadlineYears[realmIndex(life.stage)]! * 12 });
  addLog(life, `${board.texts.take}${describeBounty(bounty)}`);
}

export function dropBounty(life: Life, index: number): void {
  if (!life.town.bounties[index]) throw new Error('沒有這張榜文');
  life.town.bounties.splice(index, 1);
}

/** 在這裡辦得了的榜文 */
export const bountiesAt = (life: Life, location = life.location): { bounty: Bounty; index: number }[] =>
  life.town.bounties.map((bounty, index) => ({ bounty, index })).filter(({ bounty }) => !bounty.done && bounty.target === location);

/** 辦好了，回貼榜的城鎮就能領賞 */
export const payableAt = (life: Life, location = life.location): { bounty: Bounty; index: number }[] =>
  life.town.bounties.map((bounty, index) => ({ bounty, index })).filter(({ bounty }) => bounty.done && bounty.town === location);

function pay(save: LivingSave, rng: Rng, bounty: Bounty): string[] {
  const { life } = save;
  life.town.bounties.splice(life.town.bounties.indexOf(bounty), 1);
  life.stones += bounty.stones;
  return [`靈石 +${bounty.stones}`, ...(bounty.extra ? applyEffects(save, rng, byId(board.extras, bounty.extra).effects).notes : [])];
}

/** 辦成一張榜：貨送到當場收錢，其餘要回城 */
function fulfil(save: LivingSave, rng: Rng, bounty: Bounty): string[] {
  if (bounty.kind === 'escort') return [board.texts.delivered.replace(/。$/, ''), ...pay(save, rng, bounty)];
  bounty.done = true;
  return [fill(board.texts.won, { town: placeName(bounty.town) }).replace(/。$/, '')];
}

const encounterFor = ({ enemyId, stage, name, kind }: Bounty): Encounter =>
  ({ enemyId: enemyId ?? board.robber, stage, strength: bountyRule(kind).strength, deadly: false, kind: 'bounty', ...(enemyId && name && { name }) });

/** 到了榜上寫的地方動手辦事，回傳壽元是否在途中耗盡 */
export function pursueBounty(save: LivingSave, rng: Rng, index: number): boolean {
  const { life } = save;
  const bounty = life.town.bounties[index];
  if (!bounty || bounty.done || bounty.target !== life.location) throw new Error('這裡沒有要辦的事');
  const { months } = paceOf(life).travel;
  const { ambush = 0, found = 0, perLuck = 0, alive = 0, token = 1 } = bountyRule(bounty.kind);
  const words = { place: placeName(bounty.target), name: bounty.name ?? '' };
  if (bounty.kind === 'escort') {
    if (rng.chance(ambush)) {
      life.encounter = encounterFor(bounty);
      addLog(life, fill(board.texts.ambush, words), 'bad');
      return false;
    }
    addLog(life, `${board.texts.delivered}${pay(save, rng, bounty).join('，')}。`, 'good');
    return false;
  }
  // 循著蹤跡找人找獸，要花一趟遊歷的工夫；尋人找得慢，追獵快些
  for (let i = 0; i < (bounty.kind === 'search' ? months : Math.max(1, Math.round(months / 3))); i++) {
    if (advanceMonth(save, rng, 'travel')) return true;
  }
  if (bounty.kind !== 'search') {
    life.encounter = encounterFor(bounty);
    addLog(life, byId(enemies, bounty.enemyId!).intro);
    return false;
  }
  if (!rng.chance(found + (life.attributes.luck - 5) * perLuck)) {
    addLog(life, fill(board.texts.missing, words));
    return false;
  }
  const lives = rng.chance(alive);
  bounty.done = true;
  if (!lives) bounty.stones = Math.round(bounty.stones * token);
  addLog(life, `${fill(lives ? board.texts.alive : board.texts.token, words)}${fill(board.texts.won, { town: placeName(bounty.town) })}`, 'good');
  return false;
}

/** 眼前這一場是為了哪張榜 */
const pursued = (life: Life, { enemyId, name }: Encounter) =>
  bountiesAt(life).find(({ bounty }) => encounterFor(bounty).enemyId === enemyId && encounterFor(bounty).name === name);

/** 打贏榜上的對手 */
export function winBounty(save: LivingSave, rng: Rng, encounter: Encounter): string[] {
  const match = pursued(save.life, encounter);
  return match ? fulfil(save, rng, match.bounty) : [];
}

/** 護送時丟下箱子就走，或敗給了劫匪：貨沒了，榜也作廢 */
export function robBounty(life: Life, encounter: Encounter): string | null {
  const lost = pursued(life, encounter);
  if (lost?.bounty.kind !== 'escort') return null;
  dropBounty(life, lost.index);
  return board.texts.robbed;
}

export function claimBounty(save: LivingSave, rng: Rng, index: number): void {
  const { life } = save;
  const bounty = life.town.bounties[index];
  if (!bounty?.done || bounty.town !== life.location) throw new Error('還不能領賞');
  addLog(life, `${board.texts.paid}${pay(save, rng, bounty).join('，')}。`, 'good');
}
