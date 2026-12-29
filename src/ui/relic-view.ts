import { byId, gearItems, relicPairs, relics, skills } from '../core/data';
import { keepsakeName } from '../core/keepsake';
import { pastCause } from '../core/birth';
import { describeRelic } from '../core/relic-effects';
import { relicSlots } from '../core/relics';
import type { Meta, Settlement } from '../core/types';
import type { AppContext } from './app';
import { h } from './dom';
import { relicIcon } from './item-icon';

/** 這件飾品的成對效果；另一件還沒得到時只留一句暗示 */
export const pairHints = (id: string, { relics: owned }: Pick<Meta, 'relics'>): string[] =>
  relicPairs.filter((pair) => pair.relics.includes(id)).map((pair) => {
    const other = pair.relics.find((relic) => relic !== id)!;
    return owned.includes(other) ? `與${byId(relics, other).name}同帶．${pair.name}：${pair.description}` : '似乎與某件飾品相應';
  });

/** 投胎與結算畫面上，選擇下一世要帶的飾品 */
export function relicSummary(meta: Meta, { dispatch }: AppContext): HTMLElement | false {
  if (meta.relics.length === 0) return false;
  const slots = relicSlots(meta);
  const full = meta.equipped.length >= slots;
  return h('section', { class: 'perk-summary' },
    h('h2', {}, '隨身飾品'),
    h('p', { class: 'summary' }, `下一世可帶 ${slots} 件，已選 ${meta.equipped.length} 件。收藏 ${meta.relics.length} / ${relics.length}`),
    h('div', { class: 'relics choosing' }, ...meta.relics.map((id) => {
      const relic = byId(relics, id);
      const on = meta.equipped.includes(id);
      return h('button', {
        type: 'button', title: relic.lore, 'data-focus': `relic-${id}`, 'aria-pressed': String(on), disabled: full && !on, onClick: () => dispatch({ type: 'toggleRelic', id }),
      }, relicIcon(relic), h('div', {}, h('b', {}, relic.name), h('span', {}, describeRelic(relic, pastCause(meta))), ...pairHints(id, meta).map((hint) => h('span', { class: 'pair' }, hint))));
    })));
}

/** 前塵遺物：結算時挑一件刻上印記 */
export function keepsakePicker({ keepsakes }: Settlement, { marked }: Meta, { dispatch }: AppContext): HTMLElement | false {
  if (keepsakes.length === 0) return false;
  return h('section', { class: 'perk-summary' },
    h('h2', {}, '前塵遺物'),
    h('p', { class: 'summary' }, marked ? `${keepsakeName(marked)}已刻上印記，下一世築基後遊歷時會再遇見它，貴重的要等到金丹。` : '挑一件裝備或技法刻上印記，下一世築基或金丹後遊歷時取回。'),
    h('div', { class: 'relics choosing' }, ...keepsakes.map((item) => {
      const on = marked?.kind === item.kind && marked.id === item.id;
      const kind = item.kind === 'gear' ? '裝備' : '技法';
      return h('button', {
        type: 'button', title: item.kind === 'gear' ? byId(gearItems, item.id).lore : byId(skills, item.id).name, 'data-focus': `mark-${item.id}`, 'aria-pressed': String(on),
        onClick: () => dispatch({ type: 'mark', keepsake: item }),
      }, h('div', {}, h('b', {}, keepsakeName(item)), h('span', {}, kind)));
    })));
}
