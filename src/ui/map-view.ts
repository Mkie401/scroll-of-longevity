import { canEnterRealm } from '../core/expedition';
import { isAwaited } from '../core/characters';
import { byId, locations, map, realms, type Location } from '../core/data';
import { sectOf } from '../core/sect';
import { foesMet, isOpenTo, threatOf, travelMonths } from '../core/map';
import { stageName, stageRange } from '../core/stages';
import type { Life, LivingSave } from '../core/types';
import { h, svg } from './dom';
import { THREATS, duration } from './format';
import { HEIGHT, WIDTH, createHaze, createTerrain, roadsIn } from './map-terrain';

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
  taibai: 'M24 0L28 7L27 23H21L20 7ZM24 5V20M15 21Q19 26 24 25Q29 26 33 21L31 28H17ZM22 28H26V33H22ZM8 33H40',
  wuxiang: 'M9 6Q24 0 39 6V17C39 27 31 33 24 33S9 27 9 17ZM15 15Q18 11 22 15M26 15Q30 11 33 15M17 23Q24 29 31 23',
  beasts: 'M2 33L11 13L18 22L25 6L34 20L39 12L46 33ZM22 30L24 25L26 30M28 30L30 25L32 30',
  sea: 'M3 22Q10 15 17 22T31 22T45 22M3 30Q10 23 17 30T31 30T45 30M24 14L21 9L16 8L20 5L20 0L24 3L29 1L28 6L31 10L26 10Z',
  plain: 'M2 33H46M8 26.6L3.5 15.5L3.6 10.2L7.3 13.9L11.8 25ZM6.4 28.9Q9.3 24.3 14.6 25.6M9.9 25.8L12 31M22.4 23.7L24.5 8.9L27.9 3.3L29.6 9.6L27.5 24.4ZM19.2 25.3Q25.3 22.1 30.1 26.8M25 24.1L24 31M36.5 26.8L41.1 17.4L44.6 14.4L44.4 19L39.8 28.4ZM34.1 27.2Q38.8 26.3 41 30.5M38.1 27.6L36 32',
  jiuxiao: 'M8 18C2 18 2 9 10 9C12 1 26 0 29 7C39 4 46 11 41 18ZM24 18L17 27H24L19 35M34 18L30 25H35L32 31M14 18L11 24',
  lingshuang: 'M24 1V35M9 9L39 27M39 9L9 27M24 7L19 3M24 7L29 3M24 29L19 33M24 29L29 33M14 12L13 6M34 24L35 30M34 12L35 6M14 24L13 30',
  jingang: 'M4 33V27H44V33M9 27V19H39V27M5 19H43L36 13H12ZM16 13V8H32V13M12 8H36L24 1ZM21 27V22H27V27',
  danding: 'M10 14H38C42 26 34 30 24 30S6 26 10 14ZM14 30L11 35M34 30L37 35M10 14L6 9M38 14L42 9M17 10Q24 4 31 10ZM24 6V2M18 21Q24 17 30 21',
  taiqing: 'M3 18Q24 -4 45 18Q24 40 3 18ZM24 10A8 8 0 1 0 24 26A8 8 0 1 0 24 10ZM24 10Q30 14 24 18T24 26',
  coldPass: 'M3 33V13H8V17H13V13H18V17H30V13H35V17H40V13H45V33ZM19 33V25C19 21 29 21 29 25V33M24 13V3L33 6L24 9',
  snowfield: 'M2 32Q12 20 22 28T46 24M10 9V17M6 11L14 15M14 11L6 15M32 5V15M27 7L37 13M37 7L27 13M4 35H44',
  thunderMarsh: 'M27 1L15 18H24L18 34L36 13H26L33 1ZM4 34L10 28L13 34M38 34L42 27L46 34',
  qiangu: 'M12 14H36L39 33H9ZM15 14Q14 7 24 7T33 14M20 7L15 1M28 7L33 1M17 21Q24 17 31 21M17 27Q24 23 31 27',
  canjian: 'M20 33V13L25 9L23 15L28 11V33ZM12 33H36M8 29L4 20M40 29L45 18M17 25H31',
  wanhun: 'M17 9H31L34 25H14ZM20 9V5H28V9M24 5V1M18 25V33M24 25V35M30 25V33M24 13Q29 18 24 22Q19 18 24 13Z',
  xuesha: 'M24 2C32 13 36 18 36 24A12 11 0 0 1 12 24C12 18 16 13 24 2ZM18 24Q19 30 25 30M4 34H44',
  hehuan: 'M24 15C18 8 20 2 24 1C28 2 30 8 24 15ZM24 15C32 11 39 13 39 18C37 22 30 22 24 15ZM24 15C28 23 25 30 20 30C16 27 17 21 24 15ZM24 15C16 20 10 19 8 15C10 10 17 10 24 15ZM22 29L26 35',
  shiyin: 'M16 3H32L38 13L32 34H16L10 13ZM11 10H37M13 26H35M21 14H27V22H21ZM4 34H44',
  miasma: 'M8 17L12 8H36L40 17ZM12 17V28M36 17V28M20 28V21H28V28M2 32Q10 27 18 32T34 32T46 31M5 24Q9 21 12 24M37 24Q41 21 45 24',
  guForest: 'M12 33V20M12 20C3 20 3 7 12 5C21 7 21 20 12 20ZM34 33V18M34 18C24 18 25 3 34 1C43 3 44 18 34 18ZM22 33Q19 27 23 25T21 18M29 10H30M37 10H38',
  graves: 'M5 33V21Q5 15 10 15T15 21V33ZM20 33V13Q20 6 26 6T32 13V33ZM37 33V23Q37 18 41 18T45 23V33M2 33H46M24 13H28M24 17H28M24 21H28',
  reedFerry: 'M3 27H45L39 34H10ZM24 27V10M10 25V7M10 7Q14 3 12 -1M16 25V11M16 11Q20 7 18 3M36 25V9M36 9Q40 5 38 1M31 25V13M31 13Q35 9 33 5',
  oldMine: 'M4 33L13 9H35L44 33ZM16 33V18H32V33M13 18H35M17 24L31 30M31 24L17 30',
  steles: 'M5 33V15Q10 9 15 15V33ZM19 33V7Q24 0 29 7V33ZM33 33V13Q38 7 43 13V33ZM22 12H26M22 17H26M22 22H26M8 20H12M36 19H40M2 33H46',
  starfall: 'M4 27Q24 41 44 27Q24 17 4 27ZM24 25L19 17L10 16L17 10L15 1L24 6L33 1L31 10L38 16L29 17Z',
  pineHunt: 'M13 1L22 13H17L24 24H2L9 13H4ZM13 24V33M36 7L43 17H39L46 27H26L33 17H29ZM36 27V33M4 33H46',
  frozenAbyss: 'M2 14L11 9L18 14L26 7L35 13L46 9V16L38 34L30 21L24 35L17 21L9 32ZM11 9V15M26 7V14M35 13V18',
  vineVillage: 'M24 34C10 27 38 21 24 13C16 8 25 3 32 5M12 17L20 10H4ZM6 17V25H18V17M36 22L45 15H28M30 22V30H42V22M24 13L16 4',
  toadMire: 'M4 30Q4 14 14 14Q15 6 20 11H28Q33 6 34 14Q44 14 44 30ZM17 12V14M31 12V14M15 21Q24 27 33 21M2 34Q12 29 24 34T46 33',
  harbor: 'M4 25H44L37 34H11ZM24 25V2M24 4L39 20H24M24 7L11 20H24',
  whiteSand: 'M2 31Q24 19 46 31ZM27 24Q26 14 21 8M21 8Q12 5 9 12M21 8Q17 0 9 2M21 8Q25 0 33 3M21 8Q30 7 32 14',
  merfolkBay: 'M24 14C30 22 28 28 20 34M24 14C16 14 9 9 9 2C17 2 22 6 24 14ZM24 14C32 14 39 9 39 2C31 2 26 6 24 14ZM4 32Q10 27 16 32M30 32Q37 27 44 32',
  shipGrave: 'M5 18L41 29L33 35H14ZM22 23L29 1M26 10L38 14M27 6L17 12L24 16M2 35H46',
  seaEye: 'M24 18A4 3 0 1 1 28 21C20 26 11 21 14 14C18 6 34 7 38 16C42 28 22 35 11 28C0 20 7 3 24 2C38 1 46 9 46 17',
  mirage: 'M10 23V17H38V23M6 17H42L35 11H13ZM16 11V7H32V11M12 7H36L24 0ZM2 28Q10 23 18 28T34 28T46 27M8 33Q16 29 24 33T40 33',
  sandCity: 'M3 33V18H10V12Q15 5 20 12V18H28V9Q34 1 40 9V18H45V33ZM20 33V26Q24 20 28 26V33M34 5V0',
  quicksand: 'M2 15Q14 5 26 14T46 12M2 24Q14 14 26 23T46 21M2 33Q14 23 26 32T46 30',
  halfMoon: 'M7 15C10 31 36 33 43 15C36 24 14 24 7 15ZM14 12V3M11 6L14 9L18 5M34 12V1M31 5L34 8L38 4M4 34H44',
  caves: 'M3 34V7L15 2L33 4L45 10V34ZM9 17V12Q12 8 15 12V17ZM21 17V11Q24 7 27 11V17ZM33 18V13Q36 9 39 13V18ZM9 29V24Q12 20 15 24V29ZM21 29V23Q24 19 27 23V29ZM33 29V24Q36 20 39 24V29Z',
  fireHills: 'M2 34L15 16L23 26L33 12L46 34ZM15 16C9 11 14 8 14 3C20 7 21 12 15 16ZM33 12C26 7 31 4 32 -2C39 3 40 8 33 12Z',
  sunkenCity: 'M9 26V12H19V24M7 12H21L14 5ZM26 25V6H37V27M23 6H40L31 -1ZM29 12H34M12 17H16M2 28Q13 20 25 27T46 25M5 34Q17 27 29 33T44 32',
  tower: 'M15 34L18 6H30L33 34ZM11 34H37M12 26H36M13 18H35M15 10H33M18 6L24 0L30 6M21 34V29H27V34',
  mazeSands: 'M7 20V13H4L11 7L18 13H15V20M20 16V8H16L24 0L32 8H28V16M33 20V13H30L37 7L44 13H41V20M2 26Q10 21 18 26T34 26T46 25M6 33Q14 28 22 33T38 33',
  lamplessSea: 'M7 22H41L34 32H14ZM24 22V4M24 5L37 18H24M14 22V15M11 15H17V9H11ZM2 36Q10 31 18 36T34 36T46 35',
  secretRealm: 'M4 33C4 12 14 4 24 4S44 12 44 33ZM15 33C15 20 19 14 24 14S33 20 33 33ZM24 14V33',
};

/** 徽章的底紋，畫在 64x64 的格子裡，圖示疊在中央 */
const OCTAGON = 'M20.5 4H43.5L60 20.5V43.5L43.5 60H20.5L4 43.5V20.5Z';
const OCTAGON_INNER = 'M22 8H42L56 22V42L42 56H22L8 42V22Z';
const ring = (r: number, kind: string) => svg('circle', { cx: 32, cy: 32, r, class: kind });

/** 秘境外圍的陣紋：八方短線夾著一圈虛線 */
const ARRAY_MARKS = Array.from({ length: 8 }, (_, i) => {
  const angle = (i * Math.PI) / 4;
  const at = (r: number) => `${(36 + Math.cos(angle) * r).toFixed(1)} ${(36 + Math.sin(angle) * r).toFixed(1)}`;
  return `M${at(31)}L${at(35)}`;
}).join('');

function badge({ id, kind }: Location): SVGSVGElement {
  const plate = kind === 'sect'
    ? [svg('path', { d: OCTAGON, class: 'plate' }), svg('path', { d: OCTAGON_INNER, class: 'trim' })]
    : kind === 'market' ? [svg('path', { d: OCTAGON, class: 'plate' })]
    : kind === 'secretRealm' ? [ring(28, 'plate'), ring(24.5, 'trim')]
    : [ring(28, 'plate')];
  return svg('svg', { viewBox: '0 0 64 64', class: 'place-icon', 'aria-hidden': 'true' },
    ...plate, svg('path', { d: ICONS[id] ?? ICONS.ridge, class: 'glyph', transform: 'translate(11.8 16.9) scale(0.84)' }));
}

/** 秘境的靈光陣紋 */
const spiritArray = () => svg('svg', { viewBox: '0 0 72 72', class: 'spirit-array', 'aria-hidden': 'true' },
  svg('circle', { cx: 36, cy: 36, r: 34 }), svg('path', { d: ARRAY_MARKS }));

/** 所在地：戴笠的行者，腳下是一圈圈靈氣漣漪 */
const ripples = () => h('span', { class: 'ripples', 'aria-hidden': 'true' }, h('i'), h('i'));
const traveler = () => svg('svg', { viewBox: '0 0 28 36', class: 'traveler', 'aria-hidden': 'true' },
  svg('path', { d: 'M14 13C8 15 7 25 4 34Q14 37 24 34C21 25 20 15 14 13Z' }),
  svg('circle', { cx: 14, cy: 11, r: 4.4 }),
  svg('path', { d: 'M14 1Q17 6 26 10Q14 13 2 10Q11 6 14 1Z', class: 'hat' }),
  svg('path', { d: 'M9 23Q14 26 19 23', class: 'sash' }));

/** 四角的回紋 */
const fret = (corner: string) => svg('svg', { viewBox: '0 0 40 40', class: `fret ${corner}`, 'aria-hidden': 'true' },
  svg('path', { d: 'M2 38V2H38V14H14V38M8 38V8H38M20 38V20H38M26 26H33V33H26Z' }));
const FRAME = ['top left', 'top right', 'bottom left', 'bottom right'];

interface Highway { ends: [string, string]; element: SVGGElement }

/** 道路單獨一層，隨所在地與滑鼠變化，底圖不必重畫 */
function roadLayer(region: string): { element: SVGSVGElement; roads: Highway[] } {
  const roads = roadsIn(region).map(({ ends, path }): Highway => ({
    ends,
    element: svg('g', { class: 'road' }, ...['casing', 'line', 'flow'].map((kind) => svg('path', { d: path, class: kind }))),
  }));
  return {
    roads,
    element: svg('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'none', class: 'map-roads', 'aria-hidden': 'true' }, ...roads.map(({ element }) => element)),
  };
}

const isUnexplored = (life: Life, location: Location) =>
  location.kind === 'secretRealm' && canEnterRealm(life, location.id);

export interface MapView {
  element: HTMLElement;
  update: (save: LivingSave) => void;
}

export function createMap(onSelect: (location: Location) => void): MapView {
  const ground = h('div', { class: 'map-ground' });
  const title = h('div', { class: 'map-title', 'aria-hidden': 'true' });
  const nodes = h('div', { class: 'map-nodes' });
  const tabs = h('div', { class: 'map-tabs', role: 'group', 'aria-label': '切換地圖' });
  const element = h('div', { class: 'map', role: 'group', 'aria-label': '地圖' },
    ground, h('div', { class: 'map-frame', 'aria-hidden': 'true' }, ...FRAME.map(fret)), title, nodes, tabs);
  const scenes = new Map(map.regions.map(({ id }) => [id, { art: createTerrain(id), haze: createHaze(id), ...roadLayer(id) }]));
  let shown = '';
  /** 上次更新時人在何處；人移動後地圖自動跟過去 */
  let lastLocation = '';

  /** 換上這一州的底圖與題字；同一州不重放淡入 */
  function showRegion(): void {
    if (element.dataset.region === shown) return;
    element.dataset.region = shown;
    const { art, element: roads, haze } = scenes.get(shown)!;
    ground.replaceChildren(art, roads, haze);
    title.replaceChildren(h('b', {}, byId(map.regions, shown).name), h('i', {}, '堪輿'));
  }

  /** 高亮連向某地點的道路；null 時全部還原 */
  function light(id: string | null): void {
    for (const { ends, element: road } of scenes.get(shown)!.roads) road.classList.toggle('lit', id !== null && ends.includes(id));
  }

  function update(save: LivingSave): void {
    const { life } = save;
    if (life.location !== lastLocation) {
      lastLocation = life.location;
      shown = byId(locations, life.location).region;
    }
    showRegion();

    /** 從所在地一步可達的地點 */
    const neighbours = new Set<string>();
    for (const { ends, element: road } of scenes.get(shown)!.roads) {
      const next = ends.find((id) => id !== life.location)!;
      const near = ends.includes(life.location) && travelMonths(life, next) !== null;
      if (near) neighbours.add(next);
      road.classList.toggle('near', near);
      // 流光一律由所在地流向目的地
      road.classList.toggle('reverse', near && ends[1] === life.location);
    }
    light(null);

    tabs.replaceChildren(...map.regions.map(({ id, name, realm }) => {
      const reachable = locations.filter((l) => l.region === id && isOpenTo(life, l));
      const here = byId(locations, life.location).region === id;
      const awaited = reachable.some((l) => isAwaited(save, l.id));
      const unexplored = reachable.some((l) => isUnexplored(life, l));
      const realmName = realms[realm]!.name;
      const news = [here && '所在地', awaited && '故人在此', unexplored && '秘境可探'].filter(Boolean).join('，');
      return h('button', {
        type: 'button', class: 'region-tab', 'aria-pressed': String(id === shown), 'data-region': id,
        'aria-label': [name, realmName, news].filter(Boolean).join('，'), title: news || undefined,
        onClick: () => {
          shown = id;
          update(save);
          tabs.querySelector<HTMLButtonElement>(`[data-region="${id}"]`)?.focus();
        },
      },
      h('i', { class: here ? 'locus here' : 'locus' }), h('b', {}, name), h('small', {}, realmName),
      h('span', { class: 'news' }, awaited && h('i', { class: 'friend' }), unexplored && h('i', { class: 'spirit' })));
    }));

    const home = sectOf(life)?.location;
    nodes.replaceChildren(...locations.filter((l) => l.region === shown).map((location) => {
      const here = life.location === location.id;
      const open = isOpenTo(life, location);
      const awake = isUnexplored(life, location);
      const mine = location.id === home;
      const awaited = open && isAwaited(save, location.id);
      const status = here ? '所在地' : open ? '' : `${stageName(location.minStage)}可往`;
      // 標了敵人境界的地點，前往的門檻留給點開後的說明
      const tag = !open ? (location.foes ? '' : status) : awake ? '秘境可探' : location.kind === 'secretRealm' ? '已去過' : mine ? '師門' : '';
      // 有固定範圍的標當地的境界，秘境隨來者而變，標現在會遇到的
      const range = location.foes ?? foesMet(life, location);
      const threat = threatOf(life, location);
      const foes = range && stageRange(...range);
      const months = neighbours.has(location.id) ? travelMonths(life, location.id) : null;
      const node = h('button', {
        type: 'button', 'data-location': location.id, 'data-kind': location.kind,
        class: ['place', here && 'here', !open && 'sealed', open && awake && 'awake', location.kind === 'secretRealm' && !awake && 'spent', mine && 'mine', awaited && 'awaited'].filter(Boolean).join(' '),
        'aria-label': [location.name, status, awake && '這一世還沒去過', mine && '師門', awaited && '故人在此', foes && `敵人${foes}`, threat && THREATS[threat].text].filter(Boolean).join('，'),
        onClick: () => onSelect(location),
        onPointerenter: () => light(location.id),
        onPointerleave: () => light(null),
        onFocus: () => light(location.id),
        onBlur: () => light(null),
      },
      h('span', { class: 'badge' },
        here && ripples(),
        open && awake && spiritArray(),
        badge(location),
        here && traveler(),
        awaited && h('em', { class: 'friend-seal' }, '故人'),
        months !== null && h('em', { class: 'months' }, `路程${duration(months)}`)),
      h('span', { class: 'plaque' },
        h('b', {}, location.name),
        foes && threat && h('span', { class: 'foes', 'data-threat': threat }, foes, h('i', {}, THREATS[threat].mark))),
      tag && h('span', { class: 'tag' }, tag));
      node.style.left = `${location.at[0]}%`;
      node.style.top = `${location.at[1]}%`;
      return node;
    }));
  }
  return { element, update };
}
