import { percent } from './numbers';

/** 本命道途才有的戰鬥被動 */
export interface WayPassive {
  /** 每場頭幾次劍屬性技法不耗靈力 */
  freeSwords?: number;
  /** 第一回合的攻擊無視防禦的比例 */
  openingPierce?: number;
  /** 氣血低於 balance.battle.wounded 時，受到的攻擊傷害減少的比例 */
  grit?: number;
  /** 開戰時護盾相當於最大氣血的比例 */
  openingShield?: number;
  /** 每場一次，靈力低於 balance.battle.lowQi 時回復的比例 */
  wellspring?: number;
  /** 灼燒、寒氣與中毒每回合傷害的加成 */
  ailmentDamage?: number;
  /** 對手每有一種負面狀態時的傷害加成 */
  exploit?: number;
}

export const describeWay = (passive: WayPassive): string[] => [
  passive.freeSwords && `每場頭 ${passive.freeSwords} 次劍屬性技法不耗靈力`,
  passive.openingPierce && `第一回合的攻擊無視 ${percent(passive.openingPierce)} 防禦`,
  passive.grit && `氣血低於一半時，受到的攻擊傷害 -${percent(passive.grit)}`,
  passive.openingShield && `開戰時得到最大氣血 ${percent(passive.openingShield)} 的護盾`,
  passive.wellspring && `每場頭一次靈力低於兩成時，回復 ${percent(passive.wellspring)} 靈力`,
  passive.ailmentDamage && `灼燒、寒氣與中毒的傷害 +${percent(passive.ailmentDamage)}`,
  passive.exploit && `對手每有一種負面狀態，傷害 +${percent(passive.exploit)}`,
].filter((text): text is string => Boolean(text));
