import { begin, isEligible, meetAdventure, type Story } from './adventure';
import { addBond, circleOf, fillNames, isAround, mentorOf, visitWait } from './circle';
import { adventures, byId, sectRules } from './data';
import { addLog } from './life';
import { stirUsurper } from './demonic';
import { stirCliff } from './discipline';
import { stirTithe } from './tithe';
import { hasForgotten } from './heaven-rules';
import { applyEffects } from './rewards';
import type { Rng } from './rng';
import { sectOf } from './sect';
import { requireHall } from './sect-hall';
import { advanceMonth } from './time';
import { isHome } from './training';
import type { CircleRole, Life, LivingSave } from './types';

const CHOOSE_MENTOR = 'chooseMentor';

/** 拜師的奇遇，有些宗門有自己的一套 */
const mentorStory = (life: Life): string => sectOf(life)?.mentorStory ?? CHOOSE_MENTOR;

/** 在自家山門度過幾個月後，三人組的事可能找上門。還沒拜師的一定先拜師；門規與奪位的事排在他們前面 */
export function stirCircle(save: LivingSave, rng: Rng, months: number): Story | undefined {
  const { life } = save;
  if (stirCliff(save, rng, months) || stirTithe(life, months) || stirUsurper(life, rng, months)) return undefined;
  const circle = circleOf(life);
  if (!circle || !isHome(life) || life.encounter || life.adventure || life.delve) return undefined;
  if (!mentorOf(life)) return begin(save, rng, byId(adventures, mentorStory(life)));
  // 有人已經不認得你，這些人之間的事就接不下去
  if ((['mentor', 'rival', 'elder'] as const).some((who) => hasForgotten(life, who))) return undefined;
  const { monthlyChance, gapMonths } = sectRules.circle;
  if (life.ageMonths - circle.lastMet < gapMonths || !adventures.some((a) => isEligible(save, a, { during: 'circle' }))) return undefined;
  if (!rng.chance(1 - (1 - monthlyChance) ** months)) return undefined;
  circle.lastMet = life.ageMonths;
  return meetAdventure(save, rng, undefined, { during: 'circle' });
}

export function whyCannotVisit(save: LivingSave, who: CircleRole): string | null {
  const { life } = save;
  if (!isHome(life)) return '須回到自家山門';
  if (!isAround(life, who)) return '人已不在';
  if (hasForgotten(life, who)) return '已不認得你';
  return visitWait(life, who) ? '不久前才去過' : null;
}

/** 探望三人組其中一位，回傳壽元是否在途中耗盡 */
export function visit(save: LivingSave, rng: Rng, who: CircleRole): boolean {
  const { life } = save;
  requireHall(life);
  const reason = whyCannotVisit(save, who);
  if (reason) throw new Error(reason);
  const rules = sectRules.circle.visit;
  for (let i = 0; i < rules.months; i++) {
    if (advanceMonth(save, rng, 'travel')) return true;
  }
  circleOf(life)!.visited[who] = life.ageMonths;
  const mentor = who === 'mentor' ? mentorOf(life) : null;
  const { text, effects } = { ...rules[mentor ?? (who as 'rival' | 'elder')], ...(mentor && sectOf(life)?.circleVisit?.[mentor]) };
  const notes = [...applyEffects(save, rng, effects).notes, addBond(life, who, rules.bond)].filter(Boolean);
  addLog(life, `${fillNames(life, text)}${notes.length ? `${notes.join('，')}。` : ''}`, 'good');
  return false;
}
