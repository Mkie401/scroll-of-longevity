import { adventureCategories, adventures, byId, enemies, goods, locations, map, type Location } from '../core/data';
import { ferryHome, foesMet, isOpenTo, locationOf, realmSchedule, threatOf, travelMonths } from '../core/map';
import { priceOf } from '../core/rewards';
import { sectAt } from '../core/sect';
import { stageName, stageRange } from '../core/stages';
import { whyCannotBuy } from '../core/travel';
import type { LivingSave } from '../core/types';
import type { Story } from '../core/adventure';
import { sectFacts } from './sect-view';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h } from './dom';
import { duration, THREATS } from './format';

const level = (value: number, steps: [number, string][], top: string) =>
  steps.find(([limit]) => value < limit)?.[1] ?? top;

export function realmStatus({ life, worldMonths }: LivingSave): string {
  const { open, months, opening } = realmSchedule(worldMonths);
  if (!open) return `${duration(months)}後開啟`;
  return life.lastOpening === opening ? '這次已探過' : `${duration(months)}後關閉`;
}

/** 點選地圖上的地點：看說明，並決定是否前往 */
export function openPlace(location: Location, save: LivingSave, { dispatch }: AppContext): void {
  const { life } = save;
  const here = life.location === location.id;
  const months = here ? null : travelMonths(life, location.id);
  const busy = Boolean(life.encounter || life.adventure || life.delve);
  const rows: [string, string][] = [];
  const sect = sectAt(location.id);
  if (sect) rows.push(...sectFacts(sect));
  else if (location.kind === 'secretRealm') rows.push(['秘境', realmStatus(save)]);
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
    body: [h('p', { class: 'lead' }, story.text), ...(story.notes.length ? [h('ul', { class: 'gains' }, ...story.notes.map((note) => h('li', {}, note)))] : [])],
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

/** 奇遇圖鑑：跨世保留，沒遇過的只留空位 */
export function openCodex({ meta }: LivingSave): void {
  const seen = (id: string) => meta.adventuresSeen.includes(id);
  openDialog({
    title: '奇遇圖鑑',
    className: 'loadout codex',
    body: [
      h('p', { class: 'note' }, `跨世保留，已見 ${meta.adventuresSeen.length} / ${adventures.length}`),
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
