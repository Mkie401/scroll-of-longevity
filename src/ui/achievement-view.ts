import { achievementPoints } from '../core/achievement-shop';
import { progressOf, type Progress } from '../core/achievements';
import { achievementGroups, achievements, type Achievement } from '../core/data';
import type { Save } from '../core/types';
import { h } from './dom';

/** 記住上次的篩選 */
let group: string | null = null;
let finished: boolean | null = null;

/** 成就：全部列出，未達成的也看得到條件與進度 */
export function achievementView(save: Save): HTMLElement {
  const life = save.phase === 'life' ? save.life : null;
  const items = achievements.map((achievement) => ({ achievement, progress: progressOf(achievement, save.meta, life) }));
  const reached = (list: typeof items) => list.filter(({ progress }) => progress.done);
  const content = h('div', { class: 'collection' });

  function choices<T>(name: string, options: [value: T, label: string][], current: T, choose: (value: T) => void): HTMLElement {
    return h('div', { role: 'group', 'aria-label': name }, h('b', {}, name), ...options.map(([value, label]) => {
      const key = `${name}:${value}`;
      return h('button', {
        type: 'button', 'data-key': key, 'aria-pressed': String(value === current), onClick: () => {
          choose(value);
          render();
          content.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus({ preventScroll: true });
        },
      }, label);
    }));
  }

  function row({ name, description, points }: Achievement, { done, now, need }: Progress): HTMLElement {
    const label = done ? '已達成' : '未達成';
    return h('li', { class: done && 'done' },
      h('span', { class: 'feat-seal', role: 'img', 'aria-label': label, title: label }, done && '成'),
      h('div', {}, h('b', {}, name), h('span', {}, description)),
      h('small', {}, [!done && need > 1 && `${now} / ${need}`, `${points} 點`].filter(Boolean).join('，')));
  }

  function render(): void {
    const shown = items.filter(({ achievement, progress }) =>
      (group === null || achievement.group === group) && (finished === null || progress.done === finished));
    content.replaceChildren(
      h('p', { class: 'note' }, `跨世保留，達成當下就會記下。已達成 ${reached(items).length} / ${items.length}，現有成就點 ${achievementPoints(save.meta)}，可在成就商店使用`),
      h('div', { class: 'sieve' },
        choices<string | null>('類別', [[null, '全部'], ...achievementGroups.map(({ id, name }): [string, string] => {
          const all = items.filter(({ achievement }) => achievement.group === id);
          return [id, `${name} ${reached(all).length}/${all.length}`];
        })], group, (value) => { group = value; }),
        choices<boolean | null>('進度', [[null, '全部'], [true, '已達成'], [false, '未達成']], finished, (value) => { finished = value; })),
      h('div', { class: 'feats' },
        ...achievementGroups.flatMap(({ id, name }) => {
          const list = shown.filter(({ achievement }) => achievement.group === id);
          return list.length ? [h('h3', {}, name), h('ul', {}, ...list.map(({ achievement, progress }) => row(achievement, progress)))] : [];
        }),
        !shown.length && h('p', { class: 'note' }, '這裡還沒有符合的成就。')));
  }

  render();
  return content;
}
