import type { Point } from './camera';
import { approach, type Land } from './moves';
import type { EffectStyle } from './palette';
import type { PoseName } from './rig';
import { STAGE } from './scene';
import type { Actor, Stage } from './stage';
import type { Vfx } from './vfx';

/** 演一門技法所需的一切，以及各門技法共用的起手與號令 */
export interface Cue {
  stage: Stage;
  fx: Vfx;
  actor: Actor;
  target: Actor;
  style: EffectStyle;
  /** 命中的段數；不造成傷害的技法是 0 */
  hits: number;
  heavy: boolean;
  beast: boolean;
  /** 結算到第幾成；沒有結算完的由呼叫者補上 */
  land: Land;
}
export type Show = (cue: Cue) => Promise<void>;

export const GROUND = STAGE.ground;
export const above = ({ x, chest }: Actor, y: number, ahead = 0, facing = 0): Point => ({ x: x + facing * ahead, y: chest.y - y });
export const feet = ({ x }: Actor): Point => ({ x, y: GROUND + 4 });
export const brow = (actor: Actor): Point => above(actor, 58 * actor.look.scale);

/** 捏訣（或其他起手式），衣袂鼓起，維持 hold 毫秒 */
export async function chant({ stage, actor, beast }: Cue, hold: number, up: PoseName = 'seal'): Promise<void> {
  void stage.pose(actor, beast ? 'raise' : up, 220, 'gather');
  void stage.billow(actor, 1, hold);
  await stage.wait(hold);
}

/** 一聲號令：劍指指向對手，衣袂落下 */
export async function command({ stage, actor, beast }: Cue, down: PoseName = 'bid'): Promise<void> {
  void stage.billow(actor, 0, 260);
  await stage.pose(actor, beast ? 'release' : down, 100, 'snap');
}

/** 效果落在對手身上：不算傷害，只有身形一晃 */
export function afflict({ stage, target, style }: Cue): void {
  stage.impact(target, style, false);
  stage.buckle(target, 'dizzy', 0.4);
  void stage.pose(target, 'dizzy', 160);
}

/** 起手、近身，交給 finish 出招 */
export async function closeQuarters(cue: Cue, brace: number, finish: () => Promise<void>): Promise<void> {
  const { stage, actor, target, style, heavy } = cue;
  await Promise.all([stage.pose(actor, 'coil', brace * 0.8, 'gather'), stage.gather(actor, style, brace, heavy ? 7 : 5)]);
  void stage.billow(actor, 0, 260);
  await approach(stage, actor, target);
  await finish();
}

/** 一道花瓣流，隨袖風飄向對手 */
export function petals(fx: Vfx, from: Point, to: Point, count: number, duration: number): void {
  const { rng } = fx;
  for (let i = 0; i < count; i++) {
    const life = duration * rng.range(0.9, 1.25);
    fx.emit('petal', 'charm', { x: from.x + rng.range(-24, 24), y: from.y + rng.range(-34, 34) }, {
      vx: (to.x - from.x) / life, vy: (to.y - from.y) / life + rng.range(-0.03, 0.03), gravity: rng.range(-0.00006, 0.00006), age: -rng.range(0, 260), life, size: rng.range(3, 5.4), spin: rng.range(-0.008, 0.008),
    });
  }
}
