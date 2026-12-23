import { artElement } from './arts';
import { boonSum, type Boons } from './boons';
import { arts, byId, physiqueGrades, physiqueRules, physiques, routes, sects, skills, type Faction, type Passive, type Physique } from './data';
import { addChronicle, addLog, clampAttribute } from './life';
import { scalePassive } from './passive';
import type { Rng } from './rng';
import type { Life, Meta } from './types';

export const physiqueOf = (life: Life): Physique | null => (life.physique ? byId(physiques, life.physique) : null);

/** 目前的修行：主修功法決定屬性與正魔；沒有時，看排在最前面、有屬性的技法 */
function practiceOf(life: Life): { element: string | undefined; faction: Faction | undefined } {
  const { art, skills: equipped } = life.loadout;
  const main = art ? byId(arts, art) : undefined;
  return {
    element: (main && artElement(main)) ?? equipped.map((id) => byId(skills, id).element).find((id) => id !== 'none'),
    faction: main?.sect ? byId(sects, main.sect).faction : undefined,
  };
}

export function isMatched(life: Life, physique: Physique): boolean {
  const { element, faction } = practiceOf(life);
  return physique.routes.map((id) => byId(routes, id)).some((route) =>
    (!route.elements && !route.faction) || (element && route.elements?.includes(element)) || (faction && route.faction === faction));
}

/** 基礎效果，路線相合時放大 */
export function physiquePassive(life: Life): Passive | null {
  const physique = physiqueOf(life);
  return physique && scalePassive(physique.passive, isMatched(life, physique) ? physiqueRules.matchFactor : 1);
}

/** 體質在戰鬥中的所有被動：基礎效果、不放大的部分與一直生效的神通 */
export function physiquePassives(life: Life): Passive[] {
  const physique = physiqueOf(life);
  return physique ? [physiquePassive(life)!, physique.fixed, physique.trait?.passive].filter((passive) => passive !== undefined) : [];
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
export function drawPhysiques(rng: Rng, boons: Boons = {}, count = physiqueRules.choices + boonSum(boons, 'extraChoices')): string[] {
  const drawn: string[] = [];
  while (drawn.length < count) {
    const left = physiques.filter(({ id }) => !drawn.includes(id));
    const grade = rng.weighted(physiqueGrades.filter(({ id }) => left.some((p) => p.grade === id)), (grade) => gradeWeight(boons, grade));
    drawn.push(rng.pick(left.filter((p) => p.grade === grade.id)).id);
  }
  return drawn;
}

/** 下一次重抽的花費，不能再抽時為 null */
export const redrawCost = (life: Life): number | null =>
  life.physiqueDraw ? physiqueRules.redrawCosts[Math.max(0, life.physiqueDraw.redraws - boonSum(life, 'freeRedraws'))] ?? null : null;

/** 還能免費重抽幾次 */
export const freeRedrawsLeft = (life: Life): number =>
  life.physiqueDraw ? Math.max(0, physiqueRules.redrawCosts.filter((cost) => cost === 0).length + boonSum(life, 'freeRedraws') - life.physiqueDraw.redraws) : 0;

export function redrawPhysiques(life: Life, meta: Meta, rng: Rng): void {
  const cost = redrawCost(life);
  if (!life.physiqueDraw || cost === null) throw new Error('不能再重抽體質');
  if (cost > meta.points) throw new Error('輪迴點數不足');
  meta.points -= cost;
  life.physiqueDraw = { options: drawPhysiques(rng, life), redraws: life.physiqueDraw.redraws + 1 };
}

/** 選定這一世的體質，之後不能更換 */
export function choosePhysique(life: Life, id: string): void {
  if (!life.physiqueDraw?.options.includes(id)) throw new Error('不能選擇這種體質');
  const physique = byId(physiques, id);
  life.physique = id;
  life.physiqueDraw = null;
  // 只影響還沒過完的日子，中途覺醒也不會當場耗盡壽元
  life.lifespanMonths = life.ageMonths + Math.max(1, Math.round((life.lifespanMonths - life.ageMonths) * physiqueLifespan(life)));
  const { mood = 0 } = physique;
  life.attributes.mood = clampAttribute(life.attributes.mood + mood);
  life.birthMood = clampAttribute(life.birthMood + mood);
  addChronicle(life, `覺醒${physique.name}（${byId(physiqueGrades, physique.grade).name}）。`, 'milestone');
  addLog(life, `你覺醒了${physique.name}。${physique.lore}`, 'good');
}
