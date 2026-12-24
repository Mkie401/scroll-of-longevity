import { inAbode } from './abode';
import { balance, byId, gearItems, gearRules, pills, realms, skills, texts, type Passive } from './data';
import { gainGear } from './gear';
import { isWorldly } from './keepsake';
import { addLog } from './life';
import { masteryPoints } from './mastery';
import { gainPill, takeOut } from './pills';
import type { Rng } from './rng';
import type { KeptItem, Life, LivingSave, Meta } from './types';

const rules = balance.chengyun;
export const COMPANION = '澄雲';
/** 結為道侶後的一次護道 */
const GUARD = 'cyGuardReady';

const has = (life: Life, flag: string): boolean => life.flags.includes(flag);

/** 結為道侶 */
export const isDaoMate = (life: Life): boolean => has(life, 'cyDaoMate');

/** 澄雲還能替你擋下一次劫難 */
export const hasCompanion = (life: Life): boolean => has(life, GUARD);

/** 澄雲出手一次 */
export function spendCompanion(life: Life): void {
  life.flags = life.flags.filter((flag) => flag !== GUARD);
}

/** 這一世帶在身上的《定界殘圖》 */
export const scrollOf = (life: Life): { name: string; passive: Passive } | null => (has(life, 'cyDomainScroll') ? rules.scroll : null);

/** 閉關出來，發現澄雲來過；每一種留字一世只見一次 */
export function leaveNote(life: Life, rng: Rng, months: number): void {
  if (!isDaoMate(life)) return;
  const flagOf = (index: number) => `cyNote:${index}`;
  const fresh = texts.chengyunSeclusionNotes.map((note, index) => ({ ...note, flag: flagOf(index) }))
    .filter(({ minYears, inAbode: home, flag }) => months >= minYears * 12 && (!home || inAbode(life)) && !has(life, flag));
  if (fresh.length === 0 || !rng.chance(rules.noteChance)) return;
  const { text, flag } = rng.pick(fresh);
  life.flags.push(flag);
  addLog(life, text, 'good');
}

/** 最多用到第幾個大境界，與裝備的品階相比；裝備止於古寶，更高境界的丹藥只比它略低 */
function pillTier(id: string): number {
  const { target } = byId(pills, id);
  const realm = target === 'major' ? realms.length - 1 : Math.max(0, realms.findIndex(({ id: name }) => name === target));
  return Math.min(realm, gearRules.tiers.length - 1) + realm / 100;
}

/** 身上最高階的裝備或破境丹，同階先取穿戴著的裝備；都沒有時取最熟練的一門流傳在外的技法 */
export function treasured(life: Life): KeptItem | null {
  const { worn, owned } = life.gear;
  const best = [
    ...owned.map((id) => ({ kind: 'gear' as const, id, score: byId(gearItems, id).tier + (Object.values(worn).includes(id) ? 0.5 : 0.25) })),
    ...life.pills.map((id) => ({ kind: 'pill' as const, id, score: pillTier(id) })),
  ].sort((a, b) => b.score - a.score)[0];
  if (best) return { kind: best.kind, id: best.id };
  const [skill] = life.knownSkills.filter((id) => isWorldly(byId(skills, id))).sort((a, b) => masteryPoints(life, b) - masteryPoints(life, a));
  return skill ? { kind: 'skill', id: skill } : null;
}

const nameOf = ({ kind, id }: KeptItem): string =>
  byId<{ id: string; name: string }>(kind === 'gear' ? gearItems : kind === 'pill' ? pills : skills, id).name;

/** 託澄雲保管一物到下一世。裝備與技法這一世照常使用，丹藥則當場交出去，免得又被服下 */
export function keepItem({ life, meta }: LivingSave): string | undefined {
  const item = treasured(life);
  if (!item) return undefined;
  meta.keptByPainter = item;
  const stored = item.kind === 'pill';
  if (stored) takeOut(life, life.pills, item.id, false);
  return (stored ? texts.chengyun.stored : texts.chengyun.kept).replace('{}', nameOf(item));
}

/** 取回上一世託付的東西；learn 由呼叫端提供，已經有了的回傳 null */
export function retrieveItem(life: Life, meta: Meta, learn: (id: string) => string): string | null | undefined {
  const item = meta.keptByPainter;
  if (!item) return undefined;
  meta.keptByPainter = null;
  switch (item.kind) {
    case 'gear': return life.gear.owned.includes(item.id) ? null : gainGear(life, byId(gearItems, item.id));
    case 'pill': return gainPill(life, byId(pills, item.id));
    case 'skill': return life.knownSkills.includes(item.id) ? null : learn(item.id);
  }
}
