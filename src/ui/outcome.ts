import type { BreakthroughOutcome } from '../core/breakthrough';
import { readClue } from '../core/adventure';
import type { Meta } from '../core/types';
import { readingView } from './codex-view';
import { openDialog } from './dialog';
import { h } from './dom';

const SEALS = { success: '成', failure: '潰', death: '隕' };

export function showOutcome(outcome: BreakthroughOutcome, meta: Meta, onClose: () => void): void {
  const { type, title, text, consequence, clue } = outcome;
  openDialog({
    title,
    className: `outcome ${type}`,
    body: [
      h('div', { class: 'outcome-seal', 'aria-hidden': 'true' }, SEALS[type]),
      h('p', {}, text),
      ...(consequence ? [h('p', { class: 'effect' }, `${consequence.name}：${consequence.effect}`)] : []),
      ...(consequence?.crippled ? [h('p', {}, '這條路到此為止。但你還活著。')] : []),
      ...(clue ? [h('p', {}, '關隘洞開的那一瞬，你忽然想起一段讀過的文字。'), readingView(readClue(meta, clue))] : []),
    ],
    choices: [{ label: type === 'death' ? '回首此生' : consequence?.crippled ? '另尋出路' : '繼續修行', primary: true }],
    onClose,
  });
}
