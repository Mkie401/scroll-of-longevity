import { adventureCategories, adventures, byId, clues, enemies, goods, locations, map, relics, type Location } from '../core/data';
import { ferryHome, foesMet, isOpenTo, locationOf, threatOf, travelMonths } from '../core/map';
import { priceOf } from '../core/rewards';
import { sectAt } from '../core/sect';
import { stageName, stageRange } from '../core/stages';
import { whyCannotBuy } from '../core/travel';
import type { Life, LivingSave } from '../core/types';
import type { Story } from '../core/adventure';
import { sectFacts } from './sect-view';
import { relicList } from './relic-view';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h } from './dom';
import { duration, THREATS } from './format';

const level = (value: number, steps: [number, string][], top: string) =>
  steps.find(([limit]) => value < limit)?.[1] ?? top;

/** 每個秘境一世只能去一次 */
export const realmStatus = (life: Life, location: Location): string =>
  (life.realmsVisited.includes(location.id) ? '這一世已去過' : '一世只能去一次');

/** 點選地圖上的地點：看說明，並決定是否前往 */
export function openPlace(location: Location, save: LivingSave, { dispatch }: AppContext): void {
  const { life } = save;
  const here = life.location === location.id;
  const months = here ? null : travelMonths(life, location.id);
  const busy = Boolean(life.encounter || life.adventure || life.delve);
  const rows: [string, string][] = [];
  const sect = sectAt(location.id);
  if (sect) rows.push(...sectFacts(sect));
  else if (location.kind === 'secretRealm') rows.push(['秘境', realmStatus(life, location)]);
  else {
    rows.push(
      ['靈氣', `打坐倍率 ${location.aura}`],
      ['遇敵', level(location.enemyChance, [[0.3, '少'], [0.5, '尋常']], '頻繁')],
      ['死鬥', location.dangerFactor === 0 ? '不會發生' : level(location.dangerFactor, [[0.8, '罕見'], [1.2, '偶有']], '須當心')],
    );
  }
  const met = foesMet(life, location);
  const threat = threatOf(life, location);
  if (location.foes) rows.push(['境界', stageRange(...location.foes)]);
  if (met && threat) rows.push(['如今', `會遇到${stageRange(...met)}，${THREATS[threat].text}`]);
  if (sect) rows.push(['差事', '對手與你同階']);
  if (!sect) rows.push(['出沒', location.enemies.map((id) => byId(enemies, id).name).join('、')]);
  const blocked = here ? '你正在這裡。'
    : !isOpenTo(life, location) ? `修為達${stageName(location.minStage)}才能前往。`
    : busy ? '眼前的事還沒了結，不能離開。' : null;
  openDialog({
    title: location.name,
    className: 'place-card',
    body: [
      h('p', {}, location.description),
      h('dl', { class: 'facts' }, ...rows.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
      ...(ferryHome(life)?.id === location.id ? [h('p', { class: 'note' }, `你的修為還走不到這裡。築基之前，由宗門飛舟往返${byId(locations, map.ferry.from).name}，單程${duration(map.ferry.months)}。`)] : []),
      ...(blocked ? [h('p', { class: 'note' }, blocked)] : []),
    ],
    choices: blocked || !months
      ? [{ label: '關閉', primary: true }]
      : [
        { label: `前往（${duration(months)}）`, primary: true, onChoose: () => dispatch({ type: 'move', to: location.id }) },
        { label: '關閉' },
      ],
  });
}

export function showStory(story: Story, onClose: () => void): void {
  openDialog({
    title: story.name,
    className: 'story',
    body: [...story.text.split('\n').map((text) => h('p', { class: 'lead' }, text)), ...(story.notes.length ? [h('ul', { class: 'gains' }, ...story.notes.map((note) => h('li', {}, note)))] : [])],
    choices: [{ label: '繼續', primary: true }],
    onClose,
  });
}

export function openShop({ currentSave, dispatch }: AppContext): void {
  const body = h('div', { class: 'slip-body' });
  function render(): void {
    const save = currentSave();
    if (save.phase !== 'life') return;
    const { life } = save;
    body.replaceChildren(
      h('p', { class: 'balance' }, '靈石 ', h('strong', {}, String(life.stones))),
      h('ul', {}, ...goods.map((good) => {
        const reason = whyCannotBuy(life, good.id);
        return h('li', {},
          h('div', {}, h('b', {}, good.name), h('span', {}, good.description)),
          h('span', {}, h('button', {
            type: 'button', class: 'button', disabled: reason !== null,
            onClick: () => {
              dispatch({ type: 'buy', id: good.id });
              render();
              body.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus();
            },
          }, `${priceOf(life, good.price)} 靈石${reason ? `，${reason}` : ''}`)));
      })),
    );
  }
  render();
  const save = currentSave();
  if (save.phase !== 'life') return;
  openDialog({ title: locationOf(save.life).name, className: 'loadout', body: [body], choices: [{ label: '離開', primary: true }] });
}

/** 圖鑑：跨世保留的線索、飾品與奇遇，沒遇過的只留空位；線索另給提示 */
export function openCodex({ meta }: LivingSave): void {
  const seen = (id: string) => meta.adventuresSeen.includes(id);
  openDialog({
    title: '圖鑑',
    className: 'loadout codex',
    body: [
      h('p', { class: 'note' }, `跨世保留，奇遇已見 ${meta.adventuresSeen.length} / ${adventures.length}`),
      h('h3', {}, `主線線索（${meta.clues.length} / ${clues.length}）`),
      h('p', { class: 'note' }, '隨宗門秘傳一同取得，得到後永遠記得。'),
      h('ul', {}, ...clues.map(({ id, name, hint, text }) => {
        const found = meta.clues.includes(id);
        return h('li', {}, h('div', {}, h('b', {}, found ? name : '未知的線索'), h('span', {}, found ? text || '線索已經記下，其中的含意尚未寫就。' : hint)));
      })),
      h('h3', {}, `飾品（${meta.relics.length} / ${relics.length}）`),
      h('p', { class: 'note' }, '秘境最深處的獎勵，每一件只會得到一次。得到後生生世世帶在身上，全部同時生效。'),
      relicList(meta),
      ...adventureCategories.flatMap(({ id, name }) => {
        const group = adventures.filter((a) => a.category === id);
        const known = group.filter((a) => seen(a.id));
        return [
          h('h3', {}, `${name}（${known.length} / ${group.length}）`),
          h('ul', {}, ...known.map((a) =>
            h('li', {}, h('div', {}, h('b', {}, a.name), h('span', {}, a.text ?? a.outcomes?.[0]?.text ?? ''))))),
        ];
      }),
    ],
    choices: [{ label: '關閉', primary: true }],
  });
}
