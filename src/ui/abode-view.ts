import { abodeSite, describeFacility, improveCost, inAbode, whyCannotOpen } from '../core/abode';
import { arenaPause } from '../core/blood-arena';
import { abodeRules, byId, heaven } from '../core/data';
import type { Action } from '../core/game';
import { veinCost, whyCannotOpenVein } from '../core/heaven';
import { auraOf, isRootless } from '../core/life';
import type { Abode, AbodeFacilityId, Entry, Life, LivingSave } from '../core/types';
import { abodeForeground, abodeScenery, FACILITY_DRAWINGS } from './abode-scene';
import { alchemyPanel } from './alchemy-view';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h, svg } from './dom';
import { percent } from './format';
import { HEIGHT, WIDTH } from './ink-land';

/** 三處設施在畫面上的位置，單位為百分比：左、上、寬、高 */
const SPOTS: Record<AbodeFacilityId, [number, number, number, number]> = {
  furnace: [15, 56, 17, 43],
  array: [38, 66, 25, 33],
  chamber: [70, 57, 17, 42],
};

export interface AbodeView {
  element: HTMLElement;
  update: (life: Life) => void;
}

/** 洞府內部。只在人在洞府時更新與顯示 */
export function createAbode(onEnter: (id: AbodeFacilityId) => void): AbodeView {
  const spots = h('div', { class: 'ground-spots' });
  const element = h('div', { class: 'ground abode', role: 'group', 'aria-label': '洞府' }, spots);
  let drawn = '';

  function update({ abode }: Life): void {
    const levels = abode as Abode;
    const state = JSON.stringify(levels);
    if (state === drawn) return;
    drawn = state;
    element.querySelector('.ground-art')?.remove();
    element.prepend(svg('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'none', class: 'ground-art land abode-land', 'aria-hidden': 'true' },
      ...abodeScenery(), ...abodeRules.facilities.flatMap(({ id }) => FACILITY_DRAWINGS[id](levels[id])), ...abodeForeground()));
    const focused = spots.querySelector(':focus')?.getAttribute('data-place');
    spots.replaceChildren(...abodeRules.facilities.map(({ id, name }) => {
      const note = levels[id] ? `${levels[id]} 級` : '尚未修建';
      const node = h('button', { type: 'button', class: 'ground-spot abode-spot', 'data-place': id, 'aria-label': `${name}，${note}`, onClick: () => onEnter(id) },
        h('b', {}, name), h('span', {}, note));
      const [left, top, width, height] = SPOTS[id].map((value) => `${value}%`);
      Object.assign(node.style, { left, top, width, height });
      return node;
    }));
    if (focused) spots.querySelector<HTMLButtonElement>(`[data-place="${focused}"]`)?.focus();
  }
  return { element, update };
}

/** 洞府各設施的等級，例如「聚靈陣 2 級，丹房 1 級，靜室尚未修建」 */
export const abodeSummary = (abode: Abode): string =>
  abodeRules.facilities.map(({ id, name }) => (abode[id] ? `${name} ${abode[id]} 級` : `${name}尚未修建`)).join('，');

/** 開闢洞府前的說明 */
export function openAbodeGate({ currentSave, dispatch }: AppContext): void {
  const save = currentSave();
  if (save.phase !== 'life') return;
  const reason = whyCannotOpen(save.life);
  openDialog({
    title: '開闢洞府',
    className: 'place-card',
    body: [
      h('p', {}, `${abodeSite().name}半腰有一處向西的石洞，地脈在下頭打了個彎。你站在洞口看了很久的晚霞，覺得可以住下來。`),
      h('dl', { class: 'facts' }, ...abodeRules.facilities.map(({ id, name }) => h('div', {}, h('dt', {}, name), h('dd', {}, { array: '提高打坐倍率與結丹評分', furnace: '以靈石煉丹', chamber: '提高突破成功率' }[id])))),
      h('p', { class: 'note' }, `洞府與修好的設施跨世保留，往後每一世築基後走到${abodeSite().name}就能使用。設施只有人在洞府時才有作用，修建與升級另需靈石。`),
      ...(reason ? [h('p', { class: 'note' }, `現在還不行：${reason}（現有 ${save.life.stones} 靈石）。`)] : []),
    ],
    choices: reason ? [{ label: '關閉', primary: true }] : [
      { label: `開闢（${abodeRules.openCost} 靈石）`, primary: true, onChoose: () => dispatch({ type: 'openAbode' }) },
      { label: '再想想' },
    ],
  });
}

/** 洞府裡的一處設施：升級，丹房另可煉丹 */
export function openFacility({ currentSave, dispatch }: AppContext, id: AbodeFacilityId): void {
  const start = currentSave();
  if (start.phase !== 'life' || !inAbode(start.life)) return;
  if (start.life.encounter || start.life.adventure || arenaPause(start.life)) {
    openDialog({ title: '眼前的事還沒了結', body: [h('p', {}, '先處理完眼前的事，再到別處走動。')], choices: [{ label: '關閉', primary: true }] });
    return;
  }
  const { name, text, costs } = byId(abodeRules.facilities, id);
  const body = h('div', { class: 'slip-body' });
  let result: Entry | undefined;

  const act = (action: Action, mark: string) => () => {
    dispatch(action);
    const after = currentSave();
    if (after.phase !== 'life') {
      body.closest('dialog')?.close();
      return;
    }
    // 煉丹途中修為圓滿會另記一則，所以找最近一則成敗
    result = after.life.log.filter(({ kind }) => kind !== 'normal').at(-1);
    const dialog = body.closest('dialog')!;
    const { scrollTop } = dialog;
    render();
    (body.querySelector<HTMLButtonElement>(`[data-mark="${mark}"]:not([disabled])`) ?? body.querySelector<HTMLButtonElement>('button:not([disabled])'))?.focus({ preventScroll: true });
    dialog.scrollTop = scrollTop;
  };
  const button = (label: string, action: Action, mark: string, disabled: boolean) =>
    h('button', { type: 'button', class: 'button', 'data-mark': mark, disabled, onClick: act(action, mark) }, label);

  function upgrade({ life, meta }: LivingSave): HTMLElement {
    const abode = meta.abode!;
    const cost = improveCost(life, id);
    const level = abode[id];
    return h('li', {},
      h('div', {}, h('b', {}, level ? `${level} 級，共 ${costs.length} 級` : '尚未修建'),
        level > 0 && h('span', {}, describeFacility(id, level)),
        cost !== null && h('span', {}, `${level ? '下一級' : '修建後'}：${describeFacility(id, level + 1)}`)),
      h('span', {}, cost === null ? h('span', { class: 'note' }, '已修至極致')
        : button(`${level ? '升級' : '修建'}，${cost} 靈石${cost > life.stones ? '，不足' : ''}`, { type: 'improveAbode', facility: id }, 'improve', cost > life.stones)));
  }

  function render(): void {
    const save = currentSave();
    if (save.phase !== 'life') return;
    const { life } = save;
    body.replaceChildren(
      h('p', { class: 'note' }, text),
      ...(result ? [h('p', { class: `result ${result.kind}`, role: 'status' }, result.text)] : []),
      h('p', { class: 'balance' }, '靈石 ', h('strong', {}, String(life.stones)), id === 'array' && (isRootless(life) ? '，無靈根打坐不吃靈氣，只算結丹評分' : `，此處打坐倍率 ${percent(auraOf(life))}`)),
      h('ul', {}, upgrade(save), id === 'array' && life.stage >= heaven.minStage && veinRow(life)),
      ...(id === 'furnace' ? alchemyPanel(life, (action) => act(action, action.type === 'brew' ? action.recipe : ''), () => {
        render();
        body.querySelector<HTMLButtonElement>('.dose button')?.focus();
      }) : []),
    );
  }

  /** 天痕落下後，一道靈脈不夠坐 */
  function veinRow(life: Life): HTMLElement {
    const reason = whyCannotOpenVein(life);
    return h('li', {}, h('div', {}, h('b', {}, '另引靈脈'), h('span', {}, life.heaven.vein ? '兩道靈脈輪流歇著，在洞府打坐不再坐空靈氣。' : `在洞府打坐不再坐空靈氣，只管這一世。需 ${veinCost(life)} 靈石。`)),
      h('span', {}, h('button', { type: 'button', class: 'button', 'data-mark': 'vein', disabled: reason !== null, onClick: act({ type: 'openVein' }, 'vein') }, reason ?? '引脈')));
  }

  render();
  openDialog({ title: `${abodeRules.name}．${name}`, className: 'loadout sect', body: [body], choices: [{ label: '關閉', primary: true }] });
}
