import { assemblyNews } from './assembly-view';
import { abodeRules, assembly, byId, enemies, goods, locations, map, tribulation, type Location } from '../core/data';
import { arenaPause } from '../core/blood-arena';
import { ferryHome, foesMet, isOpenTo, isTrespassing, journeyMonths, locationOf, threatOf } from '../core/map';
import { bossAt, describeRhyme, whyCannotChallenge } from '../core/bosses';
import { canEnterRealm } from '../core/expedition';
import { isRootless } from '../core/life';
import { describeToxicity } from '../core/toxicity';
import { abodeSummary } from './abode-view';
import { drainOf } from '../core/heaven-rules';
import { priceOf } from '../core/rewards';
import { sectAt } from '../core/sect';
import { stageName, stageRange } from '../core/stages';
import { whyCannotBuy } from '../core/travel';
import { guardStones, offersGuard, whyCannotGuard } from '../core/tribulation';
import type { Life, LivingSave } from '../core/types';
import type { Story } from '../core/adventure';
import { beatAt, isAwaited } from '../core/characters';
import { readingView } from './reading-view';
import { legendName, legendNotes, legendsHere, openLegend } from './legend-view';
import { sectFacts } from './sect-view';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h } from './dom';
import { duration, THREATS, percent } from './format';

const level = (value: number, steps: [number, string][], top: string) =>
  steps.find(([limit]) => value < limit)?.[1] ?? top;

/** 每個秘境一世只能去一次 */
export const realmStatus = (life: Life, location: Location): string =>
  location.sealed ?? (!canEnterRealm(life, location.id) ? '這一世已去過' : life.realmsVisited.includes(location.id) ? '還可再去一次' : '一世只能去一次');

/** 點選地圖上的地點：看說明，並決定是否前往 */
export function openPlace(location: Location, save: LivingSave, context: AppContext): void {
  const { life } = save;
  const { dispatch } = context;
  const here = life.location === location.id;
  const months = here ? null : journeyMonths(life, location.id);
  const busy = Boolean(life.encounter || life.adventure || life.delve || arenaPause(life));
  const rows: [string, string][] = [];
  const sect = sectAt(location.id);
  if (sect) rows.push(...sectFacts(sect));
  else if (location.kind === 'secretRealm') rows.push(['秘境', realmStatus(life, location)]);
  else {
    rows.push(
      ['靈氣', isRootless(life) ? '無靈根，濃淡都一樣' : `打坐倍率 ${percent(location.aura)}`],
      ['遇敵', level(location.enemyChance, [[0.3, '少'], [0.5, '尋常']], '頻繁')],
      ['死鬥', location.dangerFactor === 0 ? '不會發生' : level(location.dangerFactor, [[0.8, '罕見'], [1.2, '偶有']], '須當心')],
    );
  }
  const drained = drainOf({ ...life, location: location.id });
  if (drained > 0) rows.push(['枯竭', `被你坐空 ${percent(drained)} 靈氣，離開後慢慢恢復`]);
  const met = foesMet(life, location);
  const threat = threatOf(life, location);
  if (location.foes) rows.push(['境界', stageRange(...location.foes)]);
  if (met && threat) rows.push(['如今', `會遇到${stageRange(...met)}，${THREATS[threat].text}`]);
  if (sect) rows.push(['差事', '對手與你同階']);
  if (!sect) rows.push(['出沒', location.enemies.map((id) => byId(enemies, id).name).join('、')]);
  if (location.id === abodeRules.site) rows.push(['洞府', save.meta.abode ? abodeSummary(save.meta.abode) : `結成金丹後可在此開闢，需 ${abodeRules.openCost} 靈石`]);
  if (location.id === assembly.location) rows.push([assembly.name, assemblyNews(save)]);
  const boss = bossAt(life, location.id);
  if (boss) rows.push(['強敵', `${boss.enemy.name}，${stageName(boss.stage)}`]);
  if (isAwaited(save, location.id)) rows.push(['故人', beatAt(save, location.id)!.name]);
  const blocked = here ? '你正在這裡。'
    : !isOpenTo(life, location) ? `修為達${stageName(location.minStage)}才能前往。`
    : busy ? '眼前的事還沒了結，不能離開。' : null;
  const guard = here && offersGuard(life, 'array') ? tribulation.guards.ways.find(({ id }) => id === 'array') : undefined;
  const barred = guard && whyCannotGuard(life, 'array');
  const refusal = boss && whyCannotChallenge(life, boss);
  const canChallenge = boss && !busy && !refusal;
  const foes = here && !busy ? legendsHere(life).map((legend) => ({ label: `會${legendName(legend, save.meta)}`, onChoose: () => openLegend(context, legend) })) : [];
  openDialog({
    title: location.name,
    className: 'place-card',
    body: [
      h('p', {}, location.description),
      h('dl', { class: 'facts' }, ...rows.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
      ...(ferryHome(life)?.id === location.id ? [h('p', { class: 'note' }, `${isTrespassing(life, location) ? '' : '你的修為還走不到這裡。'}築基之前，由宗門飛舟往返${byId(locations, map.ferry.from).name}，單程${duration(map.ferry.months)}。`)] : []),
      ...(isTrespassing(life, location) ? [h('p', { class: 'note' }, `這裡原是${stageName(location.minStage)}才來的地方，你的體質容你越境前往。${location.foes ? '當地的對手不會因你修為低而留情，動手前先看勝算。' : ''}`)] : []),
      ...(boss ? [h('div', { class: 'landmark-foe' },
        h('p', {}, boss.text),
        h('p', { class: 'note' }, `這是死鬥，動手之前隨時能退。勝者${describeRhyme(boss, life)}。${refusal && here ? `${refusal}。` : ''}`))] : []),
      ...legendNotes(save, location.id),
      ...(guard ? [h('div', { class: 'landmark-foe' },
        h('p', {}, `驛站角落的老匠人專刻${guard.name}。${guard.description}。`),
        h('p', { class: 'note' }, `需 ${guardStones(life, guard)} 靈石，現有 ${life.stones}。${barred ? `${barred}。` : ''}`))] : []),
      ...(blocked ? [h('p', { class: 'note' }, blocked)] : []),
    ],
    choices: blocked || months === null
      ? guard && !barred && !busy ? [{ label: `煉製${guard.name}`, primary: true, onChoose: () => dispatch({ type: 'prepareGuard', way: 'array' }) }, { label: '關閉' }]
      : canChallenge ? [{ label: boss.challenge, primary: true, onChoose: () => dispatch({ type: 'challengeBoss', id: boss.id }) }, { label: '關閉' }]
      : [...foes, { label: '關閉', primary: true }]
      : [
        { label: months ? `前往（${duration(months)}）` : '循燈歸去（不費時日）', primary: true, onChoose: () => dispatch({ type: 'move', to: location.id }) },
        { label: '關閉' },
      ],
  });
}

export function showStory(story: Story, onClose: () => void): void {
  openDialog({
    title: story.name,
    className: 'story',
    body: [...story.text.split('\n').map((text) => h('p', { class: 'lead' }, text)), ...(story.readings ?? []).map(readingView), ...(story.notes.length ? [h('ul', { class: 'gains' }, ...story.notes.map((note) => h('li', {}, note)))] : [])],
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
      h('p', { class: 'balance' }, '靈石 ', h('strong', {}, String(life.stones)), `，丹毒 ${describeToxicity(life)}`),
      h('ul', {}, ...goods.map((good) => {
        const reason = whyCannotBuy(life, good.id);
        return h('li', {},
          h('div', {}, h('b', {}, good.name), h('span', {}, good.description)),
          h('span', {}, h('button', {
            type: 'button', class: 'button', disabled: reason !== null,
            onClick: () => {
              dispatch({ type: 'buy', id: good.id });
              const after = currentSave();
              if (after.phase === 'life' && after.life.adventure) {
                body.closest('dialog')?.close();
                return;
              }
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
