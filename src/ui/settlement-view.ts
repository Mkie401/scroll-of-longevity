import { byId, endings, origins } from '../core/data';
import { rootName } from '../core/life';
import { stageName } from '../core/stages';
import type { Entry, Save } from '../core/types';
import type { AppContext } from './app';
import { openCodex } from './codex-view';
import { h } from './dom';
import { ageYears } from './format';
import { perkSummary } from './perk-tree-view';
import { keepsakePicker, relicSummary } from './relic-view';
import { themeButton } from './theme';

/** 活得久的一世大事紀很長，只留轉折，略過尋常奇遇 */
const highlights = (chronicle: Entry[]): Entry[] =>
  chronicle.length > 40 ? chronicle.filter((entry) => entry.kind !== 'normal') : chronicle;

export function settlementView(
  save: Extract<Save, { phase: 'settlement' }>,
  context: AppContext,
): HTMLElement {
  const { dispatch, openSaveMenu } = context;
  const { settlement, meta } = save;
  const ending = byId(endings, settlement.endingId);
  return h(
    'main',
    { class: 'hanging settlement' },
    h('p', { class: 'eyebrow' }, `${settlement.name}，${byId(origins, settlement.originId).name}，${rootName(settlement.roots)}`),
    h('h1', {}, ending.name),
    h('p', { class: 'lead' }, ending.text),
    ...(ending.asides ?? []).filter(({ flag }) => settlement.asides.includes(flag)).map(({ text }) => h('p', { class: 'lead' }, text)),
    h('p', { class: 'summary' }, `享年${ageYears(settlement.ageMonths)}，止於${stageName(settlement.maxStage)}。`),
    h('h2', {}, '大事紀'),
    h(
      'ol',
      { class: 'chronicle' },
      ...highlights(settlement.chronicle).map((entry) =>
        h('li', { class: entry.kind }, h('span', {}, ageYears(entry.age)), h('p', {}, entry.text))),
    ),
    h('h2', {}, '輪迴點數'),
    h(
      'table',
      { class: 'points' },
      h('tbody', {}, ...settlement.lines.map((line) =>
        h('tr', {}, h('th', { scope: 'row' }, line.label), h('td', {}, `+${line.points}`)))),
      h('tfoot', {},
        h('tr', {}, h('th', { scope: 'row' }, '本世所得'), h('td', {}, String(settlement.total)))),
    ),
    perkSummary(meta, context),
    keepsakePicker(settlement, meta, context),
    relicSummary(meta, context),
    h(
      'div',
      { class: 'row' },
      h('button', { type: 'button', class: 'button primary large', onClick: () => dispatch({ type: 'nextLife' }) }, '再入輪迴'),
      h('button', { type: 'button', class: 'button', onClick: openSaveMenu }, '存檔'),
      h('button', { type: 'button', class: 'button', onClick: () => openCodex(save) }, '圖鑑'),
      themeButton(),
    ),
  );
}
