import { describeBoons } from '../core/boons';
import { byId, relics } from '../core/data';
import type { Meta } from '../core/types';
import { h } from './dom';
import { relicIcon } from './item-icon';

/** 得到過的飾品與效果 */
export const relicList = ({ relics: held }: Meta): HTMLElement =>
  h('ul', { class: 'relics' }, ...held.map((id) => {
    const relic = byId(relics, id);
    return h('li', { title: relic.lore }, relicIcon(relic), h('div', {}, h('b', {}, relic.name), h('span', {}, describeBoons(relic.effects))));
  }));

/** 投胎與結算畫面上，跟著輪迴的飾品 */
export const relicSummary = (meta: Meta): HTMLElement | false =>
  meta.relics.length > 0 && h('section', { class: 'perk-summary' },
    h('h2', {}, '隨身飾品'),
    h('p', { class: 'summary' }, `每一世都帶著，全部同時生效。已得 ${meta.relics.length} / ${relics.length}`),
    relicList(meta));
