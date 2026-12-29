import { brewCost, brewRate, furnaceLevel, isBeyond, productOf, superbRate, whyCannotBrew } from '../core/alchemy';
import { abodeRules, elixirRules } from '../core/data';
import type { Action } from '../core/game';
import { describeToxicity, toxicityFrom } from '../core/toxicity';
import type { Life } from '../core/types';
import { h } from './dom';
import { duration, percent } from './format';
import { pillIcon } from './item-icon';

/** 這次開爐要不要加靈材；切換後由外層重畫 */
let adding = false;

/** 開爐煉丹的清單，洞府與宗門的丹房共用。act 產生按下後的處理 */
export function alchemyPanel(life: Life, act: (action: Action) => () => void, redraw: () => void): Node[] {
  const level = furnaceLevel(life);
  if (level === null) return [];
  const ingredient = adding && life.ingredients > 0;
  const { mishap } = abodeRules.brewing;
  return [
    h('h3', {}, '開爐煉丹'),
    h('p', { class: 'note' }, `丹爐 ${level} 級。目前丹毒 ${describeToxicity(life)}。`),
    ...(life.ingredients > 0 ? [h('p', { class: 'dose' }, h('button', {
      type: 'button', class: 'button', 'aria-pressed': String(ingredient), onClick: () => {
        adding = !ingredient;
        redraw();
      },
    }, ingredient ? '這一爐加入靈材' : '加入靈材'), h('span', { class: 'note' }, `現有 ${life.ingredients} 份，每爐一份，成功率與極品機會都會提高`))] : []),
    h('ul', { class: 'recipes' }, ...abodeRules.recipes.map((recipe) => {
      const product = productOf(recipe);
      const reason = whyCannotBrew(life, recipe);
      const locked = isBeyond(life, recipe);
      return h('li', { class: locked ? 'locked' : undefined }, pillIcon(product),
        h('div', {}, h('b', {}, `${product.name}${recipe.batch > 1 ? `，一爐 ${recipe.batch} 枚` : ''}`),
          h('span', {}, `${product.description}，丹毒 +${Math.ceil(toxicityFrom(life, product.toxicity))}`),
          !locked && h('span', {}, `成丹 ${percent(brewRate(life, recipe, ingredient))}，其中極品 ${percent(superbRate(life, recipe, ingredient))}，費時${duration(recipe.months)}`)),
        h('span', {}, h('button', {
          type: 'button', class: 'button', 'data-mark': recipe.id, disabled: reason !== null, onClick: act({ type: 'brew', recipe: recipe.id, ...(ingredient && { ingredient }) }),
        }, locked ? reason! : `${brewCost(life, recipe)} 靈石${reason ? `，${reason}` : ''}`)));
    })),
    h('p', { class: 'note' }, `極品藥效為 ${percent(elixirRules.superb)} 且不留丹毒。炸爐會賠掉靈石，並染上 ${mishap.toxicity} 點丹毒，失手太重則經脈受損。煉成的丹藥收在整備的物品欄。`),
  ];
}
