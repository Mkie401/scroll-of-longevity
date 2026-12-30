import { byId, gearItems, goods, locations, townRules } from '../core/data';
import type { Action } from '../core/game';
import { describePassive, slotName, tierName } from '../core/gear';
import { locationOf } from '../core/map';
import { priceOf } from '../core/rewards';
import { bountyRule, describeBounty, extraName, gossipPrice, payableAt, stockHere, tellRumor, townRule, whyNoGossip } from '../core/town';
import { askedTier, barterItems, canSeeThrough, intelOffers, saleValue, sightOf, wareOf, whyCannotSell, whyNoIntel } from '../core/town-trade';
import { isSoldHere, whyCannotBuy } from '../core/travel';
import { stageName } from '../core/stages';
import { describeToxicity } from '../core/toxicity';
import type { Bounty, Life, LivingSave } from '../core/types';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h } from './dom';
import { duration, whole } from './format';

type Counter = 'goods' | 'gossip' | 'board' | 'feature' | 'sale';
/** 同一世裡記得上次站在哪個櫃檯 */
let counter: Counter = 'goods';

const { gossip, board, stall, intel, barter } = townRules;

type Ask = (label: string, action: Action, reason?: string | null, primary?: boolean) => HTMLElement;

const row = (name: string, lines: (string | null | false)[], ...actions: HTMLElement[]) =>
  h('li', {}, h('div', {}, h('b', {}, name), ...lines.filter(Boolean).map((line) => h('span', {}, line))), h('span', {}, ...actions));
const list = (...items: HTMLElement[]) => h('ul', {}, ...items);
const placeName = (id: string): string => byId(locations, id).name;
const note = (text: string) => h('p', { class: 'note' }, text);

function goodsCounter(life: Life, ask: Ask): Node[] {
  return [note(`買下的丹藥當場服用。目前丹毒 ${describeToxicity(life)}。`),
    list(...goods.filter((good) => isSoldHere(life, good)).map((good) => row(good.name, [good.description],
      ask(`${priceOf(life, good.price)} 靈石`, { type: 'buy', id: good.id }, whyCannotBuy(life, good.id)))))];
}

function gossipCounter(save: LivingSave, ask: Ask): Node[] {
  const { life } = save;
  const reason = whyNoGossip(save);
  const spoken = reason === gossip.none || reason === gossip.full;
  return [note('付一壺茶錢，聽聽各地還有什麼你沒遇過的事。消息會標在地圖上，到了那裡就遇得到，需要遊歷的也必定遇上。'),
    h('p', { class: 'dose' }, ask(`打聽消息，${gossipPrice(life)} 靈石`, { type: 'gossip' }, spoken ? '' : reason, true), h('span', { class: 'note' }, spoken ? reason : `最多同時記著 ${gossip.most} 件`)),
    ...(life.town.rumors.length ? [list(...life.town.rumors.map((rumor) => row(placeName(rumor.location), [tellRumor(rumor)])))] : [])];
}

/** 榜文的一行：做什麼、難度與酬勞 */
const bountyLines = (bounty: Bounty): string[] => [
  describeBounty(bounty),
  `${bounty.kind === 'search' || bounty.kind === 'escort' ? '' : `${stageName(bounty.stage)}，`}酬勞 ${bounty.stones} 靈石${extraName(bounty) ? `，另給${extraName(bounty)}` : ''}`,
];
const bountyTitle = (bounty: Bounty): string => `${bountyRule(bounty.kind).name}，${placeName(bounty.target)}`;

function boardCounter(life: Life, ask: Ask): Node[] {
  const stock = stockHere(life)!;
  const full = life.town.bounties.length >= board.held ? `已接滿 ${board.held} 張` : null;
  const payable = payableAt(life).map(({ index }) => index);
  return [note(`榜文每 ${townRules.edition.years} 年換一批。揭下之後到榜上的地方辦事，辦成了回來領賞；護送的貨送到便當場付錢。`),
    ...(stock.board.length ? [list(...stock.board.map((bounty, index) => row(bountyTitle(bounty), bountyLines(bounty), ask('揭榜', { type: 'takeBounty', index }, full))))] : [note('這一批榜文都已揭下，等下一批再來。')]),
    ...(life.town.bounties.length ? [h('h3', {}, '手上的榜文'), list(...life.town.bounties.map((bounty, index) => row(bountyTitle(bounty), [
      ...bountyLines(bounty), bounty.done ? `已辦成，回${placeName(bounty.town)}領賞` : `期限還有${duration(bounty.deadline! - life.ageMonths)}`,
    ], payable.includes(index) ? ask('領賞', { type: 'claimBounty', index }, null, true) : ask('放棄', { type: 'dropBounty', index }))))] : [])];
}

function stallCounter(life: Life, ask: Ask): Node[] {
  return [note(`${stall.text}你的眼力 ${whole(sightOf(life))}，悟性與神識愈高愈好。`),
    list(...stockHere(life)!.stall.map((item, index) => {
      const { name, text } = byId(stall.looks, item.look);
      const ware = wareOf(item);
      return row(name, [text, item.sold ? null : !canSeeThrough(life, item) ? '看不透是真是假' : ware.effects.length ? `你看出來了：${ware.name}` : `你看出來了：${ware.name}，不必花這個錢`],
        ask(`${priceOf(life, stall.price)} 靈石`, { type: 'buyCurio', index }, item.sold ? '已賣出' : priceOf(life, stall.price) > life.stones ? '靈石不足' : null));
    }))];
}

function intelCounter(life: Life, ask: Ask): Node[] {
  const offers = intelOffers(life);
  return [note(intel.text), offers.length
    ? list(...offers.map(({ id, name, realm }) => row(name, [`${intel.realms[realm!]!.text}。`], ask(`${priceOf(life, intel.price)} 靈石`, { type: 'buyIntel', id }, whyNoIntel(life, id)))))
    : note('你能去的秘境都已去過，沒有消息可買。')];
}

function barterCounter(life: Life, ask: Ask): Node[] {
  return [note(barter.text), list(...stockHere(life)!.barter.map((offer, index) => {
    const wanted = byId(barter.asks, offer.ask);
    const held = offer.done ? [] : barterItems(life, offer);
    const least = offer.ask === 'gear' ? `，須${tierLabel(askedTier(life))}以上` : '';
    return h('li', { class: 'trade' }, h('div', {}, h('b', {}, byId(barter.gives, offer.give).name),
      h('span', {}, offer.done ? '已換走' : `想要${wanted.name}${least}`),
      ...(held.length ? [h('p', { class: 'offers' }, ...held.map(({ id, name }) => ask(`拿${name}換`, { type: 'tradeAway', index, id })))] : offer.done ? [] : [h('span', {}, '你手上沒有合用的')])));
  }))];
}

const tierLabel = (tier: number): string => tierName({ ...gearItems[0]!, tier });

function saleCounter(life: Life, ask: Ask): Node[] {
  const worn = Object.values(life.gear.worn);
  const items = life.gear.owned.map((id) => byId(gearItems, id)).sort((a, b) => a.tier - b.tier);
  return [note(townRule(life.location).fence ? '收貨人看貨不看人，出價比別處高。' : '賣價只看品階，各城都一樣；聽說瘴市出得高些。'),
    items.length ? list(...items.map((item) => {
      const price = `${saleValue(life, item)} 靈石`;
      return row(`${item.name}${worn.includes(item.id) ? '，穿戴中' : ''}`, [`${tierName(item)}${slotName(item.slot)}，${describePassive(item.passive)}`], ask(price, { type: 'sellGear', id: item.id }, whyCannotSell(life, item)));
    })) : note('你身上沒有裝備可賣。')];
}

const FEATURES = { stall: [stall.name, stallCounter], intel: [intel.name, intelCounter], barter: [barter.name, barterCounter] } as const;

/** 坊市：貨鋪、茶館、懸賞榜，以及各城自己的櫃檯 */
export function openTown({ currentSave, dispatch }: AppContext): void {
  const body = h('div', { class: 'slip-body' });
  const render = (): void => {
    const save = currentSave();
    if (save.phase !== 'life' || !stockHere(save.life)) return;
    const { life } = save;
    const { feature, notice } = townRule(life.location);
    if (counter === 'feature' && !feature) counter = 'goods';
    const ask: Ask = (label, action, reason = null, primary = false) => h('button', {
      type: 'button', class: primary ? 'button primary' : 'button', disabled: reason !== null,
      onClick: () => {
        dispatch(action);
        const after = currentSave();
        // 買賣引來了別的事，或這一世到此為止，就先離開櫃檯
        if (after.phase !== 'life' || after.life.adventure || after.life.encounter) {
          body.closest('dialog')?.close();
          return;
        }
        const { scrollTop } = body.closest('dialog')!;
        render();
        body.querySelector<HTMLButtonElement>('.counter button:not([disabled])')?.focus({ preventScroll: true });
        body.closest('dialog')!.scrollTop = scrollTop;
      },
    }, reason ? `${label}，${reason}` : label);
    const tabs: [Counter, string][] = [['goods', '貨鋪'], ['gossip', '茶館'], ['board', '懸賞榜'], ...(feature ? [['feature', FEATURES[feature][0]] as [Counter, string]] : []), ['sale', '賣裝備']];
    const content = counter === 'goods' ? goodsCounter(life, ask) : counter === 'gossip' ? gossipCounter(save, ask) : counter === 'board' ? boardCounter(life, ask)
      : counter === 'sale' ? saleCounter(life, ask) : FEATURES[feature!][1](life, ask);
    body.replaceChildren(
      h('p', { class: 'balance' }, '靈石 ', h('strong', {}, String(life.stones))),
      h('div', { class: 'tabs', role: 'group', 'aria-label': '坊市的櫃檯' }, ...tabs.map(([id, name]) => h('button', {
        type: 'button', class: 'button', 'data-counter': id, 'aria-pressed': String(id === counter), onClick: () => {
          counter = id;
          render();
          body.querySelector<HTMLButtonElement>(`[data-counter="${id}"]`)?.focus();
        },
      }, name))),
      ...(notice ? [note(notice)] : []),
      h('div', { class: 'counter' }, ...content),
    );
  };
  render();
  const save = currentSave();
  if (save.phase !== 'life') return;
  openDialog({ title: locationOf(save.life).name, className: 'loadout town', body: [body], choices: [{ label: '離開', primary: true }] });
}

/** 地圖上點開城鎮時，寫明那裡有什麼 */
export const townSummary = (id: string): string => {
  const { feature, favors, saleRate } = townRule(id);
  const own = goods.filter(({ town }) => town === id).map(({ name }) => name);
  return ['貨鋪、茶館、懸賞榜', feature && FEATURES[feature][0], favors && `${bountyRule(favors.kind).name}酬勞加倍`, saleRate && '高價收購裝備', own.length > 0 && `專賣${own.join('、')}`].filter(Boolean).join('，');
};
