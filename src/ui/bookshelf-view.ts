import { nextBeat } from '../core/characters';
import { isComplete } from '../core/clues';
import { ancestorPages, assembly, remnantPages, characters, clues, hearsay, mainClues, type Character, type Clue } from '../core/data';
import { recall, recorded, recordedCategories } from '../core/hearsay';
import type { LivingSave, Meta, Save } from '../core/types';
import { h, svg } from './dom';
import { chineseNumber } from './format';
import { readingView } from './reading-view';

/** 書架上的一冊；found 是已經得知的則數 */
interface Book {
  id: string;
  name: string;
  note?: string;
  found: number;
  total: number;
  content: () => HTMLElement[];
}

const entry = (name: string, ...lines: string[]) => h('li', {}, h('b', {}, name), ...lines.map((line) => h('p', {}, line)));

function clueView(meta: Meta, clue: Clue): HTMLElement {
  if (isComplete(meta, clue)) return h('li', {}, readingView({ title: clue.name, text: clue.text }));
  const found = clue.fragments?.filter(({ id }) => meta.clues.includes(id)) ?? [];
  if (!clue.fragments || !found.length) return entry('未知的線索', clue.hint);
  return h('li', {},
    h('b', {}, `${clue.name}（${found.length} / ${clue.fragments.length} 片）`),
    h('p', {}, clue.hint),
    h('ol', { class: 'fragments' }, ...clue.fragments.map(({ id, text, hint }) =>
      meta.clues.includes(id) ? h('li', {}, text) : h('li', { class: 'missing' }, `缺。${hint}`))));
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

const isMet = (meta: Meta, person: Character): boolean => person.beats.some(({ id }) => meta.adventuresSeen.includes(id));

function characterView(save: Save, person: Character): HTMLElement[] {
  const { meta } = save;
  if (!isMet(meta, person)) return [entry('未曾謀面的人', person.hint)];
  const read = person.pages.filter(({ id }) => meta.pages.includes(id));
  return [
    entry(person.name, ...(save.phase === 'life' ? currentStory(save, person) : []), ...(read.length ? [`${person.work}，已讀 ${read.length} 頁`] : [])),
    ...read.map((page) => h('li', {}, readingView(page))),
  ];
}

function books(save: Save): Book[] {
  const { meta } = save;
  const departed = remnantPages.filter(({ id }) => meta.pages.includes(id));
  const engraved = ancestorPages.filter(({ id }) => meta.pages.includes(id));
  const special: Record<(typeof hearsay.books)[number]['id'], Pick<Book, 'found' | 'total' | 'content'>> = {
    clues: { found: clues.filter((clue) => isComplete(meta, clue)).length, total: clues.length, content: () => clues.map((clue) => clueView(meta, clue)) },
    characters: { found: characters.filter((person) => isMet(meta, person)).length, total: characters.length, content: () => characters.flatMap((person) => characterView(save, person)) },
    remnants: { found: departed.length, total: remnantPages.length, content: () => departed.map((page) => h('li', {}, readingView(page))) },
    ancestors: { found: engraved.length, total: ancestorPages.length, content: () => engraved.map((page) => h('li', {}, readingView(page))) },
  };
  const fill = (note: string) => note
    .replace('{main}', chineseNumber(mainClues.length))
    .replace('{side}', clues.filter(({ side }) => side).map(({ name }) => name).join('」與「'));
  return [
    ...hearsay.books.map(({ id, name, note }) => ({ id, name, note: fill(note), ...special[id] })),
    ...recordedCategories.map(({ id, name }) => {
      const all = recorded.filter(({ category }) => category === id);
      const seen = all.filter((a) => meta.adventuresSeen.includes(a.id));
      return { id, name, found: seen.length, total: all.length, content: () => [
        ...seen.map((a) => entry(a.name, recall(a))),
        ...(id === 'assembly' ? assembly.pages.filter((page) => meta.pages.includes(page.id)).map((page) => h('li', {}, readingView(page))) : []),
      ] };
    }),
  ];
}

/** 架上空處的擺設：一只插著畫軸的瓶、一只香爐，顏色取自介面的變數 */
const ornaments = [
  () => svg('svg', { viewBox: '0 0 120 170', class: 'ornament', 'aria-hidden': 'true' },
    svg('path', { class: 'roll', d: 'M44 92 30 22l11-2 14 72Z M58 92 57 8h12l1 84Z M72 92 86 30l11 3-14 59Z' }),
    svg('path', { class: 'knob', d: 'm30 22-2-9 7-1 2 9Z M60 8V0h6v8Z m28 22 2-8 6 2-2 8Z' }),
    svg('path', { class: 'jar', d: 'M38 84h50l-4 12c14 10 18 24 14 42-2 14-8 24-14 32H42c-6-8-12-18-14-32-4-18 0-32 14-42Z' }),
    svg('path', { class: 'trace', d: 'M42 96h42 M29 124q8-8 17 0t17 0 17 0 17 0 M36 154h54' })),
  () => svg('svg', { viewBox: '0 0 120 170', class: 'ornament', 'aria-hidden': 'true' },
    svg('path', { class: 'trace', d: 'M60 84c-10-12 10-20 0-34s8-20 2-32' }),
    svg('path', { class: 'jar', d: 'M34 108c2-14 14-20 26-20s24 6 26 20Z M22 112h76v8h-6c0 20-8 30-18 34l6 16h-9l-6-14H55l-6 14h-9l6-16c-10-4-18-14-18-34h-6Z' }),
    svg('path', { class: 'trace', d: 'M36 130h48 M46 100h28' })),
];

/** 見聞：一冊一個項目，在架上挑一冊翻開來讀 */
export function shelfView(save: Save): HTMLElement {
  const all = books(save);
  const root = h('div', { class: 'hearsay' });
  const half = Math.ceil(all.length / 2);

  const showShelf = (returning?: string): void => {
    root.replaceChildren(
      h('p', { class: 'note' }, `跨世保留，奇遇已見 ${recorded.filter(({ id }) => save.meta.adventuresSeen.includes(id)).length} / ${recorded.length}。挑一冊翻開來讀。`),
      h('div', { class: 'bookcase' }, ...[all.slice(0, half), all.slice(half)].map((row, r) => h('div', { class: 'shelf' },
        ...row.map((book, i) => h('button', {
          type: 'button', class: book.found ? 'book' : 'book blank', 'data-book': book.id, 'data-cloth': (i + r * 3) % 7,
          'aria-label': `${book.name}，${book.found} / ${book.total}`,
          // 收得愈多的一冊愈厚，高矮略有參差
          style: `--thick: ${Math.min(book.total, 90)}; --tall: ${[96, 88, 93, 85, 95, 90, 87][(i + r * 4) % 7]}%`,
          onClick: () => openBook(book),
        }, h('span', { class: 'label' }, book.name), h('small', {}, `${book.found}/${book.total}`))),
        ornaments[r]!()))),
    );
    if (returning) root.querySelector<HTMLElement>(`[data-book='${returning}']`)?.focus();
  };

  const openBook = (book: Book): void => {
    const index = all.indexOf(book);
    const content = book.content();
    const missing = book.total - book.found;
    const leaves = h('div', { class: 'leaves', tabindex: 0, role: 'region', 'aria-label': book.name },
      h('header', {}, h('h3', {}, book.name), h('span', {}, `${book.found} / ${book.total}`)),
      book.note ? h('p', { class: 'note' }, book.note) : null,
      content.length ? h('ul', {}, ...content) : h('p', { class: 'note' }, '這一冊還是空白的。'),
      content.length && missing ? h('p', { class: 'note' }, `尚有 ${missing} 則未曾得知。`) : null);
    const folio = h('span', { class: 'folio', 'aria-live': 'polite' });
    let page = 0;
    let count = 1;
    /** 內容以分欄排成一頁頁，翻頁就是橫移一個跨頁 */
    const turn = (to: number): void => {
      const gap = parseFloat(getComputedStyle(leaves).columnGap) || 0;
      const spread = leaves.clientWidth + gap;
      count = Math.max(1, Math.ceil((leaves.scrollWidth + gap - 2) / spread));
      page = Math.min(Math.max(to, 0), count - 1);
      leaves.scrollLeft = page * spread;
      folio.textContent = `第 ${page + 1} / ${count} 頁`;
      back.disabled = page === 0;
      next.disabled = page === count - 1;
    };
    const flip = (step: number) => {
      turn(page + step);
      // 按鈕停用後會失去焦點，交回書頁，方向鍵才能接著翻
      if (back.disabled || next.disabled) leaves.focus();
    };
    const back = h('button', { type: 'button', class: 'button', onClick: () => flip(-1) }, '上一頁');
    const next = h('button', { type: 'button', class: 'button', onClick: () => flip(1) }, '下一頁');
    leaves.addEventListener('keydown', (event) => {
      const step = { ArrowLeft: -1, PageUp: -1, ArrowRight: 1, PageDown: 1 }[event.key];
      if (!step) return;
      event.preventDefault();
      turn(page + step);
    });
    leaves.addEventListener('wheel', (event) => {
      event.preventDefault();
      if (Math.abs(event.deltaY) < 20 || event.timeStamp - turned < 250) return;
      turned = event.timeStamp;
      turn(page + Math.sign(event.deltaY));
    }, { passive: false });
    let turned = 0;
    root.replaceChildren(
      h('div', { class: 'open-book', 'data-cloth': (index % half + (index < half ? 0 : 3)) % 7 }, leaves),
      h('div', { class: 'book-foot' },
        h('button', { type: 'button', class: 'button', onClick: () => showShelf(book.id) }, '放回書架'), back, folio, next));
    new ResizeObserver(() => turn(page)).observe(leaves);
    turn(0);
    leaves.focus();
  };

  showShelf();
  return root;
}
