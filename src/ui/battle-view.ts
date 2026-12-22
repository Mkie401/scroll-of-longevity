import type { BattleLine, Side } from '../core/battle';
import { byId, enemies } from '../core/data';
import { stageName } from '../core/stages';
import type { BattleResult } from '../core/travel';
import { h } from './dom';
import { chineseNumber } from './format';

const LINE_DELAY = 520;
const LUNGE = 26;

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 逐行播放戰報。勝負在播放前已決定並存檔，跳過或關閉都不影響結果。 */
export function showBattle(result: BattleResult, onClose: () => void): void {
  const { report, deadly, notes } = result;
  const enemy = byId(enemies, result.enemyId);

  const player = createFighter('player', result.playerName, stageName(result.playerStage));
  const foe = createFighter('enemy', enemy.name, stageName(result.enemyStage));
  const fighters = { player, enemy: foe };
  const reportBox = h('div', { class: 'report', tabindex: 0, role: 'log' });
  const verdict = h('div', { class: 'verdict' });
  const button = h('button', { type: 'button', class: 'button primary' }, '直接看結果');
  const dialog = h(
    'dialog',
    { class: 'slip battle', 'aria-labelledby': 'battle-title' },
    h('h2', { id: 'battle-title' }, deadly ? '死鬥' : '交鋒'),
    h('div', { class: 'slip-body' },
      h('div', { class: 'arena' }, player.element, h('b', {}, '對'), foe.element),
      reportBox, verdict),
    h('div', { class: 'slip-choices' }, button),
  );

  const queue = report.rounds.flatMap((round) =>
    round.lines.map((line, index) => ({ line, heading: index === 0 ? round.number : null })));
  let next = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function createFighter(side: Side, name: string, stage: string) {
    const bars = (['hp', 'qi'] as const).map((kind) => {
      const max = kind === 'hp' ? report.maxHp[side] : report.maxQi[side];
      const value = h('span', {}, `${max} / ${max}`);
      const track = h('i', {});
      return {
        kind,
        element: h('div', { class: `bar ${kind}` }, h('span', {}, kind === 'hp' ? '氣血' : '靈力'), track, value),
        set: (current: number) => {
          value.textContent = `${current} / ${max}`;
          track.style.setProperty('--ratio', String(current / max));
        },
      };
    });
    const portrait = h('div', { class: 'portrait', 'aria-hidden': 'true' }, name.slice(0, 1));
    const element = h(
      'section',
      { class: `fighter ${side}` },
      portrait,
      h('h3', {}, name, ' ', h('span', {}, stage)),
      h('div', {}, ...bars.map((bar) => bar.element)),
    );
    return { element, portrait, set: (line: BattleLine) => bars.forEach((bar) => bar.set(line[bar.kind][side])) };
  }

  function show(animate: boolean): void {
    const item = queue[next];
    if (!item) return;
    next += 1;
    const { line, heading } = item;
    if (heading !== null) reportBox.append(h('h4', {}, `第${chineseNumber(heading)}回合`));
    reportBox.append(h('p', { class: line.side ?? undefined }, line.text));
    if (!animate) return;
    player.set(line);
    foe.set(line);
    reportBox.scrollTop = reportBox.scrollHeight;
    if (!line.hit || reducedMotion()) return;
    const mark = h('span', { class: 'hit', 'aria-hidden': 'true' }, `-${line.hit.amount}`);
    mark.addEventListener('animationend', () => mark.remove());
    fighters[line.hit.target].element.append(mark);
    if (line.side) {
      const distance = line.side === 'player' ? LUNGE : -LUNGE;
      fighters[line.side].portrait.animate(
        [{ transform: 'none' }, { transform: `translateX(${distance}px)` }, { transform: 'none' }],
        { duration: 260, easing: 'ease-out' },
      );
    }
  }

  function play(): void {
    show(true);
    timer = setTimeout(next < queue.length ? play : finish, LINE_DELAY);
  }

  function finish(): void {
    clearTimeout(timer);
    while (next < queue.length) show(false);
    const last = queue.at(-1)?.line;
    if (last) {
      player.set(last);
      foe.set(last);
    }
    reportBox.scrollTop = reportBox.scrollHeight;
    const won = report.winner === 'player';
    const reason = report.timeout ? '久戰未決，以剩餘氣血論勝負。' : '';
    const ending = won ? '你勝了。' : deadly ? '你倒在了這裡。' : '你敗了。';
    verdict.className = won ? 'verdict good' : 'verdict bad';
    verdict.replaceChildren(h('p', {}, `${reason}${ending}${notes.length ? `${notes.join('，')}。` : ''}`));
    button.textContent = result.slainBy ? '回首此生' : '繼續修行';
    button.onclick = () => dialog.close();
  }

  button.onclick = finish;
  dialog.addEventListener('close', () => {
    clearTimeout(timer);
    dialog.remove();
    onClose();
  });
  document.body.append(dialog);
  dialog.showModal();
  button.focus();
  play();
}
