import { canEnterRealm } from '../core/expedition';
import { isAwaited } from '../core/characters';
import { byId, locations, map, realms, type Location } from '../core/data';
import { sectOf } from '../core/sect';
import { foesMet, isHaven, isOpenTo, isTrespassing, journeyMonths, threatOf, travelMonths } from '../core/map';
import { stageName, stageRange } from '../core/stages';
import { bountiesAt, hasFreshBoard, payableAt } from '../core/town';
import type { Life, LivingSave } from '../core/types';
import { h, svg } from './dom';
import { smallCloud } from './storm-view';
import { THREATS, duration } from './format';
import { HEIGHT, WIDTH, createHaze, createTerrain, roadsIn } from './map-terrain';
import { placeScene } from './place-icons';

/** 徽章的外框，畫在 64x64 的格子裡：宗門與坊市是八角，其餘是圓 */
const OCTAGON = 'M20.5 4H43.5L60 20.5V43.5L43.5 60H20.5L4 43.5V20.5Z';
const CIRCLE = 'M32 4A28 28 0 0 1 32 60A28 28 0 0 1 32 4Z';

/** 秘境外圍的陣紋：八方短線夾著一圈虛線 */
const ARRAY_MARKS = Array.from({ length: 8 }, (_, i) => {
  const angle = (i * Math.PI) / 4;
  const at = (r: number) => `${(36 + Math.cos(angle) * r).toFixed(1)} ${(36 + Math.sin(angle) * r).toFixed(1)}`;
  return `M${at(31)}L${at(35)}`;
}).join('');

/** 一枚圓章，裡面是當地的小景 */
function badge({ id, kind, region }: Location): SVGSVGElement {
  const frame = kind === 'sect' || kind === 'market' ? OCTAGON : CIRCLE;
  const clip = `place-${id}`;
  return svg('svg', { viewBox: '0 0 64 64', class: `place-icon land ${region}`, 'aria-hidden': 'true' },
    svg('clipPath', { id: clip }, svg('path', { d: frame })),
    svg('g', { 'clip-path': `url(#${clip})` }, ...placeScene(id), svg('path', { d: frame, class: 'veil' })),
    svg('path', { d: frame, class: 'plate' }), svg('path', { d: frame, class: 'trim' }));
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
      const talked = reachable.some((l) => life.town.rumors.some((rumor) => rumor.location === l.id) || bountiesAt(life, l.id).length || payableAt(life, l.id).length);
      const news = [here && '所在地', awaited && '故人在此', unexplored && '秘境可探', talked && '有事待辦'].filter(Boolean).join('，');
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
      h('span', { class: 'news' }, awaited && h('i', { class: 'friend' }), unexplored && h('i', { class: 'spirit' }), talked && h('i', { class: 'errand' })));
    }));

    const home = sectOf(life)?.location;
    nodes.replaceChildren(...locations.filter((l) => l.region === shown).map((location) => {
      const here = life.location === location.id;
      const open = isOpenTo(life, location);
      const awake = isUnexplored(life, location);
      const mine = location.id === home;
      const awaited = open && isAwaited(save, location.id);
      const whispered = open && life.town.rumors.some((rumor) => rumor.location === location.id);
      const errand = open && bountiesAt(life, location.id).length ? '懸賞' : open && payableAt(life, location.id).length ? '可領賞' : open && location.kind === 'market' && hasFreshBoard(save, location.id) ? '新榜' : '';
      const trespassing = isTrespassing(life, location);
      const status = here ? '所在地' : trespassing ? '越境可往' : open ? '' : `${stageName(location.minStage)}可往`;
      // 標了敵人境界的地點，前往的門檻留給點開後的說明
      const tag = !open ? (location.foes ? '' : status) : awake ? '秘境可探' : location.kind === 'secretRealm' ? '已去過' : mine ? '師門' : errand || (trespassing ? '越境' : '');
      // 有固定範圍的標當地的境界，秘境隨來者而變，標現在會遇到的
      const range = location.foes ?? foesMet(life, location);
      const threat = threatOf(life, location);
      const foes = range && stageRange(...range);
      const months = neighbours.has(location.id) || isHaven(life, location.id) ? journeyMonths(life, location.id) : null;
      const node = h('button', {
        type: 'button', 'data-location': location.id, 'data-kind': location.kind,
        class: ['place', here && 'here', !open && 'sealed', open && awake && 'awake', location.kind === 'secretRealm' && !awake && 'spent', mine && 'mine', awaited && 'awaited', errand && errand !== '新榜' && 'errand'].filter(Boolean).join(' '),
        'aria-label': [location.name, status, awake && '這一世還沒去過', mine && '師門', awaited && '故人在此', whispered && '有傳聞', errand, foes && `敵人${foes}`, threat && THREATS[threat].text].filter(Boolean).join('，'),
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
        here && smallCloud(life),
        awaited && h('em', { class: 'friend-seal' }, '故人'),
        whispered && !awaited && h('em', { class: 'friend-seal' }, '傳聞'),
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
