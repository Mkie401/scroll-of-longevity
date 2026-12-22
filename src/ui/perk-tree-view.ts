import { byId, perkBranches, perks, type Perk, type PerkEffects } from '../core/data';
import { STAT_NAMES } from '../core/gear';
import { activePerks, effectsAt, isReachable, nextCost, perkLevel } from '../core/perks';
import type { CombatId, Meta } from '../core/types';
import type { AppContext } from './app';
import { h, svg } from './dom';
import { chineseNumber, percent } from './format';

const COLUMNS = 8;
const ROWS = 5;
/** 節點中心在樹上的位置（百分比），第 0 層在最下方 */
const position = ({ at: [column, row] }: Perk) => ({
  x: ((column + 0.5) / COLUMNS) * 100,
  y: (1 - (row + 0.5) / ROWS) * 100,
});

type State = 'on' | 'off' | 'open' | 'locked';
function stateOf(meta: Meta, perk: Perk): State {
  if (meta.perks.includes(perk.id)) return meta.perksOff.includes(perk.id) ? 'off' : 'on';
  return isReachable(meta, perk) ? 'open' : 'locked';
}

function stateLabel(meta: Meta, perk: Perk, state: State): string {
  if (state === 'off') return '已關閉';
  const cost = nextCost(meta, perk);
  if (perk.costs.length === 1) return cost !== null ? `${cost} 點` : perk.toggle ? '開啟中' : '已點亮';
  const level = `${perkLevel(meta.perks, perk.id)}/${perk.costs.length} 級`;
  return cost === null ? `${level}，已滿` : `${level}，${cost} 點`;
}

/** 可升級節點在某一級的總效果 */
function describeEffects(effects: PerkEffects): string {
  const { attributes = {}, combat = {} } = effects;
  const amounts: [string, string | number | undefined][] = [
    ['壽元', effects.lifespanYears && `${effects.lifespanYears} 年`],
    ['根骨', effects.rootQuality],
    ['悟性', attributes.insight],
    ['心境', attributes.mood],
    ['運氣', attributes.luck],
    ...(Object.entries(combat) as [CombatId, number][]).map(([id, value]): [string, string] => [STAT_NAMES[id], percent(value)]),
    ['突破成功率', effects.breakthroughBonus && percent(effects.breakthroughBonus)],
    ['領悟機率', effects.lootFactor && percent(effects.lootFactor - 1)],
    ['奇遇機率', effects.adventureFactor && percent(effects.adventureFactor - 1)],
    ['開局靈石', effects.startingStones],
  ];
  return amounts.flatMap(([name, value]) => (value ? [`${name} +${value}`] : [])).join('，');
}

/** 目前與下一級的效果；只有一級的節點看說明就夠了 */
function progress(meta: Meta, perk: Perk): string {
  const level = perkLevel(meta.perks, perk.id);
  if (perk.costs.length === 1 || level === 0) return '';
  const now = `目前${describeEffects(effectsAt(perk, level))}`;
  return level === perk.costs.length ? `${now}。` : `${now}，下一級${describeEffects(effectsAt(perk, level + 1))}。`;
}

/** 枝條：自前置節點往上彎到此節點，兩端都點亮時上色 */
function branch(meta: Meta, from: Perk, to: Perk): SVGPathElement {
  const [a, b] = [position(from), position(to)];
  const middle = (a.y + b.y) / 2;
  const lit = [from, to].every((perk) => meta.perks.includes(perk.id));
  return svg('path', { d: `M${a.x} ${a.y}C${a.x} ${middle} ${b.x} ${middle} ${b.x} ${b.y}`, class: lit ? 'lit' : undefined });
}

/** 下次投胎會生效的節點名稱 */
export function activePerkNames(ids: string[]): string {
  return [...new Set(ids)].map((id) => {
    const { name, costs } = byId(perks, id);
    return costs.length > 1 ? `${name}${chineseNumber(perkLevel(ids, id))}級` : name;
  }).join('、');
}

export function openPerkTree({ currentSave, dispatch }: AppContext): void {
  const points = h('strong', {});
  const tree = h('div', { class: 'perk-tree' });
  const detail = h('div', { class: 'perk-detail', 'aria-live': 'polite' });
  const { meta: initial } = currentSave();
  let selected = perks.find((perk) => stateOf(initial, perk) === 'open') ?? perks[0]!;

  function select(perk: Perk): void {
    selected = perk;
    render();
    tree.querySelector<HTMLButtonElement>(`[data-perk="${perk.id}"]`)?.focus();
  }

  function command(meta: Meta, perk: Perk): HTMLElement {
    const state = stateOf(meta, perk);
    const run = (type: 'unlockPerk' | 'togglePerk') => () => {
      dispatch({ type, id: perk.id });
      select(perk);
    };
    const cost = nextCost(meta, perk);
    if (state !== 'locked' && cost !== null) {
      const short = cost - meta.points;
      return h('button', { type: 'button', class: 'button primary', disabled: short > 0, onClick: run('unlockPerk') },
        short > 0 ? `還差 ${short} 點` : `${state === 'open' ? '點亮' : '升級'}（${cost} 點）`);
    }
    if (state === 'locked') {
      return h('span', { class: 'note' }, `須先點亮${perk.requires.map((id) => byId(perks, id).name).join('或')}`);
    }
    if (!perk.toggle) return h('span', { class: 'note' }, perk.costs.length > 1 ? '已滿級，每一世都生效' : '已點亮，每一世都生效');
    return h('button', { type: 'button', class: 'button', onClick: run('togglePerk') }, state === 'on' ? '關閉' : '開啟');
  }

  function render(): void {
    const { meta, phase } = currentSave();
    points.textContent = String(meta.points);
    tree.replaceChildren(
      svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
        ...perks.flatMap((perk) => perk.requires.map((id) => branch(meta, byId(perks, id), perk)))),
      ...perks.map((perk) => {
        const state = stateOf(meta, perk);
        const { x, y } = position(perk);
        const node = h('button', {
          type: 'button', class: `perk ${state}${perk.toggle ? ' toggle' : ''}`, 'data-perk': perk.id,
          'aria-pressed': String(perk === selected), onClick: () => select(perk),
        }, h('b', {}, perk.name), h('span', {}, stateLabel(meta, perk, state)));
        node.style.left = `${x}%`;
        node.style.top = `${y}%`;
        return node;
      }),
    );
    detail.replaceChildren(
      h('div', {},
        h('b', {}, selected.name), selected.toggle && h('span', { class: 'note' }, '點亮後可隨時開關'),
        selected.costs.length > 1 && h('span', { class: 'note' }, `最高${chineseNumber(selected.costs.length)}級，每級花費遞增`),
        h('p', {}, `${selected.description}。${progress(meta, selected)}`)),
      command(meta, selected),
    );
    note.textContent = phase === 'life'
      ? '這一世的效果在投胎時已定，現在的調整從下一世開始生效。'
      : '點亮的節點永久保留，每次投胎都會生效。';
  }

  const note = h('p', { class: 'note' });
  const dialog = h('dialog', { class: 'slip perks', 'aria-labelledby': 'perks-title' },
    h('header', {},
      h('h2', { id: 'perks-title' }, '輪迴樹'),
      h('p', { class: 'balance' }, '輪迴點數 ', points),
      note,
      h('button', { type: 'button', class: 'button', onClick: () => dialog.close() }, '關閉')),
    h('div', { class: 'perk-branches', 'aria-hidden': 'true' }, ...perkBranches.map(({ name }) => h('span', {}, name))),
    tree, detail);
  dialog.addEventListener('close', () => dialog.remove());
  render();
  document.body.append(dialog);
  dialog.showModal();
  select(selected);
}

/** 投胎與結算畫面上的入口與目前生效的節點 */
export function perkSummary(meta: Meta, context: AppContext): HTMLElement {
  const active = activePerks(meta);
  return h('section', { class: 'perk-summary' },
    h('h2', {}, '輪迴樹'),
    h('p', { class: 'balance' }, '持有輪迴點數 ', h('strong', {}, String(meta.points)), ' 點'),
    h('p', { class: 'summary' }, active.length ? `下一世生效：${activePerkNames(active)}` : '點亮節點後，之後每一世都會生效。'),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'button', onClick: () => openPerkTree(context) }, '展開輪迴樹')));
}
