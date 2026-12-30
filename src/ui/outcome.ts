import type { BreakthroughOutcome } from '../core/breakthrough';
import { readClue } from '../core/adventure';
import type { CorePart } from '../core/golden-core';
import type { Meta } from '../core/types';
import { readingView } from './reading-view';
import { openDialog } from './dialog';
import { h } from './dom';

/** 結丹評分的明細 */
export const coreTable = (parts: CorePart[]): HTMLElement =>
  h('dl', { class: 'core-score' }, ...parts.map(({ label, value, max, detail }) =>
    h('div', {}, h('dt', {}, label), h('dd', {}, `${value} / ${max}`), h('span', {}, detail ?? ''))));

const SEALS = { success: '成', failure: '潰', death: '隕' };

export function showOutcome(outcome: BreakthroughOutcome, meta: Meta, onClose: () => void): void {
  const { type, title, text, consequence, clue, core, stolen, bolt } = outcome;
  openDialog({
    title,
    className: `outcome ${type}`,
    body: [
      h('div', { class: 'outcome-seal', 'aria-hidden': 'true' }, SEALS[type]),
      h('p', {}, text),
      ...(bolt ? [h('p', { class: 'effect' }, bolt)] : []),
      ...(core ? [h('p', { class: 'effect' }, `結丹評分 ${core.score}，${core.grade}${core.uplifted ? '（勝過心魔，跳升一階）' : ''}`), coreTable(core.parts)] : []),
      ...(stolen ? [h('p', { class: 'effect' }, `竊得天賦：${stolen}`)] : []),
      ...(consequence ? [h('p', { class: 'effect' }, `${consequence.name}：${consequence.effect}`)] : []),
      ...(consequence?.crippled ? [h('p', {}, '這條路到此為止。但你還活著。')] : []),
      ...(clue ? [h('p', {}, '關隘洞開的那一瞬，你忽然想起一段讀過的文字。'), readingView(readClue(meta, clue))] : []),
    ],
    choices: [{ label: type === 'death' ? '回首此生' : consequence?.crippled ? '另尋出路' : '繼續修行', primary: true }],
    onClose,
  });
}
