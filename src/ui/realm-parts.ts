import type { Action } from '../core/game';
import { lootName } from '../core/haul';
import type { MazeDelve, PalaceDelve, TowerDelve, TrialDelve, VoyageDelve } from '../core/types';
import { h, svg } from './dom';

/** 有行囊與資源的秘境；古洞只有層數，沿用原本的行動與遇敵流程 */
export type Exploring = TowerDelve | MazeDelve | VoyageDelve | PalaceDelve | TrialDelve;
export type Run = (action: Action) => () => void;


export const ATTRIBUTES = { insight: '悟性', mood: '心境', luck: '運氣' } as const;

export type Fact = [label: '對手' | '考驗' | '代價' | '收穫', text: string];

/** 三選一的一枚玉簡；tone 沿用地圖上由弱到強的顏色 */
export interface Way {
  name: string;
  text: string;
  tag: string;
  tone: 'easy' | 'even' | 'hard' | 'deadly';
  facts: Fact[];
  /** 秘境盡頭的死鬥 */
  final?: boolean;
  disabled?: boolean;
}

export const wayCard = (way: Way, onClick: () => void, index: number): HTMLElement =>
  h('button', { type: 'button', class: way.final ? 'way final' : 'way', 'data-way': index, 'data-tone': way.tone, disabled: way.disabled, onClick },
    h('span', { class: 'way-tag' }, way.tag),
    h('b', {}, way.name), h('span', { class: 'way-text' }, way.text),
    h('span', { class: 'way-facts' }, ...way.facts.map(([label, text]) => h('span', { class: label === '收穫' ? 'gain' : undefined }, h('i', {}, label), h('span', {}, text)))));

export interface RealmButton { id: string; label: string; note: string; primary?: boolean; disabled?: boolean; onClick: () => void }


/** 戰利品的小圖示，畫在 24 見方的格子裡 */
export const LOOT_ICONS: Record<string, string> = {
  stones: 'M8 8Q3 13 5 19H19Q21 13 16 8ZM8 8L6 4H18L16 8M10 13H14V16H10Z',
  hoard: 'M4 10H20V20H4ZM4 10L7 5H17L20 10M10 10V14H14V10',
  qiStone: 'M12 3L19 9L16 20H8L5 9ZM5 9H19M12 3V20',
  marrow: 'M12 3C16 9 18 12 18 15A6 6 0 0 1 6 15C6 12 8 9 12 3ZM9 15Q10 18 13 18',
  pill: 'M9 4H15V8Q19 11 19 15T15 21H9Q5 19 5 15T9 8ZM8 14H16',
  greatPill: 'M4 8H20V20H4ZM4 8L6 4H18L20 8M12 11A3 3 0 1 0 12 17A3 3 0 1 0 12 11Z',
  slip: 'M8 3H16V15L13 18L16 21H8ZM11 7V14M13.5 7V12',
  gear: 'M18 3L21 6L10 17L7 14ZM5 12L12 19M7 17L3 21',
  practice: 'M5 4H19V20H5ZM9 8H15M9 12H15M9 16H13',
  insight: 'M12 3L14 9L20 9L15.5 13L17 20L12 16L7 20L8.5 13L4 9L10 9Z',
  blade: 'M18 3L21 6L10 17L7 14ZM5 12L12 19M7 17L3 21',
  mark: 'M6 10H18V20H6ZM9 10V6H15V10M9 13H15M9 17H15M12 13V17',
  herb: 'M12 21V9M12 13Q5 13 5 6Q12 6 12 13M12 10Q19 10 19 3Q12 3 12 10',
  rareHerb: 'M12 21V11M12 11Q4 12 4 5Q10 4 12 11Q14 4 20 5Q20 12 12 11M8 21H16',
  recipe: 'M6 3H18V21H6ZM9 7H15M12 11A3 3 0 1 0 12 17A3 3 0 1 0 12 11Z',
  elixir: 'M9 4H15V8Q19 11 19 15T15 21H9Q5 19 5 15T9 8ZM8 14H16',
  antidote: 'M5 8H19L17 20H7ZM8 8V5H16V8M12 11V17M9 14H15',
  plate: 'M12 3A9 9 0 1 0 12 21A9 9 0 1 0 12 3ZM12 3V21M3 12H21M6 6L18 18M18 6L6 18',
  fragment: 'M6 3H18V14L14 12L11 17L6 15ZM9 7H15M9 10H14',
  settle: 'M12 4A3 3 0 1 0 12 10A3 3 0 1 0 12 4ZM5 20Q6 12 12 12T19 20Z',
  peach: 'M12 7C6 4 3 10 5 14Q7 19 12 21Q17 19 19 14C21 10 18 4 12 7ZM12 7Q12 4 16 3',
};

export function haulList({ haul }: Exploring): HTMLElement {
  const counts = new Map<string, number>();
  for (const id of haul) counts.set(id, (counts.get(id) ?? 0) + 1);
  return h('div', { class: 'haul' }, h('b', {}, '行囊'), haul.length
    ? h('ul', {}, ...[...counts].map(([id, count]) => h('li', {},
      svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: LOOT_ICONS[id] ?? LOOT_ICONS.stones })),
      h('span', {}, lootName(id)), count > 1 && h('i', {}, `x${count}`))))
    : h('span', {}, '還是空的。離開秘境時才真正到手'));
}
