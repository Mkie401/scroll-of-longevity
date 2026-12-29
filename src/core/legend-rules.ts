import type { Asking } from './data';

/** 後期強敵的專屬規則。強敵、向老祖學來的看家本領與嵌進裝備的獸核共用同一套，由 battle.ts 判讀 */
export interface LegendPassive {
  /** 悔棋：回合結束時氣血低於 under，把雙方的氣血與靈力退回 rounds 回合前，每場 times 次 */
  undo?: { times: number; rounds: number; under: number };
  /** 賒帳：前 rounds 回合受的傷逐筆記下，之後每回合奉還一筆的 ratio；idle 為記帳時不出手 */
  ledger?: { rounds: number; ratio: number; idle?: boolean };
  /** 借法：開戰時借走對手最強的技法施展一次，並讓它 rounds 回合內無法使用 */
  borrow?: { rounds: number };
  /** 吞舟：每 every 回合吞掉雙方的護盾、增益、負面狀態與召喚物；own 為只吞對自己有利的部分 */
  engulf?: { every: number; own?: boolean };
  /** 九首：氣血每去掉 1/count 就斷一首，速度各加 speed，每 every 首讓技法冷卻少一回合；lose 為同時少一招 */
  heads?: { count: number; speed: number; every: number; lose?: boolean };
  /** 負天：第 at 回合結束時對手還站著，奪去他剩餘氣血的 ratio；沒寫 ratio 則當場落敗 */
  crush?: { at: number; ratio?: number };
  /** 從不出手 */
  shell?: boolean;
  /** 數雷：每 every 回合，這段期間造成傷害較低的一方損失氣血上限的 power */
  tally?: { every: number; power: number };
  /** 半步：倒下後再站起來一次，只出這一招 */
  lastStand?: Asking['answer'];
  /** 天痕破綻：認定自己的第一道劫雷落空 */
  sidestep?: boolean;
}

/** 整條規則都在開戰時就算定，奪不走 */
export const LEGEND_KEYS: (keyof LegendPassive)[] = ['undo', 'ledger', 'borrow', 'engulf', 'heads', 'crush', 'shell', 'tally', 'lastStand', 'sidestep'];
