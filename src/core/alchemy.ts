import { facilityLevel, facilityValue, inAbode } from './abode';
import { activeArts } from './arts';
import { abodeRules, byId, elixirs, pills, texts, type Effect, type Elixir, type Recipe } from './data';
import { addLog } from './life';
import { describePill, gainPill, isPillUseful, takePill } from './pills';
import { applyEffects, gainMedicine, scaleStones, whyUseless } from './rewards';
import type { Rng } from './rng';
import { advanceMonth } from './time';
import { addToxicity, efficacyOf, potencyOf } from './toxicity';
import type { Life, LivingSave } from './types';

const { recipes, brewing } = abodeRules;

/** 丹毒與體質影響後的實際藥效；延壽丹一世只有一枚，不打折 */
export function doseOf(life: Life, effects: Effect[]): Effect[] {
  const efficacy = efficacyOf(life);
  return effects.map((effect) => {
    if (effect.type === 'cultivation') return { ...effect, months: effect.months * efficacy };
    return effect.type === 'heal' ? { ...effect, power: efficacy * potencyOf(life) } : effect;
  });
}

/** 服下一枚丹藥：先看當下的藥效，再累積丹毒 */
export function takeElixir(save: LivingSave, rng: Rng, elixir: Elixir): string[] {
  const { life } = save;
  const effects = doseOf(life, elixir.effects);
  takePill(life);
  addToxicity(life, elixir.toxicity);
  return applyEffects(save, rng, effects).notes;
}

/** 現在服用收著的丹藥有沒有用 */
export function whyCannotTake(life: Life, id: string): string | null {
  if (!life.medicines.includes(id)) return '沒有這種丹藥';
  return whyUseless(life, byId(elixirs, id).effects);
}

export function takeMedicine(save: LivingSave, rng: Rng, id: string): void {
  const { life } = save;
  const reason = whyCannotTake(life, id);
  if (reason) throw new Error(reason);
  life.medicines.splice(life.medicines.indexOf(id), 1);
  const elixir = byId(elixirs, id);
  addLog(life, `你服下${elixir.name}。${takeElixir(save, rng, elixir).join('，')}。`, 'good');
}

/** 煉成的丹藥 */
export const productOf = ({ id, kind }: Recipe) => {
  const { name, color, lore } = byId<{ id: string; name: string; color: string; lore: string }>(kind === 'pill' ? pills : elixirs, id);
  return { name, color, lore, description: kind === 'pill' ? describePill(byId(pills, id)) : byId(elixirs, id).description };
};

export function brewRate(life: Life, { rate }: Recipe): number {
  const skill = activeArts(life).reduce((sum, { passive }) => sum + (passive.brewing ?? 0), 0);
  const total = rate + facilityValue(life, 'furnace') + (life.attributes.insight - 5) * brewing.insightPerPoint + skill;
  return Math.min(brewing.maxRate, Math.max(brewing.minRate, total));
}

/** 開爐的花費，隨大境界放大 */
export const brewCost = (life: Life, { stones }: Recipe): number => scaleStones(life, stones);

export function whyCannotBrew(life: Life, recipe: Recipe): string | null {
  if (!inAbode(life)) return '須身在洞府';
  if (facilityLevel(life, 'furnace') < recipe.level) return `丹房須達 ${recipe.level} 級`;
  if (recipe.kind === 'pill' && !isPillUseful(life, byId(pills, recipe.id))) return '這一世已用不上';
  return brewCost(life, recipe) > life.stones ? '靈石不足' : null;
}

/** 開一爐丹，成敗都要花去靈石與時間，回傳壽元是否在途中耗盡 */
export function brew(save: LivingSave, rng: Rng, id: string): boolean {
  const { life } = save;
  const recipe = byId(recipes, id);
  const reason = whyCannotBrew(life, recipe);
  if (reason) throw new Error(reason);
  const rate = brewRate(life, recipe);
  life.stones -= brewCost(life, recipe);
  for (let i = 0; i < recipe.months; i++) if (advanceMonth(save, rng, 'travel')) return true;
  if (!rng.chance(rate)) {
    addLog(life, `${rng.pick(texts.brewFailure)}這一爐${productOf(recipe).name}沒有煉成。`, 'bad');
    return false;
  }
  const gains = Array.from({ length: recipe.batch }, () => (recipe.kind === 'pill' ? gainPill(life, byId(pills, id)) : gainMedicine(life, byId(elixirs, id))));
  addLog(life, `${rng.pick(texts.brewSuccess)}${gains[0]}${gains.length > 1 ? `，共 ${gains.length} 枚` : ''}。`, 'good');
  return false;
}
