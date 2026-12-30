import { shopLevel } from './achievement-shop';
import { artElement, canUseSkill, skillSlots } from './arts';
import { boonSum, type Boons } from './boons';
import { arts, balance, byId, gradedPhysiques, physiqueGrades, physiqueRules, physiques, routes, skills, type Innate, type Passive, type Physique } from './data';
import { bareHands } from './gear';
import { IMMORTAL, isImmortal, powersOf, sealBody } from './immortal';
import { addChronicle, addLog, bodyOf, clampAttribute, remainingMonths } from './life';
import { scalePassive } from './passive';
import { masterCopied } from './relic-effects';
import type { Rng } from './rng';
import type { AttributeId, BodyState, Life, Meta } from './types';

export const physiqueOf = (life: Life): Physique | null => bodyOf(life);

/** 品階的名稱；仙體不分品階 */
export const gradeName = ({ grade }: Physique): string => physiqueGrades.find(({ id }) => id === grade)?.name ?? '無品級';

export const freshBody = (): BodyState => ({ hungry: 0, devoured: 0, rewound: 0, overcame: false, inherited: null, unsealed: 0, sealedRoots: [], powers: [], reaped: { realm: -1, used: 0 }, shedRealm: -1, secondDomain: null });

/** 目前的修行：主修功法決定屬性與宗門；沒有時，看排在最前面、有屬性的技法 */
function practiceOf(life: Life): { element?: string; sect?: string } {
  const { art, skills: equipped } = life.loadout;
  const main = art ? byId(arts, art) : undefined;
  return {
    element: (main && artElement(main)) ?? equipped.map((id) => byId(skills, id).element).find((id) => id !== 'none'),
    sect: main?.sect,
  };
}

export function isMatched(life: Life, physique: Physique): boolean {
  const { element, sect } = practiceOf(life);
  return physique.routes.map((id) => byId(routes, id)).some(({ elements, sects }) => (element && elements.includes(element)) || (sect && sects.includes(sect)));
}

/** 基礎效果，路線相合時放大 */
export function physiquePassive(life: Life): Passive | null {
  const physique = physiqueOf(life);
  return physique && scalePassive(physique.passive, isMatched(life, physique) ? physiqueRules.matchFactor : 1);
}

/** 體質在戰鬥中的所有被動：基礎效果，以及不隨路線放大的代價與神通 */
export function physiquePassives(life: Life): Passive[] {
  const physique = physiqueOf(life);
  return physique ? [physiquePassive(life)!, ...physique.fixed, ...powersOf(life).flatMap(({ passive }) => passive ?? [])] : [];
}

/** 燃命決戰要獻出的月數；體質沒有這種神通，或餘下的壽元不夠時為 null */
export function offerCost(life: Life): number | null {
  const vow = physiqueOf(life)?.vow;
  if (!vow) return null;
  const cost = Math.max(vow.minYears * 12, Math.floor(remainingMonths(life) * vow.ratio));
  return cost < remainingMonths(life) ? cost : null;
}

/** 獻出壽元，傳回這一戰的神通 */
export function offerLifespan(life: Life): Innate {
  const cost = offerCost(life);
  if (cost === null) throw new Error('不能燃命');
  life.lifespanMonths -= cost;
  return physiqueOf(life)!.vow!.innate;
}

export const physiqueLifespan = (life: Life): number => physiqueOf(life)?.lifespanFactor ?? 1;

/** 各品階的權重；輪迴樹提高靈體以外的 */
const gradeWeight = (boons: Boons, { id, weight }: { id: string; weight: number }): number => (id === 'spirit' ? weight : weight * (1 + boonSum(boons, 'highPhysique')));

/** 抽一次時各品階的機率 */
export function physiqueOdds(life: Life): { name: string; chance: number }[] {
  const total = physiqueGrades.reduce((sum, grade) => sum + gradeWeight(life, grade), 0);
  return physiqueGrades.map((grade) => ({ name: grade.name, chance: gradeWeight(life, grade) / total }));
}

/** 抽出幾種互不相同的體質：先定品階，再從該品階中挑一種 */
export function drawPhysiques(rng: Rng, boons: Boons = {}, count = physiqueRules.choices + boonSum(boons, 'extraChoices'), kept: string[] = []): string[] {
  const drawn = [...kept];
  while (drawn.length < count) {
    const left = gradedPhysiques.filter(({ id }) => !drawn.includes(id));
    const grade = rng.weighted(physiqueGrades.filter(({ id }) => left.some((p) => p.grade === id)), (grade) => gradeWeight(boons, grade));
    drawn.push(rng.pick(left.filter((p) => p.grade === grade.id)).id);
  }
  return drawn;
}

type Shelf = Pick<Meta, 'shop'>;

/** 輪迴樹與成就商店多給的免費次數 */
const extraRedraws = (life: Life, meta: Shelf): number => boonSum(life, 'freeRedraws') + shopLevel(meta, 'physique');

/** 下一次重抽的花費，不能再抽時為 null */
export const redrawCost = (life: Life, meta: Shelf): number | null =>
  life.physiqueDraw ? physiqueRules.redrawCosts[Math.max(0, life.physiqueDraw.redraws - extraRedraws(life, meta))] ?? null : null;

/** 還能免費重抽幾次 */
export const freeRedrawsLeft = (life: Life, meta: Shelf): number =>
  life.physiqueDraw ? Math.max(0, physiqueRules.redrawCosts.filter((cost) => cost === 0).length + extraRedraws(life, meta) - life.physiqueDraw.redraws) : 0;

/** 重抽；keep 是「留一換二」要留住的那一種 */
export function redrawPhysiques(life: Life, meta: Meta, rng: Rng, keep?: string): void {
  const cost = redrawCost(life, meta);
  if (!life.physiqueDraw || cost === null) throw new Error('不能再重抽體質');
  if (cost > meta.points) throw new Error('輪迴點數不足');
  if (keep !== undefined && !canKeep(life, meta, keep)) throw new Error('不能留住這種體質');
  meta.points -= cost;
  // 仙體抽不出來，已經遇上的也不會因為重抽而錯過
  const met = life.physiqueDraw.options.filter((id) => id === IMMORTAL);
  life.physiqueDraw = { options: [...drawPhysiques(rng, life, undefined, keep ? [keep] : []), ...met], redraws: life.physiqueDraw.redraws + 1 };
}

/** 能不能留住某一種再重抽；仙體本來就不會因重抽而錯過 */
export const canKeep = (life: Life, meta: Shelf, id: string): boolean =>
  shopLevel(meta, 'keep') > 0 && id !== IMMORTAL && (life.physiqueDraw?.options.includes(id) ?? false);

/** 選定這一世的體質，之後不能更換 */
export function choosePhysique(life: Life, id: string, meta: Pick<Meta, 'lastSkill'>): void {
  if (!life.physiqueDraw?.options.includes(id)) throw new Error('不能選擇這種體質');
  const physique = byId(physiques, id);
  life.physique = id;
  life.physiqueDraw = null;
  // 只影響還沒過完的日子，中途覺醒也不會當場耗盡壽元
  life.lifespanMonths = life.ageMonths + Math.max(1, Math.round((life.lifespanMonths - life.ageMonths) * physiqueLifespan(life)));
  const { initAttributes = {}, luckLock, inheritTopSkill, noGear } = physique.traits;
  for (const [attribute, value] of Object.entries(initAttributes)) life.attributes[attribute as AttributeId] = clampAttribute(life.attributes[attribute as AttributeId] + value);
  life.birthMood = clampAttribute(life.birthMood + (initAttributes.mood ?? 0));
  if (noGear) life.gear.worn = bareHands().worn;
  if (luckLock) life.attributes.luck = luckLock;
  addChronicle(life, `覺醒${physique.name}（${gradeName(physique)}）。`, 'milestone');
  addLog(life, `你覺醒了${physique.name}。${physique.lore}`, 'good');
  if (inheritTopSkill && meta.lastSkill) inherit(life, meta.lastSkill);
  if (isImmortal(life)) sealBody(life);
}

/** 上一世最熟練的技法還留在掌心：不拘靈根都能施展，也不從一重練起 */
function inherit(life: Life, id: string): void {
  const { name } = byId(skills, id);
  masterCopied(life, id);
  life.bodyState.inherited = id;
  if (!life.knownSkills.includes(id)) life.knownSkills.push(id);
  life.mastery[id] = Math.max(life.mastery[id] ?? 0, balance.mastery.levels[1]!.need);
  if (!life.loadout.skills.includes(id) && life.loadout.skills.length < skillSlots(life) && canUseSkill(life, byId(skills, id))) life.loadout.skills.push(id);
  addLog(life, `上一世練得最熟的「${name}」還留在手上，已是二重。`, 'good');
}
