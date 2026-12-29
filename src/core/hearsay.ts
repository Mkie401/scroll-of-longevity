import { adventureCategories, adventures, hearsay, type Adventure } from './data';

/** 見聞收錄的奇遇；人物劇情另成一冊，暫停的不列入 */
export const recorded = adventures.filter(({ category, paused }) => category !== 'story' && !paused);

/** 每一類奇遇各成一冊 */
export const recordedCategories = adventureCategories.filter(({ id }) => id !== 'story');

/** 見聞跨世保留，當時的人名已不可考，一律換成通用的稱呼；少數句子另有合用的說法 */
export function recall({ id, text, outcomes }: Adventure): string {
  return (text ?? outcomes?.[0]?.text ?? '')
    .replace(/\{(\w+)\}/g, (_, key: string) => hearsay.fits[id]?.[key] ?? hearsay.names[key] ?? '');
}
