import type { Save } from '../core/types';
import { achievementView } from './achievement-view';
import { shelfView } from './bookshelf-view';
import { collectionView } from './collection-view';
import { openDialog } from './dialog';
import { h } from './dom';

/** 記住上次看的分頁 */
let tab: 'collection' | 'hearsay' | 'achievement' = 'collection';

/** 圖鑑：收藏、見聞與成就，任何階段都能翻看 */
export function openCodex(save: Save): void {
  const page = h('div', { class: 'codex-page' });
  const tabs = h('div', { class: 'tabs', role: 'group', 'aria-label': '圖鑑分頁' });
  const show = (): void => {
    page.replaceChildren(tab === 'collection' ? collectionView(save.meta) : tab === 'achievement' ? achievementView(save) : shelfView(save));
    tabs.querySelectorAll('button').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.tab === tab)));
  };
  tabs.append(...([['collection', '收藏'], ['hearsay', '見聞'], ['achievement', '成就']] as const).map(([id, name]) => h('button', {
    type: 'button', class: 'button', 'data-tab': id, onClick: () => {
      tab = id;
      show();
    },
  }, name)));
  show();
  openDialog({ title: '圖鑑', className: 'codex', body: [tabs, page], choices: [{ label: '關閉', primary: true }] });
}
