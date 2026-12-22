import { byId, elements, innateSkills, physiqueGrades, physiqueRules, physiques, routes, type Physique } from '../core/data';
import { describePassive } from '../core/gear';
import { isMatched, physiqueOf, physiquePassive, redrawCost } from '../core/physique';
import type { Life } from '../core/types';
import type { AppContext } from './app';
import { h } from './dom';
import { openDialog } from './dialog';
import { percent } from './format';
import { describeEffects } from './skill-text';

export const physiqueGrade = (physique: Physique): string => byId(physiqueGrades, physique.grade).name;

function lifespanText({ lifespanFactor = 1 }: Physique): string {
  return lifespanFactor === 1 ? '' : `壽元 ${lifespanFactor > 1 ? '+' : '-'}${percent(Math.abs(lifespanFactor - 1))}`;
}

function routeText({ route: id }: Physique): string {
  if (!id) return '不拘路線';
  const route = byId(routes, id);
  const names = route.elements.map((e) => (e === 'formless' ? '無相' : byId(elements, e).name));
  return `${route.name}（${names.join('、')}）`;
}

export function innateText({ innate }: Physique): string {
  const timing = innate.when === 'opening' ? '首次出手時' : `氣血低於 ${percent(physiqueRules.desperateRatio)} 時`;
  return `「${innate.name}」${timing}自動施展：${describeEffects(byId(innateSkills, innate.id))}。每場一次`;
}

/** 命格裡的一行說明，加成為目前實際生效的數值 */
export function describePhysique(life: Life): string {
  const physique = physiqueOf(life);
  if (!physique) return '';
  const matched = physique.route ? `；適合${routeText(physique)}，${isMatched(life, physique) ? '目前相合' : '目前未相合'}` : '';
  return `${physique.name}（${physiqueGrade(physique)}），${[describePassive(physiquePassive(life)!), lifespanText(physique)].filter(Boolean).join('，')}${matched}`;
}

function card(life: Life, physique: Physique, selected: boolean, onSelect: () => void): HTMLElement {
  const suited = physique.route && byId(routes, physique.route).elements.some((id) => life.roots.includes(id));
  const lifespan = lifespanText(physique);
  const row = (label: string, value: string, className = '') => h('span', { class: `physique-row ${className}` }, h('i', {}, label), h('span', {}, value));
  return h('button', { type: 'button', class: `physique ${physique.grade}`, 'data-id': physique.id, 'aria-pressed': String(selected), onClick: onSelect },
    h('span', { class: 'physique-head' }, h('b', {}, physique.name), h('em', {}, physiqueGrade(physique))),
    h('span', { class: 'physique-lore' }, physique.lore),
    row('加成', describePassive(physique.passive)),
    lifespan && row('壽元', lifespan.replace('壽元 ', ''), (physique.lifespanFactor ?? 1) < 1 ? 'cost' : ''),
    row('適合', `${routeText(physique)}${suited ? '，與你的靈根相合' : ''}`),
    row('神通', innateText(physique)));
}

/** 從抽到的體質中挑一種；重抽後選取會清空 */
export function physiquePicker(context: AppContext, onSelect: (id: string | null) => void): HTMLElement {
  const element = h('section', { class: 'physiques', 'aria-label': '體質' });
  let selected: string | null = null;
  const render = () => {
    const save = context.currentSave();
    if (save.phase !== 'life' || !save.life.physiqueDraw) return;
    const { life, meta } = save;
    const cost = redrawCost(life);
    const label = cost === null ? '重抽次數已盡' : cost === 0 ? '重抽體質（免費一次）' : `重抽體質（${cost} 輪迴點數）`;
    element.replaceChildren(
      h('div', { class: 'physiques-head' },
        h('h2', {}, '體質'),
        cost !== null && cost > 0 && h('span', {}, `現有 ${meta.points} 點`),
        h('button', { type: 'button', class: 'button', 'data-action': 'redraw', disabled: cost === null || cost > meta.points, onClick: () => {
          selected = null;
          onSelect(null);
          context.dispatch({ type: 'redrawPhysique' });
          render();
          document.querySelector<HTMLButtonElement>('[data-action="redraw"]')?.focus({ preventScroll: true });
        } }, label)),
      h('p', { class: 'note' }, `${physiqueGrades.map(({ name, weight }) => `${name} ${percent(weight / physiqueGrades.reduce((sum, g) => sum + g.weight, 0))}`).join('，')}。路線由主修的宗門功法決定，沒有時看最前面的屬性技法；相合時加成變為 ${physiqueRules.matchFactor} 倍。`),
      h('div', { class: 'physique-cards' }, ...life.physiqueDraw!.options.map((id) =>
        card(life, byId(physiques, id), id === selected, () => {
          selected = id;
          onSelect(id);
          render();
          element.querySelector<HTMLButtonElement>(`[data-id="${id}"]`)?.focus({ preventScroll: true });
        }))));
  };
  render();
  return element;
}

/** 進行中的一世隨時可以覺醒體質 */
export function openPhysique(context: AppContext): void {
  let chosen: string | null = null;
  const confirm = h('button', { type: 'button', class: 'button primary', disabled: true, onClick: () => {
    const id = chosen;
    picker.closest('dialog')?.close();
    if (id) context.dispatch({ type: 'choosePhysique', id });
  } }, '覺醒');
  const picker = physiquePicker(context, (id) => {
    chosen = id;
    confirm.disabled = id === null;
  });
  openDialog({
    title: '覺醒體質',
    className: 'awakening',
    body: [h('p', {}, '選定後這一世不能更換。壽元的增減只算在餘下的日子上。'), picker, h('div', { class: 'row' }, confirm)],
    choices: [{ label: '再想想' }],
  });
}
