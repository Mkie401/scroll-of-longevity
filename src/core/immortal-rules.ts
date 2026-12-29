/** 仙體解封後得到的戰鬥能力，由 battle.ts 判讀；數值寫在 immortal.json */
export interface ImmortalPassive {
  /** 對手每場施放的第一門技法落空 */
  eludeFirst?: boolean;
  /** 同一門技法第二次起打中時，減去的傷害比例 */
  temperedBone?: number;
  /** 承受的傷害累積到最大氣血的 full，便把其中的 share 一次打回去 */
  swallow?: { full: number; share: number };
  /** 開戰時封住對手最強的技法幾回合 */
  hush?: number;
  /** 剋制本命第一種靈根的屬性（特殊靈根為同屬性）傷不了人，反而依這個比例化為回復 */
  counterflow?: number;
  /** 殘界法則不落在自己身上 */
  lawless?: boolean;
  /** 對手展不開領域，且開戰後幾回合不受負面狀態影響 */
  returned?: { rounds: number };
}
