import type { Asking } from './data';

/** 秘境最深處三位守關者的打法，由 battle.ts 判讀 */
export interface Warden {
  /** 無影城主：平時是幻影，每 every 回合現出真身一回合。幻影有 elude 的機會讓攻擊落空，真身受到的攻擊多 bare */
  phantom?: { every: number; elude: number; bare: number; fade: string; show: string };
  /** 夢主：前 rounds 回合沉睡不出手，受到的攻擊減去 guard；睡著時失去 stir 比例的氣血就提早醒。醒來先出 blow 這一招 */
  slumber?: { rounds: number; guard: number; stir: number; breath: string; wake: string; startle: string; blow: Asking['answer'] };
  /** 滅燈人：每 every 回合吹滅對手的燈，那一回合的攻擊會落空。燈火全滿時的機率是 miss[0]，見底時是 miss[1] */
  snuff?: { every: number; miss: [number, number]; text: string };
  /** 魔蛟：淵底的蝕靈煞氣，開戰時換成同名的被動 */
  murk?: { drain: number; thin: number };
}

/** 燈被吹滅時攻擊落空的機率；light 為剩餘燈火的比例 */
export const dimness = ({ miss: [least, most] }: NonNullable<Warden['snuff']>, light = 0): number => most - (most - least) * Math.min(1, Math.max(0, light));
