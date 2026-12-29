/** 隨身飾品才有的戰鬥被動，由 battle.ts 判讀 */
export interface RelicPassive {
  /** 斷鋒墜：沒有暴擊的攻擊存劍意，存滿 need 分後，下一次攻擊技法必定暴擊 */
  edge?: { need: number };
  /** 星砂漏：第 round 回合開始時，所有技法冷卻歸零 */
  hourglass?: { round: number };
  /** 護心鱗：單次攻擊超過氣血上限 above 的部分減去 cut，每場 times 次 */
  scale?: { above: number; cut: number; times: number };
  /** 鎮魂小印：第一次將要受控或被封技時免去，並封住對手一門技法幾回合 */
  rebuke?: { rounds: number };
  /** 定海砂：每幾回合開始時洗去一種負面狀態 */
  calm?: { every: number };
  /** 成對．劍歸：砂漏倒轉時劍意存滿 */
  swordReturn?: boolean;
  /** 成對．風平浪靜：護心鱗擋下重擊時洗去一種負面狀態 */
  calmSea?: boolean;
}

/** 飾品在戰鬥之外的規則。同一項由多件或成對效果提供時相加 */
export interface RelicRules {
  /** 每坐滿一段長坐，修為獲得增加的比例與上限；被打斷時留下的比例 */
  streakBonus?: number;
  streakMax?: number;
  streakKept?: number;
  /** 溢出的修為存下的比例，與最多存到當前一階的幾成 */
  pearlShare?: number;
  pearlCap?: number;
  /** 壽元耗盡後再燃幾年，與期間的突破成功率 */
  wickYears?: number;
  wickBonus?: number;
  /** 心魔戰落敗後能再戰幾場、再戰時自己的氣血比例，與勝後增加的心境 */
  demonRetries?: number;
  retryHealth?: number;
  retryMood?: number;
  /** 羅盤所指的奇遇，權重增加幾倍 */
  compassWeight?: number;
  /** 每個大境界能不付代價離開死鬥幾次、奇遇能重來幾次 */
  bells?: number;
  coins?: number;
  /** 靠鈴聲避開死鬥後，立刻遇上羅盤所指的奇遇 */
  chase?: number;
  /** 一步回到自家山門或洞府 */
  homeward?: number;
  /** 投胎時帶上前一世剩下的靈石 */
  purseShare?: number;
  purseCap?: number;
  /** 能抄下對手的一門技法，與留到下一世 */
  slip?: number;
  slipKept?: number;
  /** 突破失敗時免去一次走火入魔 */
  deviationWard?: number;
  /** 壽元剩不到 duskShare 時，修為獲得增加的比例 */
  duskCultivation?: number;
  duskShare?: number;
}
