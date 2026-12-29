import { type Reading } from '../core/adventure';
import { nextBeat } from '../core/characters';
import { isComplete } from '../core/clues';
import { adventureCategories, adventures, ancestorPages, characters, clues, mainClues, type Character, type Clue } from '../core/data';
import type { LivingSave, Meta, Save } from '../core/types';
import { achievementView } from './achievement-view';
import { collectionView } from './collection-view';
import { openDialog } from './dialog';
import { h } from './dom';
import { chineseNumber } from './format';

/** 線索或手稿的一頁：標題、紙張的樣子與內文 */
export const readingView = ({ title, preface, text }: Reading): HTMLElement =>
  h('article', { class: 'reading' }, h('h3', {}, title), ...(preface ? [h('p', { class: 'note' }, preface)] : []), ...text.split('\n').map((line) => h('p', {}, line)));

const entry = (name: string, ...lines: string[]) => h('li', {}, h('div', {}, h('b', {}, name), ...lines.map((line) => h('span', {}, line))));

function clueView(meta: Meta, clue: Clue): HTMLElement {
  if (isComplete(meta, clue)) return h('li', {}, readingView({ title: clue.name, text: clue.text }));
  const found = clue.fragments?.filter(({ id }) => meta.clues.includes(id)) ?? [];
  if (!clue.fragments || !found.length) return entry('未知的線索', clue.hint);
  return h('li', {}, h('div', {},
    h('b', {}, `${clue.name}（${found.length} / ${clue.fragments.length} 片）`),
    h('span', {}, clue.hint),
    h('ol', { class: 'fragments' }, ...clue.fragments.map(({ id, text, hint }) =>
      meta.clues.includes(id) ? h('li', {}, text) : h('li', { class: 'missing' }, `缺。${hint}`)))));
}

/** 這一世與他走到了哪裡 */
function currentStory(save: LivingSave, person: Character): string[] {
  const met = person.beats.filter(({ id }) => save.life.adventures.includes(id));
  const next = nextBeat(save, person);
  return [
    met.length ? `這一世：${met.map(({ name }) => name).join('、')}` : '這一世還沒有見過。',
    next && (met.length || !next.flags) ? next.reminder : met.length ? '這一世的故事，已經說完了。' : '這一世已經錯過了。',
  ];
}

function characterView(save: Save, person: Character): HTMLElement {
  const { meta } = save;
  if (!person.beats.some(({ id }) => meta.adventuresSeen.includes(id))) return entry('未曾謀面的人', person.hint);
  const read = person.pages.filter(({ id }) => meta.pages.includes(id));
  return h('li', {}, h('div', {},
    h('b', {}, person.name),
    ...(save.phase === 'life' ? currentStory(save, person) : []).map((line) => h('span', {}, line)),
    ...(read.length ? [h('details', {}, h('summary', {}, `${person.work}，已讀 ${read.length} 頁`), ...read.map(readingView))] : [])));
}

/** 見聞：跨世保留的線索、人物與奇遇，沒遇過的只給提示 */
function chronicleView(save: Save): HTMLElement {
  const { meta } = save;
  const others = adventures.filter(({ category, paused }) => category !== 'story' && !paused);
  const seen = others.filter(({ id }) => meta.adventuresSeen.includes(id));
  return h('div', { class: 'loadout hearsay' },
    h('p', { class: 'note' }, `跨世保留，奇遇已見 ${seen.length} / ${others.length}`),
    h('h3', {}, `主線線索（${clues.filter((clue) => isComplete(meta, clue)).length} / ${clues.length}）`),
    h('p', { class: 'note' }, `得到後永遠記得。《破界》須集齊其中${chineseNumber(mainClues.length)}條主線，「${clues.filter(({ side }) => side).map(({ name }) => name).join('」與「')}」是旁證，不在其列。`),
    h('ul', {}, ...clues.map((clue) => clueView(meta, clue))),
    h('h3', {}, '劇情人物'),
    h('p', { class: 'note' }, '輪迴之後，他們不會記得你；讀過的文字會留在這裡。'),
    h('ul', {}, ...characters.map((person) => characterView(save, person))),
    h('h3', {}, `祖師遺刻（${ancestorPages.filter(({ id }) => meta.pages.includes(id)).length} / ${ancestorPages.length}）`),
    h('p', { class: 'note' }, '以殘碑為試煉的宗門，把祖師的話留在秘境最深處。每次走到盡頭，或許讀得到一段。'),
    h('ul', {}, ...ancestorPages.filter(({ id }) => meta.pages.includes(id)).map((page) => h('li', {}, readingView(page)))),
    ...adventureCategories.filter(({ id }) => id !== 'story').flatMap(({ id, name }) => {
      const known = seen.filter((a) => a.category === id);
      return [
        h('h3', {}, `${name}（${known.length} / ${others.filter((a) => a.category === id).length}）`),
        h('ul', {}, ...known.map((a) => entry(a.name, a.text ?? a.outcomes?.[0]?.text ?? ''))),
      ];
    }));
}

/** 記住上次看的分頁 */
let tab: 'collection' | 'hearsay' | 'achievement' = 'collection';

/** 圖鑑：收藏、見聞與成就，任何階段都能翻看 */
export function openCodex(save: Save): void {
  const page = h('div', { class: 'codex-page' });
  const tabs = h('div', { class: 'tabs', role: 'group', 'aria-label': '圖鑑分頁' });
  const show = (): void => {
    page.replaceChildren(tab === 'collection' ? collectionView(save.meta) : tab === 'achievement' ? achievementView(save) : chronicleView(save));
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
