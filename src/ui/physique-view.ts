import { bodyConsequences, byId, consequences, immortal, physiqueRules, physiques, routes, type Passive, type Physique } from '../core/data';
import { describePassive } from '../core/gear';
import { shopLevel } from '../core/achievement-shop';
import { canKeep, freeRedrawsLeft, gradeName, isMatched, physiqueOdds, physiqueOf, physiquePassive, redrawCost } from '../core/physique';
import { IMMORTAL, powersOf, sealsLeft } from '../core/immortal';
import { devouredBonus } from '../core/life';
import type { Life } from '../core/types';
import type { AppContext } from './app';
import { h } from './dom';
import { openDialog } from './dialog';
import { percent } from './format';
import { innateNote } from './origin-view';

const lifespanText = ({ lifespanFactor }: Physique): string =>
  (lifespanFactor === 1 ? '' : `壽元 ${lifespanFactor > 1 ? '+' : '-'}${percent(Math.abs(lifespanFactor - 1))}`);

const routeText = ({ routes: ids }: Physique): string => ids.map((id) => byId(routes, id).name).join('、');

const ATTRIBUTES = { insight: '悟性', mood: '心境', luck: '運氣' };
const change = (value: number): string => `${value > 0 ? '+' : '-'}${percent(Math.abs(value))}`;

/** 修行上的好處與代價，各成一句 */
function traitTexts({ id, traits: t, fixed }: Physique): { gains: string; costs: string } {
  const isSealed = id === IMMORTAL;
  const gains: (string | false)[] = [];
  const costs: (string | false)[] = [];
  /** 倍率高於一是好處，或相反 */
  const factor = (label: string, value = 1, better = value > 1) => { if (value !== 1) (better ? gains : costs).push(`${label} ${change(value - 1)}`); };
  for (const [id, value] of Object.entries(t.initAttributes ?? {})) (value > 0 ? gains : costs).push(`${ATTRIBUTES[id as keyof typeof ATTRIBUTES]} ${value > 0 ? '+' : ''}${value}`);
  factor('打坐所得', t.sitFactor);
  factor('沉澱效果', t.settleFactor);
  factor('越階取勝的修為與靈石', t.overcomeRewardFactor);
  factor('突破時想通線索的機率', t.clueBreakthroughFactor);
  factor('丹毒累積', t.toxicityGainFactor, (t.toxicityGainFactor ?? 1) < 1);
  factor('每一階所需修為', t.cultivationReqFactor, false);
  factor('突破大境界所需修為', t.majorCultivationReqFactor, false);
  factor('閉關突破的時間', t.breakthroughMonthsFactor, false);
  factor('走火入魔的機率', t.deviationFactor, false);
  factor('遊歷遇上死鬥的機率', t.deadlyFactor, false);
  gains.push(
    !!t.lockRootMultiplier && isSealed && `修練不看靈根，倍率固定為 ${percent(t.lockRootMultiplier)}`,
    !!t.trespassStages && `可提早 ${t.trespassStages} 個小階段前往高境界的地點，秘境除外`,
    !!t.breakthroughBonus && `突破成功率 ${change(t.breakthroughBonus)}`,
    !!t.immuneInnerDemon && '突破大境界不必打心魔戰，也不會走火入魔',
    !!t.immuneBreakthroughBodyConsequence && `突破失敗不會${bodyConsequences.map((id) => byId(consequences, id).name).join('、')}`,
    !!t.extraSkillSlots && `技法欄位 +${t.extraSkillSlots}`,
    !!t.ignoreAlignmentSkillLimit && '兼用正魔兩道的功法與技法不犯門規，也不會被識破',
    !!t.inheritTopSkill && '帶著上一世最熟練的技法出生，不拘靈根都能施展，從二重練起',
    !!t.fatalRewindPerLife && `每世${t.fatalRewindPerLife}次，死鬥落敗時回到戰前，耗去餘下壽元 ${percent(t.fatalRewindLifespanCost ?? 0)}，所有技法退${t.fatalRewindMasteryLoss ?? 0}重`,
    !!t.deadlyWinPermanentAllStats && `每次死鬥取勝，全屬性 ${change(t.deadlyWinPermanentAllStats)}${t.deadlyWinMaxStats ? `，最多 ${change(t.deadlyWinMaxStats)}` : ''}`,
    !!t.winExtraCultivationFactor && `取勝所得修為 ${change(t.winExtraCultivationFactor)}`,
    !!t.winStealSkillChance && `取勝時 ${percent(t.winStealSkillChance)} 機率學走對方一門技法`,
  );
  costs.push(
    !!t.rootsSealed && '天生的靈根封著，只能用不拘靈根的技法，也只能拜入不挑靈根的宗門',
    !!t.talentsSealed && '靈根天賦與出身的神通都不生效',
    !!t.tribulationFactor && `渡劫時的敵人全屬性 ${change(t.tribulationFactor - 1)}`,
    !!t.luckLock && `運氣鎖定為 ${t.luckLock}`,
    !!t.lockRootMultiplier && !isSealed && `靈根的修練倍率固定為 ${percent(t.lockRootMultiplier)}`,
    !!t.ignoreAura && '聚不住靈氣，到哪裡打坐都一樣',
    !!t.majorBreakthroughBonus && `突破大境界成功率 ${change(t.majorBreakthroughBonus)}${t.overcomeClearsBreakthroughPenalty ? '，越階取勝後的下一次不受此限' : ''}`,
    !!t.majorBreakthroughNemesis && '每次突破大境界，前世仇家都會找上門',
    !!t.noPills && '服用任何丹藥都沒有作用',
    !!t.noHealPills && '療傷的丹藥沒有作用',
    !!t.noGear && '不能裝備劍、衣服與靈寶',
    !!t.cannotFlee && '遇敵不能避開或逃離，同門比試也不能認輸',
    !!t.hungerMonthsLimit && `${t.hungerMonthsLimit} 個月沒有取勝，便每月流失修為 ${percent(t.hungerMonthlyCultivationLoss ?? 0)} 與壽元 ${Math.round((t.hungerMonthlyLifespanYearsLoss ?? 0) * 12)} 個月，閉關時不計`,
  );
  const join = (parts: (string | false)[]) => parts.filter(Boolean).join('，');
  const burdens = fixed.filter((passive) => !passive.undying);
  const boons = burdens.filter(isBoon);
  return { gains: join([...gains, ...boons.map(describePassive)]), costs: join([...costs, ...burdens.filter((passive) => !isBoon(passive)).map(describePassive)]) };
}

/** 不隨路線放大的戰鬥效果中，算得上好處的 */
const isBoon = ({ reverseSuppression }: Passive): boolean => reverseSuppression !== undefined;

export function innateText({ innate, trait, vow }: Physique): string {
  if (vow) return `${innateNote(vow.innate).replace('開戰時', `可在開戰前獻出 ${percent(vow.ratio)} 餘壽（至少 ${vow.minYears} 年）：`)}`;
  if (innate) return innateNote(innate);
  if (!trait) return '無';
  if (!trait.revives) return `「${trait.name}」${trait.summary ?? ''}`;
  const { revives, stun, lifespanCost } = trait;
  return `「${trait.name}」每場最多${revives.length}次，氣血耗盡時重生，${revives.length > 1 ? '依序' : ''}回復 ${revives.map(percent).join('、')} 氣血${stun ? `，並令對方暈眩${stun}回合` : ''}${lifespanCost ? `，戰後耗去餘下壽元 ${percent(lifespanCost)}。只在死鬥與心魔戰中發動` : ''}`;
}

/** 命格裡的說明，加成為目前實際生效的數值 */
export function physiqueFacts(life: Life): [string, string][] {
  const physique = physiqueOf(life)!;
  const { gains, costs } = traitTexts(physique);
  const effects = [describePassive(physiquePassive(life)!), gains, lifespanText(physique)].filter(Boolean).join('，') || '沒有直接的加成';
  const { hungerMonthsLimit } = physique.traits;
  const { hungry, devoured } = life.bodyState;
  return [
    ['體質', `${physique.name}（${gradeName(physique)}），${effects}；${physique.routes.length ? `適合${routeText(physique)}，${isMatched(life, physique) ? '目前相合' : '目前未相合'}` : '不拘路線'}`],
    ['神通', innateText(physique)],
    ...(costs ? [['代價', costs] as [string, string]] : []),
    ...(physique.id === IMMORTAL ? [['封印', `已解 ${life.bodyState.unsealed} 道，${sealsLeft(life).length ? `還有${sealsLeft(life).map(({ name, release }) => `${name}（解開後${release}）`).join('、')}。築基起每個大境界有一場天罰，勝則解開一道，敗則此世終結` : '身上再無封印'}`] as [string, string], ...powersOf(life).map(({ name, description }): [string, string] => [name, description])] : []),
    ...(hungerMonthsLimit ? [['饑渴', `${hungry > hungerMonthsLimit ? '正在反噬自身' : `還能忍 ${hungerMonthsLimit - hungry} 個月`}，已噬 ${devoured} 人，全屬性 ${change(devouredBonus(life))}`] as [string, string]] : []),
    ...(physique.pending ? [['未開放', physique.pending] as [string, string]] : []),
  ];
}

function card(life: Life, physique: Physique, selected: boolean, onSelect: () => void): HTMLElement {
  const suited = physique.routes.some((id) => byId(routes, id).elements.some((element) => life.roots.includes(element)));
  const lifespan = lifespanText(physique);
  const { gains, costs } = traitTexts(physique);
  const row = (label: string, value: string, className = '') => h('span', { class: `physique-row ${className}` }, h('i', {}, label), h('span', {}, value));
  return h('button', { type: 'button', class: `physique ${physique.grade}`, 'data-id': physique.id, 'aria-pressed': String(selected), onClick: onSelect },
    h('span', { class: 'physique-head' }, h('b', {}, physique.name), h('em', {}, gradeName(physique))),
    h('span', { class: 'physique-lore' }, physique.lore),
    row('加成', [describePassive(physique.passive), gains].filter(Boolean).join('，') || '無'),
    lifespan && row('壽元', lifespan.replace('壽元 ', ''), physique.lifespanFactor < 1 ? 'cost' : ''),
    row('適合', physique.routes.length ? `${routeText(physique)}${suited ? '，與你的靈根相合' : ''}` : '不拘路線'),
    row('神通', innateText(physique)),
    costs && row('代價', costs, 'cost'),
    physique.id === IMMORTAL && row('封印', `七道。築基起每個大境界要勝過一場天罰才能解開一道，敗則此世終結；不勝就不能衝擊下一個大境界。每解一道，修練倍率 ${change(immortal.growth.cultivation.step)}，氣血、攻擊與防禦各 ${change(immortal.growth.stats.step)}，並從兩種仙人能力中取回一種`),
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
    const cost = redrawCost(life, meta);
    const label = cost === null ? '重抽次數已盡' : cost === 0 ? `重抽體質（免費，剩 ${freeRedrawsLeft(life, meta)} 次）` : `重抽體質（${cost} 輪迴點數）`;
    const blocked = cost === null || cost > meta.points;
    const kept = selected !== null && canKeep(life, meta, selected) ? selected : null;
    const redraw = (button: string, keep?: string) => {
      selected = null;
      onSelect(null);
      context.dispatch(keep ? { type: 'redrawPhysique', keep } : { type: 'redrawPhysique' });
      render();
      document.querySelector<HTMLButtonElement>(`[data-action="${button}"]`)?.focus({ preventScroll: true });
    };
    element.replaceChildren(
      h('div', { class: 'physiques-head' },
        h('h2', {}, '體質'),
        cost !== null && cost > 0 && h('span', {}, `現有 ${meta.points} 點`),
        shopLevel(meta, 'keep') > 0 && h('button', { type: 'button', class: 'button', 'data-action': 'keep', disabled: blocked || !kept, onClick: () => redraw('keep', kept!) },
          kept ? `留住${byId(physiques, kept).name}，重抽其餘` : '先選一種，可留住再重抽'),
        h('button', { type: 'button', class: 'button', 'data-action': 'redraw', disabled: blocked, onClick: () => redraw('redraw') }, label)),
      h('p', { class: 'note' }, `${physiqueOdds(life).map(({ name, chance }) => `${name} ${percent(chance)}`).join('，')}。路線由主修功法決定，沒有時看最前面的屬性技法；相合時加成變為 ${percent(physiqueRules.matchFactor)}，壽元、修行、代價與神通不變；不拘路線的體質沒有這項放大。`),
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
