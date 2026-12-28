import { type Reading } from '../core/adventure';
import { nextBeat } from '../core/characters';
import { isComplete } from '../core/clues';
import { adventureCategories, adventures, ancestorPages, characters, clues, mainClues, relics, type Character, type Clue } from '../core/data';
import type { LivingSave, Meta } from '../core/types';
import { openDialog } from './dialog';
import { h } from './dom';
import { chineseNumber } from './format';
import { relicList } from './relic-view';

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

function characterView(save: LivingSave, person: Character): HTMLElement {
  const { life, meta } = save;
  if (!person.beats.some(({ id }) => meta.adventuresSeen.includes(id))) return entry('未曾謀面的人', person.hint);
  const met = person.beats.filter(({ id }) => life.adventures.includes(id));
  const next = nextBeat(save, person);
  const read = person.pages.filter(({ id }) => meta.pages.includes(id));
  return h('li', {}, h('div', {},
    h('b', {}, person.name),
    h('span', {}, met.length ? `這一世：${met.map(({ name }) => name).join('、')}` : '這一世還沒有見過。'),
    h('span', {}, next && (met.length || !next.flags) ? next.reminder : met.length ? '這一世的故事，已經說完了。' : '這一世已經錯過了。'),
    ...(read.length ? [h('details', {}, h('summary', {}, `${person.work}，已讀 ${read.length} 頁`), ...read.map(readingView))] : [])));
}

/** 圖鑑：跨世保留的線索、人物、飾品與奇遇，沒遇過的只給提示 */
export function openCodex(save: LivingSave): void {
  const { meta } = save;
  const others = adventures.filter(({ category }) => category !== 'story');
  const seen = others.filter(({ id }) => meta.adventuresSeen.includes(id));
  openDialog({
    title: '圖鑑',
    className: 'loadout codex',
    body: [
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
      h('h3', {}, `飾品（${meta.relics.length} / ${relics.length}）`),
      h('p', { class: 'note' }, '秘境最深處的獎勵，每一件只會得到一次。得到後生生世世帶在身上，全部同時生效。'),
      relicList(meta),
      ...adventureCategories.filter(({ id }) => id !== 'story').flatMap(({ id, name }) => {
        const known = seen.filter((a) => a.category === id);
        return [
          h('h3', {}, `${name}（${known.length} / ${others.filter((a) => a.category === id).length}）`),
          h('ul', {}, ...known.map((a) => entry(a.name, a.text ?? a.outcomes?.[0]?.text ?? ''))),
        ];
      }),
    ],
    choices: [{ label: '關閉', primary: true }],
  });
}
