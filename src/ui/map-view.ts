import { byId, locations, map, type Location } from '../core/data';
import { isOpenTo, realmSchedule } from '../core/map';
import { Rng } from '../core/rng';
import { stageName } from '../core/stages';
import type { LivingSave } from '../core/types';
import { h, svg } from './dom';
import { gradient } from './landscape';

const WIDTH = 1600;
const HEIGHT = 720;
const place = ({ at: [x, y] }: Location) => ({ x: (x / 100) * WIDTH, y: (y / 100) * HEIGHT });

/** 左上角色資訊與右上日期、修為所在的範圍，不畫山，文字才看得清楚 */
const underHud = (x: number, y: number) => y < 400 && (x < 430 || x > 1150);

/** 遠近不一的小山，避開地點與道路，讓地圖有山勢起伏 */
function hills(): SVGGElement {
  const rng = new Rng(83);
  const group = svg('g');
  const occupied = [
    ...locations.map(place),
    ...map.roads.flatMap(([a, b]) => {
      const [from, to] = [place(byId(locations, a)), place(byId(locations, b))];
      return [0.25, 0.5, 0.75].map((t) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }));
    }),
  ];
  const spots = Array.from({ length: 150 }, () => ({ x: rng.range(20, WIDTH - 20), y: rng.range(60, HEIGHT - 10), size: rng.range(26, 62) }))
    .filter((spot) => !underHud(spot.x, spot.y - spot.size) && occupied.every((o) => Math.hypot((o.x - spot.x) * 0.8, o.y - spot.y + spot.size / 2) > 74))
    .sort((a, b) => a.y - b.y);
  for (const { x, y, size } of spots) {
    const [left, right] = [size * rng.range(0.8, 1.2), size * rng.range(0.8, 1.2)];
    const peak = size * rng.range(0.9, 1.4);
    const line = `M${x - left} ${y}Q${x - left * 0.4} ${y - peak * 0.5} ${x} ${y - peak}Q${x + right * 0.35} ${y - peak * 0.55} ${x + right} ${y}`;
    group.append(
      svg('path', { d: `${line}Z`, fill: `url(#hill${rng.int(0, 1)})` }),
      svg('path', { d: line, class: 'map-ridge' }),
      svg('path', { d: `M${x} ${y - peak}q${size * 0.12} ${peak * 0.3} ${size * 0.04} ${peak * 0.62}M${x + size * 0.12} ${y - peak * 0.8}q${size * 0.2} ${peak * 0.25} ${size * 0.26} ${peak * 0.5}`, class: 'map-texture' }),
    );
  }
  return group;
}

/** 山川底圖；道路依資料畫出 */
function terrain(): SVGSVGElement {
  const river = 'M740 -20C790 50 720 110 750 180C780 250 740 280 720 340C680 420 770 480 750 560C735 620 700 660 690 740';
  return svg(
    'svg',
    { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'none', class: 'map-art', 'aria-hidden': 'true' },
    svg('defs', {},
      gradient('hill0', [[0, '#3d7a86'], [0.6, '#7ea58b'], [1, '#d9c99e']]),
      gradient('hill1', [[0, '#4b7f63'], [0.6, '#93ad82'], [1, '#d9c99e']])),
    svg('path', { d: river, class: 'map-bank' }),
    svg('path', { d: river, class: 'map-river' }),
    hills(),
    ...map.roads.map(([a, b]) => {
      const [from, to] = [place(byId(locations, a)), place(byId(locations, b))];
      const bend = (to.x - from.x) * 0.08;
      return svg('path', {
        d: `M${from.x} ${from.y}Q${(from.x + to.x) / 2 - bend * 0.4} ${(from.y + to.y) / 2 + bend} ${to.x} ${to.y}`, class: 'map-road',
      });
    }),
    svg('g', { class: 'map-mist' },
      ...[[1290, 590, 150], [1450, 640, 170], [1360, 680, 190]].map(([cx, cy, rx]) => svg('ellipse', { cx, cy, rx, ry: 20 }))),
  );
}

/** 各地點的小圖示，畫在 48x36 的格子裡 */
const ICONS: Record<string, string> = {
  village: 'M4 32V20L14 11L24 20V32ZM22 32V23L32 14L43 23V32ZM11 32V25H17V32',
  market: 'M5 18L10 8H38L43 18ZM8 18V32H40V18M16 8L14 18M24 8V18M32 8L34 18M20 32V24H28V32',
  bamboo: 'M12 33V6M22 33V3M33 33V8M12 13L4 9M12 20L19 15M22 11L30 6M22 22L14 26M33 16L42 12M33 24L26 21',
  pool: 'M4 24C8 14 40 14 44 24C40 34 8 34 4 24ZM12 23C16 19 22 27 26 23S34 21 37 24M16 29H30',
  temple: 'M3 17C12 16 18 12 24 4C30 12 36 16 45 17ZM10 17V32M38 17V32M7 32H41M19 32V22H29V32',
  ridge: 'M2 33L14 10L21 20L30 5L46 33ZM14 10L16 19M30 5L31 18',
  qixia: 'M2 33C10 28 12 8 23 6C32 5 35 24 46 33ZM17 33V25C17 20 29 20 29 25V33',
  cliff: 'M4 33V12L18 8V33ZM28 33L42 6M39 3L45 9M32 24L37 27M22 33L30 16',
  marsh: 'M3 26Q12 20 24 26T45 26M3 32Q12 26 24 32T45 32M12 22V8M12 12L6 7M30 22V5M30 10L37 5M22 22V13',
  secretRealm: 'M4 33C4 12 14 4 24 4S44 12 44 33ZM15 33C15 20 19 14 24 14S33 20 33 33ZM24 14V33',
};

const traveler = () => svg('svg', { viewBox: '0 0 24 30', class: 'traveler', 'aria-hidden': 'true' },
  svg('path', { d: 'M12 11C6 14 5 24 3 29H21C19 24 18 14 12 11Z' }), svg('circle', { cx: 12, cy: 7, r: 5 }));

export interface MapView {
  element: HTMLElement;
  update: (save: LivingSave) => void;
}

export function createMap(onSelect: (location: Location) => void): MapView {
  const nodes = h('div', { class: 'map-nodes' });
  return {
    element: h('div', { class: 'map', role: 'group', 'aria-label': '地圖' }, terrain(), nodes),
    update: ({ life, worldMonths }) => {
      nodes.replaceChildren(...locations.map((location) => {
        const here = life.location === location.id;
        const open = isOpenTo(life, location);
        const awake = location.kind === 'secretRealm' && realmSchedule(worldMonths).open;
        const status = here ? '所在地' : open ? '' : `${stageName(location.minStage)}可往`;
        const node = h('button', {
          type: 'button', 'data-location': location.id,
          class: `place${here ? ' here' : ''}${open ? '' : ' sealed'}${awake ? ' awake' : ''}`,
          'aria-label': [location.name, status, awake && '秘境開啟中'].filter(Boolean).join('，'),
          onClick: () => onSelect(location),
        },
        svg('svg', { viewBox: '0 0 48 36', class: 'place-icon', 'aria-hidden': 'true' }, svg('path', { d: ICONS[location.id] ?? ICONS.ridge })),
        h('b', {}, location.name),
        (!open || awake) && h('span', {}, open ? '秘境開啟' : status));
        if (here) node.prepend(traveler());
        node.style.left = `${location.at[0]}%`;
        node.style.top = `${location.at[1]}%`;
        return node;
      }));
    },
  };
}
