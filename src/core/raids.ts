import { begin } from './adventure';
import { addRenown, fillNames } from './circle';
import { adventures, byId, gearRules, raidRules, sects, type HuntWay } from './data';
import { addFeud, addInfamy, isDemonic } from './demonic';
import { ELDER } from './duty';
import { rollGear } from './gear';
import { addChronicle, addLog } from './life';
import { newcomer } from './names';
import { gatekeeper } from './raid-rules';
import { applyEffects, scaleStones } from './rewards';
import type { Rng } from './rng';
import { rivalsOf, sectOf } from './sect';
import { requireHall } from './sect-hall';
import { realmIndex } from './stages';
import { advanceMonth } from './time';
import type { Encounter, Life, LivingSave, Mark } from './types';

const { list, siege: rules } = raidRules;
const wordsOf = (notes: (string | undefined)[]): string[] => notes.filter((note): note is string => Boolean(note));

/** 只有魔宗長老能做這兩件事 */
export const canRaid = (life: Life): boolean => isDemonic(life) && life.sect!.rank >= ELDER;

function requireElder(life: Life): void {
  requireHall(life);
  if (!canRaid(life)) throw new Error('須為魔宗長老');
}

/** 還有幾個月才換榜；還沒揭過是 0 */
export const listWait = ({ raids, ageMonths }: Life): number =>
  (raids.listedAt < 0 ? 0 : Math.max(0, raids.listedAt + list.refreshYears * 12 - ageMonths));

export const markTier = ({ tier }: Mark) => byId(list.marks, tier);

/** 揭下新榜：三個人由弱到強，身上的東西當場就看得到 */
export function postList(life: Life, rng: Rng): void {
  requireElder(life);
  if (listWait(life)) throw new Error('還沒到換榜的時候');
  const titles = [...list.titles];
  life.raids.listedAt = life.ageMonths;
  life.raids.marks = list.marks.map((tier) => {
    const [title] = titles.splice(rng.int(0, titles.length - 1), 1);
    return {
      tier: tier.id, sect: rng.pick(rivalsOf(sectOf(life)!)).id, name: `「${title}」${newcomer(life, rng)}`, gone: false,
      gear: rollGear(life, rng, undefined, tier.better || tier.finer, tier.finer ? Math.min(realmIndex(life.stage) + 1, gearRules.tiers.length - 1) : undefined)?.id ?? null,
    };
  });
  addLog(life, list.openText);
}

export const wayCost = (life: Life, { stones = 0 }: HuntWay): number => scaleStones(life, stones);

/** 榜上的人，依手法調整強弱；供事前估算勝算 */
export function quarryOf(life: Life, mark: Mark, way: HuntWay, spotted = false): Encounter {
  return {
    enemyId: byId(sects, mark.sect).disciple, stage: life.stage, strength: markTier(mark).strength * (spotted ? 1 : way.foeStrength ?? 1),
    deadly: true, kind: 'quarry', name: mark.name,
    ...(spotted ? way.ownHealth && { ownHealth: way.ownHealth } : way.foeHealth && { foeHealth: way.foeHealth }),
  };
}

/** 親自下手，回傳壽元是否在途中耗盡 */
export function pursueMark(save: LivingSave, rng: Rng, index: number, id: string): boolean {
  const { life } = save;
  requireElder(life);
  const mark = life.raids.marks[index];
  if (!mark || mark.gone) throw new Error('榜上沒有這個人');
  const way = byId(list.ways, id);
  const cost = wayCost(life, way);
  if (cost > life.stones) throw new Error('靈石不足');
  life.stones -= cost;
  for (let i = 0; i < list.months; i++) {
    if (advanceMonth(save, rng, 'travel')) return true;
  }
  const spotted = rng.chance(way.spotted ?? 0);
  life.raids.chasing = { index, way: id };
  life.encounter = quarryOf(life, mark, way, spotted);
  addLog(life, `${way.text}${spotted ? way.spottedText : ''}`.replaceAll('{target}', mark.name), 'bad');
  return false;
}

function strike(life: Life): { mark: Mark; way: HuntWay } {
  const { marks, chasing } = life.raids;
  const mark = marks[chasing!.index]!;
  mark.gone = true;
  life.raids.chasing = null;
  return { mark, way: byId(list.ways, chasing!.way) };
}

/** 得手：他身上的東西歸你，他的宗門必定記仇 */
export function claimMark(save: LivingSave, rng: Rng): string[] {
  const { life } = save;
  const { mark, way } = strike(life);
  const { months, stones, infamy, pill } = markTier(mark);
  addLog(life, list.winText.replace('{target}', mark.name), 'good');
  addChronicle(life, `劃去獵名榜上的${byId(sects, mark.sect).name}${mark.name}。`, 'milestone');
  return wordsOf([
    ...applyEffects(save, rng, [
      { type: 'cultivation', months }, { type: 'stones', value: stones },
      // 揭榜後才得到同一件的，gear 會自動折成靈石
      ...(mark.gear ? [{ type: 'gear' as const, id: mark.gear }] : []), ...(pill ? [{ type: 'pill' as const, major: true }] : []),
    ]).notes,
    addInfamy(life, infamy), addRenown(life, way.renown ?? 0), addFeud(life, rng, mark.sect),
  ]);
}

/** 沒能得手，這個人從此躲了起來 */
export const loseMark = (life: Life): string => list.goneText.replace('{target}', strike(life).mark.name);

export const siegeWait = ({ raids, ageMonths }: Life): number =>
  (raids.lastSiege < 0 ? 0 : Math.max(0, raids.lastSiege + rules.cooldownYears * 12 - ageMonths));

/** 帶人攻打一處正派別院，回傳壽元是否在途中耗盡 */
export function startSiege(save: LivingSave, rng: Rng): boolean {
  const { life } = save;
  requireElder(life);
  if (siegeWait(life)) throw new Error('底下的人還沒養好傷');
  for (let i = 0; i < rules.months; i++) {
    if (advanceMonth(save, rng, 'travel')) return true;
  }
  life.raids.lastSiege = life.ageMonths;
  life.raids.siege = { sect: rng.pick(rivalsOf(sectOf(life)!)).id, wins: 0, health: 1 };
  life.encounter = gatekeeper(life);
  addLog(life, fillNames(life, rules.openText), 'bad');
  return false;
}

/** 打贏一場：喘口氣，決定再往裡走還是帶著東西撤 */
export function breachGate(save: LivingSave, rng: Rng, remaining: number): string[] {
  const { life } = save;
  const siege = life.raids.siege!;
  siege.wins += 1;
  siege.health = Math.min(1, remaining + rules.recover);
  const first = siege.wins === 1;
  if (first) life.raids.grudge = { sect: siege.sect, until: life.ageMonths + rules.aftermathYears * 12 };
  begin(save, rng, byId(adventures, `siege${siege.wins}`));
  return first ? [fillNames(life, rules.raidedText)] : [];
}
