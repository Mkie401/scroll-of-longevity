import { boonFactor } from './boons';
import { balance, texts } from './data';
import { addLog, cultivationMultiplier, isFull, remainingMonths, requirementOf, sittingGain } from './life';
import type { Rng } from './rng';
import { realmOf } from './stages';
import type { LivingSave } from './types';

export type Activity = 'sit' | 'rest' | 'seclusion' | 'travel';

/** 推進一個月。所有會花時間的行動都經過這裡，回傳壽元是否已盡。 */
export function advanceMonth(save: LivingSave, rng: Rng, activity: Activity): boolean {
  const { life } = save;
  if (activity === 'sit' && isFull(life)) life.settledMonths += 1;
  const gain =
    activity === 'sit'
      ? sittingGain(life)
      : realmOf(life.stage).passiveGain * cultivationMultiplier(life);
  const { variance: spread, luckPerPoint } = balance.cultivation;
  if (gain > 0) {
    life.cultivation = Math.min(
      requirementOf(life),
      life.cultivation + gain * rng.vary(spread, (life.attributes.luck - 5) * luckPerPoint),
    );
  }

  const { art } = life.loadout;
  if (art) life.artMonths[art] = (life.artMonths[art] ?? 0) + boonFactor(life, 'masteryFactor');

  life.ageMonths += 1;
  save.worldMonths += 1;

  const resting = activity === 'rest';
  life.afflictions = life.afflictions.filter((affliction) => {
    if (affliction.monthsLeft !== undefined) {
      // 靜養加倍恢復負面狀態，但不縮短壽元大損帶來的短暫增益
      affliction.monthsLeft -= resting && affliction.id === 'unsettled' ? 2 : 1;
      return affliction.monthsLeft > 0;
    }
    if (affliction.restMonthsLeft !== undefined && resting) {
      affliction.restMonthsLeft -= 1;
      return affliction.restMonthsLeft > 0;
    }
    return true;
  });

  const remaining = remainingMonths(life);
  if (!life.lifespanWarned && remaining > 0 && remaining <= balance.lifespanWarningYears * 12) {
    life.lifespanWarned = true;
    addLog(life, texts.lifespanWarning, 'bad');
  }
  return remaining <= 0;
}
