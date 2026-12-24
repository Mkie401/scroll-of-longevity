import { byId, facilities, grounds, sectPlaces, type PlaceKind, type SectGround } from '../core/data';
import { sectOf } from '../core/sect';
import type { LivingSave } from '../core/types';
import { h, svg } from './dom';
import { sectScenery } from './sect-scenery';
import { swordPeak } from './sword-peak';
import { placeNote } from './sect-view';

const WIDTH = 1600;
const HEIGHT = 720;

/** 左上角色資訊與右上日期、修為的範圍，不放小景，文字才看得清楚 */
const underHud = (x: number, y: number) => y < 400 && (x < 430 || x > 1150);

/** 各處的小圖示，畫在 48x36 的格子裡 */
const ICONS: Record<PlaceKind, string> = {
  gate: 'M6 34V10M42 34V10M2 10H46L41 4H7ZM6 17H42M20 17V10M28 17V10',
  hall: 'M2 17C11 16 18 11 24 3C30 11 37 16 46 17ZM8 17V32M40 17V32M4 33H44M18 33V22H30V33',
  missions: 'M7 5H41V31H7ZM13 11H20V20H13ZM26 11H34V17H26ZM14 25H33M12 31V36M36 31V36',
  library: 'M9 34V14H39V34ZM5 14H43L36 7H12ZM17 7L24 1L31 7M15 20V34M21 20V34M27 20V34M33 20V34M9 20H39',
  pills: 'M12 15H36C41 27 34 31 24 31S7 27 12 15ZM15 30L12 36M33 30L36 36M18 11Q24 5 30 11ZM24 7V2',
  arena: 'M4 34L10 22H38L44 34ZM10 22V16M38 22V16M10 16H38M17 12L29 1M31 12L19 1',
  ancestral: 'M17 32V8Q24 1 31 8V32ZM12 34H36M21 13H27M21 18H27M21 23H27M7 32V20M41 32V20M5 20H9M39 20H43',
  lecture: 'M4 16L24 5L44 16ZM9 16V33M39 16V33M3 34H45M19 21H29V26H19ZM15 34Q15 29 19 29T23 34M25 34Q25 29 29 29T33 34',
  mentor: 'M24 4A5 5 0 0 1 24 14A5 5 0 0 1 24 4ZM14 34Q14 17 24 17T34 34ZM9 15A4 4 0 0 1 9 23A4 4 0 0 1 9 15ZM2 34Q2 25 9 25Q12 25 13 27M39 15A4 4 0 0 1 39 23A4 4 0 0 1 39 15ZM46 34Q46 25 39 25Q36 25 35 27',
  vein: 'M3 34L15 12L22 22L29 7L45 34ZM24 34Q18 29 24 25T24 15M31 34Q27 31 31 28M17 34Q13 31 17 28',
  room: 'M5 18L24 5L43 18M9 17V33H39V17M20 33V23H28V33M13 21H17V26H13ZM31 21H35V26H31Z',
  facility: 'M24 2L29 14L42 15L32 23L36 35L24 28L12 35L16 23L6 15L19 14Z',
};
const FACILITY_ICONS: Record<string, string> = {
  temperingForge: 'M8 27H40L36 34H12ZM15 27V22H33V27M14 17L36 3M33 1L39 6M18 19L13 13',
  herbGarden: 'M3 33H45M10 33V20M10 24Q3 22 4 14Q11 15 10 24M24 33V13M24 20Q14 17 15 6Q25 8 24 20M24 20Q34 17 33 6Q23 8 24 20M38 33V20M38 24Q45 22 44 14Q37 15 38 24',
  tideCliff: 'M4 34V8L20 4L24 16L20 34ZM24 22Q31 14 37 20T46 20M24 29Q31 21 37 27T46 27M24 35Q31 28 37 34T46 34',
  firePool: 'M3 28C8 20 40 20 45 28C40 36 8 36 3 28ZM24 27C14 22 20 13 23 4C31 11 34 21 24 27ZM12 26L10 18M36 26L38 18',
  stoneArray: 'M4 33V20L10 16L15 20V33ZM19 33V9L25 4L30 9V33ZM34 33V20L39 16L45 20V33ZM15 20L19 9M30 9L34 20',
  swordTomb: 'M3 34Q24 24 45 34ZM21.4 22L21.4 7L24 1L26.6 7L26.6 22ZM18.5 24Q24 20 29.5 24M24 22L24 29M9.3 27.4L2.9 17.2L2.1 12L6.4 15L12.8 25.1ZM8.1 29.9Q10.2 24.9 15.6 25.3M11 26.3L14 31M35.2 25.1L41.6 15L45.9 12L45.1 17.2L38.7 27.4ZM32.4 25.3Q37.8 24.9 39.9 29.9M37 26.3L34 31',
  myriadPrison: 'M6 34V6H42V34ZM14 6V34M22 6V34M30 6V34M38 6V34M6 20H42M20 17H28V25H20Z',
};

/** 底圖：各宗自己的景色，加上連接各處的小路 */
function scene(ground: SectGround): SVGSVGElement {
  const spot = ([x, y]: [number, number]) => ({ x: (x / 100) * WIDTH, y: (y / 100) * HEIGHT });
  const paths = ground.paths.map(([a, b]) => [spot(ground.at[a]!), spot(ground.at[b]!)] as const);
  const kept = [
    ...Object.values(ground.at).map(spot),
    ...paths.flatMap(([from, to]) => [0.25, 0.5, 0.75].map((t) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }))),
  ];
  const peak = ground.sect === 'taibai';
  return svg(
    'svg',
    { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'none', class: `ground-art${peak ? ' sword-peak' : ''}`, 'aria-hidden': 'true' },
    ...(peak ? swordPeak(Object.values(ground.at).map(spot).filter(({ y }) => y < HEIGHT * 0.6))
      : sectScenery(ground.sect, (x, y) => underHud(x, y) || kept.some((o) => Math.hypot((o.x - x) * 0.8, o.y - y) < 78))),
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
      const name = kind === 'room' ? ground.room.name : kind === 'facility' ? facility!.name : byId(sectPlaces, kind).name;
      const { text, urgent } = placeNote(save, kind);
      const node = h('button', {
        type: 'button', 'data-place': kind, class: `ground-spot${kind === 'facility' ? ' special' : ''}${urgent ? ' urgent' : ''}`,
        'aria-label': [name, text].filter(Boolean).join('，'), onClick: () => onEnter(kind),
      },
      svg('svg', { viewBox: '0 0 48 36', 'aria-hidden': 'true' },
        svg('path', { d: (kind === 'facility' && FACILITY_ICONS[facility!.id]) || ICONS[kind] })),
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
