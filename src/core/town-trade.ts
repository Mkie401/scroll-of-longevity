import { boostedStats } from './battle';
import { byId, elixirs, gearItems, locations, townRules, type GearItem, type Location, type TownWare } from './data';
import { canEnterRealm } from './expedition';
import { playerFighter } from './fighter';
import { dropGear, tierName } from './gear';
import { addLog, stageStats } from './life';
import { takeOut } from './pills';
import { applyEffects, priceOf } from './rewards';
import type { Rng } from './rng';
import { realmIndex } from './stages';
import { requireStock, townRule } from './town';
import type { BarterOffer, Life, LivingSave, StallItem } from './types';

const { sale, stall, intel, barter } = townRules;

/** 掌櫃開的價，看品階與哪座城；不隨自己的境界漲 */
export const saleValue = (life: Life, { tier }: GearItem): number =>
  Math.round(sale.byTier[tier]! * (townRule(life.location).saleRate ?? sale.rate));

/** 不能賣的原因：奇物與嵌了獸核的捨不得，宗門的東西只有黑市敢收 */
export function whyCannotSell(life: Life, item: GearItem): string | null {
  if (item.unique) return '此物不該換成靈石';
  if (life.legends.cores[item.id]) return '嵌著獸核';
  return item.sect && !townRule(life.location).fence ? '宗門之物，沒有人敢收' : null;
}

export function sellGear(life: Life, id: string): void {
  requireStock(life);
  if (!life.gear.owned.includes(id)) throw new Error('沒有這件裝備');
  const item = byId(gearItems, id);
  const reason = whyCannotSell(life, item);
  if (reason) throw new Error(reason);
  const price = saleValue(life, item);
  dropGear(life, id);
  life.stones += price;
  addLog(life, `${sale.text.replace('{name}', item.name)}靈石 +${price}。`);
}

/** 看舊貨的眼力：悟性，加上神識比同階尋常修士高出的部分 */
export function sightOf(life: Life): number {
  const edge = boostedStats(playerFighter(life)).spirit / stageStats(life.stage).spirit - 1;
  return life.attributes.insight + Math.min(stall.spiritCap, Math.max(0, Math.floor(edge / stall.spiritStep + 1e-9)));
}

export const wareOf = ({ ware }: StallItem): TownWare => byId(stall.wares, ware);
export const canSeeThrough = (life: Life, { depth }: StallItem): boolean => sightOf(life) >= depth;

export function buyCurio(save: LivingSave, rng: Rng, index: number): void {
  const { life } = save;
  const item = requireStock(life).stall[index];
  if (!item || item.sold) throw new Error('這件東西已經賣掉了');
  const price = priceOf(life, stall.price);
  if (price > life.stones) throw new Error('靈石不足');
  life.stones -= price;
  item.sold = true;
  const { effects } = wareOf(item);
  addLog(life, `你買下${byId(stall.looks, item.look).name}。${effects.length ? `${applyEffects(save, rng, effects).notes.join('，')}。` : stall.junkText}`, effects.length ? 'good' : 'normal');
}

/** 有人賣情報、還進得去的秘境 */
export const intelOffers = (life: Life): Location[] =>
  locations.filter(({ id, realm, minStage }) => realm && intel.realms[realm] && life.stage >= minStage && canEnterRealm(life, id));

export function whyNoIntel(life: Life, id: string): string | null {
  if (life.town.intel.includes(id)) return '已經問過';
  return priceOf(life, intel.price) > life.stones ? '靈石不足' : null;
}

export function buyIntel(life: Life, id: string): void {
  requireStock(life);
  if (townRule(life.location).feature !== 'intel' || !intelOffers(life).some((place) => place.id === id)) throw new Error('這裡沒有這座秘境的消息');
  const reason = whyNoIntel(life, id);
  if (reason) throw new Error(reason);
  const { name, realm } = byId(locations, id);
  life.stones -= priceOf(life, intel.price);
  life.town.intel.push(id);
  addLog(life, `你問到了${name}的消息：${intel.realms[realm!]!.text}。`, 'good');
}

/** 最低要哪一階的裝備才換得動 */
export const askedTier = (life: Life): number =>
  Math.min(sale.byTier.length - 1, Math.max(0, realmIndex(life.stage) - byId(barter.asks, 'gear').tiersBelow!));

/** 手上能拿去換的東西 */
export function barterItems(life: Life, { ask }: BarterOffer): { id: string; name: string }[] {
  if (ask === 'medicine') return elixirs.filter(({ id }) => life.medicines.includes(id));
  return life.gear.owned.map((id) => byId(gearItems, id))
    .filter((item) => item.tier >= askedTier(life) && !item.unique && !life.legends.cores[item.id])
    .map((item) => ({ id: item.id, name: `${item.name}（${tierName(item)}）` }));
}

export function tradeAway(save: LivingSave, rng: Rng, index: number, id: string): void {
  const { life } = save;
  const offer = requireStock(life).barter[index];
  if (!offer || offer.done) throw new Error('這一樣已經換掉了');
  const item = barterItems(life, offer).find((held) => held.id === id);
  if (!item) throw new Error('對方不要這件東西');
  if (offer.ask === 'medicine') takeOut(life, life.medicines, id, false);
  else dropGear(life, id);
  offer.done = true;
  addLog(life, `${barter.done.replace('{name}', item.name)}${applyEffects(save, rng, byId(barter.gives, offer.give).effects).notes.join('，')}。`, 'good');
}
