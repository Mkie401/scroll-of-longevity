import type { BreakthroughOutcome } from '../core/breakthrough';
import { openDialog } from './dialog';
import { h } from './dom';

const SEALS = { success: '成', failure: '潰', death: '隕' };

export function showOutcome(outcome: BreakthroughOutcome, onClose: () => void): void {
  const { type, title, text, consequence } = outcome;
  openDialog({
    title,
    className: `outcome ${type}`,
    body: [
      h('div', { class: 'outcome-seal', 'aria-hidden': 'true' }, SEALS[type]),
      h('p', {}, text),
      ...(consequence ? [h('p', { class: 'effect' }, `${consequence.name}：${consequence.effect}`)] : []),
    ],
    choices: [{ label: type === 'death' ? '回首此生' : '繼續修行', primary: true }],
    onClose,
  });
}
