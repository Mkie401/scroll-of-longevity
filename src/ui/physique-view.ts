import { byId, consequences, innateSkills, physiqueGrades, physiqueRules, physiques, routes, type Physique } from '../core/data';
import { describePassive } from '../core/gear';
import { freeRedrawsLeft, isMatched, physiqueOdds, physiqueOf, physiquePassive, redrawCost } from '../core/physique';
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

const routeNames = (ids: string[]): string => ids.map((id) => byId(routes, id).name).join('、');
const routeText = ({ routes: ids, favors }: Physique): string => `${routeNames(ids)}${favors ? `（尤宜${routeNames(favors)}）` : ''}`;

/** 不隨路線放大、也不在戰鬥被動裡的好處 */
function extraText({ fixed, mood, breakthroughBonus, noSevere, immune = [] }: Physique): string {
  return [
    fixed && describePassive(fixed),
    mood && `心境 +${mood}`,
    breakthroughBonus && `突破成功率 +${percent(breakthroughBonus)}`,
    noSevere && '突破失敗不會有重度後果',
    ...immune.map((id) => `不會${byId(consequences, id).name}`),
  ].filter(Boolean).join('，');
}

/** 壽元減損以外的代價；戰鬥屬性的減損已寫在加成裡 */
function costText({ majorRequirement, earlySitFactor, trait }: Physique): string {
  return [
    majorRequirement && `突破大境界所需修為 +${percent(majorRequirement)}`,
    earlySitFactor && `練氣與築基期打坐所得 -${percent(1 - earlySitFactor)}`,
    trait?.lifespanCost && `神通每次發動，耗去餘下壽元 ${percent(trait.lifespanCost)}`,
  ].filter(Boolean).join('，');
}

export function innateText({ innate, trait }: Physique): string {
  if (trait) return `「${trait.name}」${describePassive(trait.passive)}`;
  if (!innate) return '無';
  const timing = innate.when === 'opening' ? '開戰時' : `氣血低於 ${percent(innate.below!)} 時`;
  return `「${innate.name}」${timing}自動施展：${describeEffects(byId(innateSkills, innate.id))}。每場一次`;
}

/** 命格裡的說明，加成為目前實際生效的數值 */
export function physiqueFacts(life: Life): [string, string][] {
  const physique = physiqueOf(life)!;
  const effects = [describePassive(physiquePassive(life)!), extraText(physique), lifespanText(physique)].filter(Boolean).join('，');
  return [
    ['體質', `${physique.name}（${physiqueGrade(physique)}），${effects}；適合${routeText(physique)}，${isMatched(life, physique) ? '目前相合' : '目前未相合'}`],
    ['神通', innateText(physique)],
    ...(costText(physique) ? [['代價', costText(physique)] as [string, string]] : []),
    ...(physique.pending ? [['未開放', physique.pending] as [string, string]] : []),
  ];
}

function card(life: Life, physique: Physique, selected: boolean, onSelect: () => void): HTMLElement {
  const suited = physique.routes.some((id) => byId(routes, id).elements?.some((element) => life.roots.includes(element)));
  const lifespan = lifespanText(physique);
  const row = (label: string, value: string, className = '') => h('span', { class: `physique-row ${className}` }, h('i', {}, label), h('span', {}, value));
  return h('button', { type: 'button', class: `physique ${physique.grade}`, 'data-id': physique.id, 'aria-pressed': String(selected), onClick: onSelect },
    h('span', { class: 'physique-head' }, h('b', {}, physique.name), h('em', {}, physiqueGrade(physique))),
    h('span', { class: 'physique-lore' }, physique.lore),
    row('加成', [describePassive(physique.passive), extraText(physique)].filter(Boolean).join('，') || '無'),
    lifespan && row('壽元', lifespan.replace('壽元 ', ''), (physique.lifespanFactor ?? 1) < 1 ? 'cost' : ''),
    row('適合', `${routeText(physique)}${suited ? '，與你的靈根相合' : ''}`),
    row('神通', innateText(physique)),
    costText(physique) && row('代價', costText(physique), 'cost'),
    physique.pending && row('未開', physique.pending));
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
    const label = cost === null ? '重抽次數已盡' : cost === 0 ? `重抽體質（免費，剩 ${freeRedrawsLeft(life)} 次）` : `重抽體質（${cost} 輪迴點數）`;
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
      h('p', { class: 'note' }, `${physiqueOdds(life).map(({ name, chance }) => `${name} ${percent(chance)}`).join('，')}。路線由主修功法決定，沒有時看最前面的屬性技法；相合時加成變為 ${physiqueRules.matchFactor} 倍，壽元、心境、突破與神通不變。`),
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
