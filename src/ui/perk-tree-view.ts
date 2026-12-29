import { byId, perkBranches, perkPages, perks, routes, scenarioCategories, scenarios, type Perk, type Scenario } from '../core/data';
import { describeBoons } from '../core/boons';
import { HIDDEN, effectsAt, isRevealed, nextCost, openRoutes, perkLevel, routeOf, whyLocked } from '../core/perks';
import type { Life, Meta } from '../core/types';
import type { AppContext } from './app';
import { h, svg } from './dom';
import { chineseNumber, percent } from './format';

interface Page {
  id: string;
  name: string;
  note?: string;
  perks: Perk[];
  /** 最低的一層與共有幾層 */
  floor: number;
  rows: number;
  /** 起點以外的分支各占幾欄 */
  widths: { id: string; width: number }[];
  columns: number;
}

const ROOT = perkBranches[0]!.id;
const PAGES: Page[] = perkPages.map(({ id, name, note }) => {
  const branches = perkBranches.filter(({ page = perkPages[0]!.id }) => page === id);
  const own = perks.filter((perk) => branches.some((branch) => branch.id === perk.branch));
  const widths = branches.filter((branch) => branch.id !== ROOT).map((branch) => {
    const members = own.filter((perk) => perk.branch === branch.id);
    return { id: branch.id, width: Math.max(...members.map(({ tier }) => members.filter((perk) => perk.tier === tier).length)) };
  });
  const tiers = own.map(({ tier }) => tier);
  const floor = Math.min(...tiers);
  return { id, name, note, perks: own, floor, rows: Math.max(...tiers) - floor + 1, widths, columns: widths.reduce((sum, { width }) => sum + width, 0) };
});
const pageOf = (perk: Perk): Page => PAGES.find((page) => page.perks.includes(perk))!;

/** 節點中心在樹上的位置（百分比）：依分支與層數排開，最低的一層在最下方 */
function position(target: Perk): { x: number; y: number } {
  const { id, branch: own, tier } = target;
  const { widths, columns, floor, rows } = pageOf(target);
  const y = (1 - (tier - floor + 0.5) / rows) * 100;
  const at = widths.findIndex((branch) => branch.id === own);
  if (at < 0) return { x: 50, y };
  const left = widths.slice(0, at).reduce((sum, { width }) => sum + width, 0);
  const row = perks.filter((perk) => perk.branch === own && perk.tier === tier);
  return { x: ((left + ((row.findIndex((perk) => perk.id === id) + 0.5) * widths[at]!.width) / row.length) / columns) * 100, y };
}

type State = 'on' | 'open' | 'locked' | 'closed' | 'hidden';
function stateOf(meta: Meta, perk: Perk): State {
  if (perk.unavailable) return 'closed';
  if (perkLevel(meta.upgrades, perk.id)) return 'on';
  if (!isRevealed(meta, perk)) return 'hidden';
  return whyLocked(meta, perk) ? 'locked' : 'open';
}

/** 點亮了，但下一世不走這條道途 */
const isIdle = ({ route }: Meta, perk: Perk): boolean => ![undefined, route].includes(routeOf(perk));

/** 下一世走哪一條本命道途；還沒點亮任何一條為 null */
export function routeNote({ upgrades, route }: Meta): string | null {
  return route && openRoutes({ upgrades }).length ? `下一世的本命道途：${byId(routes, route).name}` : null;
}

function stateLabel(meta: Meta, perk: Perk): string {
  if (perk.unavailable) return '尚未開放';
  const cost = nextCost(meta, perk);
  const level = `${perkLevel(meta.upgrades, perk.id)}/${perk.costs.length} 級`;
  return cost === null ? `${level}，已滿` : `${level}，${cost} 點`;
}

const describeLevel = (perk: Perk, level: number): string => effectsAt(perk, level).map(describeBoons).filter(Boolean).join('，') || '暫無作用';

/** 目前與下一級的效果；只有一級的節點看說明就夠了 */
function progress(meta: Meta, perk: Perk): string {
  const level = perkLevel(meta.upgrades, perk.id);
  if (perk.costs.length === 1 || perk.unavailable) return '';
  return [level && `目前：${describeLevel(perk, level)}`, level < perk.costs.length && `下一級：${describeLevel(perk, level + 1)}`].filter(Boolean).join('。');
}

/** 枝條：自前置節點往上彎到此節點，兩端都點亮時上色 */
function branch(meta: Meta, from: Perk, to: Perk): SVGPathElement {
  const [a, b] = [position(from), position(to)];
  const middle = (a.y + b.y) / 2;
  const lit = [from, to].every((perk) => perkLevel(meta.upgrades, perk.id));
  return svg('path', { d: `M${a.x} ${a.y}C${a.x} ${middle} ${b.x} ${middle} ${b.x} ${b.y}`, class: lit ? 'lit' : undefined });
}

const levelNames = (levels: Record<string, number>): string[] =>
  Object.entries(levels).map(([id, level]) => {
    const { name, costs } = byId(perks, id);
    return costs.length > 1 ? `${name}${chineseNumber(level)}級` : name;
  });
const scenarioNames = (ids: string[]): string[] => ids.map((id) => byId(scenarios, id).name);

/** 這一世鎖定的節點與情境，供命格顯示 */
export function treeFacts({ upgrades, scenarios: active, carried }: Life): [string, string][] {
  const names = levelNames(upgrades);
  return [
    ...(names.length ? [['輪迴樹', names.join('、')] as [string, string]] : []),
    ...(active.length ? [['情境', scenarioNames(active).join('、')] as [string, string]] : []),
    ...(carried?.length ? [['輪迴樹', `沿用改版前的加成：${carried.map(describeBoons).filter(Boolean).join('，') || '無'}`] as [string, string]] : []),
  ];
}

/** 輪迴樹的各頁之外，還有情境 */
type Tab = string;
const SCENARIOS = 'scenarios';

export function openPerkTree({ currentSave, dispatch }: AppContext): void {
  const points = h('strong', {});
  const note = h('p', { class: 'note' });
  const content = h('div', { class: 'perk-content' });
  let tab: Tab = PAGES[0]!.id;
  const { meta: initial } = currentSave();
  let selected = PAGES[0]!.perks.find((perk) => stateOf(initial, perk) === 'open') ?? perks[0]!;

  const spend = (cost: number, label: string, onClick: () => void) => {
    const short = cost - currentSave().meta.points;
    return h('button', { type: 'button', class: 'button primary', disabled: short > 0, onClick }, short > 0 ? `還差 ${short} 點` : `${label}（${cost} 點）`);
  };

  function select(perk: Perk): void {
    selected = perk;
    render();
    content.querySelector<HTMLButtonElement>(`[data-perk="${perk.id}"]`)?.focus();
  }

  function command(meta: Meta, perk: Perk): HTMLElement {
    const state = stateOf(meta, perk);
    const remark = (text: string) => h('span', { class: 'note' }, text);
    if (state === 'closed') return remark('尚未開放');
    if (state === 'locked') return remark(whyLocked(meta, perk)!);
    const cost = nextCost(meta, perk);
    if (cost === null) return remark('已滿級');
    return spend(cost, state === 'open' ? '點亮' : '升級', () => {
      dispatch({ type: 'unlockPerk', id: perk.id });
      select(perk);
    });
  }

  /** 還沒顯現的節點只說它在，不說它是什麼 */
  const silhouette = (): HTMLElement => h('div', { class: 'perk-detail', 'aria-live': 'polite' },
    h('div', {}, h('b', {}, HIDDEN), h('p', { class: 'note' }, '枝上有一道暗影，還看不清是什麼。走得再遠一些，它自會顯現。')));

  /** 分支的名稱；本命道途的還能點選，決定下一世走哪一條 */
  function branchLabel(meta: Meta, id: string): HTMLElement {
    const { name, route } = byId(perkBranches, id);
    if (!route) return h('span', {}, name);
    const chosen = meta.route === route;
    const open = openRoutes(meta).some((way) => way.id === route);
    return h('span', {}, h('button', {
      type: 'button', class: 'button', 'data-route': route, 'aria-pressed': String(chosen), disabled: !open,
      onClick: () => {
        dispatch({ type: 'chooseRoute', id: route });
        render();
        content.querySelector<HTMLButtonElement>(`[data-route="${route}"]`)?.focus();
      },
    }, chosen ? `${name}，下一世走這條` : open ? `${name}，改走這條` : name));
  }

  const treePage = (meta: Meta, { widths, perks: own }: Page): HTMLElement[] => [
    h('div', { class: 'perk-branches' }, ...widths.map(({ id, width }) => {
      const label = branchLabel(meta, id);
      label.style.flexGrow = String(width);
      return label;
    })),
    h('div', { class: 'perk-tree' },
      svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
        ...own.flatMap((perk) => perk.prerequisites.map((id) => byId(perks, id)).filter((from) => own.includes(from)).map((from) => branch(meta, from, perk)))),
      ...own.map((perk) => {
        const { x, y } = position(perk);
        const state = stateOf(meta, perk);
        const node = h('button', {
          type: 'button', class: `perk ${state}${state === 'on' && isIdle(meta, perk) ? ' idle' : ''}`, 'data-perk': perk.id,
          'aria-pressed': String(perk === selected), onClick: () => select(perk),
        }, ...(state === 'hidden' ? [h('span', {}, HIDDEN)] : [h('b', {}, perk.name), h('span', {}, stateLabel(meta, perk))]));
        node.style.left = `${x}%`;
        node.style.top = `${y}%`;
        return node;
      })),
    stateOf(meta, selected) === 'hidden' ? silhouette() : h('div', { class: 'perk-detail', 'aria-live': 'polite' },
      h('div', {},
        h('b', {}, selected.name),
        h('p', {}, selected.description),
        progress(meta, selected) && h('p', { class: 'note' }, `${progress(meta, selected)}。`),
        selected.note && h('p', { class: 'note' }, selected.note),
        perkLevel(meta.upgrades, selected.id) > 0 && isIdle(meta, selected) && h('p', { class: 'pending' }, '下一世不走這條道途，暫不生效。'),
        (selected.pending ?? selected.unavailable) && h('p', { class: 'pending' }, selected.pending ?? selected.unavailable)),
      command(meta, selected)),
  ];

  function scenarioCard(meta: Meta, scenario: Scenario): HTMLElement {
    const { id, name, description, unlockCost, pointBonusPct, mutuallyExclusiveWith, note: remark, pending, unavailable } = scenario;
    const owned = meta.scenarios.includes(id);
    const on = meta.scenariosOn.includes(id);
    const run = (type: 'unlockScenario' | 'toggleScenario') => () => {
      dispatch({ type, id });
      render();
      content.querySelector<HTMLButtonElement>(`[data-scenario="${id}"] button`)?.focus();
    };
    const rivals = mutuallyExclusiveWith.filter((other) => !byId(scenarios, other).unavailable);
    return h('section', { class: `scenario${on ? ' on' : ''}${unavailable ? ' closed' : ''}`, 'data-scenario': id },
      h('header', {}, h('b', {}, name), pointBonusPct > 0 && h('span', {}, `結算點數 +${percent(pointBonusPct)}`)),
      h('p', {}, description),
      remark && h('p', { class: 'note' }, remark),
      (pending ?? unavailable) && h('p', { class: 'pending' }, pending ?? unavailable),
      rivals.length > 0 && h('p', { class: 'note' }, `不能與${scenarioNames(rivals).join('、')}同時開啟。`),
      h('footer', {},
        unavailable ? h('span', { class: 'note' }, '尚未開放')
          : owned ? h('button', { type: 'button', class: 'button', 'aria-pressed': String(on), onClick: run('toggleScenario') }, on ? '下一世開啟' : '未開啟')
          : spend(unlockCost, '解鎖', run('unlockScenario'))));
  }

  const scenarioPage = (meta: Meta): HTMLElement[] => [
    h('div', { class: 'scenarios' }, ...scenarioCategories.flatMap(({ id, name }) => [
      h('h3', {}, name),
      h('div', { class: 'scenario-row' }, ...scenarios.filter(({ category }) => category === id).map((scenario) => scenarioCard(meta, scenario))),
    ])),
  ];

  function render(): void {
    const { meta, phase } = currentSave();
    points.textContent = String(meta.points);
    const scrolled = content.querySelector('.scenarios')?.scrollTop ?? 0;
    const page = PAGES.find(({ id }) => id === tab);
    content.replaceChildren(...(page ? treePage(meta, page) : scenarioPage(meta)));
    const list = content.querySelector('.scenarios');
    if (list) list.scrollTop = scrolled;
    tabs.replaceChildren(...[...PAGES, { id: SCENARIOS, name: '情境' }].map(({ id, name: label }) =>
      h('button', { type: 'button', class: 'button', 'aria-pressed': String(tab === id), onClick: () => {
        tab = id;
        const next = PAGES.find((page) => page.id === id);
        if (next && !next.perks.includes(selected)) selected = next.perks.find((perk) => stateOf(currentSave().meta, perk) === 'open') ?? next.perks[0]!;
        render();
        tabs.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
      } }, label)));
    note.textContent = `${page?.note ?? ''}${phase === 'life'
      ? '這一世的設定在投胎時已鎖定，現在的調整從下一世開始生效。'
      : tab !== SCENARIOS ? '點亮的節點永久保留，投胎時鎖定並生效。' : '情境解鎖後，每一世投胎前可以選擇要不要開啟。'}`;
  }

  const tabs = h('div', { class: 'perk-tabs' });
  const dialog = h('dialog', { class: 'slip perks', 'aria-labelledby': 'perks-title' },
    h('header', {},
      h('h2', { id: 'perks-title' }, '輪迴樹'), tabs,
      h('p', { class: 'balance' }, '輪迴點數 ', points),
      note,
      h('button', { type: 'button', class: 'button close', onClick: () => dialog.close() }, '關閉')),
    content);
  dialog.addEventListener('close', () => dialog.remove());
  render();
  document.body.append(dialog);
  dialog.showModal();
  select(selected);
}

/** 投胎與結算畫面上的入口與目前生效的節點 */
export function perkSummary(meta: Meta, context: AppContext): HTMLElement {
  const names = levelNames(meta.upgrades);
  return h('section', { class: 'perk-summary' },
    h('h2', {}, '輪迴樹'),
    h('p', { class: 'balance' }, '持有輪迴點數 ', h('strong', {}, String(meta.points)), ' 點'),
    h('p', { class: 'summary' }, names.length ? `已點亮：${names.join('、')}` : '點亮節點後，之後每一世都會生效。'),
    routeNote(meta) && h('p', { class: 'summary' }, `${routeNote(meta)}。`),
    meta.scenariosOn.length > 0 && h('p', { class: 'summary' }, `下一世開啟的情境：${scenarioNames(meta.scenariosOn).join('、')}`),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'button', onClick: () => openPerkTree(context) }, '展開輪迴樹')));
}
