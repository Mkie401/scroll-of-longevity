import { burnCost } from '../core/breakthrough';
import { boonSum } from '../core/boons';
import { balance, byId, domains, endings, laws, mainClues, tribulation, type TribulationStep } from '../core/data';
import { isComplete } from '../core/clues';
import { canCall } from '../core/comrade';
import { hasScroll, unfoldScroll } from '../core/companion';
import { isAtCap } from '../core/life';
import { offerCost } from '../core/physique';
import { estimateWinRate } from '../core/travel';
import { canWithdraw, guardsOf, inTribulation, recoveryAfter, tribulationEncounter, wardsFor, whyCannotChoose } from '../core/tribulation';
import type { Life, LivingSave, Meta, TribulationDelve } from '../core/types';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h } from './dom';
import { chineseNumber, duration, percent } from './format';
import { breachUsed, openBreach } from './heaven-view';
import { wayCard, type RealmButton, type Run } from './realm-parts';

const { steps, texts, choices, guards } = tribulation;
const ordinal = (index: number): string => `第${chineseNumber(index)}劫`;

/** 一劫的法則與領域；已被護道化去的另外標明，眼前這一劫也標出殘圖會抹去的 */
function rulesOf(life: Life & { delve: TribulationDelve }, step: TribulationStep): Node[] {
  const wards = wardsFor(life, step);
  const erased = step === steps[life.delve.step - 1] ? unfoldScroll(life, tribulationEncounter(life))?.erased : undefined;
  const rules = [
    ...(step.domain ? [{ ...byId(domains, step.domain), kind: '領域', gone: wards.some(({ domain }) => domain) }] : []),
    ...step.laws.map((id) => ({ ...byId(laws, id), kind: '法則', gone: wards.some((ward) => ward.laws.includes(id)) })),
  ];
  return rules.map(({ name, kind, brief, description, gone }) =>
    h('li', { title: description, class: gone || name === erased ? 'warded' : undefined }, h('b', {}, `${kind}．${name}`), gone ? '護道化去' : name === erased ? '殘圖抹去' : brief));
}

/** 三劫由下往上排開，下一劫的規則先擺出來 */
function trialsScene(life: Life & { delve: TribulationDelve }): Node[] {
  const { delve } = life;
  const now = steps[delve.step - 1]!;
  const rows = steps.map((step, index) => {
    const state = index + 1 < delve.step ? 'climbed' : index + 1 === delve.step ? 'next' : 'ahead';
    return h('li', { class: state, 'aria-current': state === 'next' ? 'step' : undefined },
      h('i', {}, chineseNumber(index + 1)),
      h('div', {},
        h('p', {}, h('b', {}, step.name), h('span', {}, step.lawCycle ? `法則每${chineseNumber(step.lawCycle)}回合輪替一條` : '法則同時生效')),
        state === 'next' && h('p', { class: 'step-text' }, step.text),
        state !== 'climbed' && h('ul', {}, ...rulesOf(life, step))),
      h('em', {}, state === 'climbed' ? '已過' : state === 'next' ? `勝算約 ${percent(estimateWinRate(life, tribulationEncounter(life)))}` : '未至'));
  });
  return [h('div', { class: 'choices' },
    h('h2', {}, `渡劫，${ordinal(delve.step)} ${now.name}`),
    canWithdraw(delve)
      ? h('p', { class: 'note' }, '劫雲停在頭頂。此刻還能收劍，自斬修為退回人間；一旦迎上去，便沒有回頭的路。')
      : h('p', { class: 'warning dire' }, '敗於任何一劫，這一世就此結束。誰也攔不住，也救不得。'),
    h('ol', { class: 'inverted-steps tribulations' }, ...rows))];
}

/** 雲開之後：斷橋，與兩個選擇 */
function bridgeScene(meta: Meta, run: Run): Node[] {
  const known = mainClues.filter((clue) => isComplete(meta, clue)).length;
  return [h('div', { class: 'choices bridge' },
    h('h2', {}, '斷橋'),
    h('div', { class: 'bridge-text' }, ...texts.bridge.map((text) => h('p', {}, text))),
    h('div', { class: 'ways' }, ...choices.map((choice, index) => {
      const locked = whyCannotChoose(meta, choice.id);
      const { points } = byId(endings, choice.id);
      const confirm = () => openDialog({
        title: choice.name,
        body: [h('p', {}, `${choice.note}。這一世將在此結束並結算。`)],
        choices: [
          { label: '再看一眼' },
          { label: choice.label, primary: true, onChoose: run({ type: 'chooseFinalEnding', id: choice.id }) },
        ],
      });
      return wayCard({
        name: choice.label, text: `${choice.note}。`, tag: choice.name, tone: choice.clues ? 'deadly' : 'even', disabled: locked !== null,
        facts: [...(choice.clues ? [['考驗', `主線線索 ${known} / ${mainClues.length}${locked ? `，${locked}` : ''}`] as ['考驗', string]] : []), ['收穫', `輪迴點 +${points}`]],
      }, confirm, index);
    })))];
}

export const tribulationScene = (life: Life, meta: Meta, run: Run): Node[] =>
  !inTribulation(life) ? [] : life.delve.deciding ? bridgeScene(meta, run) : trialsScene(life);

/** 帶進下一劫的氣血與靈力，以及還沒用掉的護道 */
export function tribulationSupply(life: Life, { step, health, qi }: TribulationDelve): HTMLElement[] {
  const gauge = (label: string, ratio: number, kind: string) => {
    const fill = h('i', {});
    fill.style.width = percent(ratio);
    return h('div', {}, h('p', {}, h('b', {}, label), h('span', {}, percent(ratio))), h('div', { class: `wound ${kind}` }, fill));
  };
  const ready = [
    ...guardsOf(life).map(({ name }) => name),
    ...(life.flags.includes('cyFinalCompanion') ? ['澄雲同行'] : []),
    ...(life.flags.includes('lateDebt') ? ['勸下山的故人'] : []),
    ...(life.flags.includes('lateWitness') ? ['觀禮的同輩'] : []),
    ...(hasScroll(life) ? ['定界殘圖'] : []),
    ...(life.heaven.breaches ? [`破綻 ${life.heaven.breaches} 處`] : []),
  ];
  return [
    h('div', { class: health < 0.4 ? 'supply low' : 'supply' }, gauge('氣血', health, 'hp'), gauge('靈力', qi, 'qi'),
      h('span', {}, `傷勢帶進下一劫，兩劫之間回復 ${percent(recoveryAfter(life, step))}`)),
    h('div', { class: 'supply guards' }, h('p', {}, h('b', {}, '護道'), h('span', {}, ready.length ? ready.join('、') : '孤身一人'))),
  ];
}

export function tribulationButtons(context: AppContext, life: Life, run: Run): RealmButton[] {
  if (!inTribulation(life) || life.delve.deciding) return [];
  const { delve } = life;
  const offered = offerCost(life);
  return [
    { id: 'fight', label: `迎戰${ordinal(delve.step)}`, note: '敗則道消劫下', primary: true, onClick: run({ type: 'advanceTribulation' }) },
    ...(boonSum(life, 'burnLifespan') ? [{ id: 'burn', label: '燃壽迎戰', note: `耗壽元${duration(burnCost(life))}，全屬性 +${percent(balance.burnLifespan.stats)}`, onClick: run({ type: 'advanceTribulation', burn: true }) }] : []),
    ...(offered === null ? [] : [{ id: 'offer', label: '燃命決戰', note: `獻壽元${duration(offered)}，勝算約 ${percent(estimateWinRate(life, tribulationEncounter(life), undefined, true))}`, onClick: run({ type: 'advanceTribulation', offer: true }) }]),
    ...(canCall(life, tribulationEncounter(life)) ? [{ id: 'call', label: '請她助戰', note: `吹響玉哨，此大境界一次，勝算約 ${percent(estimateWinRate(life, tribulationEncounter(life), undefined, false, true))}`, onClick: run({ type: 'advanceTribulation', call: true }) }] : []),
    ...(life.heaven.breaches || delve.breach ? [{ id: 'breach', label: '用破綻', note: breachUsed(life) ? `這一劫已用「${breachUsed(life)}」` : `看出 ${life.heaven.breaches} 處`, disabled: Boolean(delve.breach), onClick: () => openBreach(context) }] : []),
    ...(canWithdraw(delve) ? [{ id: 'withdraw', label: '收劍退回人間', note: `自斬修為，以《${retreatName(life)}》作結`, onClick: () => confirmWithdraw(life, run) }] : []),
  ];
}

/** 封山不渡時會走到的結局 */
export const retreatName = (life: Life): string =>
  byId(endings, life.flags.includes(byId(endings, 'blankLife').flag!) ? 'blankLife' : 'sealMountain').name;

function confirmWithdraw(life: Life, run: Run): void {
  openDialog({
    title: '收劍退回人間',
    body: [h('p', {}, `自斬修為，劫雲找不到要找的人，自會散去。這一世就此結束，以《${retreatName(life)}》結算。`)],
    choices: [{ label: '再想想', primary: true }, { label: '收劍', onChoose: run({ type: 'withdrawTribulation' }) }],
  });
}

/** 引動天劫之前，把規矩與護道都說清楚 */
export function openTribulation({ life }: LivingSave, { dispatch }: AppContext): void {
  if (!isAtCap(life)) return;
  const ready = guardsOf(life);
  openDialog({
    title: '引動天劫',
    className: 'realm-entry tribulation',
    body: [
      h('ol', { class: 'entry-rules' },
        h('li', {}, `三劫連戰，傷勢帶進下一劫，兩劫之間只回復 ${percent(tribulation.recover)} 氣血與靈力。每一劫之前都可以整備。${boonSum(life, 'respite') ? `你有劫前餘裕，第一劫之後可回復 ${percent(recoveryAfter(life, 1))}。` : ''}`),
        h('li', {}, '敗於任何一劫，這一世就此結束。信符、師父與道侶的護道都攔不住劫雷。'),
        h('li', {}, '引動之後不能中止，只有第三劫開戰前能收劍退回人間。')),
      h('p', { class: ready.length ? 'note' : 'warning' }, ready.length
        ? `護道底蘊：${ready.map(({ name }) => name).join('、')}。第一劫的靈氣斷流會被擋下。`
        : `你還沒有備下護道。${guards.ways.map(({ name }) => name).join('與')}都能擋下第一劫的靈氣斷流。`),
    ],
    choices: [
      { label: '引動天劫', primary: true, onChoose: () => dispatch({ type: 'startTribulation' }) },
      { label: '再等等' },
    ],
  });
}
