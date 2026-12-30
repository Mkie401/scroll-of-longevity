import { boonFactor } from './boons';
import { passMonth } from './heaven';
import { balance, texts } from './data';
import { gatherCloud } from './storm';
import { customOf, isHome } from './training';
import { relicSum } from './relic-effects';
import { addChronicle, addLog, addCultivation, cultivationMultiplier, isFull, remainingMonths, sittingGain, traitsOf } from './life';
import type { Rng } from './rng';
import { realmOf } from './stages';
import { fadeToxicity } from './toxicity';
import type { Life, LivingSave } from './types';

export type Activity = 'sit' | 'rest' | 'seclusion' | 'travel' | 'burden';

/** 噬道之體太久沒有取勝，便反過來吃自己；閉關的日子不算 */
function starve(life: Life, activity: Activity): void {
  const { hungerMonthsLimit: limit, hungerMonthlyCultivationLoss: loss = 0, hungerMonthlyLifespanYearsLoss: years = 0 } = traitsOf(life);
  if (!limit || activity === 'seclusion') return;
  life.bodyState.hungry += 1;
  if (life.bodyState.hungry === limit + 1) addLog(life, texts.starving, 'bad');
  if (life.bodyState.hungry <= limit) return;
  life.cultivation *= 1 - loss;
  life.lifespanMonths -= Math.round(years * 12);
}

/** 長明燈芯：壽元耗盡時再燃幾年，每世一次 */
function relight(life: Life): boolean {
  const years = relicSum(life, 'wickYears');
  if (!years || life.relicState.wick !== 'unlit') return false;
  life.relicState.wick = 'lit';
  life.lifespanMonths = life.ageMonths + years * 12;
  addLog(life, texts.wickLit.replace('{}', String(years)), 'bad');
  addChronicle(life, '壽元已盡，長明燈芯替你又燃了起來。', 'milestone');
  return true;
}

/** 推進一個月。所有會花時間的行動都經過這裡，回傳壽元是否已盡。burden 是負重打坐，修為乘上 sitFactor，也不算沉澱。 */
export function advanceMonth(save: LivingSave, rng: Rng, activity: Activity, sitFactor = 1): boolean {
  const { life } = save;
  if (activity === 'sit' && isFull(life)) life.settledMonths += 1;
  const gain =
    activity === 'sit' || activity === 'burden'
      ? sittingGain(life) * sitFactor
      : realmOf(life.stage).passiveGain * cultivationMultiplier(life);
  const { variance: spread, luckPerPoint } = balance.cultivation;
  if (gain > 0) {
    addCultivation(life, gain * rng.vary(spread, (life.attributes.luck - 5) * luckPerPoint));
  }

  // 連坐的加成看在同一處坐了多久，一上路就斷了
  if (activity === 'sit') life.relicState.satMonths += 1;
  if (activity === 'travel') life.relicState.satMonths = 0;
  starve(life, activity);
  passMonth(life, rng, activity === 'sit' || activity === 'burden');
  gatherCloud(life, rng, activity);

  const { art } = life.loadout;
  if (art) life.artMonths[art] = (life.artMonths[art] ?? 0) + boonFactor(life, 'masteryFactor');

  life.ageMonths += 1;
  save.worldMonths += 1;
  if (activity === 'sit' || activity === 'burden' || activity === 'rest') fadeToxicity(life);

  life.training.tempered = life.training.tempered.flatMap((item) => (item.monthsLeft > 1 ? [{ ...item, monthsLeft: item.monthsLeft - 1 }] : []));

  const resting = activity === 'rest';
  const mending = isHome(life) ? customOf(life)?.meridianRest ?? 1 : 1;
  life.afflictions = life.afflictions.filter((affliction) => {
    if (affliction.monthsLeft !== undefined) {
      // 靜養加倍恢復負面狀態，但不縮短壽元大損帶來的短暫增益
      affliction.monthsLeft -= resting && affliction.id === 'unsettled' ? 2 : 1;
      return affliction.monthsLeft > 0;
    }
    if (affliction.restMonthsLeft !== undefined && resting) {
      affliction.restMonthsLeft -= affliction.id === 'meridian' ? mending : 1;
      return affliction.restMonthsLeft > 0;
    }
    return true;
  });

  const remaining = remainingMonths(life);
  if (!life.lifespanWarned && remaining > 0 && remaining <= balance.lifespanWarningYears * 12) {
    life.lifespanWarned = true;
    addLog(life, texts.lifespanWarning, 'bad');
  }
  return remaining <= 0 && !relight(life);
}
