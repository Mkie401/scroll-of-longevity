import type { Rng } from '../../core/rng';

export interface Point { x: number; y: number }

/** 以時間常數逼近目標，影格率不同結果仍一致 */
const approach = (value: number, target: number, step: number, constant: number) =>
  target + (value - target) * Math.exp(-step / constant);

/** 鏡頭：拉近、震動與背景壓暗。命中頓幀時人物停住，鏡頭仍繼續動。 */
export class Camera {
  zoom = 1;
  /** 背景壓暗的程度 */
  dimming = 0;
  offset: Point = { x: 0, y: 0 };
  private readonly focus: Point;
  private aim: Point;
  private hold = { time: 0, zoom: 1 };
  private shade = { time: 0, level: 0 };
  private shaking = 0;
  private direction: Point = { x: 0, y: 0 };
  private age = 0;

  constructor(private readonly center: Point, private readonly rng: Rng, private readonly calm: boolean) {
    this.focus = { ...center };
    this.aim = { ...center };
  }

  reset(): void {
    this.zoom = 1;
    this.dimming = 0;
    this.shaking = 0;
    this.offset = { x: 0, y: 0 };
    this.hold = { time: 0, zoom: 1 };
    this.shade = { time: 0, level: 0 };
    Object.assign(this.focus, this.center);
  }

  get resting(): boolean {
    return this.zoom < 1.001 && this.shaking === 0;
  }

  punch(at: Point, zoom: number, time: number): void {
    if (this.calm) return;
    if (this.zoom < 1.01) Object.assign(this.focus, at);
    this.aim = { ...at };
    this.hold = { time, zoom };
  }

  /** 沿著出招方向晃動，再加上細碎的抖動 */
  shake(power: number, direction: Point = { x: 0, y: 1 }): void {
    if (this.calm || power < this.shaking) return;
    this.shaking = power;
    this.direction = direction;
    this.age = 0;
  }

  dim(level: number, time: number): void {
    if (this.calm) return;
    this.shade = { time: Math.max(time, this.shade.time), level: Math.max(level, this.shade.time > 0 ? this.shade.level : 0) };
  }

  advance(step: number): void {
    this.hold.time -= step;
    this.shade.time -= step;
    this.age += step;
    const zoomed = this.hold.time > 0;
    this.zoom = approach(this.zoom, zoomed ? this.hold.zoom : 1, step, zoomed ? 38 : 170);
    this.focus.x = approach(this.focus.x, this.aim.x, step, 90);
    this.focus.y = approach(this.focus.y, this.aim.y, step, 90);
    const shaded = this.shade.time > 0;
    this.dimming = approach(this.dimming, shaded ? this.shade.level : 0, step, shaded ? 45 : 160);
    this.shaking = Math.max(0, this.shaking - step * 0.045);
    const swing = Math.cos(this.age / 16) * this.shaking;
    this.offset = this.shaking > 0
      ? { x: this.direction.x * swing + this.rng.range(-0.45, 0.45) * this.shaking, y: this.direction.y * swing * 0.7 + this.rng.range(-0.45, 0.45) * this.shaking }
      : { x: 0, y: 0 };
  }

  /** depth 愈小愈遠，隨鏡頭移動得愈少 */
  apply(ctx: CanvasRenderingContext2D, depth = 1): void {
    const zoom = 1 + (this.zoom - 1) * depth;
    ctx.translate(this.focus.x + this.offset.x * depth, this.focus.y + this.offset.y * depth);
    ctx.scale(zoom, zoom);
    ctx.translate(-this.focus.x, -this.focus.y);
  }
}
