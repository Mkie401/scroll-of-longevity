import { byId, innateSkills, origins, type Innate, type Origin } from '../core/data';
import { originPrice, specialChance, specialOrigins } from '../core/origins';
import type { Life, Meta } from '../core/types';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h } from './dom';
import { finePercent, percent } from './format';
import { describeEffects } from './skill-text';

/** 自動發動的神通：時機與效果 */
export function innateNote({ id, name, when, below, interval, stacks }: Innate): string {
  const [timing, limit] = {
    opening: ['開戰時', '每場一次'],
    desperate: [`氣血低於 ${percent(below ?? 0)} 時`, '每場一次'],
    cycle: [`每${interval}回合`, ''],
    feast: ['自己的召喚物倒下，或對手陷入負面狀態時', `每場最多${stacks}次，加成可疊加`],
  }[when];
  return `「${name}」${timing}自動施展：${describeEffects(byId(innateSkills, id))}${limit ? `。${limit}` : ''}`;
}

/** 命格裡的出身；特殊出身另列長處、代價與還沒開放的部分 */
export function originFacts({ originId }: Life): [string, string][] {
  const { name, trait, special, innate } = byId(origins, originId);
  return [
    ['出身', `${name}，${trait}`],
    ...(special ? [['長處', special.boon], ['代價', special.price]] as [string, string][] : []),
    ...(innate ? [['異變', innateNote(innate)] as [string, string]] : []),
    ...(special?.pending ? [['未開放', special.pending] as [string, string]] : []),
  ];
}

function originCard(meta: Meta, origin: Origin, onChoose: () => void): HTMLElement {
  const { name, trait, special } = origin;
  const { boon, price, pending } = special!;
  const chosen = meta.destined?.id === origin.id;
  const cost = originPrice(meta, origin);
  // 改選時，先前付的點數會退回來
  const short = cost - meta.points - (meta.destined?.paid ?? 0);
  return h('section', { class: `scenario${chosen ? ' on' : ''}` },
    h('header', {}, h('b', {}, name), h('span', {}, `${cost} 點`)),
    h('p', {}, trait),
    h('p', {}, boon),
    h('p', { class: 'warning' }, `代價：${price}`),
    pending && h('p', { class: 'note' }, `未開放：${pending}`),
    h('footer', {}, h('button', { type: 'button', class: 'button', 'data-origin': origin.id, 'aria-pressed': String(chosen), disabled: !chosen && short > 0, onClick: onChoose },
      chosen ? `取消，退回 ${meta.destined!.paid} 點` : short > 0 ? `還差 ${short} 點` : meta.destined ? '改選此身' : '指定此身')));
}

/** 以輪迴點指定下一世的特殊出身 */
function openOrigins({ currentSave, dispatch }: AppContext): void {
  const body = h('div', { class: 'slip-body' });
  const render = () => {
    const { meta } = currentSave();
    body.replaceChildren(
      h('p', { class: 'balance' }, '持有輪迴點數 ', h('strong', {}, String(meta.points)), ' 點'),
      h('p', { class: 'note' }, '指定只管下一世，投胎之前可以改選或取消，點數全數退回。'),
      h('div', { class: 'scenario-row' }, ...specialOrigins.map((origin) => originCard(meta, origin, () => {
        dispatch({ type: 'destineOrigin', id: origin.id });
        render();
        body.querySelector<HTMLButtonElement>(`[data-origin="${origin.id}"]`)?.focus();
      }))));
  };
  render();
  openDialog({ title: '指定出身', className: 'perks origins', body: [body], choices: [{ label: '關閉', primary: true }] });
}

/** 投胎畫面上的入口：目前的機率與已指定的出身 */
export function originSummary(meta: Meta, context: AppContext): HTMLElement {
  const { destined } = meta;
  return h('section', { class: 'perk-summary' },
    h('h2', {}, '出身'),
    h('p', { class: 'summary' }, destined
      ? `已指定下一世生為${byId(origins, destined.id).name}，投胎之後才算用掉。`
      : `有 ${finePercent(specialChance({ upgrades: meta.upgrades }))} 機率生為特殊出身，也可以用輪迴點數指定。`),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'button', onClick: () => openOrigins(context) }, '指定出身')));
}
