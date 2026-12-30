import { byId, facilities, grounds, sectPlaces, type PlaceKind, type SectGround } from '../core/data';
import { sectOf } from '../core/sect';
import { vaultName } from '../core/vault';
import type { LivingSave } from '../core/types';
import { h, svg } from './dom';
import { groundScene } from './ground-icons';
import { sectScenery } from './sect-scenery';
import { placeNote } from './sect-view';

const WIDTH = 1600;
const HEIGHT = 720;

/** 底圖：各宗自己的景色，加上連接各處的小路 */
function scene(ground: SectGround): SVGSVGElement {
  const spot = ([x, y]: [number, number]) => ({ x: (x / 100) * WIDTH, y: (y / 100) * HEIGHT });
  const paths = ground.paths.map(([a, b]) => [spot(ground.at[a]!), spot(ground.at[b]!)] as const);
  // 高處的建築要有浮岩或石柱托著，低處的就在山腳
  const aloft = Object.values(ground.at).map(spot).filter(({ y }) => y < HEIGHT * 0.6);
  return svg(
    'svg',
    { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'none', class: `ground-art land ${ground.sect}`, 'aria-hidden': 'true' },
    ...sectScenery(ground.sect, aloft),
    ...paths.map(([from, to]) => svg('path', {
      d: `M${from.x} ${from.y}Q${(from.x + to.x) / 2} ${(from.y + to.y) / 2 + 18} ${to.x} ${to.y}`, class: 'ground-path',
    })),
  );
}

export interface GroundView {
  element: HTMLElement;
  update: (save: LivingSave) => void;
}

/** 自家宗門的內部地圖。只在弟子身處山門時更新與顯示 */
export function createGround(onEnter: (place: PlaceKind) => void): GroundView {
  const spots = h('div', { class: 'ground-spots' });
  const element = h('div', { class: 'ground', role: 'group', 'aria-label': '宗門地圖' }, spots);
  let drawn = '';

  function update(save: LivingSave): void {
    const { id } = sectOf(save.life)!;
    const ground = grounds.find(({ sect }) => sect === id)!;
    if (drawn !== id) {
      drawn = id;
      element.querySelector('.ground-art')?.remove();
      element.prepend(scene(ground));
    }
    const facility = facilities.find(({ sect }) => sect === id);
    const focused = spots.querySelector(':focus')?.getAttribute('data-place');
    spots.replaceChildren(...(Object.entries(ground.at) as [PlaceKind, [number, number]][]).map(([kind, [x, y]]) => {
      const name = kind === 'room' ? ground.room.name : kind === 'facility' ? facility!.name : kind === 'vault' ? vaultName(save.life).name : byId(sectPlaces, kind).name;
      const { text, urgent } = placeNote(save, kind);
      const node = h('button', {
        type: 'button', 'data-place': kind, class: `ground-spot${kind === 'facility' ? ' special' : ''}${urgent ? ' urgent' : ''}`,
        'aria-label': [name, text].filter(Boolean).join('，'), onClick: () => onEnter(kind),
      },
      svg('svg', { viewBox: '0 0 64 54', class: `place-icon land ${id}`, 'aria-hidden': 'true' }, ...groundScene(kind, id, facility?.id)),
      h('b', {}, name),
      text && h('span', {}, text));
      node.style.left = `${x}%`;
      node.style.top = `${y}%`;
      return node;
    }));
    if (focused) spots.querySelector<HTMLButtonElement>(`[data-place="${focused}"]`)?.focus();
  }
  return { element, update };
}
