import type { Action } from '../core/game';
import { outlook, scarRest, sectFee, sheltersFor, stepMonths, townFee, type ShelterWay } from '../core/storm';
import { boltOf, isClear, isDoomed, scarred, storms, type Storm } from '../core/storm-rules';
import type { Forecast } from '../core/travel';
import type { Encounter, Life } from '../core/types';
import { openDialog } from './dialog';
import { h, svg } from './dom';
import { chineseNumber, duration, percent } from './format';

const { layers, battle, scars, clear } = storms;

/** 雲的狀態，一句話 */
const skyText = (life: Life): string => {
  const { cloud, falling } = life.storm!;
  if (falling) return '雷已成形';
  return isClear(life) ? `天青，${duration(life.storm!.clear)}` : cloud ? `${count(cloud)}層` : '無雲';
};

/** 角色旁的一枚小籤：雲有幾層、是哪一種雷、身上幾道焦痕；點開看說明 */
export function stormSeal(life: Life): Node[] {
  const { storm } = life;
  if (!storm) return [];
  return [h('button', { type: 'button', class: 'quick trace storm-seal', 'data-bolt': storm.cloud ? storm.kind : 'none', onClick: () => openStorm(life) },
    h('span', { 'aria-hidden': 'true' }, ...Array.from({ length: layers }, (_, i) => h('i', { class: i < storm.cloud ? 'marked' : undefined }))),
    `${storm.cloud ? `${boltOf(storm).name}，` : ''}${skyText(life)}`,
    storm.scars > 0 && h('em', {}, `焦痕${chineseNumber(storm.scars)}`))];
}

/** 幾層、幾步這類量詞前的二要寫成兩 */
const count = (value: number): string => (value === 2 ? '兩' : chineseNumber(value));

const odds = (cloud: number): string => percent(storms.chance[cloud]!);

function openStorm(life: Life): void {
  const storm = life.storm!;
  const row = (title: string, note: string) => h('li', {}, h('div', {}, h('b', {}, title), h('span', {}, note)));
  openDialog({
    title: '頭頂那片雲', className: 'loadout', choices: [{ label: '關閉', primary: true }],
    body: [h('div', { class: 'slip-body heaven' },
      h('p', {}, `現在是${skyText(life)}${storm.cloud ? `，雲裡是${boltOf(storm).name}：${boltOf(storm).rule}` : ''}。`),
      h('ul', {},
        row('聚雲', `每${duration(stepMonths(life))}算一步，多壓一層，滿${count(layers)}層為止。在同一處待到第二步起，每步多壓${count(storms.linger)}層。`),
        row('落雷', `四層起每走一步都可能落雷：四層 ${odds(4)}，五層 ${odds(5)}，六層必落。`),
        row('引雷', `${count(battle.from)}層以上開戰，雷會落進戰場：三層在第${chineseNumber(battle.base - 3)}回合，每多一層早一回合，只落一次。`),
        ...storms.kinds.map(({ name, rule }) => row(name, `${rule}。`)),
        row('劈中對手', `扣最大氣血 ${percent(battle.foe)}，無視防禦，並暈眩${chineseNumber(battle.stun)}回合；強敵扣 ${percent(battle.strong)}。`),
        row('劈中自己', `扣最大氣血 ${percent(battle.self)}，留一道焦痕。`),
        row('焦痕', `每道最大氣血 -${percent(scars.hp)}，丹藥治不好，靜養才會脫落。身上有${count(scars.most)}道時再中雷，這一世就結束。現有${count(storm.scars)}道，氣血為原來的 ${percent(scarred(life))}。`),
        row('天青', `雷落之後${count(clear.steps)}步不聚雲，打坐所得加倍，突破成功率 +${percent(clear.breakthrough)}；在空處硬接的多一步。`),
        row('越境', `雲滿${count(storms.trespass)}層時，能提早前往高境界的地方。`),
        row('閉關', '頂著雲衝擊大境界，雷必定落在關中；天青時不會。'))),
    ],
  });
}

/** 過這麼久之後的雲與落雷機率，附在按鈕上 */
export function omen(life: Life, months: number, moving = false): string {
  if (!life.storm) return '';
  const { cloud, chance, clear: left } = outlook(life, months, moving);
  if (left > 0) return '，天青';
  return `，雲${count(cloud)}層${chance ? `，落雷 ${percent(chance)}` : ''}`;
}

/** 靜養要多久、消不消焦痕 */
export const restNote = (life: Life, months: number): string => `${duration(months)}，${scarRest(life) ? '消一道焦痕' : '療傷'}${omen(life, months)}`;

const LABELS: Record<ShelterWay, string> = { face: '站著硬接', strain: '再拖一程', town: '擠進坊市', sect: '躲進大陣' };

export function shelterButtons(life: Life, run: (action: Action) => () => void): { id: string; label: string; note: string; disabled: boolean; primary?: boolean; onClick: () => void }[] {
  const { years, cloud: thin } = storms.town;
  const full = life.storm!.cloud >= layers;
  const notes: Record<ShelterWay, string> = {
    face: isDoomed(life) ? '再中一道必死' : `焦痕 +1，之後天青${count(clear.steps + (full ? 0 : clear.faced))}步`,
    strain: `雲再壓一層，下一步落雷 ${odds(Math.min(layers, life.storm!.cloud + 1))}`,
    town: `賠 ${townFee(life)} 靈石，此城${chineseNumber(years)}年不讓進，雲剩${count(thin)}層`,
    sect: `扣 ${sectFee(life)} 貢獻${life.sect && life.sect.merit < sectFee(life) ? '，不足會傷到同門' : ''}，雲剩${count(storms.sect.cloud)}層`,
  };
  return sheltersFor(life).map(({ way, barred }) => ({
    id: `shelter-${way}`, label: LABELS[way], note: barred ?? notes[way], disabled: barred !== null, onClick: run({ type: 'shelter', way }),
  }));
}

export const shelterCard = (life: Life): Node[] => [
  h('h2', {}, `${boltOf(life.storm!).name}將落`),
  h('p', {}, storms.texts.falling),
  ...(isDoomed(life) ? [h('p', { class: 'warning' }, '身上已有三道焦痕，硬接這一道，這一世就會結束。')] : []),
];

/** 開戰前擺明：第幾回合落雷、會挑誰，照眼前的配置有幾成劈中對手 */
export function stormNotice(life: Life, encounter: Encounter, { bolt }: Forecast): Node[] {
  const { storm } = life;
  if (!storm || life.delve || encounter.kind === 'tribulation' || storm.cloud < battle.from) return [];
  const { name, rule } = boltOf(storm);
  const strong = encounter.kind && battle.strongKinds.includes(encounter.kind);
  const missed = Math.max(0, 1 - bolt.enemy - bolt.player);
  return [h('div', { class: 'foresight field-notice', 'data-bolt': storm.kind },
    h('b', {}, `頭頂那片雲：${name}`),
    h('ul', {},
      h('li', {}, h('b', {}, '落雷'), `第${chineseNumber(battle.base - storm.cloud)}回合一開始落下，${rule}`),
      h('li', {}, h('b', {}, '劈中'), `對手扣最大氣血 ${percent(strong ? battle.strong : battle.foe)} 並暈眩${chineseNumber(battle.stun)}回合；你扣 ${percent(battle.self)}，留一道焦痕`),
      h('li', {}, h('b', {}, '試算'), `劈中對手 ${percent(bolt.enemy)}，劈中你 ${percent(bolt.player)}${missed >= 0.01 ? `，還沒落雷就分出勝負 ${percent(missed)}` : ''}`)),
    ...(isDoomed(life) ? [h('p', { class: 'warning' }, '再中一道必死。就算這一場點到為止，雷也不認這個規矩。')] : []),
    h('p', { class: 'note' }, storm.kind === 'white' ? '在整備裡替重招勾上「雷前收招」，落雷前一回合就不會施放，出手便輕了。' : storm.kind === 'blue' ? '身法比對手慢，或讓對手先動，雷就認他。' : '把對手的氣血壓得比自己低，雷就認他；帶傷上陣要小心。'))];
}

/** 一層雲的輪廓：下緣一團一團垂下來 */
function band(depth: number, seed: number): string {
  const lobes = 9;
  let path = `M-40 -40H1040V${depth}`;
  for (let i = lobes; i > 0; i--) {
    const x = (1000 / lobes) * (i - 1);
    const sag = depth + 14 + ((i * 7 + seed * 5) % 4) * 9;
    path += `Q${x + 1000 / lobes / 2} ${sag + 18} ${x} ${depth + ((i * 3 + seed) % 3) * 6}`;
  }
  return `${path}H-40Z`;
}

/** 整幅畫上方壓著的雲，層數愈高壓得愈低 */
export function createSky(): { element: SVGSVGElement; update: (storm: Storm | null) => void } {
  const element = svg('svg', { viewBox: '0 0 1000 400', preserveAspectRatio: 'none', class: 'overcast', 'aria-hidden': 'true' });
  const shape = Array.from({ length: layers }, (_, i) => svg('path', { d: band(150 - i * 24, i) }));
  const bolt = svg('path', { class: 'bolt', d: 'M520 90L496 168L524 160L488 250L530 226L508 306' });
  element.append(...shape, bolt);
  return {
    element,
    update: (storm) => {
      const cloud = storm?.cloud ?? 0;
      element.dataset.cloud = String(cloud);
      element.dataset.bolt = storm?.kind ?? '';
      element.classList.toggle('falling', storm?.falling ?? false);
      shape.forEach((path, i) => path.classList.toggle('gathered', i >= layers - cloud));
    },
  };
}

/** 地圖上跟在頭頂的那一小片雲 */
export function smallCloud({ storm }: Life): Node | false {
  if (!storm || storm.cloud === 0) return false;
  return svg('svg', { viewBox: '0 0 64 44', class: 'own-cloud', 'data-cloud': String(storm.cloud), 'data-bolt': storm.kind, 'aria-hidden': 'true' },
    svg('path', { d: 'M6 25Q1 16 11 14Q13 5 24 8Q32 0 42 7Q54 5 55 15Q64 18 57 26Q48 31 40 27Q31 33 23 27Q13 31 6 25Z' }),
    ...(storm.cloud >= storms.trespass ? [svg('path', { class: 'bolt', d: 'M33 26L27 35H34L29 43' })] : []));
}
