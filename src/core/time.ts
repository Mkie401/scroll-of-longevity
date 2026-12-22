import { balance, texts } from './data';
import { addLog, cultivationMultiplier, monthlyGain, remainingMonths } from './life';
import type { Rng } from './rng';
import { realmOf, requiredCultivation } from './stages';
import type { LivingSave } from './types';

export type Activity = 'sit' | 'rest' | 'seclusion';

/** 上下浮動的隨機倍率；運氣高於 5 較常取高值，低於 5 較常取低值。 */
function variance(rng: Rng, luck: number): number {
  const { variance: spread, luckPerPoint } = balance.cultivation;
  const roll = rng.range(-spread, spread);
  const bias = (luck - 5) * luckPerPoint;
  if (!rng.chance(Math.abs(bias))) return 1 + roll;
  const other = rng.range(-spread, spread);
  return 1 + (bias > 0 ? Math.max(roll, other) : Math.min(roll, other));
}

/** 推進一個月。所有會花時間的行動都經過這裡，回傳壽元是否已盡。 */
export function advanceMonth(save: LivingSave, rng: Rng, activity: Activity): boolean {
  const { life } = save;
  const gain =
    activity === 'sit'
      ? monthlyGain(life)
      : realmOf(life.stage).passiveGain * cultivationMultiplier(life);
  if (gain > 0) {
    life.cultivation = Math.min(
      requiredCultivation(life.stage),
      life.cultivation + gain * variance(rng, life.attributes.luck),
    );
  }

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
