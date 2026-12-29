import { activeArts } from './arts';
import { boonFactor, boonSum } from './boons';
import { elixirRules, type Effect, type Passive } from './data';
import { powerOf } from './immortal';
import { addLog, traitsOf } from './life';
import { physiquePassives } from './physique';
import type { Life } from './types';
import { percent } from './numbers';

const { toxicity: rules, sha, venom, tolerant } = elixirRules;

const isTolerant = (life: Life): boolean => tolerant.physiques.includes(life.physique ?? '');

/** 以藥煞之身承受丹毒：沒有任何懲罰，代價在戰鬥裡 */
const bearsSha = (life: Life): boolean => boonSum(life, 'pillSha') > 0;

/** 仙體的「化毒」：丹毒沒有壞處，反而化為攻擊 */
const transmutes = (life: Life): boolean => powerOf(life, 'transmutePoison') !== undefined;
const poisonAttack = (life: Life): number => (powerOf(life, 'transmutePoison')?.attack ?? 0) * life.toxicity / rules.max;

/** 濁氣積鬱：藥效打折，也容易走火入魔 */
export const isTurbid = (life: Life): boolean => life.toxicity >= rules.turbid.from && !bearsSha(life) && !transmutes(life);
/** 丹毒攻心：不能再服修為丹藥，大境界突破也更難 */
export const isPoisoned = (life: Life): boolean => life.toxicity >= rules.critical.from && !bearsSha(life) && !transmutes(life);

/** 丹藥帶來的修為與破境加成剩下幾成 */
export const efficacyOf = (life: Life): number => (isTurbid(life) ? rules.turbid.efficacy : 1);
/** 突破失敗時走火入魔的權重倍率 */
export const toxicDeviation = (life: Life): number => (isTurbid(life) ? rules.turbid.deviationFactor : 1);
export const toxicMajorPenalty = (life: Life): number => (isPoisoned(life) ? -rules.critical.majorPenalty : 0);

/** 丹毒攻心時不能再服修為丹藥的原因；療傷與延壽不受限 */
export const whyCannotDose = (life: Life, effects: Effect[]): string | null =>
  (isPoisoned(life) && !isTolerant(life) && effects.some(({ type }) => type === 'cultivation') ? '丹毒攻心' : null);

/** 體質不受丹藥的原因：有的服什麼都沒用，有的只是不受療傷的丹藥 */
export function whyRefusesElixir(life: Life, effects: Effect[]): string | null {
  const { noPills, noHealPills } = traitsOf(life);
  return noPills || (noHealPills && effects.some(({ type }) => type === 'heal')) ? '體質不受此藥' : null;
}

/** 功法與體質對破境丹藥藥效的倍率 */
export const potencyOf = (life: Life): number =>
  [...activeArts(life).map(({ passive }) => passive), ...physiquePassives(life)].reduce((sum, { pillPotency = 0 }) => sum + pillPotency, 1);

/** 這枚丹藥會讓這名角色增加多少丹毒 */
export const toxicityFrom = (life: Life, amount: number): number => Math.round(amount * (traitsOf(life).toxicityGainFactor ?? 1) * (isTolerant(life) ? tolerant.factor : 1) * 10) / 10;

export function addToxicity(life: Life, amount: number): void {
  life.toxicity = Math.min(rules.max, life.toxicity + toxicityFrom(life, amount));
}

/** 打坐與靜養才會化去丹毒 */
export const decayPerMonth = (life: Life): number => rules.decayPerMonth * boonFactor(life, 'toxicityDecayFactor');

export function fadeToxicity(life: Life): void {
  life.toxicity = Math.max(0, life.toxicity - decayPerMonth(life));
}

/** 還要幾個月才能再服清毒散 */
export const antidoteWait = (life: Life): number => Math.max(0, life.antidoteAge - life.ageMonths);

export function whyCannotDetox(life: Life): string | null {
  if (life.training.antidotes < 1) return '沒有清毒散';
  if (life.toxicity <= 0) return '體內沒有丹毒';
  return antidoteWait(life) ? `${antidoteWait(life)} 個月後才能再服` : null;
}

/** 服下一份清毒散 */
export function takeAntidote(life: Life): void {
  const reason = whyCannotDetox(life);
  if (reason) throw new Error(reason);
  const before = life.toxicity;
  life.training.antidotes -= 1;
  life.antidoteAge = life.ageMonths + rules.antidoteWait;
  life.toxicity = Math.max(0, before - rules.antidote);
  addLog(life, `你以溫水送服清毒散，丹毒化去 ${Math.ceil(before - life.toxicity)}。`, 'good');
}

/** 丹毒帶進戰鬥的影響：藥煞之身流失氣血換取傷害，善毒的體質在開戰時把毒送給對手 */
export function toxicPassives(life: Life): Passive[] {
  const share = life.toxicity / rules.max;
  const stacks = venom.physiques.includes(life.physique ?? '') ? Math.floor(life.toxicity / venom.perStack) : 0;
  return [
    ...(bearsSha(life) && share > 0 ? [{ damage: sha.damage * share, sha: sha.bleed * share }] : []),
    ...(stacks ? [{ openingPoison: stacks }] : []),
    ...(poisonAttack(life) ? [{ stats: { attack: poisonAttack(life) } }] : []),
  ];
}

/** 給玩家看的丹毒，例如「42，濁氣積鬱：丹藥藥效七折」 */
export function describeToxicity(life: Life): string {
  const amount = Math.ceil(life.toxicity);
  if (bearsSha(life)) {
    const share = life.toxicity / rules.max;
    return share ? `${amount}，化為藥煞：傷害 +${percent(sha.damage * share)}，每回合流失 ${percent(sha.bleed * share)} 氣血` : '0';
  }
  if (transmutes(life)) return `${amount}，化毒：攻擊 +${percent(poisonAttack(life))}`;
  if (isPoisoned(life)) return `${amount}，丹毒攻心：${isTolerant(life) ? '' : '不能再服修為丹藥，'}大境界突破 -${percent(rules.critical.majorPenalty)}`;
  return isTurbid(life) ? `${amount}，濁氣積鬱：修為與破境丹藥剩 ${percent(rules.turbid.efficacy)} 藥效，較易走火入魔` : `${amount}`;
}
