import { achievementPoints, shopLevel, shopPrice } from '../core/achievement-shop';
import { shopItems, type ShopItem } from '../core/data';
import type { AppContext } from './app';
import { h } from './dom';
import { chineseNumber } from './format';

/** 成就商店：以成就點買永久有效的商品 */
export function shopView(context: AppContext): HTMLElement {
  const content = h('div', { class: 'collection shop' });

  function row(item: ShopItem): HTMLElement {
    const { meta } = context.currentSave();
    const { id, name, description, prices, note } = item;
    const level = shopLevel(meta, id);
    const price = shopPrice(meta, item);
    const at = (value: number) => description.replace('{level}', String(value));
    const label = prices.length > 1 ? `${name}（${level} / ${prices.length} 級）` : name;
    return h('li', { class: level > 0 && 'done' },
      h('span', { class: 'feat-seal', role: 'img', 'aria-label': level ? '已買' : '未買', title: level ? '已買' : '未買' }, level > 0 && (prices.length > 1 ? chineseNumber(level) : '得')),
      h('div', {},
        h('b', {}, label),
        level > 0 && h('span', {}, at(level)),
        price !== null && h('span', {}, level > 0 ? `下一級：${at(level + 1)}` : at(1)),
        h('span', {}, note)),
      h('button', { type: 'button', class: 'button', 'data-item': id, disabled: price === null || price > achievementPoints(meta), 'aria-label': price === null ? `${name}已買滿` : `以 ${price} 成就點買${name}`, onClick: () => {
        context.dispatch({ type: 'buyShopItem', id });
        render();
        content.querySelector<HTMLElement>(`[data-item="${id}"]`)?.focus({ preventScroll: true });
      } }, price === null ? (prices.length > 1 ? '已買滿' : '已買下') : `${price} 點`));
  }

  function render(): void {
    content.replaceChildren(
      h('p', { class: 'note' }, `現有成就點 ${achievementPoints(context.currentSave().meta)}。達成成就得點，買下後永久有效，每一世都能用；重骰的按鈕在投胎後、踏入仙途之前。`),
      h('div', { class: 'feats' }, h('ul', {}, ...shopItems.map(row))));
  }

  render();
  return content;
}
