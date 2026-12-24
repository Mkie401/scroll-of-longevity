import { balance, byId, clueEntries, clues, sects, type Clue } from './data';
import { addChronicle, isRootless, traitsOf } from './life';
import type { Rng } from './rng';
import type { Life, LivingSave, Meta } from './types';

/** 記下一條線索。跨世只算一次，已經有的回傳 undefined */
export function gainClue({ life, meta }: Pick<LivingSave, 'life' | 'meta'>, id: string): string | undefined {
  const { name } = byId(clueEntries, id);
  if (meta.clues.includes(id)) return undefined;
  meta.clues.push(id);
  life.clues.push(id);
  addChronicle(life, `得到主線線索「${name}」。`, 'milestone');
  return `得到主線線索「${name}」，此世結算 +${balance.points.clue} 點`;
}

/** 線索是否完整；拆開的要每一片都到手 */
export const isComplete = (meta: Meta, { id, fragments }: Clue): boolean =>
  (fragments ?? [{ id }]).every((piece) => meta.clues.includes(piece.id));

/** 突破時可能想通的線索 */
export function clueFromBreakthrough(life: Life, meta: Meta, rng: Rng): string | undefined {
  const faction = life.sect && byId(sects, life.sect.id).faction;
  const fits = (rootless = false) => clues.find(({ id, breakthrough: when }) =>
    when?.stage === life.stage && Boolean(when.rootless) === rootless && (!when.faction || when.faction === faction) && !meta.clues.includes(id));
  // 沒有借過靈氣的人，走到這一步自然看得見
  const own = isRootless(life) && fits(true);
  if (own) return own.id;
  const found = fits();
  return found && rng.chance(balance.clues.breakthroughChance * (traitsOf(life).clueBreakthroughFactor ?? 1)) ? found.id : undefined;
}
