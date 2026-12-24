import type { Plight } from './data';

/** 功法的雙道統、主輔共鳴與失傳功法才有的戰鬥被動 */
export interface ArtPassive {
  /** 冷卻長的技法無視防禦的比例 */
  heavyPierce?: number;
  /** 自身防禦、神識化為攻擊或防禦的比例 */
  defenseAttack?: number;
  spiritDefense?: number;
  /** 溢出的回復化為護盾，上限為最大氣血的比例 */
  overflow?: number;
  /** 自身回復氣血時，以這個比例化為木屬性反震 */
  healStrike?: number;
  /** 自身回復氣血時，對方已有的毒增加的層數 */
  healPoison?: number;
  /** 連擊技法每一段比前一段提高的傷害 */
  swell?: number;
  /** 技法每命中一段回復的靈力比例 */
  qiOnHit?: number;
  /** 同一門技法的灼燒可以不斷疊加 */
  burnStack?: boolean;
  /** 每回合結束自身被灼去的氣血比例，不會致命 */
  selfBurn?: number;
  /** 對方身上每有一層灼燒，對自己造成的攻擊傷害減少的比例 */
  burnGuard?: number;
  /** 對方身陷這些處境時的傷害加成 */
  preyOn?: Partial<Record<Plight, number>>;
  /** 對方受控時，吸取所造成傷害的比例 */
  harvest?: number;
  /** 受擊時反震自身防禦的比例 */
  counter?: number;
  /** 單段的劍屬性技法無視防禦的比例 */
  singleSword?: number;
  pursuitCritical?: boolean;
  /** 連擊技法的每一段各自判定追擊 */
  pursuitEach?: boolean;
  /** 追擊之後再追一劍的機率 */
  pursuitChain?: number;
  /** 追擊命中後附上的灼燒 */
  pursuitBurn?: { power: number; rounds: number };
  /** 連續使用同一屬性技法時的傷害加成 */
  focus?: number;
  /** 技法命中後令對方麻痺的機率；comboParalyze 只看連擊技法的最後一段 */
  paralyze?: number;
  comboParalyze?: number;
  /** 氣血低於 under 時的減傷 */
  lastGuard?: { under: number; guard: number };
  /** 召喚物命中後附上的灼燒，與傷害化為主人回復的比例 */
  minionBurn?: { power: number; rounds: number };
  minionLeech?: number;
  /** 神識傷害的吸血 */
  soulLeech?: number;
  /** 氣血每低一成增加的吸血 */
  leechFury?: number;
  /** 氣血低於 under 時免疫控制 */
  steadyBelow?: { under: number };
  /** 下的毒無法被淨化或轉走 */
  stubbornPoison?: boolean;
  /** 對方因毒損失的氣血化為回復的比例 */
  poisonLeech?: number;
  /** 身上有護盾、護身或減傷時，攻擊加上自身防禦的比例 */
  bulwark?: number;
  /** 神識高於對方時，控制與削弱延長一回合的機率 */
  linger?: number;
  /** 對方同時身負灼燒與寒氣（或減速）時，持續傷害的加成 */
  frostfire?: number;
  /** 召喚物倒下或以氣血施法時，自身與召喚物回復的比例 */
  bloodForge?: number;
  /** 第一回合自損的氣血比例，不會致命 */
  openingBleed?: number;
  /** 每空一個技法欄位，普通攻擊增加的威力與無視的防禦；again 是全空時第二擊的威力比例 */
  simplicity?: { power: number; ignoreDefense: number; again: number };
  /** 直接傷害延後幾回合才結算的比例 */
  debt?: { ratio: number; rounds: number };
  /** 固定後手；出手時附帶這回合所受傷害的比例，並回復靈力 */
  yielding?: { echo: number; qi: number };
  /** 靈力低於 under 時增傷減傷；歸零後普通攻擊增加的威力與無視的防禦 */
  drought?: { under: number; damage: number; guard: number; power: number; ignoreDefense: number };
  /** 每回合擲卦；perLuck 是每點運氣增加的暴擊與閃避 */
  augury?: { perLuck: number; lucky: number; ill: number; power: number; harm: number };
  /** 取對方一項屬性補足自身，並映回負面狀態 */
  mirror?: { ratio: number; chance: number };
}
