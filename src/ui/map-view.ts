import { byId, locations, map, type Location } from '../core/data';
import { sectOf } from '../core/sect';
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

/** 兩端都在這張地圖上的道路 */
const roadsIn = (places: Location[]) =>
  map.roads.filter(([a, b]) => [a, b].every((id) => places.some((p) => p.id === id)));

/** 遠近不一的小山，避開地點與道路，讓地圖有山勢起伏 */
function hills(places: Location[], seed: number): SVGGElement {
  const rng = new Rng(seed);
  const group = svg('g');
  const occupied = [
    ...places.map(place),
    ...roadsIn(places).flatMap(([a, b]) => {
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

/** 各州的河道與霧氣 */
const SCENERY: Record<string, { seed: number; river: string; mist: [number, number, number][] }> = {
  home: {
    seed: 83,
    river: 'M740 -20C790 50 720 110 750 180C780 250 740 280 720 340C680 420 770 480 750 560C735 620 700 660 690 740',
    mist: [[1290, 590, 150], [1450, 640, 170], [1360, 680, 190]],
  },
  central: {
    seed: 29,
    river: 'M-20 330C140 300 260 330 400 470C480 560 620 520 700 560C800 610 860 640 940 650C1060 660 1080 700 1100 740',
    mist: [[1330, 560, 160], [1450, 610, 150], [1380, 660, 200], [930, 690, 170]],
  },
};

/** 山川底圖；道路依資料畫出 */
function terrain(region: string): SVGSVGElement {
  const { seed, river, mist } = SCENERY[region]!;
  const places = locations.filter((l) => l.region === region);
  return svg(
    'svg',
    { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'none', class: 'map-art', 'aria-hidden': 'true' },
    svg('defs', {},
      gradient('hill0', [[0, '#3d7a86'], [0.6, '#7ea58b'], [1, '#d9c99e']]),
      gradient('hill1', [[0, '#4b7f63'], [0.6, '#93ad82'], [1, '#d9c99e']])),
    svg('path', { d: river, class: 'map-bank' }),
    svg('path', { d: river, class: 'map-river' }),
    hills(places, seed),
    ...roadsIn(places).map(([a, b]) => {
      const [from, to] = [place(byId(locations, a)), place(byId(locations, b))];
      const bend = (to.x - from.x) * 0.08;
      return svg('path', {
        d: `M${from.x} ${from.y}Q${(from.x + to.x) / 2 - bend * 0.4} ${(from.y + to.y) / 2 + bend} ${to.x} ${to.y}`, class: 'map-road',
      });
    }),
    svg('g', { class: 'map-mist' },
      ...mist.map(([cx, cy, rx]) => svg('ellipse', { cx, cy, rx, ry: 20 }))),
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
  city: 'M3 33V15H9V19H14V15H20V9L24 5L28 9V15H34V19H39V15H45V33ZM20 33V26C20 22 28 22 28 26V33M20 15H28',
  gengjin: 'M4 33L16 9L24 20L32 6L45 33ZM12 33V26H20V33M32 6V1L39 3L32 5',
  changqing: 'M21 33V22C6 24 4 12 14 11C14 2 32 1 33 10C45 11 43 24 27 22V33ZM24 22V14M24 18L30 14',
  canglan: 'M6 9H42L45 14H3ZM10 14V20H38V14M12 20Q9 27 13 33M20 20Q17 27 21 33M28 20Q25 27 29 33M36 20Q33 27 37 33',
  lieyang: 'M3 33L16 14H32L45 33ZM24 14C16 9 22 6 23 0C30 4 32 9 24 14ZM17 22L20 28M31 22L28 28',
  zhenyue: 'M8 33V27H16V21H24V15H32V9H40V33ZM32 9L36 3L40 9',
  taibai: 'M24 1L28 8V24H20V8ZM14 24H34M24 24V33M8 33H40',
  wuxiang: 'M9 6Q24 0 39 6V17C39 27 31 33 24 33S9 27 9 17ZM15 15Q18 11 22 15M26 15Q30 11 33 15M17 23Q24 29 31 23',
  beasts: 'M2 33L11 13L18 22L25 6L34 20L39 12L46 33ZM22 30L24 25L26 30M28 30L30 25L32 30',
  sea: 'M3 22Q10 15 17 22T31 22T45 22M3 30Q10 23 17 30T31 30T45 30M24 14L21 9L16 8L20 5L20 0L24 3L29 1L28 6L31 10L26 10Z',
  plain: 'M2 33H46M10 33V12M6 16H14M24 33V6M19 11H29M37 33V15M33 19H41',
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
  const tabs = h('div', { class: 'map-tabs', role: 'group', 'aria-label': '切換地圖' });
  const element = h('div', { class: 'map', role: 'group', 'aria-label': '地圖' }, nodes, tabs);
  const art = new Map(map.regions.map(({ id }) => [id, terrain(id)]));
  let shown = '';
  /** 上次更新時人在何處；人移動後地圖自動跟過去 */
  let lastLocation = '';

  function update(save: LivingSave): void {
    const { life, worldMonths } = save;
    if (life.location !== lastLocation) {
      lastLocation = life.location;
      shown = byId(locations, life.location).region;
    }
    element.querySelector('.map-art')?.remove();
    element.prepend(art.get(shown)!);
    tabs.replaceChildren(...map.regions.map(({ id, name }) => h('button', {
      type: 'button', class: 'quick', 'aria-pressed': String(id === shown), 'data-region': id,
      onClick: () => {
        shown = id;
        update(save);
        tabs.querySelector<HTMLButtonElement>(`[data-region="${id}"]`)?.focus();
      },
    }, name)));
    const home = sectOf(life)?.location;
    nodes.replaceChildren(...locations.filter((l) => l.region === shown).map((location) => {
      const here = life.location === location.id;
      const open = isOpenTo(life, location);
      const awake = location.kind === 'secretRealm' && realmSchedule(worldMonths).open;
      const mine = location.id === home;
      const status = here ? '所在地' : open ? '' : `${stageName(location.minStage)}可往`;
      const tag = !open ? status : awake ? '秘境開啟' : mine ? '師門' : '';
      const node = h('button', {
        type: 'button', 'data-location': location.id,
        class: `place${here ? ' here' : ''}${open ? '' : ' sealed'}${awake ? ' awake' : ''}`,
        'aria-label': [location.name, status, awake && '秘境開啟中', mine && '師門'].filter(Boolean).join('，'),
        onClick: () => onSelect(location),
      },
      svg('svg', { viewBox: '0 0 48 36', class: 'place-icon', 'aria-hidden': 'true' }, svg('path', { d: ICONS[location.id] ?? ICONS.ridge })),
      h('b', {}, location.name),
      tag && h('span', {}, tag));
      if (here) node.prepend(traveler());
      node.style.left = `${location.at[0]}%`;
      node.style.top = `${location.at[1]}%`;
      return node;
    }));
  }
  return { element, update };
}
