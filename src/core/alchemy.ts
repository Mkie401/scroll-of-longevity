import { boonFactor, boonSum } from './boons';
import { addToCollection } from './collection';
import { facilityLevel, facilityValue, inAbode } from './abode';
import { activeArts } from './arts';
import { abodeRules, byId, elixirRules, elixirs, origins, pills, texts, type Effect, type Elixir, type Recipe } from './data';
import { addLog } from './life';
import { describePill, gainPill, isPillUseful, superbCount, takeOut, takePill } from './pills';
import { applyEffects, gainMedicine, inflict, scaleStones, whyUseless } from './rewards';
import type { Rng } from './rng';
import { advanceMonth } from './time';
import { addToxicity, efficacyOf, whyRefusesElixir } from './toxicity';
import { isHome } from './training';
import type { Life, LivingSave } from './types';
import { percent } from './numbers';

const { recipes, brewing, sectFurnace } = abodeRules;

/** 丹毒與品質影響後的實際藥效；只影響修為，療傷與延壽不變 */
export function doseOf(life: Life, effects: Effect[], superb = false): Effect[] {
  const factor = efficacyOf(life) * (superb ? elixirRules.superb : 1);
  return effects.map((effect) => (effect.type === 'cultivation' ? { ...effect, months: effect.months * factor } : effect));
}

/** 服下一枚丹藥：先看當下的藥效，再累積丹毒 */
export function takeElixir(save: LivingSave, rng: Rng, { id, effects, toxicity }: Elixir, superb = false): string[] {
  const { life } = save;
  // 坊市的丹藥買下當場服用，不會收在身上
  addToCollection(save.meta, 'pills', [id]);
  const dose = doseOf(life, effects, superb);
  takePill(life);
  if (!superb) addToxicity(life, toxicity);
  return applyEffects(save, rng, dose).notes;
}

/** 收著的丹藥出自丹爐，丹毒比市售的輕 */
export const homemade = (elixir: Elixir): Elixir => ({ ...elixir, toxicity: Math.round(elixir.toxicity * elixirRules.homemade) });

/** 現在不能服用這枚收著的丹藥的原因 */
export function whyCannotTake(life: Life, id: string): string | null {
  if (!life.medicines.includes(id)) return '沒有這種丹藥';
  return whyRefusesElixir(life, byId(elixirs, id).effects) ?? whyUseless(life, byId(elixirs, id).effects);
}

export function takeMedicine(save: LivingSave, rng: Rng, id: string): void {
  const { life } = save;
  const reason = whyCannotTake(life, id);
  if (reason) throw new Error(reason);
  const elixir = homemade(byId(elixirs, id));
  const superb = takeOut(life, life.medicines, id);
  addLog(life, `你服下${superb ? '極品' : ''}${elixir.name}。${takeElixir(save, rng, elixir, superb).join('，')}。`, 'good');
}

/** 煉成的丹藥 */
export function productOf({ id, kind }: Recipe): Pick<Elixir, 'name' | 'color' | 'description' | 'toxicity'> {
  if (kind === 'medicine') return homemade(byId(elixirs, id));
  const pill = byId(pills, id);
  return { ...pill, description: describePill(pill) };
}

/** 眼前能用的丹爐相當於幾級：洞府的丹房，或自家宗門依階級開放的；都沒有時為 null */
export function furnaceLevel(life: Life): number | null {
  if (inAbode(life)) return facilityLevel(life, 'furnace') || null;
  return isHome(life) ? sectFurnace[life.sect!.rank]! : null;
}

export function brewRate(life: Life, { rate }: Recipe, ingredient = false): number {
  const art = activeArts(life).reduce((sum, { passive }) => sum + (passive.brewing ?? 0), 0);
  const total = rate + facilityValue(life, 'furnace') + (life.attributes.insight - 5) * brewing.insightPerPoint + art + boonSum(life, 'brewBonus')
    + (brewing.gifted.includes(life.physique ?? '') ? brewing.physique : 0) + (byId(origins, life.originId).brewing ?? 0)
    + (ingredient ? brewing.ingredient.rate : 0);
  return Math.min(brewing.maxRate, Math.max(brewing.minRate, total));
}

/** 煉出極品的機率，包含在成功率之內 */
export const superbRate = (life: Life, recipe: Recipe, ingredient = false): number =>
  brewRate(life, recipe, ingredient) * brewing.superbShare * boonFactor(life, 'superbFactor') * (ingredient ? brewing.ingredient.superbFactor : 1);

/** 開爐的花費，隨大境界放大 */
export const brewCost = (life: Life, { stones }: Recipe): number => scaleStones(life, stones);

/** 丹爐等級不夠、手上也沒有丹方 */
export const isBeyond = (life: Life, { id, level }: Recipe): boolean => (furnaceLevel(life) ?? 0) < level && !life.recipes.includes(id);

export function whyCannotBrew(life: Life, recipe: Recipe): string | null {
  if (furnaceLevel(life) === null) return '這裡沒有丹爐';
  if (isBeyond(life, recipe)) return `須 ${recipe.level} 級丹房或丹方`;
  if (recipe.kind === 'pill' && !isPillUseful(life, byId(pills, recipe.id))) return '這一世已用不上';
  return brewCost(life, recipe) > life.stones ? '靈石不足' : null;
}

/** 收下煉成的丹藥 */
function collect(life: Life, { id, kind }: Recipe, superb: boolean): string {
  if (superb) life.superb.push(id);
  return kind === 'pill' ? gainPill(life, byId(pills, id)) : gainMedicine(life, byId(elixirs, id));
}

/** 開一爐丹，成敗都要花去靈石與時間，回傳壽元是否在途中耗盡 */
export function brew(save: LivingSave, rng: Rng, id: string, ingredient = false): boolean {
  const { life } = save;
  const recipe = byId(recipes, id);
  const reason = whyCannotBrew(life, recipe);
  if (reason) throw new Error(reason);
  if (ingredient && life.ingredients < 1) throw new Error('沒有靈材');
  const [rate, finest] = [brewRate(life, recipe, ingredient), superbRate(life, recipe, ingredient)];
  life.stones -= brewCost(life, recipe);
  if (ingredient) life.ingredients -= 1;
  for (let i = 0; i < recipe.months; i++) if (advanceMonth(save, rng, 'travel')) return true;

  const { name } = productOf(recipe);
  const roll = rng.next();
  if (roll >= rate) {
    const { mishap } = brewing;
    let harm: string | undefined;
    // 離煉成愈遠，失手愈重
    if (roll >= 1 - (1 - rate) * mishap.injuryShare) harm = inflict(save, rng, mishap.injury);
    if (!harm) {
      addToxicity(life, mishap.toxicity);
      harm = '丹煙入體，丹毒加重';
    }
    addLog(life, `${rng.pick(texts.brewFailure)}這一爐${name}炸了。${harm}。`, 'bad');
    return false;
  }
  const superb = roll < finest;
  const [gain] = Array.from({ length: recipe.batch }, () => collect(life, recipe, superb));
  const notes = [`${superb ? '極品成丹！' : ''}${gain}`, recipe.batch > 1 && `共 ${recipe.batch} 枚`, superb && `藥效 ${percent(elixirRules.superb)}，不留丹毒`];
  const { rare } = brewing;
  if (superb && recipe.level >= rare.fromLevel && isPillUseful(life, byId(pills, rare.id)) && rng.chance(rare.chance)) notes.push(`爐底另凝出一枚丹：${gainPill(life, byId(pills, rare.id))}`);
  addLog(life, `${rng.pick(superb ? texts.brewSuperb : texts.brewSuccess)}${notes.filter(Boolean).join('，')}。`, 'good');
  return false;
}

/** 收著的丹藥中有幾枚極品，給玩家看 */
export const superbNote = (life: Life, id: string): string => (superbCount(life, id) ? `，其中極品 ${superbCount(life, id)} 枚` : '');
