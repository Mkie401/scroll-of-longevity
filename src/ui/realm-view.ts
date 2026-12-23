import { expeditions, type TowerRoom } from '../core/data';
import type { Action } from '../core/game';
import { lootName } from '../core/haul';
import { locationOf } from '../core/map';
import { reachable, seeThroughChance } from '../core/maze';
import { isLanding, isSummit, towerRoom, trialChance } from '../core/tower';
import type { Life, LivingSave, MazeCell, MazeDelve, TowerDelve, VoyageDelve } from '../core/types';
import { hasArrived, heading, kindleCost, lampRisk, oilPrice, returnCost } from '../core/voyage';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h, svg } from './dom';
import { chineseNumber, duration, percent } from './format';

/** 古洞沿用地圖與遇敵卡，其餘三種秘境有自己的畫面 */
export type Exploring = TowerDelve | MazeDelve | VoyageDelve;
type Run = (action: Action) => () => void;

const ATTRIBUTES = { insight: '悟性', mood: '心境', luck: '運氣' } as const;

/** 三選一的一張牌；tone 沿用地圖上由弱到強的顏色 */
interface Way {
  name: string;
  text: string;
  tag: string;
  tone: 'easy' | 'even' | 'hard' | 'deadly';
  facts: string[];
}

const wayCard = (way: Way, onClick: () => void, index: number): HTMLElement =>
  h('button', { type: 'button', class: 'way', 'data-way': index, onClick },
    h('span', { class: 'foes', 'data-threat': way.tone }, h('i', {}, way.tag)),
    h('b', {}, way.name), h('p', {}, way.text), ...way.facts.map((fact) => h('span', {}, fact)));

const rank = (offset: number): string => (offset > 0 ? '對手比你高一階' : offset < 0 ? '對手比你低一階' : '對手與你同階');

function towerWay(life: Life, delve: TowerDelve, room: TowerRoom): Way {
  const { fightCost, trialCost } = expeditions.tower;
  const { name, text, fight, trial, climb, vigor, loot } = room;
  const gains = [...loot.map(lootName), ...(climb ? [`一次登上${chineseNumber(climb)}層`] : []), ...(vigor ? [`氣力 +${vigor}`] : [])];
  const gain = `可得：${gains.join('、')}`;
  if (fight) return { name, text, tag: '交戰', tone: fight.offset > 0 ? 'deadly' : fight.offset < 0 ? 'even' : 'hard', facts: [`${rank(fight.offset)}，敗則氣力 -${fightCost}`, gain] };
  if (trial) return { name, text, tag: '考驗', tone: 'even', facts: [`考驗${ATTRIBUTES[trial.attribute]}，約 ${percent(trialChance(life, delve, room))} 通過，失敗氣力 -${trialCost}`, gain] };
  return { name, text, tag: '無險', tone: 'easy', facts: [gain] };
}

function towerScene(life: Life, delve: TowerDelve, run: Run): Node[] {
  const { floors, landing } = expeditions.tower;
  const step = 300 / floors;
  const storeys = Array.from({ length: floors }, (_, i) => {
    const y = 330 - i * step;
    const half = 62 - i * 3.6;
    return svg('g', { class: i < delve.floor ? 'climbed' : i === delve.floor ? 'next' : undefined },
      svg('path', { d: `M${80 - half} ${y}V${y - step + 9}H${80 + half}V${y}Z`, class: 'storey' }),
      svg('path', { d: `M${80 - half - 13} ${y - step + 11}Q${80 - half} ${y - step + 6} ${80 - half + 4} ${y - step}H${80 + half - 4}Q${80 + half} ${y - step + 6} ${80 + half + 13} ${y - step + 11}Z`, class: 'eave' }),
      svg('path', { d: `M74 ${y}V${y - 13}Q80 ${y - 19} 86 ${y - 13}V${y}Z`, class: 'door' }),
      ...((i + 1) % landing === 0 && i + 1 < floors ? [svg('path', { d: `M${80 + half} ${y - step + 5}H156`, class: 'landing' })] : []));
  });
  const place = isSummit(delve) ? '最後一層。選一位守塔人，擊敗它就能得到飾品。'
    : isLanding(delve) && delve.floor ? `第${chineseNumber(delve.floor)}層平臺。現在離開，行囊全數保留。`
      : `${delve.floor ? `已登上第${chineseNumber(delve.floor)}層` : '你站在塔前'}。每${chineseNumber(landing)}層有一處平臺，只有在平臺上才能帶著整個行囊離開。`;
  return [
    svg('svg', { viewBox: '0 0 160 345', class: 'tower', 'aria-hidden': 'true' }, ...storeys, svg('path', { d: 'M80 30V6M72 30Q80 18 88 30', class: 'landing' })),
    h('div', { class: 'choices' },
      h('h2', {}, `問天塔，第${chineseNumber(delve.floor + 1)}層`), h('p', { class: 'note' }, place),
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

function mazeScene(life: Life, delve: MazeDelve, run: Run): Node[] {
  const { columns, rows, palaces } = expeditions.maze;
  const { cells, at, water } = delve;
  const open = reachable(delve);
  const center = (cell: number) => ({ x: ((cell % columns) + 0.5) * (100 / columns), y: (Math.floor(cell / columns) + 0.5) * (100 / rows) });
  // 只畫出走過的地方連出去的路
  const roads = delve.links.filter(([a, b]) => cells[a]!.visited || cells[b]!.visited).map(([a, b]) => {
    const [from, to] = [center(a), center(b)];
    return svg('path', { d: `M${from.x} ${from.y}L${to.x} ${to.y}`, class: cells[a]!.visited && cells[b]!.visited ? 'walked' : undefined });
  });
  const nodes = cells.map((cell, index) => {
    const here = index === at;
    const seen = cell.near || cell.visited || cell.kind === 'palace';
    const route = open.get(index);
    const kind = cell.visited && !here ? 'sand' : cell.kind;
    const sight = SIGHTS[kind];
    const label = here ? '你在這裡' : cell.exposed ? `${sight.name}（虛）` : sight.name;
    const node = h('button', {
      type: 'button', 'data-cell': index, disabled: !route || route.steps > water,
      class: ['spot', here && 'here', cell.visited && 'visited', !seen && 'unseen', cell.exposed && !cell.visited && 'false'].filter(Boolean).join(' '),
      'aria-label': seen ? `${label}${route ? `，耗水 ${route.steps}` : ''}` : '看不清',
      onClick: run({ type: 'explore', index }),
    },
    seen && (!cell.visited || here) && svg('svg', { viewBox: '0 0 40 40', 'aria-hidden': 'true' }, svg('path', { d: here ? 'M20 12C12 16 11 28 8 35H32C29 28 28 16 20 12ZM20 3A5 5 0 1 0 20 13A5 5 0 1 0 20 3Z' : sight.icon })),
    seen && (!cell.visited || here) && h('span', {}, label), route && h('i', {}, `水 ${route.steps}`));
    const { x, y } = center(index);
    node.style.left = `${x}%`;
    node.style.top = `${y}%`;
    return node;
  });
  const left = cells.filter((cell) => cell.kind === 'palace' && !cell.exposed).length;
  return [h('div', { class: 'maze-page' },
    h('p', { class: 'note' }, `${chineseNumber(palaces)}座宮殿只有一座是真的，${left > 1 ? `還有${chineseNumber(left)}座分不出虛實` : '真的那一座已經沒有懸念'}。走近幻象時，你有 ${percent(seeThroughChance(life))} 的機會看破。`),
    h('div', { class: 'maze' }, svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, ...roads), ...nodes))];
}

function voyageScene(delve: VoyageDelve, run: Run): Node[] {
  const { distance, defeatCost } = expeditions.voyage;
  const x = (leagues: number) => 40 + (leagues / distance) * 820;
  const chart = svg('svg', { viewBox: '0 0 920 92', class: 'chart', 'aria-hidden': 'true' },
    svg('path', { d: `M40 66H${x(distance)}`, class: 'course' }),
    svg('path', { d: `M40 66H${x(delve.leagues)}`, class: 'sailed' }),
    ...Array.from({ length: distance + 1 }, (_, i) => svg('circle', { cx: x(i), cy: 66, r: i <= delve.leagues ? 5 : 3.5 })),
    svg('path', { d: 'M868 66L874 26H890L896 66ZM872 26V14H892V26M869 14L882 4L895 14', class: 'beacon' }),
    svg('path', { d: 'M-24 0H24L15 12H-15ZM0 0V-30M0 -28L18 -6H0M-12 -4V-13M-15 -13H-9V-20H-15Z', class: 'boat', transform: `translate(${x(delve.leagues)} 50)` }));
  const danger = (id: string): Way => {
    const { name, text, leagues, lamp } = heading(id);
    const { worst } = lampRisk(heading(id));
    const left = delve.lamp - worst;
    return {
      name, text, tag: left <= 0 ? '可能燈滅' : worst > 3 ? '難測' : '尚可', tone: left <= 0 ? 'deadly' : worst > 3 ? 'hard' : 'even',
      facts: [`航程 +${leagues}，燈火 -${lamp}`, left <= 0 ? '最壞會耗盡燈火，當場身死' : `最壞燈火剩 ${left}`],
    };
  };
  const arrived = hasArrived(delve);
  const back = returnCost(delve);
  const ways = arrived
    ? [wayCard({ name: '登上燈臺', text: '守燈者站在臺階上，看著你手裡的燈。', tag: '死鬥', tone: 'deadly', facts: ['對手比你高一階，戰敗即身死', '得勝可得飾品，並平安返航'] }, run({ type: 'explore', index: 0 }), 0)]
    : delve.options.map((id, index) => wayCard(danger(id), run({ type: 'explore', index }), index));
  return [h('div', { class: 'choices' },
    h('h2', {}, arrived ? '海的盡頭' : `無燈海，還有 ${distance - delve.leagues} 程`),
    chart,
    h('p', { class: back > delve.lamp ? 'warning' : 'note' }, back > delve.lamp
      ? `返航需要燈火 ${back}，你只剩 ${delve.lamp}，已經回不了頭。只能續燈，或繼續向前。`
      : `現在返航需要燈火 ${back}，離岸愈遠愈多。戰敗會再耗去燈火 ${defeatCost}。`),
    h('div', { class: 'ways' }, ...ways))];
}

const drift = (y: number, height: number, shift: number): string =>
  `M-20 ${y}Q${220 + shift} ${y - height} ${470 + shift} ${y - height * 0.2}T${930 + shift} ${y - height * 0.35}T1380 ${y - height * 0.5}V600H-20Z`;

/** 各秘境的遠景：雪嶺、沙丘與浮在熱浪裡的宮殿、霧海與一盞孤燈 */
function scenery(kind: Exploring['kind']): SVGSVGElement {
  const layer = (d: string, fill: string, opacity = 1) => svg('path', { d, fill, opacity });
  const layers = {
    tower: [
      layer('M-20 420L130 250L210 330L380 170L520 340L660 220L820 380L960 200L1110 350L1230 240L1380 400V600H-20Z', '#a9c0c4'),
      layer('M380 170L340 210L372 204L392 232L412 200L436 224ZM960 200L922 236L950 232L972 258L990 230L1012 246ZM130 250L102 282L128 276L146 300L160 280Z', '#f4f6f0'),
      layer('M-20 500L170 390L330 470L540 370L760 490L1000 400L1190 480L1380 420V600H-20Z', '#8faaa6'),
      layer(drift(560, 60, 0), '#eef1ea'),
    ],
    maze: [
      svg('circle', { cx: 700, cy: 120, r: 62, fill: '#d8743a', opacity: 0.55 }),
      layer('M470 300V262H456L500 226L544 262H530V300ZM620 300V240H602L660 190L718 240H700V300ZM790 300V268H778L814 238L850 268H838V300Z', '#b98a55', 0.4),
      layer(drift(360, 90, 0), '#dfb676'), layer(drift(440, 100, 160), '#d2a15f'), layer(drift(530, 90, -120), '#c08a4c'),
    ],
    voyage: [
      svg('circle', { cx: 980, cy: 230, r: 90, fill: '#f0d08a', opacity: 0.25 }), svg('circle', { cx: 980, cy: 230, r: 10, fill: '#f2c25e' }),
      layer(drift(400, 40, 0), '#8fb0b2'), layer(drift(460, 44, 180), '#749da3'), layer(drift(530, 46, -90), '#5c8791'),
      ...[[260, 330, 260], [820, 370, 330], [1200, 300, 240], [520, 470, 280]].map(([cx, cy, rx]) => svg('ellipse', { cx, cy, rx, ry: 24, fill: '#eef0e4', opacity: 0.5 })),
    ],
  }[kind];
  return svg('svg', { viewBox: '0 0 1348 565', preserveAspectRatio: 'xMidYMax slice', class: 'map-art', 'aria-hidden': 'true' }, ...layers);
}

/** 剩餘的氣力、水或燈火 */
function supply(delve: Exploring): HTMLElement {
  const { tower, maze, voyage } = expeditions;
  const [label, value, full, low, loss] = delve.kind === 'tower' ? ['氣力', delve.vigor, tower.vigor, 2, '用盡會跌落，行囊遺落一半']
    : delve.kind === 'maze' ? ['水囊', delve.water, maze.water, 4, '用盡會昏倒，行囊遺落一半']
      : ['燈火', delve.lamp, voyage.lamp, voyage.low, '耗盡即身死，這一世就此結束'];
  return h('div', { class: `supply ${delve.kind}${value <= low ? ' low' : ''}` },
    h('p', {}, h('b', {}, `${label} ${value}`), h('span', {}, loss)),
    h('div', { class: 'beads', 'aria-hidden': 'true' }, ...Array.from({ length: Math.max(full, value) }, (_, i) => h('i', { class: i < value ? 'on' : undefined }))));
}

function haulList({ haul }: Exploring): HTMLElement {
  const counts = new Map<string, number>();
  for (const id of haul) counts.set(id, (counts.get(id) ?? 0) + 1);
  return h('div', { class: 'haul' }, h('b', {}, '行囊'), h('span', {}, haul.length
    ? [...counts].map(([id, count]) => `${lootName(id)}${count > 1 ? ` x${count}` : ''}`).join('、')
    : '還是空的。離開秘境時才真正到手'));
}

/** 秘境的整個畫面；遇敵時只留下背景與資源，讓位給遇敵卡 */
export function realmScene(life: Life, delve: Exploring, run: Run): Node[] {
  const main = life.encounter ? [] : delve.kind === 'tower' ? towerScene(life, delve, run) : delve.kind === 'maze' ? mazeScene(life, delve, run) : voyageScene(delve, run);
  return [
    scenery(delve.kind),
    h('div', { class: 'realm-side' }, supply(delve), haulList(delve)),
    h('div', { class: 'realm-main' }, ...main),
  ];
}

export interface RealmButton { id: string; label: string; note: string; disabled?: boolean; onClick: () => void }

/** 離開與續燈 */
export function realmButtons(life: Life, delve: Exploring, run: Run): RealmButton[] {
  const leave = (label: string, note: string, disabled = false): RealmButton => ({ id: 'leaveRealm', label, note, disabled, onClick: run({ type: 'leaveRealm' }) });
  if (delve.kind === 'tower') return [isLanding(delve) ? leave('下塔', '行囊全數保留') : leave('躍出塔外', '行囊遺落一半')];
  if (delve.kind === 'maze') return [leave('走出沙海', '行囊全數保留')];
  const { kindle } = expeditions.voyage;
  const cost = kindleCost(life, delve);
  const back = returnCost(delve);
  return [
    { id: 'kindle', label: `續燈 +${kindle.lamp}`, note: cost !== null ? `耗修為 ${cost.toFixed(0)}，餘 ${kindle.max - delve.kindled} 次` : delve.kindled >= kindle.max ? '已不能再續' : '修為不足', disabled: cost === null, onClick: run({ type: 'kindle' }) },
    leave('返航', back > delve.lamp ? `燈火不足 ${back}` : `需燈火 ${back}，行囊保留`, back > delve.lamp),
  ];
}

/** 避開眼前敵人的代價 */
export const fleeNote = (delve: Exploring): string =>
  delve.kind === 'tower' ? `氣力 -${expeditions.tower.fleeCost}，另尋他路` : delve.kind === 'maze' ? `水 -${expeditions.maze.fleeCost}，退回原處`
    : `燈火 -${expeditions.voyage.fleeCost}${delve.lamp <= expeditions.voyage.fleeCost ? '，燈會熄滅' : ''}`;

export const defeatNote = (delve: Exploring): string => {
  const { tower, maze, voyage } = expeditions;
  if (delve.kind === 'tower') return `敗則氣力 -${tower.fightCost}${delve.vigor <= tower.fightCost ? '，會跌落' : ''}`;
  if (delve.kind === 'maze') return `敗則水 -${maze.defeatCost}${delve.water <= maze.defeatCost ? '，會昏倒' : ''}`;
  return `敗則燈火 -${voyage.defeatCost}${delve.lamp <= voyage.defeatCost ? '，即身死' : ''}`;
};

/** 戰敗會讓燈火耗盡，等同死鬥 */
export const isFatal = (delve: Exploring): boolean => delve.kind === 'voyage' && delve.lamp <= expeditions.voyage.defeatCost;

const RULES: Record<Exploring['kind'], string[]> = {
  tower: [
    `共${chineseNumber(expeditions.tower.floors)}層，每層三條路選一條，選了就不能回頭。愈往上，路愈險。`,
    `你有 ${expeditions.tower.vigor} 點氣力，戰敗與失手都會消耗。用盡就會跌落塔外，受傷並遺落一半行囊。`,
    `每${chineseNumber(expeditions.tower.landing)}層有一處平臺，在那裡離開能保住整個行囊。`,
  ],
  maze: [
    `在水用盡之前，找出${chineseNumber(expeditions.maze.palaces)}座宮殿裡唯一真的那一座。每走一步耗去一份水，你帶了 ${expeditions.maze.water} 份。`,
    '綠洲、寶光與宮殿都可能是海市蜃樓。悟性愈高，愈容易看破；殘碑會指出一座假的宮殿。',
    '水用盡會昏倒，受傷並遺落一半行囊。隨時可以帶著所得離開。',
  ],
  voyage: [
    `朝著未知的迷霧前進${chineseNumber(expeditions.voyage.distance)}程。每次只看得到三個方向的跡象，不知道會遇上什麼。`,
    `燈火隨航程消耗，你有 ${expeditions.voyage.lamp} 點。返航也要燈火，離岸愈遠要得愈多。`,
    `燈火不足時，可以用修為續燈，每趟最多${chineseNumber(expeditions.voyage.kindle.max)}次。`,
  ],
};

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
    className: 'realm-entry',
    body: [
      h('ul', { class: 'gains' }, ...RULES[realm].map((rule) => h('li', {}, rule))),
      ...(realm === 'voyage' ? [h('p', { class: 'warning' }, '燈火耗盡就會死，這一世直接結束。盡頭的守燈者也是死鬥。'), h('p', {}, '出海前添購燈油：'), store] : []),
      h('p', { class: 'note' }, `一世只能去一次，中途離開也算。探索耗時${duration(expeditions.months)}。走到最後可得一件從未得過的飾品，跨世保留，每一世可選幾件帶上。`),
    ],
    choices: [
      { label: '踏入秘境', primary: true, onChoose: () => dispatch(realm === 'voyage' ? { type: 'delve', oil: jars } : { type: 'delve' }) },
      { label: '再準備準備' },
    ],
  });
}
