import { byId, ranks, vaultRules, type Passive, type Regalia } from './data';
import { addLog } from './life';
import { realmIndex } from './stages';
import { isHome } from './training';
import type { Encounter, Life } from './types';

const { regalia: rules } = vaultRules.elder;
const ELDER = 3;

/** 目前請在身邊的鎮宗之寶 */
export const heldRegalia = (life: Life): Regalia | null => (life.sect?.regalia ? byId(rules.items, life.sect.regalia) : null);

export const regaliaPassive = (life: Life): Passive[] => [heldRegalia(life)?.passive ?? []].flat();

/** 只用在道標強敵與後期強敵；心魔戰另外處理，渡劫不能用 */
export const allowsRegalia = ({ kind }: Encounter): boolean => kind !== undefined && rules.kinds.includes(kind);

const usesKey = (life: Life): string => `regalia:${realmIndex(life.stage)}`;
export const regaliaLeft = (life: Life): number => Math.max(0, rules.perRealm - (life.training.uses[usesKey(life)] ?? 0));
export const regaliaPrice = (life: Life): number => rules.merit[realmIndex(life.stage)]!;

export function whyNoRegalia(life: Life, { minRealm = 0 }: Regalia): string | null {
  if (!isHome(life)) return '須回到自家山門';
  if (life.sect!.rank < ELDER) return `須為${ranks[ELDER]!.name}`;
  if (life.sect!.regalia) return '已請出一件';
  if (realmIndex(life.stage) < minRealm) return '化神後才用得上';
  if (!regaliaLeft(life)) return '此大境界不能再請';
  return life.sect!.merit < regaliaPrice(life) ? '貢獻不足' : null;
}

export function borrowRegalia(life: Life, id: string): void {
  const item = byId(rules.items, id);
  const reason = whyNoRegalia(life, item);
  if (reason) throw new Error(reason);
  const price = regaliaPrice(life);
  life.sect!.merit -= price;
  life.sect!.regalia = id;
  life.training.uses[usesKey(life)] = (life.training.uses[usesKey(life)] ?? 0) + 1;
  addLog(life, `你以 ${price} 貢獻請出${item.name}。${item.text}`, 'good');
}

/** 只管一場大戰，不論勝敗都會歸還 */
export function spendRegalia(life: Life): string[] {
  const item = heldRegalia(life);
  if (!item) return [];
  life.sect!.regalia = null;
  return [`${item.name}已歸還山門`];
}
