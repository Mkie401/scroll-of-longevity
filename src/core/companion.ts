import type { Fighter } from './battle';
import { balance, byId, domains, gearItems, gearRules, laws as allLaws, pills, realms, texts } from './data';
import { gainGear } from './gear';
import { gainPill, takeOut } from './pills';
import type { Rng } from './rng';
import type { KeptItem, Life, LivingSave, Meta } from './types';

export const COMPANION = '澄雲';
/** 結為道侶後的一次護道 */
const GUARD = 'cyGuardReady';
/** 帶在身上的《定界殘圖》 */
const SCROLL = 'cyDomainScroll';

const has = (life: Life, flag: string): boolean => life.flags.includes(flag);

/** 結為道侶 */
export const isDaoMate = (life: Life): boolean => has(life, 'cyDaoMate');

/** 澄雲還能替你擋下一次劫難 */
export const hasCompanion = (life: Life): boolean => has(life, GUARD);

/** 澄雲出手一次 */
export function spendCompanion(life: Life): void {
  life.flags = life.flags.filter((flag) => flag !== GUARD);
}

/** 這一世還帶著《定界殘圖》 */
export const hasScroll = (life: Life): boolean => has(life, SCROLL);

/** 殘圖用過一次就毀了 */
export function spendScroll(life: Life): void {
  life.flags = life.flags.filter((flag) => flag !== SCROLL);
}

type Field = Pick<Fighter, 'domain' | 'laws'>;

/** 展開殘圖後的戰場：抹平敵方領域，沒有領域才抵消一條法則。用不上時為 null */
export function unfoldScroll(life: Life, { domain, laws = [] }: Field): { field: Field; erased: string; text: string } | null {
  if (!hasScroll(life)) return null;
  const [law, ...rest] = laws;
  if (!domain && !law) return null;
  const { name } = domain ? byId(domains, domain) : byId(allLaws, law!);
  const { scrollDomain, scrollLaw } = texts.chengyun;
  return { field: { laws: domain ? laws : rest }, erased: name, text: (domain ? scrollDomain : scrollLaw).replace('{}', name) };
}

/** 久坐出關時，發現澄雲來過；沒來就回傳 undefined */
export const seclusionNote = (life: Life, rng: Rng): string | undefined =>
  (isDaoMate(life) && rng.chance(balance.chengyun.noteChance) ? rng.pick(texts.chengyunSeclusionNotes) : undefined);

/** 最多用到第幾個大境界，與裝備的品階相比；裝備止於古寶，更高境界的丹藥只比它略低 */
function pillTier(id: string): number {
  const { target } = byId(pills, id);
  const realm = target === 'major' ? realms.length - 1 : Math.max(0, realms.findIndex(({ id: name }) => name === target));
  return Math.min(realm, gearRules.tiers.length - 1) + realm / 100;
}

/** 身上最高階的裝備或破境丹，同階先取穿戴著的裝備 */
export function treasured(life: Life): KeptItem | null {
  const { worn, owned } = life.gear;
  const best = [
    ...owned.map((id) => ({ kind: 'gear' as const, id, score: byId(gearItems, id).tier + (Object.values(worn).includes(id) ? 0.5 : 0.25) })),
    ...life.pills.map((id) => ({ kind: 'pill' as const, id, score: pillTier(id) })),
  ].sort((a, b) => b.score - a.score)[0];
  return best ? { kind: best.kind, id: best.id } : null;
}

const nameOf = ({ kind, id }: KeptItem): string =>
  byId<{ id: string; name: string }>(kind === 'gear' ? gearItems : pills, id).name;

/** 託澄雲保管一物到下一世。裝備這一世照常使用，丹藥則當場交出去，免得又被服下 */
export function keepItem({ life, meta }: LivingSave): string | undefined {
  const item = treasured(life);
  if (!item) return undefined;
  meta.keptByPainter = item;
  const stored = item.kind === 'pill';
  if (stored) takeOut(life, life.pills, item.id, false);
  return (stored ? texts.chengyun.stored : texts.chengyun.kept).replace('{}', nameOf(item));
}

/** 取回上一世託付的東西；沒有託付過是 undefined，裝備已經有了則是 null */
export function retrieveItem(life: Life, meta: Meta): string | null | undefined {
  const item = meta.keptByPainter;
  if (!item) return undefined;
  meta.keptByPainter = null;
  if (item.kind === 'pill') return gainPill(life, byId(pills, item.id));
  return life.gear.owned.includes(item.id) ? null : gainGear(life, byId(gearItems, item.id));
}
