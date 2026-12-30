/** 後期體修兩門功法的戰鬥被動：燃血的《沸血訣》與長身的《巨靈真身》 */
export interface BodyPassive {
  /** 每回合開始燒去 burn 氣血換一層沸血，每層攻擊提高 attack，最多 max 層；氣血會低於 floor 時停燒 */
  boil?: {
    burn: number; attack: number; max: number; floor: number;
    /** 沸騰（疊滿）之後，普通攻擊第二下的威力 */
    again: number;
    /** 沸騰之後，單段的體修技法拆成幾段，每段威力均分 */
    split?: number;
    /** 為功法與技法燒掉的氣血，有多少化為護身的血焰；護盾最多為最大氣血的 cap */
    flame?: number;
    cap?: number;
    /** 燃盡此身的期間不受殘界法則影響 */
    unbound?: boolean;
  };
  /** 出手命中與挨打各積一分，每 grown 分身形長高一重，最多 tiers 重；身形長起來就不能閃避 */
  colossus?: {
    grown: number; tiers: number;
    /** 每一重提高的攻擊與減傷 */
    attack: number; guard: number;
    /** 第一重起，普通攻擊與體修技法掃到對方每個召喚物的傷害比例 */
    sweep: number;
    /** 第三重撐破對方的領域 */
    tear?: boolean;
    /** 第三重出手時先震碎對方的護持 */
    crush?: boolean;
    /** 開戰時就有的重數；tiers 與 start 不隨輔修折算 */
    start?: number;
  };
}

/** 兩門後期體修技法才有的效果 */
export type BodyEffect =
  /** 氣血燒到只剩 1，接下來 rounds 回合不會倒下，攻擊提高 attack，另依燒掉的氣血比例再提高 blood；期滿還沒分出勝負便落敗 */
  | { type: 'burnout'; rounds: number; attack: number; blood: number }
  /** 用掉全部身形，每一重化為 power 的威力 */
  | { type: 'collapse'; power: number; ignoreDefense: number };

/** 第二重起不受控制，第三重能撐破領域 */
export const STEADY_TIER = 2;
export const TEARING_TIER = 3;
