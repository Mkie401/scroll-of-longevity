import { BEAST_FRONT } from './beasts';
import type { Point } from './camera';
import type { EffectStyle } from './palette';
import { FIGURE_SCALE, type PoseName } from './rig';
import * as schools from './schools';
import type { Actor, Stage } from './stage';

/** 出招共用的身法：近身、揮劍與連發 */

/** 血條依命中段數逐步下降：傳入目前已結算的比例 */
export type Land = (ratio: number) => void;

/** 近身出招時手或兵刃搆得到的距離；異獸以自己的頭爪迎上去 */
const REACH = { bare: 72, armed: 106, claw: 22 };
const frontOf = ({ look }: Actor): number => (look.feature === 'human' || look.feature === 'masked' ? 0 : BEAST_FRONT[look.feature]);
const reachOf = (actor: Actor, target: Actor): number => {
  const front = frontOf(actor);
  const reach = front ? front + REACH.claw : actor.weapon ? REACH.armed : REACH.bare;
  return (reach * actor.look.scale + (frontOf(target) * 0.8 + 10) * target.look.scale) * FIGURE_SCALE;
};
export const isBeast = (actor: Actor): boolean => frontOf(actor) > 0;
/** 撲擊時躍起的高度；其餘異獸仍是貼地衝近 */
const LEAP: Partial<Record<Actor['look']['feature'], number>> = { fox: 40 };

/** 俐落的短距滑步；會撲擊的異獸則一躍而至，落地時招式已出 */
export async function approach(stage: Stage, actor: Actor, target: Actor, arrive?: PoseName): Promise<void> {
  const height = LEAP[actor.look.feature] ?? 0;
  const duration = height ? 230 : 190;
  // 撲擊時身軀前探，落點要留得遠一些
  const gap = reachOf(actor, target) + (arrive ? 20 : 0);
  schools.kickOff(stage.fx, actor.x, actor.facing);
  void stage.pose(actor, 'dash', 90);
  actor.dashing = true;
  await Promise.all([
    stage.move(actor, target.x - actor.facing * gap, duration, true),
    height > 0 && stage.leap(actor, height, duration),
    arrive && stage.wait(duration - 90).then(() => stage.pose(actor, arrive, 90, 'snap')),
  ]);
  actor.dashing = false;
}

/** 一劍：出手、命中，再順勢把劍走完 */
export async function swing(stage: Stage, actor: Actor, target: Actor, rising: boolean, index: number, land: () => void): Promise<void> {
  await stage.pose(actor, rising ? 'slashUp' : 'slashDown', 80, 'snap');
  schools.slash(stage.fx, target.chest, actor.facing, index);
  land();
  await stage.pose(actor, rising ? 'followUp' : 'followDown', 110);
}

/** 連發的間隔 */
export const VOLLEY = 130;

/** 依序射出數枚法術，各自命中 */
export async function volley(stage: Stage, hits: number, from: (i: number) => Point, target: Actor, style: EffectStyle, land: Land, flight: schools.Flight = {}): Promise<void> {
  await Promise.all(Array.from({ length: hits }, async (_, i) => {
    await stage.wait(i * VOLLEY);
    await stage.projectile(from(i), { ...target.chest }, style, 280, flight);
    land((i + 1) / hits);
  }));
  await stage.wait(200);
}
