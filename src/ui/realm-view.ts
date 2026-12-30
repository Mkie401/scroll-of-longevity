import { byId, domains, expeditions, laws, map, townRules, type TowerRoom } from '../core/data';
import { lootName } from '../core/haul';
import { remainingMonths } from '../core/life';
import { locationOf } from '../core/map';
import { burnYears, canBurn, isSheltered, wardenStage } from '../core/palace';
import { stageName } from '../core/stages';
import { fullWater, reachable, seeThroughChance } from '../core/maze';
import { fullVigor, isLanding, isSummit, towerRoom, trialChance } from '../core/tower';
import type { CaveDelve, Delve, Life, LivingSave, MazeCell, MazeDelve, PalaceDelve, TowerDelve, TrialDelve, VoyageDelve } from '../core/types';
import { fullLamp, hasArrived, heading, kindleCost, lampRisk, oilPrice, returnCost } from '../core/voyage';
import { isTrial } from '../core/sect-trial';
import { treasureChance } from '../core/treasure-offer';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h, svg } from './dom';
import { chineseNumber, duration, percent, lostShare } from './format';
import { realmArt, realmEmblem } from './realm-art';
import { ATTRIBUTES, haulList, wayCard, type Exploring, type Fact, type RealmButton, type Run, type Way } from './realm-parts';
import { disguiseScene, disguiseSupply } from './disguise-view';
import { assemblyScene, assemblySupply } from './assembly-view';
import { tribulationScene, tribulationSupply } from './tribulation-view';
import { trialButtons, trialDefeatNote, trialFleeNote, trialLow, trialScene, trialSupply } from './trial-view';

const rank = (offset: number): string => (offset > 0 ? '比你高一階' : offset < 0 ? '比你低一階' : '與你同階');

function towerWay(life: Life, delve: TowerDelve, room: TowerRoom): Way {
  const { fightCost, trialCost } = expeditions.tower;
  const { name, text, fight, trial, climb, vigor, loot } = room;
  const gains = [...loot.map(lootName), ...(climb ? [`一次登上${chineseNumber(climb)}層`] : []), ...(vigor ? [`氣力 +${vigor}`] : [])];
  const gain: Fact = ['收穫', gains.join('、')];
  if (fight) return { name, text, tag: '交戰', tone: fight.offset > 0 ? 'deadly' : fight.offset < 0 ? 'even' : 'hard', facts: [['對手', rank(fight.offset)], ['代價', `敗則氣力 -${fightCost}`], gain] };
  if (trial) return { name, text, tag: '考驗', tone: 'even', facts: [['考驗', `${ATTRIBUTES[trial.attribute]}，約 ${percent(trialChance(life, delve, room))} 通過`], ['代價', `失敗氣力 -${trialCost}`], gain] };
  return { name, text, tag: '無險', tone: 'easy', facts: [gain] };
}

const isPlatform = (floor: number): boolean => floor % expeditions.tower.landing === 0 && floor < expeditions.tower.floors;
const floorState = (floor: number, delve: TowerDelve): string => (floor <= delve.floor ? 'climbed' : floor === delve.floor + 1 ? 'next' : 'ahead');

/** 古塔：登過的樓層亮燈，眼前這一層的門扉發光，平臺掛旗 */
function pagoda(delve: TowerDelve): SVGSVGElement {
  const { floors } = expeditions.tower;
  const [middle, ground] = [88, 392];
  const step = 326 / floors;
  const storeys = Array.from({ length: floors }, (_, i) => {
    const y = ground - i * step;
    const half = 58 - i * 3.6;
    const [roof, foot] = [y - step, y - step + 12];
    const windows = [-0.62, 0.62].map((side) => {
      const x = middle + side * half;
      return svg('path', { d: `M${x - 6} ${y - 4}V${y - 17}H${x + 6}V${y - 4}ZM${x} ${y - 4}V${y - 17}M${x - 6} ${y - 10.5}H${x + 6}`, class: 'window' });
    });
    const tiles = Array.from({ length: 7 }, (_, tile) => {
      const spread = (tile - 3) / 3;
      return `M${middle + spread * (half - 8)} ${roof + 1.5}L${middle + spread * (half + 3)} ${foot - 2.5}`;
    }).join('');
    const current = i === delve.floor;
    const flag = middle + half + 14;
    return svg('g', { class: floorState(i + 1, delve) },
      current && svg('circle', { cx: middle, cy: y - 10, r: 46, fill: 'url(#pagoda-glow)' }),
      svg('path', { d: `M${middle - half} ${y}V${foot - 2}H${middle + half}V${y}Z`, class: 'storey' }),
      ...windows,
      svg('path', { d: `M${middle - 8} ${y}V${y - 14}Q${middle} ${y - 22} ${middle + 8} ${y - 14}V${y}Z`, class: 'door' }),
      svg('path', { d: `M${middle - half - 17} ${foot - 7}Q${middle - half - 3} ${foot - 1} ${middle - half + 7} ${roof}H${middle + half - 7}Q${middle + half + 3} ${foot - 1} ${middle + half + 17} ${foot - 7}Q${middle + half + 8} ${foot + 3} ${middle + half - 4} ${foot + 1}H${middle - half + 4}Q${middle - half - 8} ${foot + 3} ${middle - half - 17} ${foot - 7}Z`, class: 'eave' }),
      svg('path', { d: tiles, class: 'tiles' }),
      current && svg('path', { d: `M${middle - half - 32} ${y - 20}L${middle - half - 16} ${y - 12}L${middle - half - 32} ${y - 4}L${middle - half - 27} ${y - 12}Z`, class: 'cursor' }),
      isPlatform(i + 1) && svg('g', { class: 'flag' },
        svg('path', { d: `M${middle + half - 4} ${roof}H${flag + 6}M${flag} ${roof + 3}V${roof - 32}`, class: 'pole' }),
        svg('path', { d: `M${flag} ${roof - 32}H238L231 ${roof - 16}L238 ${roof}H${flag}Z`, class: 'cloth' }),
        svg('text', { x: flag + 7, y: roof - 18.5 }, '平臺'), svg('text', { x: flag + 7, y: roof - 4.5 }, '可保行囊')));
  });
  const top = ground - 326;
  return svg('svg', { viewBox: '0 0 240 404', class: 'pagoda', 'aria-hidden': 'true' },
    svg('defs', {}, svg('radialGradient', { id: 'pagoda-glow' }, svg('stop', { offset: 0, class: 'lit' }), svg('stop', { offset: 1, class: 'lit', 'stop-opacity': 0 }))),
    svg('circle', { cx: middle, cy: top - 32, r: 34, fill: 'url(#pagoda-glow)', class: 'halo' }),
    svg('path', { d: `M${middle - 78} 400H${middle + 78}V392H${middle - 78}Z`, class: 'storey' }),
    ...storeys,
    svg('path', { d: `M${middle - 20} ${top}Q${middle - 6} ${top - 7} ${middle - 5} ${top - 18}H${middle + 5}Q${middle + 6} ${top - 7} ${middle + 20} ${top}ZM${middle - 9} ${top - 18}H${middle + 9}M${middle} ${top - 18}V${top - 60}M${middle - 7} ${top - 26}H${middle + 7}M${middle} ${top - 48}A8 8 0 1 0 ${middle} ${top - 32}A8 8 0 1 0 ${middle} ${top - 48}Z`, class: 'finial' }));
}

/** 窄螢幕放不下古塔時，改用橫向的塔層進度 */
const floorTrack = (delve: TowerDelve): HTMLElement =>
  h('div', { class: 'floor-track', 'aria-hidden': 'true' }, ...Array.from({ length: expeditions.tower.floors }, (_, i) =>
    h('span', { class: `${floorState(i + 1, delve)}${isPlatform(i + 1) ? ' platform' : ''}` }, chineseNumber(i + 1), isPlatform(i + 1) && h('i', {}, '平臺'))));

function towerScene(life: Life, delve: TowerDelve, run: Run): Node[] {
  const { landing } = expeditions.tower;
  const place = isSummit(delve) ? '最後一層。問天人問你：「天可曾回過我？」想好怎麼答，再擊敗他，就能得到飾品。'
    : isLanding(delve) && delve.floor ? `第${chineseNumber(delve.floor)}層平臺。現在離開，行囊全數保留。`
      : `${delve.floor ? `已登上第${chineseNumber(delve.floor)}層` : '你站在塔前'}。每${chineseNumber(landing)}層有一處平臺，只有在平臺上才能帶著整個行囊離開。`;
  return [
    pagoda(delve),
    h('div', { class: 'choices' },
      h('h2', {}, `問天塔，第${chineseNumber(delve.floor + 1)}層`), h('p', { class: 'note' }, place), floorTrack(delve),
      h('div', { class: 'ways' }, ...delve.options.map((id, index) => wayCard(towerWay(life, delve, towerRoom(id)), run({ type: 'explore', index }), index)))),
  ];
}

const SIGHTS: Record<MazeCell['kind'], { name: string; icon: string }> = {
  sand: { name: '流沙', icon: 'M4 20Q12 13 20 20T36 20M4 28Q12 21 20 28T36 28' },
  oasis: { name: '綠洲', icon: 'M7 31Q20 24 33 31Q20 38 7 31ZM20 28V13M20 13Q11 7 7 15M20 13Q29 7 33 15M20 13Q17 4 10 6M20 13Q23 4 30 6' },
  chest: { name: '寶光', icon: 'M7 32V18Q7 11 14 11H26Q33 11 33 18V32ZM7 20H33M17 17H23V24H17ZM20 7V3M9 8L6 5M31 8L34 5' },
  stele: { name: '殘碑', icon: 'M11 34V12Q20 4 29 12V34ZM15 16H25M15 21H25M15 26H22M6 34H34' },
  camp: { name: '營火', icon: 'M20 28C12 25 14 17 20 10C21 16 28 18 25 25Q23 28 20 28ZM9 34L31 28M9 28L31 34' },
  palace: { name: '宮殿', icon: 'M3 16Q12 14 20 5Q28 14 37 16ZM9 16V34M31 16V34M5 34H35M16 34V24H24V34' },
};

const SELF = 'M20 12C12 16 11 28 8 35H32C29 28 28 16 20 12ZM20 3A5 5 0 1 0 20 13A5 5 0 1 0 20 3Z';
const FOOTPRINTS = 'M13 8Q18 8 17 15Q16 20 13 20Q9 18 9 13Q10 8 13 8ZM11 23Q15 22 15 25Q14 28 12 27ZM27 16Q32 17 31 23Q30 28 26 28Q23 25 23 21Q24 16 27 16ZM24 31Q28 30 28 33Q27 36 25 35Z';
const DROP = 'M8 1.5C11 6.5 13.5 9.5 13.5 13A5.5 5.5 0 0 1 2.5 13C2.5 9.5 5 6.5 8 1.5Z';

const sightIcon = (d: string) => svg('svg', { viewBox: '0 0 40 40', 'aria-hidden': 'true' }, svg('path', { d }));

/** 棋盤底下的羅盤暗紋 */
function compass(): SVGSVGElement {
  const ray = (index: number) => {
    const angle = (index * Math.PI) / 12;
    const [from, to] = [index % 6 ? 74 : 20, index % 2 ? 80 : 92];
    const at = (radius: number) => `${(100 + Math.cos(angle) * radius).toFixed(1)} ${(100 + Math.sin(angle) * radius).toFixed(1)}`;
    return `M${at(from)}L${at(to)}`;
  };
  return svg('svg', { viewBox: '0 0 200 200', class: 'compass', 'aria-hidden': 'true' },
    ...[20, 48, 74, 92, 97].map((r) => svg('circle', { cx: 100, cy: 100, r })),
    svg('path', { d: Array.from({ length: 24 }, (_, i) => ray(i)).join('') }),
    svg('path', { d: 'M100 30L108 92L170 100L108 108L100 170L92 108L30 100L92 92Z' }));
}

function mazeScene(life: Life, delve: MazeDelve, run: Run): Node[] {
  const { columns, rows } = expeditions.maze;
  const { cells, at, water } = delve;
  const open = reachable(delve);
  const center = (cell: number) => ({ x: ((cell % columns) + 0.5) * (100 / columns), y: (Math.floor(cell / columns) + 0.5) * (100 / rows) });
  // 只畫出走過的地方連出去的路；彎曲的方向由位置決定，重畫時不會變
  const roads = delve.links.filter(([a, b]) => cells[a]!.visited || cells[b]!.visited).map(([a, b]) => {
    const [from, to] = [center(a), center(b)];
    const bend = ((a * 7 + b * 3) % 2 ? 1 : -1) * (1.6 + ((a + b) % 3) * 0.7);
    const [mx, my] = [(from.x + to.x) / 2, (from.y + to.y) / 2];
    const middle = from.y === to.y ? `${mx} ${my + bend * 1.6}` : `${mx + bend} ${my}`;
    return svg('path', { d: `M${from.x} ${from.y}Q${middle} ${to.x} ${to.y}`, class: cells[a]!.visited && cells[b]!.visited ? 'walked' : 'open' });
  });
  const nodes = cells.map((cell, index) => {
    const here = index === at;
    const seen = cell.near || cell.visited || cell.kind === 'palace';
    const route = open.get(index);
    const kind = cell.visited && !here ? 'sand' : cell.kind;
    const sight = SIGHTS[kind];
    const label = here ? '你在這裡' : cell.exposed ? `${sight.name}（虛）` : sight.name;
    const trodden = cell.visited && !here;
    const unreal = cell.exposed && !cell.visited;
    const dry = route && route.steps > water;
    const node = h('button', {
      type: 'button', 'data-cell': index, disabled: !route || dry,
      class: ['spot', here && 'here', cell.visited && 'visited', !seen && 'unseen', unreal && 'false', route && !dry && 'open', route?.steps === 1 && 'beside', dry && 'dry', kind === 'palace' && 'palace'].filter(Boolean).join(' '),
      'aria-label': seen ? `${label}${route ? `，耗水 ${route.steps}` : ''}` : '看不清',
      onClick: run({ type: 'explore', index }),
    },
    seen && sightIcon(here ? SELF : trodden ? FOOTPRINTS : sight.icon),
    seen && !trodden && h('span', {}, here ? label : sight.name),
    unreal && h('em', {}, '虛'),
    route && h('i', {}, svg('svg', { viewBox: '0 0 16 20', 'aria-hidden': 'true' }, svg('path', { d: DROP })), String(route.steps)));
    const { x, y } = center(index);
    node.style.left = `${x}%`;
    node.style.top = `${y}%`;
    return node;
  });
  const palaces = cells.filter((cell) => cell.kind === 'palace').sort((a, b) => Number(a.exposed) - Number(b.exposed));
  const left = palaces.filter((cell) => !cell.exposed).length;
  return [h('div', { class: 'maze-page' },
    h('div', { class: 'maze-status' },
      h('span', { class: 'palace-marks', 'aria-hidden': 'true' }, ...palaces.map((cell) => svg('svg', { viewBox: '0 0 40 40', class: cell.exposed ? 'false' : undefined }, svg('path', { d: SIGHTS.palace.icon })))),
      h('p', {}, h('b', {}, left > 1 ? `${left === 2 ? '兩' : chineseNumber(left)}座宮殿未辨虛實` : '真宮已無懸念'), h('span', {}, left > 1 ? '只有一座是真的' : '其餘都是幻象')),
      h('p', {}, h('b', {}, percent(seeThroughChance(life))), h('span', {}, '走近時看破幻象'))),
    h('div', { class: 'board' }, compass(), svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', class: 'trails', 'aria-hidden': 'true' }, ...roads), ...nodes))];
}

/** 海圖：航跡、船上燈火照得到的範圍，以及各程返航所需的燈火 */
function seaChart(delve: VoyageDelve, full: number): SVGSVGElement {
  const { distance, returnPerLeague } = expeditions.voyage;
  const x = (leagues: number) => 66 + (leagues / distance) * 770;
  const y = (leagues: number) => 54 + Math.sin(leagues * 1.55) * 5;
  const course = (to: number) => `M${Array.from({ length: to * 6 + 1 }, (_, i) => `${x(i / 6).toFixed(1)} ${y(i / 6).toFixed(1)}`).join('L')}`;
  const halo = 24 + 46 * Math.min(1, delve.lamp / full);
  const need = (leagues: number) => Math.ceil(leagues * returnPerLeague);
  // 燈火不變時還回得了岸的最遠一程
  const limit = Math.min(distance, Math.floor(delve.lamp / returnPerLeague));
  const wavelets = Array.from({ length: 22 }, (_, i) => `M${20 + ((i * 211) % 860)} ${16 + ((i * 37) % 70)}q6 -5 12 0t12 0`).join('');
  return svg('svg', { viewBox: '0 0 920 108', class: 'chart', 'aria-hidden': 'true' },
    svg('defs', {},
      svg('radialGradient', { id: 'lamp-halo' }, svg('stop', { offset: 0, class: 'lit', 'stop-opacity': 0.85 }), svg('stop', { offset: 0.5, class: 'lit', 'stop-opacity': 0.35 }), svg('stop', { offset: 1, class: 'lit', 'stop-opacity': 0 })),
      svg('linearGradient', { id: 'beacon-beam', x1: 1, x2: 0, y1: 0, y2: 0 }, svg('stop', { offset: 0, class: 'beam-stop', 'stop-opacity': 0.6 }), svg('stop', { offset: 1, class: 'beam-stop', 'stop-opacity': 0 }))),
    svg('path', { d: wavelets, class: 'wavelets' }),
    svg('path', { d: 'M880 17L690 0V46Z', class: 'beam', fill: 'url(#beacon-beam)' }),
    svg('path', { d: course(distance), class: 'course' }),
    ...(delve.leagues ? [svg('path', { d: course(delve.leagues), class: 'wake' }), svg('path', { d: course(delve.leagues), class: 'sailed' })] : []),
    svg('text', { x: 4, y: 97, class: 'scale' }, '返航需'),
    ...Array.from({ length: distance + 1 }, (_, i) => svg('g', { class: [i <= delve.leagues && 'passed', i === delve.leagues && 'now', need(i) > delve.lamp && 'beyond'].filter(Boolean).join(' ') || undefined },
      svg('circle', { cx: x(i), cy: y(i), r: i <= delve.leagues ? 4.5 : 3.5 }),
      svg('text', { x: x(i), y: 97, 'text-anchor': 'middle', class: 'scale' }, String(need(i))))),
    ...(limit < distance ? [svg('path', { d: `M${x(limit + 0.5)} 28V102`, class: 'limit' }), svg('text', { x: x(limit + 0.5) + (limit > 8 ? -6 : 6), y: 24, 'text-anchor': limit > 8 ? 'end' : 'start', class: 'limit-text' }, '再遠便回不了頭')] : []),
    svg('path', { d: 'M866 62L872 28H888L894 62ZM868 28V24H892V28M873 24V12H887V24M869 12L880 3L891 12ZM852 64Q880 52 910 64Z', class: 'beacon' }),
    svg('circle', { cx: 880, cy: 18, r: 3.5, class: 'beacon-lamp' }),
    svg('g', { transform: `translate(${x(delve.leagues).toFixed(1)} ${(y(delve.leagues) - 6).toFixed(1)})` },
      svg('circle', { cx: -10, cy: -12, r: halo.toFixed(1), class: 'halo', fill: 'url(#lamp-halo)' }),
      svg('path', { d: 'M-24 0H24L15 12H-15ZM0 0V-30M0 -28L18 -6H0M-12 -4V-13M-15 -13H-9V-20H-15Z', class: 'boat' })));
}

function voyageScene(life: Life, delve: VoyageDelve, run: Run): Node[] {
  const { distance, defeatCost } = expeditions.voyage;
  const danger = (id: string): Way => {
    const { name, text, leagues, lamp } = heading(id);
    const { worst } = lampRisk(heading(id));
    const left = delve.lamp - worst;
    return {
      name, text, tag: left <= 0 ? '可能燈滅' : worst > 3 ? '難測' : '尚可', tone: left <= 0 ? 'deadly' : worst > 3 ? 'hard' : 'even',
      facts: [['收穫', `航程 +${leagues}`], ['代價', `燈火 -${lamp}，${left <= 0 ? '最壞會耗盡燈火，當場身死' : `最壞剩 ${left}`}`]],
    };
  };
  const arrived = hasArrived(delve);
  const back = returnCost(delve);
  const stranded = back > delve.lamp;
  const ways = arrived
    ? [wayCard({ name: '登上燈臺', text: '滅燈人站在臺階上，看著你手裡的燈。', tag: '死鬥', tone: 'deadly', final: true, facts: [['對手', '比你高一階'], ['代價', '戰敗即身死'], ['收穫', '飾品，並平安返航']] }, run({ type: 'explore', index: 0 }), 0)]
    : delve.options.map((id, index) => wayCard(danger(id), run({ type: 'explore', index }), index));
  return [h('div', { class: 'choices' },
    h('h2', {}, arrived ? '海的盡頭' : `無燈海，還有 ${distance - delve.leagues} 程`),
    seaChart(delve, fullLamp(life)),
    h('p', { class: stranded ? 'warning dire' : 'note' }, stranded
      ? `返航需要燈火 ${back}，你只剩 ${delve.lamp}，已經回不了頭。只能續燈，或繼續向前。`
      : `現在返航需要燈火 ${back}，離岸愈遠愈多。戰敗會再耗去燈火 ${defeatCost}。`),
    h('div', { class: arrived ? 'ways last' : 'ways' }, ...ways))];
}

const ordinal = (floor: number): string => `第${chineseNumber(floor + 1)}層`;

/** 古洞：一階一階往地底走 */
function caveScene({ floor, cleared }: CaveDelve): Node[] {
  const { floors } = map.secretRealm;
  const state = (index: number): [string, string, string] => {
    const deadly = floors[index]!.deadly;
    if (index < floor || (index === floor && cleared)) return ['cleared', index === floor ? '你在這裡' : '已走過', '守關者已敗'];
    if (index === floor) return ['now', '你在這裡', floors[index]!.enemyId ? '洞底睡著一個人，敗則葬身' : '守關者攔在路中央'];
    return [`ahead${deadly ? ' deadly' : ''}`, index === floors.length - 1 ? '最深處' : '下一層', deadly ? '守關者強橫，敗則葬身' : '守關者在前，敗則受傷退出'];
  };
  return [h('div', { class: 'choices' },
    h('h2', {}, `雲夢古洞，${ordinal(floor)} ${floors[floor]!.name}`),
    h('p', { class: 'note' }, cleared ? '這一層已無人攔路。可以繼續往下，也可以帶著所得離開。一旦離開，這一世就不能再來。' : '守關者就在前方。'),
    h('ol', { class: 'depths' }, ...floors.map(({ name }, index) => {
      const [className, where, note] = state(index);
      return h('li', { class: className, 'aria-current': index === floor ? 'step' : undefined }, h('i', {}, chineseNumber(index + 1)), h('b', {}, name), h('span', {}, note), h('em', {}, where));
    })))];
}

/** 古洞沒有消耗的資源，改顯示走了多深 */
function depthGauge({ floor, cleared }: CaveDelve): HTMLElement {
  const { floors } = map.secretRealm;
  const done = floor + (cleared ? 1 : 0);
  return h('div', { class: 'supply cave' },
    h('p', {}, h('b', {}, `地底${ordinal(floor)}`), h('span', {}, `共${chineseNumber(floors.length)}層，已清${chineseNumber(done)}層`)),
    h('div', { class: 'beads', 'aria-hidden': 'true' }, ...floors.map((_, i) => h('i', { class: i < done ? 'on' : i === floor ? 'now' : undefined }))),
    floors.at(-1)!.deadly && h('span', {}, `${floor === floors.length - 1 ? '這裡就是最深處' : '最深處'}，守關者敗則葬身`));
}

/** 倒懸古宮：階梯倒掛，愈往上愈深；每一層的規則先擺出來 */
function palaceScene(life: Life, delve: PalaceDelve): Node[] {
  const { floors } = expeditions.palace;
  const years = burnYears(life);
  const steps = floors.map((floor, index) => {
    const state = index < delve.floor ? 'climbed' : index === delve.floor ? 'next' : 'ahead';
    const rules = [...floor.laws.map((id) => ({ ...byId(laws, id), kind: '法則' })), ...(floor.domain ? [{ ...byId(domains, floor.domain), kind: '領域' }] : [])];
    return h('li', { class: state, 'aria-current': state === 'next' ? 'step' : undefined },
      h('i', {}, chineseNumber(index + 1)),
      h('div', {},
        h('p', {}, h('b', {}, floor.name), h('span', {}, state === 'climbed' ? '守關者已敗' : `${floor.title}，${stageName(wardenStage(life, floor))}`)),
        h('p', { class: 'step-text' }, floor.text),
        h('ul', {}, ...rules.map(({ name, kind, brief, description }) => h('li', { title: description }, h('b', {}, `${kind}．${name}`), brief)))),
      h('em', {}, state === 'climbed' ? '已破' : isSheltered(delve, index) ? '不必燃壽' : `燃壽${chineseNumber(years)}年`));
  });
  return [h('div', { class: 'choices' },
    h('h2', {}, `倒懸古宮，${ordinal(delve.floor)} ${floors[delve.floor]!.name}`),
    h('p', { class: canBurn(life) ? 'note' : 'warning dire' }, canBurn(life)
      ? `天在腳下，階梯朝上倒掛。每上一層須燃去${chineseNumber(years)}年壽元，抵住此地的倒懸之壓。${isSheltered(delve, delve.floor) ? '你問到的那道臺階背風，這一層不必燃壽。' : ''}`
      : `你的壽元已不足${chineseNumber(years)}年，抵不住再上一層的倒懸之壓。只能帶著行囊離開。`),
    h('ol', { class: 'inverted-steps' }, ...steps))];
}

/** 古宮以壽元為資糧 */
function lifespanGauge(life: Life, delve: PalaceDelve): HTMLElement {
  const { floors } = expeditions.palace;
  const { floor } = delve;
  const cost = (floors.length - floor - (isSheltered(delve, floor) ? 1 : 0)) * burnYears(life);
  return h('div', { class: canBurn(life) ? 'supply palace' : 'supply palace low' },
    h('p', {}, h('b', {}, `壽元尚餘 ${duration(remainingMonths(life))}`)),
    h('span', {}, `走到盡頭還要燃去${chineseNumber(cost)}年`));
}

/** 氣珠、水滴與燭焰，畫在 16x20 的格子裡 */
type GreatRealm = Exclude<Exploring, TrialDelve | PalaceDelve>;
const BEADS: Record<GreatRealm['kind'], [body: string, shine: string]> = {
  tower: ['M8 1.5L14.5 10L8 18.5L1.5 10Z', 'M8 5L4.8 9.4'],
  maze: [DROP, 'M5.4 13.4Q5.6 15.6 7.4 16.2'],
  voyage: ['M8 1C9 5.5 14 8 14 13A6 6 0 0 1 2 13C2 10 4.5 9 5 5.5C6.5 6.5 7.5 4 8 1Z', 'M8 17Q5.8 15.4 8 11.6Q10.2 15.4 8 17Z'],
};

const bead = (kind: GreatRealm['kind'], on: boolean): SVGSVGElement => {
  const [body, shine] = BEADS[kind];
  return svg('svg', { viewBox: '0 0 16 20', class: on ? 'on' : undefined }, svg('path', { d: body, class: 'body' }), on && svg('path', { d: shine, class: 'shine' }));
};

/** 剩餘的氣力、水或燈火 */
function supply(life: Life, delve: GreatRealm): HTMLElement {
  const { voyage } = expeditions;
  const [label, value, full, low, loss] = delve.kind === 'tower' ? ['氣力', delve.vigor, fullVigor(life), 2, `用盡會跌落，行囊遺落${lostShare(life)}`]
    : delve.kind === 'maze' ? ['水囊', delve.water, fullWater(life), 4, `用盡會昏倒，行囊遺落${lostShare(life)}`]
      : ['燈火', delve.lamp, fullLamp(life), voyage.low, '耗盡即身死，這一世就此結束'];
  return h('div', { class: `supply ${delve.kind}${value <= low ? ' low' : ''}` },
    h('p', {}, h('b', {}, `${label} ${value}`), h('span', {}, loss)),
    h('div', { class: 'beads', 'aria-hidden': 'true' }, ...Array.from({ length: Math.max(full, value) }, (_, i) => bead(delve.kind, i < value))));
}

/** 燈火見底，暗角跟著收緊 */
export const realmDanger = (delve: Delve | null): string =>
  (delve?.kind === 'voyage' && delve.lamp <= expeditions.voyage.low) || (isTrial(delve) && trialLow(delve)) ? 'low' : '';

/** 秘境的整個畫面；遇敵時只留下背景與資源，讓位給遇敵卡 */
export function realmScene(save: LivingSave, delve: Delve, run: Run): Node[] {
  const { life, meta } = save;
  if (delve.kind === 'tribulation') {
    return [realmArt(delve.kind), h('div', { class: 'realm-side' }, ...tribulationSupply(life, delve)), h('div', { class: 'realm-main' }, ...tribulationScene(life, meta, run))];
  }
  if (delve.kind === 'disguise') {
    return [realmArt('assembly'), h('div', { class: 'realm-side' }, ...disguiseSupply(delve)), h('div', { class: 'realm-main' }, ...(life.encounter || life.adventure ? [] : disguiseScene(save, delve, run)))];
  }
  if (delve.kind === 'assembly') {
    return [realmArt(delve.kind), h('div', { class: 'realm-side' }, ...assemblySupply(delve)), h('div', { class: 'realm-main' }, ...(life.encounter || life.adventure ? [] : assemblyScene(save, delve, run)))];
  }
  const main = life.encounter ? [] : isTrial(delve) ? trialScene(life, delve, run) : delve.kind === 'cave' ? caveScene(delve) : delve.kind === 'tower' ? towerScene(life, delve, run)
    : delve.kind === 'maze' ? mazeScene(life, delve, run) : delve.kind === 'palace' ? palaceScene(life, delve) : voyageScene(life, delve, run);
  return [
    realmArt(delve.kind),
    h('div', { class: 'realm-side' }, ...(delve.kind === 'cave' ? [depthGauge(delve)] : [isTrial(delve) ? trialSupply(life, delve) : delve.kind === 'palace' ? lifespanGauge(life, delve) : supply(life, delve), haulList(delve)])),
    h('div', { class: 'realm-main' }, ...main),
  ];
}

/** 離開與續燈 */
export function realmButtons(life: Life, delve: Exploring, run: Run): RealmButton[] {
  if (isTrial(delve)) return trialButtons(delve, run);
  const leave = (label: string, note: string, disabled = false): RealmButton => ({ id: 'leaveRealm', label, note, disabled, onClick: run({ type: 'leaveRealm' }) });
  if (delve.kind === 'tower') return [isLanding(delve) ? leave('下塔', '行囊全數保留') : leave('躍出塔外', `行囊遺落${lostShare(life)}`)];
  if (delve.kind === 'maze') return [leave('走出沙海', '行囊全數保留')];
  if (delve.kind === 'palace') {
    const { floors } = expeditions.palace;
    const years = burnYears(life);
    return [
      { id: 'delve', label: `${isSheltered(delve, delve.floor) ? '' : '燃壽'}深入${floors[delve.floor]!.name}`, note: isSheltered(delve, delve.floor) ? '不耗壽元，隨即迎戰守關者' : canBurn(life) ? `耗壽元${chineseNumber(years)}年，隨即迎戰守關者` : `壽元不足${chineseNumber(years)}年`, primary: true, disabled: !canBurn(life), onClick: run({ type: 'explore', index: 0 }) },
      leave('離開古宮', '行囊全數保留'),
    ];
  }
  const { kindle } = expeditions.voyage;
  const cost = kindleCost(life, delve);
  const back = returnCost(delve);
  return [
    { id: 'kindle', label: `續燈 +${kindle.lamp}`, note: cost !== null ? `耗修為 ${cost.toFixed(0)}，餘 ${kindle.max - delve.kindled} 次` : delve.kindled >= kindle.max ? '已不能再續' : '修為不足', disabled: cost === null, onClick: run({ type: 'kindle' }) },
    leave('返航', back > delve.lamp ? `燈火不足 ${back}` : `需燈火 ${back}，行囊保留`, back > delve.lamp),
  ];
}

/** 避開眼前敵人的代價 */
export const fleeNote = (life: Life, delve: Exploring): string => isTrial(delve) ? trialFleeNote(delve) :
  delve.kind === 'palace' ? `墜出古宮，行囊遺落${lostShare(life)}` : delve.kind === 'tower' ? `氣力 -${expeditions.tower.fleeCost}，另尋他路` : delve.kind === 'maze' ? `水 -${expeditions.maze.fleeCost}，退回原處`
    : `燈火 -${expeditions.voyage.fleeCost}${delve.lamp <= expeditions.voyage.fleeCost ? '，燈會熄滅' : ''}`;

export const defeatNote = (life: Life, delve: Exploring): string => {
  const { tower, maze, voyage } = expeditions;
  if (isTrial(delve)) return trialDefeatNote(life, delve);
  if (delve.kind === 'palace') return `敗則受傷墜出古宮，行囊遺落${lostShare(life)}`;
  if (delve.kind === 'tower') return `敗則氣力 -${tower.fightCost}${delve.vigor <= tower.fightCost ? '，會跌落' : ''}`;
  if (delve.kind === 'maze') return `敗則水 -${maze.defeatCost}${delve.water <= maze.defeatCost ? '，會昏倒' : ''}`;
  return `敗則燈火 -${voyage.defeatCost}${delve.lamp <= voyage.defeatCost ? '，即身死' : ''}`;
};

/** 戰敗會讓燈火耗盡，等同死鬥 */
export const isFatal = (delve: Exploring): boolean => delve.kind === 'voyage' && delve.lamp <= expeditions.voyage.defeatCost;

const rulesOf = (life: Life): Record<GreatRealm['kind'] | 'palace', string[]> => ({
  palace: [
    `共${chineseNumber(expeditions.palace.floors.length)}層。每上一層須燃去{years}年壽元，壽元不足就無法深入。`,
    '每層都有守關的渡劫殘骸，與改不掉的殘界法則。規則事先看得見，可以先整備再上去。',
    `守關戰不會送命，但落敗會受傷墜出，行囊遺落${lostShare(life)}。兩層之間離開，行囊全數保留。`,
  ],
  tower: [
    `共${chineseNumber(expeditions.tower.floors)}層，每層三條路選一條，選了就不能回頭。愈往上，路愈險。`,
    `你有 ${fullVigor(life)} 點氣力，戰敗與失手都會消耗。用盡就會跌落塔外，受傷，行囊遺落${lostShare(life)}。`,
    `每${chineseNumber(expeditions.tower.landing)}層有一處平臺，在那裡離開能保住整個行囊。`,
  ],
  maze: [
    `在水用盡之前，找出${chineseNumber(expeditions.maze.palaces)}座宮殿裡唯一真的那一座。每走一步耗去一份水，你帶了 ${fullWater(life)} 份。`,
    '綠洲、寶光與宮殿都可能是海市蜃樓。悟性愈高，愈容易看破；殘碑會指出一座假的宮殿。',
    '真宮裡坐著無影城主。他時而是幻影，時而是真身，重招要留到真身現形才打得中。',
    `水用盡會昏倒，受傷，行囊遺落${lostShare(life)}。隨時可以帶著所得離開。`,
  ],
  voyage: [
    `朝著未知的迷霧前進${chineseNumber(expeditions.voyage.distance)}程。每次只看得到三個方向的跡象，不知道會遇上什麼。`,
    `燈火隨航程消耗，你有 ${fullLamp(life)} 點。返航也要燈火，離岸愈遠要得愈多。`,
    `燈火不足時，可以用修為續燈，每趟最多${chineseNumber(expeditions.voyage.kindle.max)}次。`,
  ],
});

/** 進入前說明規則；出海另可添購燈油 */
export function openRealmEntry(save: LivingSave, { dispatch }: AppContext): void {
  const { life } = save;
  const location = locationOf(life);
  const { realm } = location;
  if (!realm || realm === 'cave') {
    dispatch({ type: 'delve' });
    return;
  }
  const { oil } = expeditions.voyage;
  const price = oilPrice(life);
  let jars = 0;
  const store = h('div', { class: 'dose' });
  const renderStore = () => store.replaceChildren(
    ...Array.from({ length: oil.max + 1 }, (_, count) => h('button', {
      type: 'button', class: 'button', 'aria-pressed': String(count === jars), disabled: count * price > life.stones,
      onClick: () => {
        jars = count;
        renderStore();
        store.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
      },
    }, count ? `${chineseNumber(count)}罐` : '不帶')),
    h('span', { class: 'note' }, `每罐 ${price} 靈石，燈火 +${oil.lamp}。現有 ${life.stones} 靈石`));
  renderStore();
  openDialog({
    title: location.name,
    className: `realm-entry ${realm}`,
    body: [
      h('div', { class: 'entry-head' }, realmEmblem(realm), h('p', {}, location.description)),
      h('ol', { class: 'entry-rules' }, ...rulesOf(life)[realm].map((rule) => h('li', {}, rule.replace('{years}', chineseNumber(burnYears(life)))))),
      ...(realm === 'voyage' ? [
        h('div', { class: 'entry-danger' }, h('b', {}, '死'), h('p', { class: 'warning' }, '燈火耗盡就會死，這一世直接結束。盡頭的滅燈人也是死鬥，剩下的燈火愈多，愈看得清他。')),
        h('div', { class: 'entry-oil' }, h('b', {}, '添購燈油'), store),
      ] : []),
      ...(life.town.intel.includes(location.id) ? [h('p', { class: 'note' }, `沙驛城問來的消息：${townRules.intel.realms[realm]!.text}。`)] : []),
      h('p', { class: 'note' }, `一世只能去一次，中途離開也算。探索耗時${duration(expeditions.months)}。走到最後可得${realm === 'palace' ? '一條主線線索與' : ''}一件從未得過的飾品，跨世保留，每一世可選幾件帶上。最深處另有 ${percent(treasureChance(save.meta))} 的機會遇上只留這一世的異寶，沒遇上的話下次機會更高。`),
    ],
    choices: [
      { label: '踏入秘境', primary: true, onChoose: () => dispatch(realm === 'voyage' ? { type: 'delve', oil: jars } : { type: 'delve' }) },
      { label: '再準備準備' },
    ],
  });
}
