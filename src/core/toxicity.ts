import { activeArts } from './arts';
import { boonFactor, boonSum } from './boons';
import { elixirRules, type Passive } from './data';
import { physiqueOf, physiquePassives } from './physique';
import type { Life } from './types';

const { toxicity: rules, sha } = elixirRules;

/** 以藥煞之身化去丹毒的反噬 */
const bearsSha = (life: Life): boolean => boonSum(life, 'pillSha') > 0;

/** 服下丹藥能得到幾成藥效；丹毒愈重愈低 */
export function efficacyOf(life: Life): number {
  if (bearsSha(life)) return 1;
  return Math.max(rules.leastEfficacy, 1 - Math.max(0, life.toxicity - rules.harmless) * rules.lossPerPoint);
}

/** 功法與體質對療傷、破境丹藥藥效的倍率 */
export const potencyOf = (life: Life): number =>
  [...activeArts(life).map(({ passive }) => passive), ...physiquePassives(life)].reduce((sum, { pillPotency = 0 }) => sum + pillPotency, 1);

/** 這枚丹藥會讓這名角色增加多少丹毒 */
export const toxicityFrom = (life: Life, amount: number): number => amount * (physiqueOf(life)?.toxicityFactor ?? 1);

export function addToxicity(life: Life, amount: number): void {
  life.toxicity = Math.min(rules.max, life.toxicity + toxicityFrom(life, amount));
}

export const decayPerMonth = (life: Life): number => rules.decayPerMonth * boonFactor(life, 'toxicityDecayFactor');

export function fadeToxicity(life: Life): void {
  life.toxicity = Math.max(0, life.toxicity - decayPerMonth(life));
}

/** 服下一份清毒散，回傳化去多少丹毒 */
export function takeAntidote(life: Life): number {
  if (life.training.antidotes < 1) throw new Error('沒有清毒散');
  if (life.toxicity <= 0) throw new Error('體內沒有丹毒');
  const before = life.toxicity;
  life.training.antidotes -= 1;
  life.toxicity = Math.max(0, before - rules.antidote);
  return before - life.toxicity;
}

/** 丹毒化成的藥煞，帶進戰鬥 */
export function shaPassives(life: Life): Passive[] {
  const share = life.toxicity / rules.max;
  return bearsSha(life) && share > 0 ? [{ damage: sha.damage * share, sha: sha.bleed * share }] : [];
}

/** 給玩家看的丹毒，例如「42，丹藥只剩 88% 藥效」 */
export function describeToxicity(life: Life): string {
  const amount = Math.ceil(life.toxicity);
  if (bearsSha(life)) {
    const [passive] = shaPassives(life);
    return passive ? `${amount}，化為藥煞，傷害 +${Math.round(passive.damage! * 100)}%，每回合流失 ${(passive.sha! * 100).toFixed(1)}% 氣血` : '0';
  }
  const efficacy = efficacyOf(life);
  return efficacy < 1 ? `${amount}，丹藥只剩 ${Math.round(efficacy * 100)}% 藥效` : `${amount}`;
}
