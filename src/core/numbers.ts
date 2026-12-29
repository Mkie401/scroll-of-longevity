/** 畫面與日誌的數字一律不寫小數（使用者決定）；這裡只管顯示，不影響規則裡的實際數值 */

/** 四捨五入到整數；乘法留下的極小誤差先去掉，免得 14.5 變成 14.499 而捨去 */
export const whole = (value: number): number => Math.round(Number(value.toFixed(6)));

/** 比例與倍率都寫成百分比，例如 0.25 是 25%，1.3 倍是 130% */
export const percent = (value: number): string => `${whole(value * 100)}%`;

/** 帶正負號的比例，例如 +25% */
export const signedPercent = (value: number): string => `${value > 0 ? '+' : '-'}${percent(Math.abs(value))}`;

/** 還沒滿就不能顯示成滿的累積量，無條件捨去 */
export const tally = (value: number): number => Math.floor(Number(value.toFixed(6)));
