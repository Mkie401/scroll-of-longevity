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
  north: {
    seed: 47,
    river: 'M1000 -20C980 70 840 120 850 210C860 290 1010 300 1040 380C1070 470 900 480 890 560C880 640 780 660 800 740',
    mist: [[1330, 560, 150], [700, 690, 180], [520, 170, 130], [1000, 130, 140]],
  },
  south: {
    seed: 61,
    river: 'M-20 470C160 500 260 540 380 520C520 500 580 430 700 420C860 400 900 470 1010 460C1200 440 1300 420 1620 480',
    mist: [[520, 640, 200], [760, 560, 170], [1130, 660, 190], [1400, 570, 160], [560, 230, 130]],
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
  jiuxiao: 'M8 18C2 18 2 9 10 9C12 1 26 0 29 7C39 4 46 11 41 18ZM24 18L17 27H24L19 35M34 18L30 25H35L32 31M14 18L11 24',
  lingshuang: 'M24 1V35M9 9L39 27M39 9L9 27M24 7L19 3M24 7L29 3M24 29L19 33M24 29L29 33M14 12L13 6M34 24L35 30M34 12L35 6M14 24L13 30',
  jingang: 'M4 33V27H44V33M9 27V19H39V27M5 19H43L36 13H12ZM16 13V8H32V13M12 8H36L24 1ZM21 27V22H27V27',
  danding: 'M10 14H38C42 26 34 30 24 30S6 26 10 14ZM14 30L11 35M34 30L37 35M10 14L6 9M38 14L42 9M17 10Q24 4 31 10ZM24 6V2M18 21Q24 17 30 21',
  taiqing: 'M3 18Q24 -4 45 18Q24 40 3 18ZM24 10A8 8 0 1 0 24 26A8 8 0 1 0 24 10ZM24 15V21M21 18H27',
  coldPass: 'M3 33V13H8V17H13V13H18V17H30V13H35V17H40V13H45V33ZM19 33V25C19 21 29 21 29 25V33M24 13V3L33 6L24 9',
  snowfield: 'M2 32Q12 20 22 28T46 24M10 9V17M6 11L14 15M14 11L6 15M32 5V15M27 7L37 13M37 7L27 13M4 35H44',
  thunderMarsh: 'M27 1L15 18H24L18 34L36 13H26L33 1ZM4 34L10 28L13 34M38 34L42 27L46 34',
  qiangu: 'M12 14H36L39 33H9ZM15 14Q14 7 24 7T33 14M20 7L15 1M28 7L33 1M17 21Q24 17 31 21M17 27Q24 23 31 27',
  canjian: 'M20 33V13L25 9L23 15L28 11V33ZM12 33H36M8 29L4 20M40 29L45 18M17 25H31',
  wanhun: 'M17 9H31L34 25H14ZM20 9V5H28V9M24 5V1M18 25V33M24 25V35M30 25V33M24 13Q29 18 24 22Q19 18 24 13Z',
  xuesha: 'M24 2C32 13 36 18 36 24A12 11 0 0 1 12 24C12 18 16 13 24 2ZM18 24Q19 30 25 30M4 34H44',
  hehuan: 'M24 15C18 8 20 2 24 1C28 2 30 8 24 15ZM24 15C32 11 39 13 39 18C37 22 30 22 24 15ZM24 15C28 23 25 30 20 30C16 27 17 21 24 15ZM24 15C16 20 10 19 8 15C10 10 17 10 24 15ZM22 29L26 35',
  shiyin: 'M16 3H32L38 13L32 34H16L10 13ZM24 9V22M18 14H30M4 34H44',
  miasma: 'M8 17L12 8H36L40 17ZM12 17V28M36 17V28M20 28V21H28V28M2 32Q10 27 18 32T34 32T46 31M5 24Q9 21 12 24M37 24Q41 21 45 24',
  guForest: 'M12 33V20M12 20C3 20 3 7 12 5C21 7 21 20 12 20ZM34 33V18M34 18C24 18 25 3 34 1C43 3 44 18 34 18ZM22 33Q19 27 23 25T21 18M29 10H30M37 10H38',
  graves: 'M5 33V21Q5 15 10 15T15 21V33ZM20 33V13Q20 6 26 6T32 13V33ZM37 33V23Q37 18 41 18T45 23V33M2 33H46M23 14H29M26 11V19',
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
