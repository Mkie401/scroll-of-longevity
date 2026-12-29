import { byId, gearItems, legendRules, skills, type Legend } from '../core/data';
import { wornGear } from '../core/gear';
import { huntOf, legendEncounter, legendOf, legendsAt, lendable, perceives, restedHunt, wagerGear, wagerStones, wagerYears, whyCannotStake } from '../core/legends';
import { stageName } from '../core/stages';
import { estimateWinRate } from '../core/travel';
import type { Encounter, Life, LivingSave, Stake } from '../core/types';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h } from './dom';
import { chineseNumber, percent } from './format';
import { describeEffects } from './skill-text';

/** 站在那裡的若是前世，就叫他當時的名字 */
export const legendName = ({ past, enemy }: Legend, meta: LivingSave['meta']): string => (past && meta.past ? meta.past.name : enemy.name);
const kindOf = (legend: Legend) => legendRules.kinds[legend.kind];

/** 與兇獸交手到第幾次，雙方各剩多少 */
function huntNote(life: Life, legend: Legend): string | null {
  if (!huntOf(life, legend.id)) return null;
  const { bout, foe, health } = restedHunt(life, legend.id);
  return `下一次是第${chineseNumber(bout)}次交手。牠養回到 ${percent(foe)} 氣血，你養回到 ${percent(health)}。`;
}

/** 地點說明裡的強敵。神識探不出的老祖，只說這裡似乎有人 */
export function legendNotes({ life, meta }: LivingSave, location: string): Node[] {
  const found = legendsAt(life, location);
  const seen = found.filter((legend) => perceives(life, legend));
  return [
    ...seen.map((legend) => h('div', { class: 'landmark-foe' },
      h('p', {}, h('b', {}, `${kindOf(legend).name}．${legendName(legend, meta)}`)),
      h('p', {}, legend.past && meta.past ? legend.pastText! : legend.text),
      ...[huntNote(life, legend)].flatMap((note) => (note ? [h('p', { class: 'note' }, note)] : [])))),
    ...(seen.length < found.length ? [h('div', { class: 'landmark-foe' }, h('p', {}, legendRules.texts.faint))] : []),
  ];
}

/** 此刻站到他面前就能挑戰的強敵 */
export const legendsHere = (life: Life): Legend[] => legendsAt(life, life.location).filter((legend) => perceives(life, legend));

/** 他的路數與勝者所得，動手前全部擺明 */
function rules(legend: Legend): Node {
  const { lastStand } = legend.rule;
  return h('ul', {},
    h('li', {}, h('b', {}, kindOf(legend).name), `${kindOf(legend).rule}。`),
    h('li', {}, h('b', {}, '路數'), `${legend.description}。`),
    ...(lastStand ? [h('li', {}, h('b', {}, lastStand.name), `${describeEffects(lastStand)}。`)] : []),
    h('li', {}, h('b', {}, '勝者'), legend.stake
      ? `${legend.stake}勝了也可以不收，改學一門看家本領「${legend.craft!.name}」：${legend.craft!.description}。看家本領一世只學得了一門。`
      : legend.core ? `得到${legend.core.name}，能嵌進一件裝備：${legend.core.description}。`
        : '可以超度殘魂，讀到他的遺言，天痕隨之變淡；也可以煉化，修為大進，天痕加深。'));
}

const same = (a: Stake | undefined, b: Stake) => a?.kind === b.kind && (a.kind !== 'gear' || b.kind !== 'gear' || a.id === b.id);

/** 登門：老祖要先押上一樣東西，女冠還要先借走一門技法 */
export function openLegend({ currentSave, dispatch }: AppContext, legend: Legend): void {
  const save = currentSave();
  if (save.phase !== 'life') return;
  const { life, meta } = save;
  const stakes: { stake: Stake; label: string }[] = legend.kind === 'elder' ? [
    { stake: { kind: 'years' }, label: `壽元 ${wagerYears} 年` },
    { stake: { kind: 'stones' }, label: `靈石 ${wagerStones(life)}` },
    ...wagerGear(life).map((id) => ({ stake: { kind: 'gear', id } as Stake, label: byId(gearItems, id).name })),
  ] : [];
  let stake = stakes.find((option) => whyCannotStake(life, option.stake) === null)?.stake;
  const open = legend.borrows ? lendable(life) : [];
  let lent = open.at(-1);
  const body = h('div', { class: 'slip-body' });
  const pick = (label: string, chosen: boolean, reason: string | null, mark: string, choose: () => void) =>
    h('button', { type: 'button', class: 'button', 'data-mark': mark, 'aria-pressed': String(chosen), disabled: reason !== null, onClick: () => {
      choose();
      render();
      body.querySelector<HTMLButtonElement>(`[data-mark="${mark}"]`)?.focus();
    } }, reason ? `${label}，${reason}` : label);
  function render(): void {
    const encounter = legendEncounter(life, meta, legend);
    const note = huntNote(life, legend);
    body.replaceChildren(
      h('p', {}, legend.past && meta.past ? legend.pastText! : legend.text),
      h('div', { class: 'foresight field-notice' }, rules(legend)),
      ...(note ? [h('p', { class: 'note' }, note)] : []),
      ...(stakes.length ? [h('p', {}, h('b', {}, '你押什麼'), '，敗了就歸對方'), h('div', { class: 'dose' }, ...stakes.map((option, i) =>
        pick(option.label, same(stake, option.stake), whyCannotStake(life, option.stake), `stake${i}`, () => { stake = option.stake; })))] : []),
      ...(open.length ? [h('p', {}, h('b', {}, '交出哪一門技法'), '，這一場你不能用，對方會拿來對付你'), h('div', { class: 'dose' }, ...open.map((id) =>
        pick(byId(skills, id).name, lent === id, null, `lent${id}`, () => { lent = id; })))] : []),
      h('p', { class: 'odds' }, h('span', {}, stageName(encounter.stage)), h('span', {}, `勝算約 ${percent(estimateWinRate(life, { ...encounter, ...(lent && { lent }) }))}`)),
      h('p', { class: 'note' }, '站到面前之後還能整備，動手之前隨時能退，沒有損失。'),
    );
  }
  render();
  const ready = legend.kind !== 'elder' || stake !== undefined;
  openDialog({
    title: legendName(legend, meta),
    className: 'legend',
    body: [body, ...(ready ? [] : [h('p', { class: 'warning' }, '你沒有拿得上桌的東西可押。')])],
    choices: [
      ...(ready ? [{ label: legend.challenge, primary: true, onChoose: () => dispatch({ type: 'challengeLegend', id: legend.id, ...(stake && { stake }), ...(lent && { lent }) }) }] : []),
      { label: '再想想', primary: !ready },
    ],
  });
}

const stakeName = (life: Life, stake: Stake): string =>
  stake.kind === 'years' ? `壽元 ${wagerYears} 年` : stake.kind === 'stones' ? `靈石 ${wagerStones(life)}` : byId(gearItems, stake.id).name;

/** 遇敵卡片上的強敵規則 */
export function legendNotice(life: Life, encounter: Encounter): Node[] {
  const legend = legendOf(encounter.enemyId);
  if (!legend) return [];
  const { stake, lent, kind, bout } = encounter;
  return [
    h('div', { class: 'foresight field-notice' }, h('b', {}, '路數'), h('p', {}, `${legend.description}。`)),
    ...(kind === 'hunt' ? [h('p', { class: 'note' }, `第${chineseNumber(bout!)}次交手，至多${chineseNumber(legendRules.hunt.bouts)}次。勝算以接下來一直打到分出勝負計算。`)] : []),
    ...(stake ? [h('p', { class: 'note' }, `你押上了${stakeName(life, stake)}。`)] : []),
    ...(lent ? [h('p', { class: 'note' }, `「${byId(skills, lent).name}」已交到對方手裡。`)] : []),
  ];
}

/** 命格頁上的看家本領與獸核 */
export function legendFacts(life: Life): [string, string][] {
  const { craft, spare, cores } = life.legends;
  const learned = legendRules.legends.find(({ id }) => id === craft)?.craft;
  return [
    ...(learned ? [['看家本領', `${learned.name}，${learned.description}`] as [string, string]] : []),
    ...wornGear(life).filter(({ id }) => cores[id]).map((item): [string, string] => {
      const core = byId(legendRules.legends, cores[item.id]!).core!;
      return ['獸核', `${core.name}，嵌在${item.name}，${core.description}`];
    }),
    ...(spare.length ? [['獸核', `${spare.map((id) => byId(legendRules.legends, id).core!.name).join('、')}，還沒嵌進裝備`] as [string, string]] : []),
  ];
}
