import { addressed } from '../core/seniority';
import { ranks, sectTrials, type SectTrial } from '../core/data';
import { PIECES, pieceLimit, piecesOf, sectFormationOf } from '../core/formation';
import { lootName } from '../core/haul';
import type { LivingSave, Life, TrialDelve, TrialKind } from '../core/types';
import { boutsWon, sectOf } from '../core/sect';
import { caughtChance, checkChance, disputeWays, isTrialFinal, trialOf, trialPrice, trialSchedule, wayOf, whyCannotTry, type DisputeWay } from '../core/sect-trial';
import type { Action } from '../core/game';
import { h, svg } from './dom';
import { chineseNumber, duration, percent, lostShare } from './format';
import { realmEmblem } from './realm-art';
import { ATTRIBUTES, wayCard, type Fact, type RealmButton, type Run, type Way } from './realm-parts';

const { templates, dispute: rivalry } = sectTrials;
const CHECKS = { ...ATTRIBUTES, best: '悟性或心境，取較高的' } as const;
const lootText = (loot: string[]): string => loot.map(lootName).join('、');

/** 剩餘多少時示警 */
export const trialLow = ({ kind, vigor }: TrialDelve): boolean => (kind === 'arena' ? vigor <= 0.4 : kind === 'stele' && vigor <= 1);

function optionWay(life: Life, delve: TrialDelve, index: number): Way {
  const option = delve.options[index]!;
  const { tier, way } = wayOf(delve, option);
  const { tag, fight, check, chance, cost, fail } = tier;
  const last = isTrialFinal(delve);
  const facts: Fact[] = [];
  if (fight) facts.push(['對手', delve.kind === 'arena' && fight.offset === 0 ? `與你同階${last ? '，實力更勝同輩' : ''}` : fight.offset > 0 ? '比你高一階' : fight.offset < 0 ? '比你低一階' : '與你同階的妖獸']);
  if (check || chance) facts.push(['考驗', `${check ? `${CHECKS[check.attribute]}，` : '全憑膽量，'}約 ${percent(checkChance(life, tier))} 成功`]);
  if (cost) facts.push(['代價', `步數 -${cost}${fight || check ? '，失手則空手而回' : ''}`]);
  if (fail) facts.push(['代價', `失敗心神 -${fail}${fail >= delve.vigor ? '，會被逐出禁地' : ''}`]);
  if (last && delve.kind === 'stele') facts.push(['代價', '失敗沒有損失，試煉就此結束']);
  const { markFrom = Infinity } = templates[delve.kind];
  const extra = delve.kind === 'arena' && delve.step + 1 >= markFrom ? '、祖師印記' : last && delve.kind === 'stele' ? '，或許還有祖師的話' : '';
  facts.push(['收穫', lootText(option.loot) + extra]);
  const order = Object.keys(templates[delve.kind].tiers).indexOf(option.tier);
  return { ...way, name: addressed(way.name, life.stage), tag, tone: last || order === 2 ? 'deadly' : order === 1 ? 'hard' : 'easy', facts, final: last, disabled: (cost ?? 0) > delve.vigor };
}

function disputeWay(life: Life, delve: TrialDelve, way: DisputeWay): Way {
  const { name, rival, loot, carried } = delve.dispute!;
  switch (way) {
    case 'yield': return {
      name: '謙讓', text: `把東西讓給${name}。`, tag: '無險', tone: 'easy',
      facts: [['收穫', `貢獻 +${rivalry.yield.merit}，${rival ? `情誼 +${rivalry.yield.bond}` : `聲望 +${rivalry.yield.renown}`}`]],
    };
    case 'duel': return {
      name: '切磋定歸屬', text: '點到為止，誰贏了歸誰。', tag: '交戰', tone: 'hard',
      facts: [['對手', '與你同階'], ['代價', delve.kind === 'arena' ? '敗則讓出，氣血照樣損耗' : '敗則讓出，不受傷'], ['收穫', lootName(loot)]],
    };
    case 'slay': return {
      name: '滅口獨吞', text: `趁${name}不備下手。這裡沒有別人。`, tag: '歹毒', tone: 'deadly',
      facts: [['代價', `${percent(caughtChance(life))} 機率事發，或沒收所奪並扣貢獻與聲望，或引來同門仇視${rival ? '。他將從此不在' : ''}`], ['收穫', lootText([loot, ...carried])]],
    };
  }
}

/** 走到第幾場、第幾塊碑；採掘看步數就夠了 */
function track(delve: TrialDelve): HTMLElement | false {
  if (delve.kind === 'vein') return false;
  const { steps } = templates[delve.kind];
  const names = delve.kind === 'arena'
    ? [...Array.from({ length: steps }, (_, i) => `第${chineseNumber(i + 1)}場`), '末戰']
    : [...Array.from({ length: steps }, (_, i) => `第${chineseNumber(i + 1)}碑`), '祖師碑'];
  return h('ol', { class: 'trial-track' }, ...names.map((name, i) => h('li', { class: i < delve.step ? 'done' : i === delve.step ? 'now' : undefined, 'aria-current': i === delve.step ? 'step' : undefined }, name)));
}

const notesOf = (life: Life): Record<TrialKind, string> => ({
  arena: `氣血不會回滿，每場之間只恢復 ${percent(templates.arena.recover!)}。落敗時行囊遺落${lostShare(life)}，見好就收則全數保留。`,
  vein: '每條路要花的步數不同，步數用完便帶著行囊離開。',
  stele: `失敗會損耗心神，耗盡便被逐出，行囊遺落${lostShare(life)}。隨時可以帶著行囊離開。`,
});

export function trialScene(life: Life, delve: TrialDelve, run: Run): Node[] {
  const trial = trialOf(life)!;
  const { dispute } = delve;
  const ways = dispute ? disputeWays(life).map((way) => disputeWay(life, delve, way)) : delve.options.map((_, index) => optionWay(life, delve, index));
  return [h('div', { class: 'choices' },
    h('h2', {}, dispute ? `${dispute.name}也看中了${lootName(dispute.loot)}` : trial.name),
    h('p', { class: 'note' }, dispute
      ? `${rivalry[delve.kind].text.replace('{name}', dispute.name)}對方的行囊裡已有${lootText(dispute.carried)}。` : notesOf(life)[delve.kind]),
    track(delve),
    h('div', { class: isTrialFinal(delve) && !dispute ? 'ways last' : 'ways' }, ...ways.map((way, index) => wayCard(way, run({ type: 'explore', index }), index))))];
}

export function trialSupply(life: Life, delve: TrialDelve): HTMLElement {
  const { kind, vigor } = delve;
  const low = trialLow(delve) ? ' low' : '';
  if (kind === 'arena') {
    const bar = h('i', {});
    bar.style.width = percent(vigor);
    return h('div', { class: `supply arena${low}` }, h('p', {}, h('b', {}, `氣血 ${percent(vigor)}`), h('span', {}, '帶著傷打下一場')), h('div', { class: 'wound', 'aria-hidden': 'true' }, bar));
  }
  const [label, full, note] = kind === 'vein' ? ['步數', templates.vein.steps, '用完便離開，行囊全數保留'] : ['心神', templates.stele.mind!, `耗盡會被逐出，行囊遺落${lostShare(life)}`];
  return h('div', { class: `supply ${kind}${low}` },
    h('p', {}, h('b', {}, `${label} ${vigor}`), h('span', {}, note)),
    h('div', { class: 'beads', 'aria-hidden': 'true' }, ...Array.from({ length: Math.max(full, vigor) }, (_, i) =>
      svg('svg', { viewBox: '0 0 16 20', class: i < vigor ? 'on' : undefined }, svg('path', { d: kind === 'vein' ? 'M3 18V9L8 2L13 9V18Z' : 'M8 2A7 7 0 1 0 8 17A7 7 0 1 0 8 2Z', class: 'body' })))));
}

export const trialButtons = (delve: TrialDelve, run: Run): RealmButton[] =>
  [{ id: 'leaveRealm', label: delve.kind === 'arena' ? '見好就收' : '離開秘境', note: delve.dispute ? '先了結眼前的爭執' : '行囊全數保留', disabled: delve.dispute !== null, onClick: run({ type: 'leaveRealm' }) }];

export const trialFleeNote = ({ kind, dispute }: TrialDelve): string =>
  dispute ? '東西歸對方' : kind === 'arena' ? '就此下臺，行囊保留' : '花去的步數退回一步';
export const trialDefeatNote = (life: Life, { kind, dispute }: TrialDelve): string =>
  dispute ? '敗則讓出，不受傷' : kind === 'arena' ? `敗則下臺，行囊遺落${lostShare(life)}` : '敗則步數白費';

const RULES: Record<TrialKind, string> = {
  arena: `連戰${chineseNumber(templates.arena.steps + 1)}場，氣血不回滿。每場從三名對手中挑一位，愈強的給得愈多。`,
  vein: `共 ${templates.vein.steps} 步。穩拿靈草只要一步，迎戰妖獸搶破境丹藥，或深入險地拚極品靈材，各要兩步。`,
  stele: `看過${chineseNumber(templates.stele.steps)}塊殘碑，便到祖師碑前。以心境、悟性過關，也可以冒險。心神 ${templates.stele.mind} 點，失敗會損耗。`,
};
const GAINS: Record<TrialKind, string> = {
  arena: `技法熟練度、高階的劍，第${chineseNumber(templates.arena.markFrom!)}勝起每勝另得祖師印記`,
  vein: '靈材、丹方、丹藥與大境界的破境丹藥',
  stele: '破境丹藥、功法殘頁，還可能讀到祖師留下的話',
};

/** 走完全程另有一片殘陣：手上幾片、這一趟拿不拿得到 */
function formationNote(life: Life): string {
  const item = sectFormationOf(life.sect!.id)!;
  const held = piecesOf(life, item.id);
  const limit = pieceLimit(life.sect!.rank);
  const base = `走完全程，可得本宗「${item.name}」的一片殘陣，現有 ${held} 片，集滿 ${PIECES} 片合成完整的陣法。`;
  if (held >= PIECES) return `「${item.name}」已經合成，再走完全程改得貢獻 ${sectTrials.sparePiece}。`;
  if (held < limit) return `${base}你這一趟能得到殘陣之${chineseNumber(held + 1)}。`;
  return `${base}殘陣之${chineseNumber(held + 1)}要${ranks[held + 1]!.name}才拿得到，現在走完全程改得貢獻 ${sectTrials.sparePiece}。`;
}

/** 演武場上的宗門秘境：本宗的試煉、開放時間與名額 */
export function trialSection(save: LivingSave, enter: (action: Action) => () => void): Node[] {
  const { life, worldMonths } = save;
  const trial: SectTrial | null = trialOf(life);
  if (!trial) return [];
  const { open, months } = trialSchedule(worldMonths);
  const barred = whyCannotTry(save);
  const price = trialPrice(life);
  const { marks, pass } = life.sect!;
  const { pending, name } = templates[trial.kind];
  return [
    h('h3', {}, `宗門秘境．${trial.name}`),
    h('div', { class: `heirloom sect-trial ${trial.kind}` }, realmEmblem(trial.kind),
      h('div', {},
        h('b', {}, name),
        h('p', { class: 'note lore' }, trial.description),
        h('p', {}, RULES[trial.kind]),
        h('p', {}, `可得${GAINS[trial.kind]}。`),
        ...(pending ? [h('p', { class: 'warning' }, pending)] : []),
        ...(trial.kind === 'arena' ? [h('p', { class: 'note' }, `祖師印記現有 ${marks} 枚。求取本宗秘傳時，每 ${sectTrials.marksNeeded} 枚可抵一項未達成的條件，階級除外；沒有秘傳可求時改給貢獻 ${sectTrials.spareMark}。`)] : []),
        ...(trial.kind === 'stele' ? [h('p', { class: 'note' }, `功法殘頁現有 ${life.fragments} 張，湊滿 ${sectTrials.fragmentsNeeded} 張可拼成一部功法。`)] : []),
        h('p', {}, formationNote(life)),
        h('p', { class: 'note' }, `每十年開放一次，${duration(months)}後${open ? '關閉' : '開啟'}，每次開放只能進去一趟，費時${duration(sectTrials.months)}。${pass
          ? '你已得到保送，不必花費貢獻。' : `內門以上以貢獻換取名額；單屆${sectOf(life)!.faction === 'demonic' ? '血擂' : '大比'}勝${sectTrials.passBouts === 2 ? '兩' : chineseNumber(sectTrials.passBouts)}場，或奪得秘境名額，可免費保送（單屆最多曾勝 ${boutsWon(life)} 場）。`}`)),
      h('button', { type: 'button', class: 'button', disabled: barred !== null, onClick: enter({ type: 'trial' }) }, barred ?? (price ? `${price} 貢獻` : '保送入內'))),
  ];
}
