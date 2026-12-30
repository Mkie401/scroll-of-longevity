import { achievements, byId, shopItems, type ShopItem } from './data';
import type { Meta } from './types';

type Wallet = Pick<Meta, 'achievements' | 'shop'>;

/** 某件商品買到第幾級，沒買為 0 */
export const shopLevel = ({ shop }: Pick<Meta, 'shop'>, id: ShopItem['id']): number => shop[id] ?? 0;

/** 剩下的成就點：達成的成就給的，扣掉買過的。舊存檔已達成的因此自動補發 */
export function achievementPoints(meta: Wallet): number {
  const earned = achievements.reduce((sum, { id, points }) => sum + (meta.achievements.includes(id) ? points : 0), 0);
  const spent = shopItems.reduce((sum, { id, prices }) => sum + prices.slice(0, shopLevel(meta, id)).reduce((a, b) => a + b, 0), 0);
  return earned - spent;
}

/** 下一級的價格，買滿為 null */
export const shopPrice = (meta: Pick<Meta, 'shop'>, { id, prices }: ShopItem): number | null => prices[shopLevel(meta, id)] ?? null;

export function buyShopItem(meta: Meta, id: string): void {
  const item = byId<ShopItem>(shopItems, id);
  const price = shopPrice(meta, item);
  if (price === null) throw new Error('已經買滿了');
  if (price > achievementPoints(meta)) throw new Error('成就點不足');
  meta.shop[item.id] = shopLevel(meta, item.id) + 1;
}
