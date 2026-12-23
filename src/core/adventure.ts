import { adventures, balance, byId, type Adventure, type Choice, type Occasion, type Outcome } from './data';
import { addChronicle, addLog } from './life';
import { locationOf } from './map';
import { fitsSect, sectOf } from './sect';
import { boonFactor } from './boons';
import { applyEffects, scaleStones } from './rewards';
import type { Rng } from './rng';
import type { LivingSave } from './types';

/** 奇遇的結果，供畫面顯示 */
export interface Story {
  name: string;
  text: string;
  notes: string[];
}

/** 奇遇發生的場合；打坐時另記已經連續坐了幾個月 */
export interface Setting {
  during?: Occasion;
  satMonths?: number;
}

export function isEligible({ life, meta }: LivingSave, adventure: Adventure, { during = 'travel', satMonths = 0 }: Setting = {}): boolean {
  const { kind, region } = locationOf(life);
  const has = (flag: string) => life.flags.includes(flag);
  return (
    (adventure.during ?? 'travel') === during &&
    (adventure.kinds?.includes(kind) ?? true) &&
    (adventure.regions?.includes(region) ?? true) &&
    satMonths >= (adventure.minSitMonths ?? 0) &&
    (adventure.repeat || !life.adventures.includes(adventure.id)) &&
    (!adventure.locations || adventure.locations.includes(life.location)) &&
    life.stage >= (adventure.minStage ?? 0) &&
    life.stage <= (adventure.maxStage ?? Infinity) &&
    fitsSect(life, adventure) &&
    // 在別人的山門打坐，不會遇到自家宗門的事
    (kind !== 'sect' || !adventure.sect || sectOf(life)?.location === life.location) &&
    life.ageMonths >= (adventure.minAge ?? 0) * 12 &&
    meta.lives >= (adventure.minLives ?? 0) &&
    (adventure.flags ?? []).every(has) &&
    !(adventure.without ?? []).some(has) &&
    (!adventure.anyFlags || adventure.anyFlags.some(has))
  );
}

/** 抽出一段奇遇並記入跨世圖鑑，可限定類別。沒有選項的日常小奇遇當場結算。 */
export function meetAdventure(save: LivingSave, rng: Rng, category?: string, setting?: Setting): Story | undefined {
  const { life, meta } = save;
  const demonic = boonFactor(life, 'demonicFactor');
  const pool = adventures.filter((a) => (!category || a.category === category) && isEligible(save, a, setting));
  if (pool.length === 0) return undefined;
  const adventure = rng.weighted(
    pool,
    (a) => a.weight * (a.demonic ? demonic : 1),
  );
  if (!life.adventures.includes(adventure.id)) life.adventures.push(adventure.id);
  if (!meta.adventuresSeen.includes(adventure.id)) meta.adventuresSeen.push(adventure.id);
  if (adventure.outcomes) return resolve(save, rng, adventure, adventure.outcomes).story;
  life.adventure = adventure.id;
  return undefined;
}

export function choiceCost(save: LivingSave, choice: Choice): number {
  return scaleStones(save.life, choice.stones ?? 0);
}

export function chooseOption(save: LivingSave, rng: Rng, index: number): { story: Story; died: boolean } {
  const { life } = save;
  if (!life.adventure) throw new Error('眼前沒有奇遇');
  const adventure = byId(adventures, life.adventure);
  const choice = adventure.choices?.[index];
  if (!choice) throw new Error('沒有這個選項');
  const cost = choiceCost(save, choice);
  if (cost > life.stones) throw new Error('靈石不足');
  life.stones -= cost;
  life.adventure = null;
  addChronicle(life, `${locationOf(life).name}，${adventure.name}：${choice.label}。`);
  return resolve(save, rng, adventure, choice.outcomes, cost ? [`靈石 -${cost}`] : []);
}

function resolve(
  save: LivingSave, rng: Rng, adventure: Adventure, outcomes: Outcome[], paid: string[] = [],
): { story: Story; died: boolean } {
  const { life } = save;
  // 屬性越高，對應的好結果越容易出現
  const outcome = rng.weighted(outcomes, ({ weight = 1, favors }) =>
    weight * (favors ? Math.max(0.1, 1 + (life.attributes[favors] - 5) * balance.adventure.favorPerPoint) : 1));
  const { notes, died } = applyEffects(save, rng, outcome.effects);
  const story = { name: adventure.name, text: outcome.text, notes: [...paid, ...notes] };
  addLog(life, `${outcome.text}${story.notes.length ? `${story.notes.join('，')}。` : ''}`);
  return { story, died };
}
