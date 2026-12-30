import { adventures, arts, balance, byId, clueEntries, clues, pages, sects, skills, type Adventure, type Choice, type Condition, type Occasion, type Outcome } from './data';
import { canStudy } from './arts';
import { bodyAllowsSkill, crippledOf } from './crippled';
import { addChronicle, addLog } from './life';
import { locationOf } from './map';
import { fitsSect, sectOf, whyCannotJoin } from './sect';
import { inAbode } from './abode';
import { boonFactor, boonSum } from './boons';
import { isComplete } from './clues';
import { fillNames } from './circle';
import { applyEffects, enrich, scaleStones } from './rewards';
import { isLore } from './lore';
import { payPrice, whyCannotPay } from './pawn';
import { overawes, swappable } from './late';
import { chargesLeft, relicSum, spendCharge } from './relic-effects';
import type { Rng } from './rng';
import type { LivingSave, Meta } from './types';

/** 奇遇的結果，供畫面顯示 */
export interface Story {
  name: string;
  text: string;
  notes: string[];
  /** 讀到的文字：線索，或人物留下的紙頁 */
  readings?: Reading[];
}

export interface Reading {
  title: string;
  preface?: string;
  text: string;
}

/** 奇遇發生的場合；打坐時另記已經連續坐了幾個月 */
export interface Setting {
  during?: Occasion;
  satMonths?: number;
}

export function isEligible({ life, meta }: LivingSave, adventure: Adventure, { during = 'travel', satMonths = 0 }: Setting = {}): boolean {
  // 場合不同的占大多數，先篩掉；長時間閉關會逐月判定上千次
  if (adventure.paused || (adventure.during ?? 'travel') !== during) return false;
  const { region, ...place } = locationOf(life);
  // 在洞府裡打坐，遇不到野外的事
  const kind = during !== 'travel' && inAbode(life) ? 'abode' : place.kind;
  const has = (flag: string) => life.flags.includes(flag);
  return (
    !(adventure.clue && meta.clues.includes(adventure.clue)) &&
    (adventure.kinds?.includes(kind) ?? true) &&
    (adventure.regions?.includes(region) ?? true) &&
    satMonths >= (adventure.minSitMonths ?? 0) &&
    (adventure.repeat || !life.adventures.includes(adventure.id)) &&
    (!adventure.locations || adventure.locations.includes(life.location)) &&
    life.stage >= (adventure.minStage ?? 0) &&
    life.stage <= (adventure.maxStage ?? Infinity) &&
    fitsSect(life, adventure) &&
    life.infamy >= (adventure.minInfamy ?? 0) &&
    (adventure.origins?.includes(life.originId) ?? true) &&
    // 在別人的山門打坐，不會遇到自家宗門的事
    (kind !== 'sect' || !adventure.sect || sectOf(life)?.location === life.location) &&
    life.ageMonths >= (adventure.minAge ?? 0) * 12 &&
    meta.lives >= (adventure.minLives ?? 0) &&
    isDue(life, adventure) &&
    (adventure.flags ?? []).every(has) &&
    !(adventure.without ?? []).some(has) &&
    (!adventure.met || life.adventures.includes(adventure.met)) &&
    (!adventure.knows || knows(life, adventure.knows)) &&
    (!adventure.unlearned || canLearn(life, adventure.unlearned)) &&
    (!adventure.anyFlags || adventure.anyFlags.some(has))
  );
}

const knows = ({ knownArts, knownSkills }: LivingSave['life'], id: string): boolean => knownArts.includes(id) || knownSkills.includes(id);

/** 還沒學會，而且這副身體學得來 */
function canLearn(life: LivingSave['life'], id: string): boolean {
  if (knows(life, id)) return false;
  const art = arts.find((item) => item.id === id);
  // 癱瘓的人看得懂體修功法，手腳卻使不出來
  return art ? canStudy(life, art) && !(art.school === 'body' && crippledOf(life)?.bodiless) : bodyAllowsSkill(life, byId(skills, id));
}

/** 主修功法帶著這個標籤 */
const leansOn = ({ loadout }: LivingSave['life'], { leans }: Adventure): boolean =>
  leans !== undefined && loadout.art !== null && byId(arts, loadout.art).tags.includes(leans);

/** 做下的那件事，過的年月正好 */
function isDue({ deeds, ageMonths }: LivingSave['life'], { after }: Adventure): boolean {
  if (!after) return true;
  const done = deeds[after.deed];
  if (done === undefined) return false;
  const years = (ageMonths - done) / 12;
  return years >= after.years && years < (after.maxYears ?? Infinity);
}

/** 避世清修的人容易遇上的奇遇 */
const ROGUE = ['legacy', 'treasure', 'people', 'abode'];

/** 會引人入哪幾個宗門；match 為靈根相合的，由 fitsSect 判斷 */
const invites = ({ choices = [] }: Adventure): string[] =>
  choices.flatMap(({ outcomes }) => outcomes.flatMap(({ effects }) => effects.flatMap((effect) => (effect.type === 'joinSect' ? [effect.sect] : []))));

/** 這一世去不了的宗門，不會有人來相邀 */
export const isWelcome = (life: LivingSave['life'], adventure: Adventure): boolean => {
  const targets = invites(adventure);
  return targets.length === 0 || (!boonSum(life, 'hermit') && targets.some((id) => id === 'match' || whyCannotJoin(life, byId(sects, id)) === null));
};

/** 各州裡可能得到野外失傳之物的奇遇，宗門裡的不算 */
const LORE = new Set(adventures.filter(({ sect, choices = [], outcomes = [] }) =>
  !sect && [...outcomes, ...choices.flatMap((choice) => choice.outcomes)].some(({ effects }) => isLore(effects))));

/** 抽出一段奇遇並記入跨世圖鑑，可限定類別。沒有選項的日常小奇遇當場結算。 */
export function meetAdventure(save: LivingSave, rng: Rng, category?: string, setting?: Setting): Story | undefined {
  const { life } = save;
  const favor = (a: Adventure) => (a.demonic ? boonFactor(life, 'demonicFactor') : 1) *
    (a.category === life.relicState.compass ? 1 + relicSum(life, 'compassWeight') : 1) *
    (leansOn(life, a) ? balance.adventure.leanFactor : 1) *
    (LORE.has(a) ? boonFactor(life, 'loreFactor') : 1) *
    (ROGUE.includes(a.category) ? boonFactor(life, 'rogueFactor') : 1) * (a.category === 'peril' ? boonFactor(life, 'dangerFactor') : 1);
  const pool = adventures.filter((a) => (!category || a.category === category) && isEligible(save, a, setting) && isWelcome(life, a));
  if (pool.length === 0) return undefined;
  return begin(save, rng, rng.weighted(pool, (a) => a.weight * favor(a)));
}

const FATES = adventures.filter(({ during }) => during === 'fate');

/** 躲不掉的宿命：到了境界，遲早會找上門。urgency 為這段時間找上門的機率，過了 certain 的階段就是必定 */
export function meetFate(save: LivingSave, rng: Rng, urgency: number): boolean {
  const { life } = save;
  if (life.encounter || life.adventure) return false;
  const fate = FATES.find((a) => isEligible(save, a, { during: 'fate' }));
  if (!fate) return false;
  if (life.stage <= fate.minStage! && !rng.chance(urgency)) return false;
  begin(save, rng, fate);
  return true;
}

const AFTERMATHS = adventures.filter(({ during }) => during === 'aftermath');

/** 從前害過的人，家人還在世上走動；年月到了，遊歷時就容易碰上，不和其他奇遇搶機會 */
export function meetAftermath(save: LivingSave, rng: Rng): boolean {
  const aftermath = AFTERMATHS.find((a) => isEligible(save, a, { during: 'aftermath' }));
  if (!aftermath || !rng.chance(balance.aftermath.perTravel)) return false;
  begin(save, rng, aftermath);
  return true;
}

const RETURNS = adventures.filter(({ during }) => during === 'return');

/** 從前幫過的人，隔了許多年找來道謝 */
export function meetReturn(save: LivingSave, rng: Rng): boolean {
  const caller = RETURNS.find((a) => isEligible(save, a, { during: 'return' }));
  if (!caller || !rng.chance(balance.late.returnChance)) return false;
  begin(save, rng, caller);
  return true;
}

/** 開始一段奇遇：記入圖鑑，有選項的留給玩家決定，沒有的當場結算 */
export function begin(save: LivingSave, rng: Rng, adventure: Adventure): Story | undefined {
  const { life, meta } = save;
  if (!life.adventures.includes(adventure.id)) life.adventures.push(adventure.id);
  if (!meta.adventuresSeen.includes(adventure.id)) meta.adventuresSeen.push(adventure.id);
  if (adventure.outcomes) return resolve(save, rng, adventure, adventure.outcomes).story;
  life.adventure = adventure.id;
  return undefined;
}

/** 這一世的線頭與上一世的重大選擇是否都相符 */
const fits = ({ life, meta }: LivingSave, { flags = [], anyFlags, without = [], echoes = [], withoutEchoes = [], minRank = -1, maxRank = Infinity, minStage = 0, maxStage = Infinity, sect, holds, spirit, abode, gear, boon, withoutClues = [] }: Condition): boolean =>
  (life.sect?.rank ?? -1) >= minRank && (life.sect?.rank ?? -1) <= maxRank && life.stage >= minStage && life.stage <= maxStage &&
  (!sect || (sect === 'other' ? sectOf(life)?.faction !== 'demonic' : sectOf(life)?.faction === sect)) && (!holds || life.gear.owned.includes(holds)) && (!abode || life.abode !== null) && (!gear || swappable(life) !== null) &&
  (!spirit || overawes(life) === (spirit === 'over')) &&
  (!boon || boonSum(life, boon) > 0) && !withoutClues.some((id) => meta.clues.includes(id)) &&
  flags.every((id) => life.flags.includes(id)) && !without.some((id) => life.flags.includes(id)) &&
  (!anyFlags || anyFlags.some((id) => life.flags.includes(id))) &&
  echoes.every((id) => meta.echoes.includes(id)) && !withoutEchoes.some((id) => meta.echoes.includes(id));

/** 相符的項目；一個都沒有時保留最後一項（慣例上是抽身離開），玩家才不會卡住 */
function fitting<T extends Condition>(save: LivingSave, items: T[]): T[] {
  const open = items.filter((item) => fits(save, item));
  return open.length ? open : items.slice(-1);
}

/** 眼前看得到的選項，index 是在資料中的次序，用來送出選擇 */
export const openChoices = (save: LivingSave, { choices = [] }: Adventure): { choice: Choice; index: number }[] =>
  fitting(save, choices).map((choice) => ({ choice, index: choices.indexOf(choice) }));

/** 奇遇的敘述，依這一世與上一世的選擇補上幾句 */
export function describeAdventure(save: LivingSave, { text = '', retellings = [], asides = [] }: Adventure): string[] {
  const { life, meta: { lastCause } } = save;
  const endedBy = (causes: string[]) => lastCause !== null && causes.includes(lastCause);
  const opening = retellings.find((version) => fits(save, version))?.text ?? text;
  return [opening, ...asides.filter((aside) =>
    fits(save, aside) && (!aside.lastCause || endedBy(aside.lastCause)) && !endedBy(aside.withoutLastCause ?? []))
    .map((aside) => aside.text)].map((line) => fillNames(life, line));
}

/** 線索的文字；碎片只有殘句，湊齊時改給全文 */
export function readClue(meta: Meta, id: string): Reading {
  const entry = byId(clueEntries, id);
  const whole = clues.find((clue) => clue.fragments?.includes(entry));
  return whole && isComplete(meta, whole) ? { title: whole.name, text: whole.text } : { title: entry.name, text: whole ? `「${entry.text}」` : entry.text };
}

export function choiceCost(save: LivingSave, choice: Choice): number {
  return Math.max(scaleStones(save.life, choice.stones ?? 0), Math.ceil(save.life.stones * (choice.stoneShare ?? 0)));
}

/** 付不起這個選項的原因 */
export const whyCannotAfford = (save: LivingSave, choice: Choice): string | null =>
  (choiceCost(save, choice) > save.life.stones ? '靈石不足' : whyCannotPay(save.life, choice.price ?? {}));

export function chooseOption(save: LivingSave, rng: Rng, index: number): { story: Story; died: boolean } {
  const { life } = save;
  if (!life.adventure) throw new Error('眼前沒有奇遇');
  const adventure = byId(adventures, life.adventure);
  const choice = openChoices(save, adventure).find((option) => option.index === index)?.choice;
  if (!choice) throw new Error('沒有這個選項');
  const cost = choiceCost(save, choice);
  const obstacle = whyCannotAfford(save, choice);
  if (obstacle) throw new Error(obstacle);
  life.stones -= cost;
  const paid = [...(cost ? [`靈石 -${cost}`] : []), ...payPrice(life, choice.price ?? {})];
  life.adventure = null;
  // 處置俘虜是常有的事，不寫進年譜
  if (adventure.during !== 'captive' && adventure.during !== 'siege') addChronicle(life, `${locationOf(life).name}，${adventure.name}：${fillNames(life, choice.label)}。`);
  const result = resolve(save, rng, adventure, choice.outcomes, paid);
  life.captive = null;
  // 沒有再往裡打，便是帶著東西走了
  if (!life.encounter) life.raids.siege = null;
  return result;
}

function resolve(
  save: LivingSave, rng: Rng, adventure: Adventure, outcomes: Outcome[], paid: string[] = [],
): { story: Story; died: boolean } {
  const { life } = save;
  // 屬性越高，對應的好結果越容易出現
  const open = fitting(save, outcomes);
  const known = [...save.meta.clues];
  const omen = boonFactor(life, 'fortuneFactor') * (locationOf(life).ruin ? boonFactor(life, 'ruinFactor') : 1);
  const draw = () => rng.weighted(open, ({ weight = 1, favors }) =>
    weight * (favors ? omen * Math.max(0.1, 1 + (life.attributes[favors] - 5) * balance.adventure.favorPerPoint) : 1));
  let outcome = draw();
  // 有好結果卻沒落在上頭，才算失手；銅錢只替這種時候擲
  if (!outcome.favors && open.some(({ favors }) => favors) && chargesLeft(life, 'coins')) {
    spendCharge(life, 'coins');
    outcome = draw();
    paid = [...paid, '前塵銅錢翻了一面，重來一次'];
  }
  // 效果可能使人離開宗門，名字要先填好
  const text = fillNames(life, outcome.text);
  const { notes, died } = applyEffects(save, rng, enrich(life, outcome.effects));
  const readings = outcome.effects.flatMap((effect): Reading[] =>
    effect.type === 'page' ? [byId(pages, effect.id)]
      : effect.type === 'clue' && !known.includes(effect.id) ? [readClue(save.meta, effect.id)] : []);
  const story: Story = { name: adventure.name, text, notes: [...paid, ...notes], ...(readings.length && { readings }) };
  addLog(life, `${text}${story.notes.length ? `${story.notes.join('，')}。` : ''}`);
  return { story, died };
}
