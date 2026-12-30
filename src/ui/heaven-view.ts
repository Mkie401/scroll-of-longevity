import { heaven, laws, byId } from '../core/data';
import { acquaintances, nameOfAcquaintance, stanceWait, whyCannotKeep } from '../core/heaven';
import { drainOf, hasForgotten, levelsOf, traceLevel } from '../core/heaven-rules';
import { isImmortal } from '../core/immortal';
import { inTribulation, tribulationEncounter, whyCannotBreach } from '../core/tribulation';
import type { BreachWay, Life, Stance } from '../core/types';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h } from './dom';
import { chineseNumber, duration, percent } from './format';

export const heavenBegun = (life: Life): boolean => life.stage >= heaven.minStage;

/** 角色旁的一枚小籤，點開看天痕 */
export function traceSeal(context: AppContext, life: Life): Node[] {
  if (!heavenBegun(life)) return [];
  const level = traceLevel(life);
  const stance = life.heaven.stance && byId(heaven.stances, life.heaven.stance).name;
  return [h('button', { type: 'button', class: 'quick trace', onClick: () => openHeaven(context) },
    h('span', { 'aria-hidden': 'true' }, ...heaven.levels.map(({ seal }, i) => h('i', { class: i < level ? 'marked' : undefined }, seal))),
    `天痕${level ? chineseNumber(level) : '未顯'}${stance ? `，${stance}` : ''}`)];
}

/** 天痕的說明，與收放氣息、替人留名 */
export function openHeaven({ currentSave, dispatch }: AppContext): void {
  const body = h('div', { class: 'slip-body heaven' });
  const button = (label: string, action: Parameters<typeof dispatch>[0], disabled: boolean, pressed?: boolean) =>
    h('button', { type: 'button', class: 'button', disabled, ...(pressed === undefined ? {} : { 'aria-pressed': String(pressed) }), onClick: () => {
      dispatch(action);
      render();
      (body.querySelector<HTMLButtonElement>('button:not([disabled])') ?? body.closest('dialog')?.querySelector<HTMLButtonElement>('.slip-choices button'))?.focus();
    } }, label);
  const row = (title: string, note: string, ...controls: (Node | false)[]) =>
    h('li', {}, h('div', {}, h('b', {}, title), h('span', {}, note)), h('span', {}, ...controls));
  function render(): void {
    const save = currentSave();
    if (save.phase !== 'life') {
      body.closest('dialog')?.close();
      return;
    }
    const { life } = save;
    const { trace, stance, breaches } = life.heaven;
    const level = traceLevel(life);
    const next = heaven.levels[level];
    const wait = stanceWait(life);
    const busy = Boolean(life.encounter || life.adventure || life.delve || life.storm?.falling);
    const gauge = h('i', {});
    gauge.style.width = percent(trace / heaven.max);
    const people = acquaintances(life);
    body.replaceChildren(
      h('div', { class: 'trace-gauge', role: 'img', 'aria-label': `天痕 ${Math.floor(trace)}，滿為 ${heaven.max}` }, gauge,
        ...heaven.levels.map(({ at, seal }, i) => {
          const mark = h('b', { class: i < level ? 'marked' : undefined }, seal);
          mark.style.left = `${at}%`;
          return mark;
        })),
      h('p', { class: 'note' }, `天痕 ${Math.floor(trace)}${next ? `，到 ${next.at} 為第${chineseNumber(level + 1)}道` : ''}。每突破一階、每次在戰鬥裡展開領域都會加深。`),
      h('ul', {}, ...levelsOf(life).map((entry) => row(entry.name, `${entry.description}。`)),
        ...(next ? [h('li', { class: 'ahead' }, h('div', {}, h('b', {}, '下一道'), h('span', {}, '還沒有落下，不知道會是什麼。')))] : [])),
      ...(drainOf(life) > 0 ? [h('p', { class: 'warning' }, `此地靈氣已坐空 ${percent(drainOf(life))}，換個地方打坐，或等它慢慢恢復。`)] : []),
      h('h3', {}, '收放氣息'),
      h('ul', {}, ...heaven.stances.map(({ id, name, description }) => row(name, `${description}。`,
        button(stance === id ? '作罷' : name, { type: 'setStance', stance: stance === id ? null : id as Stance }, busy || wait > 0, stance === id)))),
      h('p', { class: 'note' }, wait ? `氣息還沒定下來，${duration(wait)}後才能再改。` : `改換之後，${duration(heaven.stanceWait)}內不能再改。`),
      ...(level >= 2 && people.length ? [h('h3', {}, '留名'), h('ul', {}, ...people.map((who) => {
        const reason = whyCannotKeep(life, who);
        return row(nameOfAcquaintance(life, who), hasForgotten(life, who) ? '已經不認得你' : life.heaven.kept.includes(who) ? '不會忘記你' : '還記得你，不知道能記多久',
          button(reason ?? `折壽元 ${heaven.forget.years} 年`, { type: 'keepName', who }, busy || reason !== null));
      }))] : []),
      h('h3', {}, '破綻'),
      h('p', {}, isImmortal(life) && !breaches ? '你頭頂已經懸著天罰，試雷不會再來。' : breaches ? `你看出天劫的 ${breaches} 處破綻，渡劫時每一劫開始前可以用掉一處。` : `還沒有看出破綻。試雷落下時，或許看得出它的路數，最多記得住${chineseNumber(heaven.breaches.most)}處。`),
    );
  }
  render();
  openDialog({ title: '天痕', className: 'loadout', body: [body], choices: [{ label: '關閉', primary: true }] });
}

export const breachUsed = (life: Life): string | null =>
  (inTribulation(life) && life.delve.breach ? byId(heaven.ways, life.delve.breach.way).name : null);

/** 渡劫每一劫開始前，用掉一處破綻 */
export function openBreach({ currentSave, dispatch }: AppContext): void {
  const save = currentSave();
  if (save.phase !== 'life' || !inTribulation(save.life)) return;
  const { life } = save;
  const { breaches } = life.heaven;
  const ordered = tribulationEncounter(save.life as Parameters<typeof tribulationEncounter>[0]).laws!;
  const body: HTMLElement = h('div', { class: 'slip-body' });
  const use = (way: BreachWay, first?: (typeof ordered)[number]) => () => {
    body.closest('dialog')!.close();
    dispatch({ type: 'useBreach', way, ...(first && { first }) });
  };
  body.append(h('p', {}, `還有 ${breaches} 處破綻。用掉一處，只管眼前這一劫，每一劫只能用一處。`),
    h('ul', {}, ...heaven.ways.map(({ id, name, description }) => {
      const reason = whyCannotBreach(life as Parameters<typeof whyCannotBreach>[0], id);
      const controls = !reason && id === 'order'
        ? ordered.slice(1).map((law) => h('button', { type: 'button', class: 'button', onClick: use(id, law) }, `先走${byId(laws, law).name}`))
        : [h('button', { type: 'button', class: 'button', disabled: reason !== null, onClick: use(id) }, reason ?? '用在這一劫')];
      return h('li', {}, h('div', {}, h('b', {}, name), h('span', {}, `${description}。`)), h('span', { class: 'dose' }, ...controls));
    })));
  openDialog({ title: '破綻', className: 'loadout', body: [body], choices: [{ label: '先留著', primary: true }] });
}
