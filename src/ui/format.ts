import type { Threat } from '../core/map';

/** 各地敵人相對於自己的難易 */
export const THREATS: Record<Threat, { mark: string; text: string }> = {
  trivial: { mark: '弱', text: '遠弱於你，所得有限' },
  easy: { mark: '易', text: '略弱於你' },
  even: { mark: '平', text: '與你相當' },
  hard: { mark: '險', text: '略強於你' },
  deadly: { mark: '凶', text: '遠強於你' },
};

const DIGITS = '零一二三四五六七八九';

/** 整數轉中文數字，到九千九百九十九萬為止 */
export function chineseNumber(value: number): string {
  if (value === 0) return '零';
  if (value >= 10_000) {
    const rest = value % 10_000;
    return `${chineseNumber(Math.floor(value / 10_000))}萬${rest ? `${rest < 1000 ? '零' : ''}${chineseNumber(rest).replace(/^十/, '一十')}` : ''}`;
  }
  const units = ['', '十', '百', '千'];
  const digits = String(value).split('').map(Number);
  let result = '';
  let pendingZero = false;
  digits.forEach((digit, index) => {
    if (digit === 0) {
      pendingZero = true;
      return;
    }
    if (pendingZero && result) result += '零';
    pendingZero = false;
    result += DIGITS[digit]! + units[digits.length - 1 - index]!;
  });
  return result.replace(/^一十/, '十');
}

export function ageYears(months: number): string {
  return `${chineseNumber(Math.floor(months / 12))}歲`;
}

/** 剩餘時間，例如「十二年三個月」 */
/** 六位數以上改以萬計，圓滿之前不進位 */
export const bigNumber = (value: number): string => (value < 100_000 ? String(Math.floor(value)) : `${(Math.floor(value / 1000) / 10).toFixed(1)} 萬`);

export function duration(months: number): string {
  const years = Math.floor(months / 12);
  // 上千年的光陰，不再計較幾個月
  const rest = years < 1000 ? months % 12 : 0;
  const count = (value: number) => (value === 2 ? '兩' : chineseNumber(value));
  if (years === 0) return `${count(rest)}個月`;
  return `${count(years)}年${rest ? `${count(rest)}個月` : ''}`;
}

export function worldDate(months: number): string {
  const year = Math.floor(months / 12) + 1;
  const month = (months % 12) + 1;
  const yearName = year === 1 ? '元' : chineseNumber(year);
  const monthName = month === 1 ? '正' : chineseNumber(month);
  return `天衍${yearName}年 ${monthName}月`;
}

export function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

/** 保留小數的比例，例如 0.25% */
export function finePercent(value: number): string {
  return `${Number((value * 100).toFixed(2))}%`;
}
