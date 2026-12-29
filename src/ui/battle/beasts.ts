import type { Look } from '../../core/data';
import type { Point } from './camera';
import { hang, type Cloth } from './cloth';
import { between, clamp, mix, shift, tube, type Ink } from './ink';
import type { Colors, Pose } from './rig';

interface Beast { pose: Pose; look: Look; colors: Colors; time: number; /** 離地高度，以自身的尺度計 */ lift: number; cloth?: Cloth }
/** 出招點、身體中心與爪牙的尖端 */
interface Spots { hand: Point; chest: Point; tip: Point }

/** 由人形的姿勢換算出的獸類動勢 */
interface Motion {
  /** 前撲為正、後縮為負 */
  lunge: number;
  /** 前肢探出 */
  strike: number;
  /** 前身揚起 */
  rear: number;
  /** 低頭為正 */
  nod: number;
  /** 塌下 */
  sink: number;
  /** 伏身蓄勢 */
  crouch: number;
  /** 躍在空中 */
  air: number;
  /** 步伐張開 */
  stride: number;
  sway: number;
  time: number;
  cloth?: Cloth;
}

type Painter = (ink: Ink, motion: Motion, look: Look, colors: Colors) => Spots;

const PT = (x: number, y: number): Point => ({ x, y });
const wave = (time: number, period: number, phase = 0) => Math.sin(time / period + phase);

function motionOf({ pose, time, lift, cloth }: Beast): Motion {
  const [upper, fore] = pose.armF;
  return {
    lunge: clamp((pose.lean + pose.rot) / 18, -1.2, 1.2), strike: clamp((upper + fore * 0.4 - 28) / 66), rear: clamp((upper - 66) / 58),
    nod: clamp((pose.head + pose.lean * 0.2) / 18, -1, 1), sink: clamp(pose.sink ?? 0), stride: clamp((pose.legF[0] - 13) / 30),
    crouch: clamp(pose.crouch ?? 0), air: clamp(lift / 26), sway: wave(time, 700), time, cloth,
  };
}

/** 以髖、足兩點折出膝關節；bend 為膝蓋偏離的距離 */
function leg(root: Point, foot: Point, bend: number, widths: [number, number, number], paw = 0): Path2D[] {
  const middle = between(root, foot, 0.5);
  const parts = [tube([root, shift(middle, bend, 0), foot], widths)];
  if (paw) parts.push(tube([shift(foot, -1, 0), shift(foot, paw * 0.5, 0.4), shift(foot, paw, 0.8)], [widths[2], widths[2] * 1.15, widths[2] * 0.7]));
  return parts;
}

/** 細長的獸眼：眼線加一點瞳光 */
function eye(ink: Ink, at: Point, size: number, iris: string): void {
  ink.stroke([shift(at, -size, size * 0.1), shift(at, 0, -size * 0.5), shift(at, size * 1.1, size * 0.3)], size * 0.75, 1, ink.wet);
  ink.ctx.fillStyle = iris;
  ink.ctx.beginPath();
  ink.ctx.ellipse(at.x + size * 0.15, at.y + size * 0.12, size * 0.38, size * 0.26, 0, 0, Math.PI * 2);
  ink.ctx.fill();
}

const LENGTHWISE = [0, 1, 2, 3, 4, 5, 6, 7, 8];

/** 靈狐：九尾如扇，尾尖墨暈 */
const fox: Painter = (ink, { lunge, strike, rear, nod, sink, crouch, air, stride, sway, time, cloth }, _look, colors) => {
  const h = 1 - sink * 0.62;
  // 伏身時前低後高，重心往後腿收
  const hip = PT(-42 + lunge * 5 - crouch * 9, (-56 + crouch * 5) * h);
  const shoulder = PT(28 + lunge * 16 - crouch * 8, (-62 - rear * 26 + lunge * 3 + crouch * 21) * h);
  for (const i of [8, 0, 7, 1, 6, 2, 5, 3, 4]) {
    const spread = (i - 4) / 4;
    const angle = -Math.PI * 0.67 + spread * (0.78 + crouch * 0.2) - sink * 0.5 + crouch * 0.16 - air * 0.42;
    const length = (108 - Math.abs(spread) * 16) * (1 - sink * 0.25);
    const drift = wave(time, 760, i * 0.7) * 6;
    const root = shift(hip, -10, -4);
    const at = (reach: number, side: number): Point => {
      const p = PT(root.x + Math.cos(angle) * length * reach - Math.sin(angle) * side, root.y + Math.sin(angle) * length * reach + Math.cos(angle) * side);
      return PT(p.x, Math.min(p.y, -4));
    };
    const curl = spread * 1.3;
    const points = hang(cloth, `tail${i}`, [root, at(0.35, curl * 9), at(0.7, curl * 5 + drift * 0.5), at(1, curl * -12 + drift)], 0.6).map((p) => PT(p.x, Math.min(p.y, -4)));
    const tail = ink.shape(tube(points, [3, 9, 10.5, 0.8]), colors.robe, 1.2);
    ink.wash(tail, points[3]!, points[1]!, 0.62);
    ink.stroke([points[0]!, points[1]!, points[2]!], 0.8, 0.35);
  }

  const far = PT(-8, 0);
  // 躍起時前肢前伸、後肢蹬直
  const foreFoot = between(PT(shoulder.x + 6 + stride * 14 + crouch * 10, -3), PT(shoulder.x + 40, shoulder.y + 30), air);
  const hindFoot = (x: number): Point => between(PT(x, -3), PT(hip.x - 38 + (x - hip.x) * 0.4, hip.y + 40), air);
  const lifted = PT(shoulder.x + 40, shoulder.y + 18 - rear * 22);
  ink.shape([...leg(shift(hip, 6, 0), hindFoot(hip.x + 14 + stride * 6 + crouch * 8), -5 - crouch * 7, [10, 4.4, 3], 7), ...leg(shift(shoulder, -4, 4), PT(foreFoot.x + far.x - stride * 16 * (1 - air), foreFoot.y), 2, [8, 4, 2.8], 7)], colors.skin, 1.2);
  const head = PT(shoulder.x + 27 + strike * 8, shoulder.y - 30 + nod * 11 + lunge * 7 + sink * 20 + crouch * 12);
  const body = ink.shape([
    tube([shift(hip, -4, 2), shift(hip, 6, 0), PT(mix(hip.x, shoulder.x, 0.5), mix(hip.y, shoulder.y, 0.5) - 1), shift(shoulder, -4, 1), shift(shoulder, 5, -1)], [10, 14, 10, 15.5, 11]),
    tube([shift(shoulder, 0, -2), between(shoulder, head, 0.6), head], [13, 9.5, 7]),
    tube([shift(head, -4, 0), shift(head, 5, 0.4), shift(head, 15, 4), shift(head, 25, 7.6)], [7, 7.4, 3.8, 1.3]),
    ...leg(shift(hip, -2, 2), hindFoot(hip.x - 8 - stride * 10 + crouch * 6), -9 - crouch * 8, [13, 4.6, 3.2], 8),
    ...leg(shift(shoulder, 2, 3), between(foreFoot, lifted, strike), mix(-2, 6, strike), [10, 4.6, 3], 8),
    tube([shift(head, -6, -4), shift(head, -9, -14), shift(head, -9, -23)], [4.6, 3.6, 0.5]),
    tube([shift(head, 0, -5), shift(head, 1, -15), shift(head, 3, -23)], [4.4, 3.4, 0.5]),
  ], colors.robe);
  ink.wash(body, PT(0, 0), PT(0, -44 * h), 0.5);
  // 胸前與頰邊的白毛
  ink.shape(tube([shift(head, 17, 8.4), shift(head, 6, 7.4), between(shoulder, head, 0.4), shift(shoulder, 9, 12)], [0.8, 3, 5, 1]), colors.trim, 0.5);
  ink.fur(shift(shoulder, -8, -10), shift(hip, 0, -12), 1, 7, PT(-8, -3));
  ink.fur(shift(shoulder, 11, -4), shift(shoulder, 5, 13), 2, 4, PT(3, 8));
  ink.stroke([shift(head, 24, 9), shift(head, 14, 9), shift(head, 8, 7)], 1, 0.7);
  ink.shape(tube([shift(head, 23.6, 6.4), shift(head, 26, 7.4)], [1.6, 1]), ink.wet, 0.4);
  eye(ink, shift(head, 9, 0.6), 3.6, '#c9a24a');
  ink.stroke([shift(head, 3, -5), shift(head, 6, -6.6), shift(head, 10, -4.6)], 1.1, 0.8, '#a83a2c');
  const hand = between(foreFoot, lifted, strike);
  return { hand: shift(hand, 6, 0), chest: shift(shoulder, 2, 4 + sway), tip: shift(hand, 12, 0) };
};

/** 玄熊：肩背如山，頭低而沉 */
const bear: Painter = (ink, { lunge, strike, rear, nod, sink, stride, sway }, look, colors) => {
  const h = 1 - sink * 0.55;
  const b = 1 + (look.bulk - 1.45) * 0.5;
  const hip = PT(-46 + lunge * 4 + rear * 12, -56 * h);
  const shoulder = PT(24 + lunge * 14 - rear * 8, (-78 - rear * 40 + sway) * h);
  const foreFoot = PT(shoulder.x + 14 + stride * 12, -5);
  const lifted = PT(shoulder.x + 52, shoulder.y + 14 - rear * 24);
  ink.shape([
    ...leg(shift(hip, 10, 6), PT(hip.x + 24, -5), -4, [18 * b, 12, 9], 11),
    ...leg(shift(shoulder, -6, 8), PT(foreFoot.x - 24 - stride * 12, -5), 2, [15 * b, 11, 8.5], 11),
  ], colors.skin, 1.3);
  const head = PT(shoulder.x + 42 + strike * 5, shoulder.y - 2 + nod * 12 + lunge * 6 + sink * 14);
  const paw = between(foreFoot, lifted, strike);
  const body = ink.shape([
    tube([shift(hip, -20, 10), shift(hip, -8, 3), shift(hip, 8, 0), PT(-10 + lunge * 8, mix(hip.y, shoulder.y, 0.55)), shoulder, shift(shoulder, 14, 8)], [8 * b, 22 * b, 26 * b, 27 * b, 31 * b, 20 * b]),
    tube([shift(shoulder, 12, -2), between(shoulder, head, 0.6), head], [22 * b, 17, 13]),
    tube([shift(head, -2, 0), shift(head, 9, 3), shift(head, 20, 7)], [12, 8, 4]),
    tube([shift(head, -9, -8), shift(head, -11, -15)], [4.4, 3.4]),
    tube([shift(head, 0, -10), shift(head, 0, -16)], [4, 3]),
    ...leg(shift(hip, -4, 12), PT(hip.x - 6 - stride * 8, -5), -5, [18 * b, 13, 9.5], 13),
    ...leg(shift(shoulder, 2, 12), paw, mix(-3, 4, strike), [18 * b, 12, 9.5], mix(12, 5, strike)),
  ], colors.robe);
  ink.wash(body, PT(0, 0), PT(0, -70 * h), 0.5);
  ink.wash(body, shift(shoulder, 0, -34 * b), shift(shoulder, -6, 16), 0.42);
  // 肩背與腹下的粗毫
  ink.fur(shift(shoulder, 16, -23 * b), shift(hip, -6, -22 * b), 13, 15, PT(-10, 1), 1.4);
  ink.fur(shift(shoulder, 6, 26 * b), shift(hip, 8, 24 * b), -4, 8, PT(-5, 9), 1.2);
  ink.fur(shift(head, -10, 10), shift(shoulder, 14, 18), 2, 5, PT(-3, 9), 1.2);
  ink.stroke([shift(shoulder, 14, -6), shift(shoulder, 8, 14), shift(shoulder, 14, 32)], 1.3, 0.5);
  ink.stroke([shift(hip, 14, -10), shift(hip, 20, 8), shift(hip, 12, 26)], 1.2, 0.45);
  // 淺色口吻
  ink.shape(tube([shift(head, 10, 5), shift(head, 20, 8)], [5, 3.2]), colors.trim, 0.5);
  ink.shape(tube([shift(head, 20.6, 4.8), shift(head, 23.4, 6)], [2.2, 1.4]), ink.wet, 0.4);
  ink.stroke([shift(head, 22, 9.6), shift(head, 14, 11), shift(head, 7, 8)], 1.1, 0.8);
  eye(ink, shift(head, 6, -2), 2.8, '#c98b3a');
  // 爪
  for (const i of [-1, 0, 1]) ink.stroke([shift(paw, mix(11, 6, strike), i * 3 + 1), shift(paw, mix(16, 13, strike), i * 3.4 + 3)], 1.8, 1, '#e8e0cc');
  return { hand: shift(paw, 6, 0), chest: shift(shoulder, 6, 8), tip: shift(paw, 14, 0) };
};

/** 青蟒：盤身昂首，背覆墨鱗 */
const python: Painter = (ink, { lunge, strike, rear, nod, sink, sway, time }, look, colors) => {
  const { ctx } = ink;
  const b = Math.sqrt(look.bulk);
  const belly = (points: Point[], widths: number[]) => {
    // 腹側的淺色鱗板
    const under = points.map((p, i) => shift(p, widths[i]! * 0.42, widths[i]! * 0.42));
    ctx.save();
    ctx.clip(tube(points, widths));
    ink.stroke(under, Math.max(...widths) * 1.1, 0.8, colors.trim);
    ctx.restore();
  };
  const scales = (points: Point[], widths: number[]) => {
    // 沿著背脊的墨鱗，前後交錯
    for (let i = 0; i < points.length - 1; i++) {
      const [a, c] = [points[i]!, points[i + 1]!];
      const count = Math.max(1, Math.round(Math.hypot(c.x - a.x, c.y - a.y) / 9));
      const length = Math.hypot(c.x - a.x, c.y - a.y) || 1;
      const n = PT((c.y - a.y) / length, (a.x - c.x) / length);
      for (let k = 0; k < count; k++) {
        const p = between(a, c, (k + 0.5) / count);
        const half = mix(widths[i]!, widths[i + 1]!, (k + 0.5) / count);
        const side = n.y > 0 ? -1 : 1;
        const top = shift(p, n.x * half * 0.62 * side, n.y * half * 0.62 * side);
        ink.stroke([shift(top, -4, 1.6), shift(top, 0, -2), shift(top, 4, 1.6)], 1.7, 0.7);
        if (k % 2) ink.stroke([shift(p, -3, 1), shift(p, 0, -1.4), shift(p, 3, 1)], 1, 0.4);
      }
    }
  };
  const flat = 1 - sink * 0.4;
  const coil = (cx: number, y: number, radius: number, thick: number, front: boolean): void => {
    const points = LENGTHWISE.map((i) => {
      const angle = (front ? 0 : Math.PI) + (i / 8) * Math.PI;
      return PT(cx + Math.cos(angle) * radius, y + Math.sin(angle) * radius * 0.24);
    });
    const widths = points.map(() => thick * b);
    const part = ink.shape(tube(points, widths), colors.robe);
    ink.wash(part, PT(cx, y + thick + radius * 0.24), PT(cx, y - thick), front ? 0.4 : 0.55);
    if (front) {
      ctx.save();
      ctx.clip(part);
      ink.stroke(points.map((p) => shift(p, 0, thick * 0.72)), thick * 0.8, 0.7, colors.trim);
      ctx.restore();
      scales(points, widths);
    }
  };
  // 尾尖自盤身後翹起
  const flick = wave(time, 420) * 5;
  ink.shape(tube([PT(-46, -12), PT(-82, -8), PT(-104, -22 * flat), PT(-108 + flick, -46 * flat)], [9 * b, 7, 4, 0.5]), colors.robe);
  coil(-12, -14, 58, 13, false);
  coil(-10, -36 * flat, 42, 12, false);
  coil(-12, -14, 58, 13, true);
  coil(-10, -36 * flat, 42, 12, true);

  const head = PT(34 + lunge * 20 + strike * 34, mix(-152 - rear * 14 + lunge * 16 + nod * 8 + strike * 18, -30, sink) + sway * 2);
  const neck = [PT(-26, -44 * flat), PT(-34 - lunge * 6, mix(-84, -56, sink)), PT(-6 + lunge * 4, mix(-122, -60, sink)), PT(head.x - 22, head.y + 5), head];
  const widths = [14 * b, 13.5 * b, 12 * b, 10 * b, 8];
  const body = ink.shape([
    tube(neck, widths),
    tube([shift(head, -8, 0), shift(head, 6, 0.6), shift(head, 20, 4), shift(head, 31, 7)], [8, 11, 7.4, 2.6]),
  ], colors.robe);
  belly(neck, widths);
  ink.wash(body, PT(-34, -40), PT(-20, -96), 0.45);
  scales(neck.slice(0, 4), widths);
  // 頭：頂鱗、口裂、信子
  ink.stroke([shift(head, 31, 9), shift(head, 18, 10.4), shift(head, 4, 7)], 1.3, 0.9);
  ink.stroke([shift(head, -8, -7), shift(head, 6, -8.4), shift(head, 20, -1)], 2.6, 0.5);
  if (sink < 0.6) {
    const flicker = wave(time, 130) * 2;
    const tongue = shift(head, 45, 9 + flicker);
    ink.stroke([shift(head, 31, 8), shift(head, 38, 10), tongue], 1.3, 1, '#a83a2c');
    for (const side of [-2.4, 2.4]) ink.stroke([tongue, shift(tongue, 4, side)], 1.1, 1, '#a83a2c');
  }
  eye(ink, shift(head, 11, -1.4), 3, '#d0b04c');
  return { hand: shift(head, 30, 6), chest: PT(-12, mix(-88, -40, sink)), tip: shift(head, 38, 8) };
};

/** 山猿：長臂垂地，肩闊背弓 */
const ape: Painter = (ink, { lunge, strike, rear, nod, sink, stride, sway, time }, look, colors) => {
  const h = 1 - sink * 0.5;
  const b = Math.sqrt(look.bulk / 1.25);
  const hip = PT(-22 + lunge * 3, -48 * h);
  const shoulder = PT(12 + lunge * 18, (-104 - rear * 14 + lunge * 6 + sway) * h);
  const head = PT(shoulder.x + 29 + lunge * 3, shoulder.y - 13 + nod * 9 + sink * 12);
  const tailDrift = wave(time, 640) * 6;
  ink.shape(tube([shift(hip, -12, 4), PT(hip.x - 40, -34 * h), PT(hip.x - 58, -62 * h), PT(hip.x - 48 + tailDrift, -88 * h)], [4.4, 3.6, 3, 1]), colors.robe, 1.2);
  // 後臂與後腿
  ink.shape([
    ...leg(shift(shoulder, -8, 6), PT(shoulder.x - 6 - stride * 20, -6), -16, [12 * b, 8.4, 6], 8),
    ...leg(shift(hip, 10, 4), PT(hip.x + 26, -4), 13, [14, 8.4, 5.4], 13),
  ], colors.skin, 1.3);
  const rest = PT(shoulder.x + 34 + stride * 10, -6);
  const lifted = PT(shoulder.x + 62, shoulder.y + 12 - rear * 52);
  const fist = between(rest, lifted, strike);
  const body = ink.shape([
    tube([shift(hip, -6, 8), hip, PT(mix(hip.x, shoulder.x, 0.5) - 8, mix(hip.y, shoulder.y, 0.5)), shoulder, shift(shoulder, 10, 6)], [13, 21 * b, 24 * b, 25 * b, 15 * b]),
    tube([shift(shoulder, 6, -4), between(shoulder, head, 0.6), head], [17 * b, 14, 14]),
    tube([head, shift(head, 6, 5)], [14, 11]),
    ...leg(shift(hip, -4, 6), PT(hip.x - 6 - stride * 8, -4), 16, [17 * b, 10, 6], 15),
  ], colors.robe);
  ink.wash(body, PT(0, 0), PT(0, -64 * h), 0.45);
  ink.wash(body, shift(shoulder, -22, -20), shift(shoulder, 6, 14), 0.4);
  ink.fur(shift(shoulder, 0, -23 * b), shift(hip, -14, -10), 12, 12, PT(-8, 5), 1.3);
  const arm = ink.shape([
    tube([shift(shoulder, 2, 4), shift(between(shoulder, fist, 0.48), mix(9, 2, strike), mix(0, 12, strike)), shift(fist, -2, -6)], [15 * b, 10 * b, 8]),
    tube([shift(fist, -2, -7), fist, shift(fist, 7, 1)], [7.6, 7, 5]),
  ], colors.robe);
  ink.wash(arm, fist, shoulder, 0.42);
  for (const i of [-1, 0, 1]) ink.stroke([shift(fist, 5, i * 3), shift(fist, 12, i * 3 + 1.6)], 1.3, 0.8);
  // 臉：深眉弓、淺口吻
  ink.fur(shift(head, 2, -14), shift(head, -14, 4), 4, 8, PT(-8, 3), 1.3);
  ink.fur(shift(head, -6, 4), shift(head, 4, 17), -2, 5, PT(-4, 8), 1.2);
  ink.shape(tube([shift(head, 6, -9), shift(head, 10, -1), shift(head, 11, 8), shift(head, 8, 14)], [5, 7.4, 8, 5]), colors.skin, 0.9);
  ink.shape(tube([shift(head, 11, 6), shift(head, 18, 8.6)], [7, 5]), colors.trim, 0.8);
  ink.stroke([shift(head, 1, -6), shift(head, 9, -8.4), shift(head, 18, -4)], 3.4, 1, ink.wet);
  eye(ink, shift(head, 12, -2.4), 3.2, '#c98b3a');
  ink.stroke([shift(head, 19, 3.6), shift(head, 21, 5.4)], 1.6, 0.9);
  ink.stroke([shift(head, 23, 10), shift(head, 17, 12), shift(head, 10, 10)], 1.2, 0.85);
  return { hand: shift(fist, 6, 0), chest: shift(between(hip, shoulder, 0.7), 6, 0), tip: shift(fist, 12, 0) };
};

/** 金雕：展翼如雲，飛羽層疊 */
const eagle: Painter = (ink, { lunge, strike, rear, nod, sink, sway, time }, _look, colors) => {
  const h = 1 - sink * 0.55;
  const flap = wave(time, 460) * 0.09 * (1 - sink);
  const hover = (Math.max(strike, rear) * 16 + Math.max(0, lunge) * 6) * (1 - sink);
  const tailRoot = PT(-28 + lunge * 4, -44 * h - hover);
  const chest = PT(8 + lunge * 16, -72 * h - hover + sway);
  const head = PT(chest.x + 20 + strike * 8, chest.y - 30 * h + nod * 10 + lunge * 8);

  const wing = (root: Point, open: number, far: boolean): void => {
    const fill = far ? colors.skin : colors.robe;
    const elbow = PT(root.x - 28 - (far ? 0 : 10), root.y - 40 * open + 6);
    const wrist = PT(root.x - 32 + (far ? 30 : -4), root.y - 82 * open + 10);
    const count = 9;
    // 由內而外一根根鋪開的飛羽
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const base = t < 0.5 ? between(root, elbow, t * 2) : between(elbow, wrist, t * 2 - 1);
      const angle = mix(2.35, far ? 4.5 : 3.75, t) + (1 - open) * -0.5 + flap * t;
      const length = mix(44, 86, Math.sin(t * Math.PI * 0.62));
      const end = PT(base.x + Math.cos(angle) * length, Math.min(-3, base.y + Math.sin(angle) * length));
      const bend = shift(between(base, end, 0.55), 0, 5);
      const feather = ink.shape(tube([base, bend, end], [5, 6.4, 1.4]), fill, 1);
      ink.wash(feather, end, base, far ? 0.6 : 0.5);
      ink.stroke([base, bend, end], 0.8, 0.4);
    }
    const arm = ink.shape(tube([root, elbow, wrist], [11, 8.5, 4]), fill, 1.2);
    ink.wash(arm, wrist, root, 0.25);
    // 覆羽
    for (let i = 0; i < 7; i++) {
      const p = i < 4 ? between(root, elbow, (i + 0.5) / 4) : between(elbow, wrist, (i - 3.5) / 3.2);
      ink.stroke([shift(p, 3, -1), shift(p, -3, 6), shift(p, -9, 9)], 1.1, 0.6);
    }
  };
  const open = clamp(0.82 + rear * 0.3 - strike * 0.08 + flap - sink * 0.75, 0.05, 1.2);
  wing(shift(chest, 2, -8), open, true);
  // 尾羽
  for (const i of [-2, -1, 0, 1, 2]) {
    const end = PT(tailRoot.x - 46 - Math.abs(i) * -3, Math.min(-4, tailRoot.y + 30 + i * 8));
    const feather = ink.shape(tube([tailRoot, between(tailRoot, end, 0.5), end], [4, 5.4, 3]), colors.robe, 1);
    ink.wash(feather, end, tailRoot, 0.5);
  }
  const talon = (x: number, reach: number): Point => {
    const root = PT(chest.x - 15 + x, chest.y + 14 * h);
    const foot = between(PT(root.x + 4, -4 - hover), PT(chest.x + 42, chest.y + 34), reach);
    ink.shape(tube([root, shift(between(root, foot, 0.6), -3, 0), shift(foot, 0, -4)], [9, 3.4, 2.4]), colors.skin, 1);
    const thigh = ink.shape(tube([root, shift(between(root, foot, 0.32), -2, 0), shift(between(root, foot, 0.56), -2, 0)], [12, 9.5, 3]), colors.robe, 1);
    ink.wash(thigh, foot, root, 0.4);
    for (const [dx, dy] of [[11, 2.4], [8, 4.4], [-7, 3.4]] as const) ink.stroke([shift(foot, 0, -4), shift(foot, dx * 0.6, -2), shift(foot, dx, dy)], 2.6, 1, ink.wet);
    return foot;
  };
  talon(-6, strike * 0.75);
  const claw = talon(4, strike);
  const body = ink.shape([
    tube([tailRoot, between(tailRoot, chest, 0.5), chest, between(chest, head, 0.6), head], [9, 17, 17.5, 11, 8.6]),
    tube([shift(head, -4, 0), shift(head, 5, 0.6)], [8.6, 7]),
  ], colors.robe);
  ink.wash(body, shift(tailRoot, 0, 16), shift(chest, 0, -10), 0.45);
  // 頸羽較淺，胸前一片片鱗狀羽紋
  ink.shape(tube([shift(head, -3, -3), between(chest, head, 0.55), shift(chest, 5, -8)], [6, 8, 2]), colors.trim, 0.5);
  ink.fur(shift(head, -8, -4), shift(chest, -10, -12), 3, 6, PT(-7, 5), 1.1);
  for (let i = 0; i < 9; i++) {
    const p = shift(chest, -14 + (i % 3) * 9 + (i > 5 ? -8 : 0), -4 + Math.floor(i / 3) * 9);
    ink.stroke([shift(p, -3.6, -1), shift(p, 0, 3), shift(p, 3.6, -1)], 1.1, 0.55);
  }
  wing(shift(chest, -8, -6), open * 0.94, false);
  // 鉤喙與銳目
  ink.shape(new Path2D(`M${head.x + 8} ${head.y - 5}Q${head.x + 19} ${head.y - 6} ${head.x + 21} ${head.y + 8}Q${head.x + 15} ${head.y + 4} ${head.x + 8} ${head.y + 5}Z`), '#c08a3e', 1);
  ink.stroke([shift(head, 7, 1), shift(head, 13, 0.4), shift(head, 17, 2)], 0.9, 0.8);
  ink.stroke([shift(head, -3, -5), shift(head, 4, -5.6), shift(head, 9, -2.6)], 2, 1, ink.wet);
  eye(ink, shift(head, 4, -1.6), 2.8, '#d8a63a');
  return { hand: claw, chest: shift(chest, 0, 6), tip: shift(claw, 9, 3) };
};

/** 毒蛛：八足如枯筆，腹上一點毒斑 */
const spider: Painter = (ink, { lunge, strike, rear, nod, sink, stride, sway, time }, _look, colors) => {
  const h = 1 - sink * 0.72;
  const thorax = PT(20 + lunge * 18, (-54 - rear * 18 + sway) * h);
  const abdomen = PT(-36 + lunge * 8, (-72 - rear * 4 - sway) * h);
  const limb = (i: number, far: boolean): void => {
    const root = shift(thorax, -10 + i * 6, far ? -4 : 2);
    const reach = [-98, -56, 44, 88][i]! + (far ? 12 : 0) + lunge * 8 + (i > 1 ? stride * 10 : -stride * 8);
    const step = wave(time, 380, i * 1.9 + (far ? 2.6 : 0)) * 1.6 * (1 - sink);
    let foot = PT(root.x + reach, (far ? -5 : -2) - Math.max(0, step));
    let knee = PT(root.x + reach * 0.56, (-108 - (i % 2) * 9 + (far ? -6 : 0)) * mix(1, 0.62, sink) + step);
    if (i === 3) {
      // 前足舉起刺出
      const attack = far ? strike * 0.7 : strike;
      foot = between(foot, PT(thorax.x + 96, thorax.y - 6 - rear * 50), attack);
      knee = between(knee, PT(thorax.x + 44, thorax.y - 58 - rear * 26), attack);
    }
    const ankle = shift(between(knee, foot, 0.62), reach > 0 ? 7 : -7, 0);
    ink.shape(tube([root, knee, ankle, foot], [4.6, 3.4, 2, 0.4]), far ? colors.robe : colors.skin, 1);
    // 節上的短剛毛
    for (const t of [0.25, 0.5, 0.75]) {
      const p = between(knee, ankle, t);
      ink.stroke([p, shift(p, reach > 0 ? 6 : -6, -3)], 1, 0.65);
    }
    ink.stroke([shift(knee, -3, 1), shift(knee, 3, 1)], 2, 0.6);
  };
  LENGTHWISE.slice(0, 4).forEach((i) => limb(i, true));
  const belly = ink.shape(tube([shift(abdomen, 26, 10), shift(abdomen, 8, 0), shift(abdomen, -16, -4), shift(abdomen, -38, 6)], [7, 24, 25, 5]), colors.robe);
  ink.wash(belly, shift(abdomen, -4, 30), shift(abdomen, 0, -22), 0.6);
  ink.fur(shift(abdomen, 14, -20), shift(abdomen, -34, -8), 9, 9, PT(-7, -4), 1);
  // 毒斑與節紋
  ink.stroke([shift(abdomen, -2, -16), shift(abdomen, -10, -8), shift(abdomen, -4, 2), shift(abdomen, -14, 8)], 3.4, 0.85, colors.trim);
  for (const x of [-20, -28]) ink.stroke([shift(abdomen, x, -16), shift(abdomen, x - 5, 0), shift(abdomen, x - 1, 13)], 1.2, 0.5);
  const head = shift(thorax, 18, 3 + nod * 5);
  const front = ink.shape([tube([shift(thorax, -16, 0), thorax, head], [10, 14, 9]), tube([head, shift(head, 7, 1)], [9, 6])], colors.robe);
  ink.wash(front, shift(thorax, 0, 14), shift(thorax, 0, -12), 0.5);
  for (const side of [0, 5]) ink.stroke([shift(head, 5 + side * 0.6, 5), shift(head, 11 + side, 12), shift(head, 7 + side, 20)], 3, 1, ink.wet);
  for (const [x, y, r] of [[3, -5, 1.4], [7, -5.4, 1.7], [11, -3, 1.4], [7.6, -0.6, 1.1]] as const) {
    ink.ctx.fillStyle = colors.trim;
    ink.ctx.beginPath();
    ink.ctx.arc(head.x + x, head.y + y, r, 0, Math.PI * 2);
    ink.ctx.fill();
  }
  LENGTHWISE.slice(0, 4).forEach((i) => limb(i, false));
  const fang = between(shift(head, 12, 16), PT(thorax.x + 96, thorax.y - 6 - rear * 50), strike);
  return { hand: fang, chest: shift(thorax, -8, -4), tip: fang };
};

/** 吞舟鯤：半身浮出墨浪，張口時下顎落到水面 */
const whale: Painter = (ink, { lunge, strike, rear, nod, sink, sway, time }, look, colors) => {
  const h = 1 - sink * 0.5;
  const b = 1 + (look.bulk - 1.4) * 0.5;
  const gape = Math.max(strike, rear) * 17;
  const back = PT(-34 + lunge * 6, (-60 + sway * 2) * h);
  const brow = PT(38 + lunge * 15, (-66 - rear * 16 + nod * 7 + sway * 2) * h);
  const flick = wave(time, 520) * 6;
  // 尾鰭自浪後翹起
  const root = PT(-92, (-46 + sway) * h);
  ink.shape([
    tube([shift(back, -12, 4), root, PT(-112, (-74 + flick) * h)], [22 * b, 10, 5]),
    tube([PT(-112, (-72 + flick) * h), PT(-126, (-92 + flick) * h), PT(-146, (-96 + flick) * h)], [5, 7, 0.6]),
    tube([PT(-112, (-72 + flick) * h), PT(-104, (-96 + flick) * h), PT(-90, (-108 + flick) * h)], [5, 7, 0.6]),
  ], colors.robe);
  const jaw = ink.shape(tube([shift(back, 22, 24), shift(brow, -4, 29 + gape * 0.6), shift(brow, 40, 22 + gape)], [15 * b, 14 * b, 4]), colors.skin);
  ink.wash(jaw, shift(brow, 0, 44), shift(brow, 0, 14), 0.4);
  const body = ink.shape([
    tube([shift(back, -34, 8), shift(back, -8, 0), shift(back, 28, -3), brow, shift(brow, 30, 6), shift(brow, 46, 12)], [18 * b, 32 * b, 37 * b, 32 * b, 20 * b, 7]),
    tube([shift(back, -4, -30 * b), shift(back, -16, -46 * b), shift(back, -30, -50 * b)], [11, 6, 0.6]),
  ], colors.robe);
  ink.wash(body, shift(back, 0, -40), shift(back, 0, 22), 0.58);
  // 腹下一道道的喉褶
  for (const i of [0, 1, 2, 3]) ink.stroke([shift(brow, 34 - i * 5, 26 + gape * 0.8 - i), shift(brow, 4 - i * 8, 32 + gape * 0.5 + i), shift(back, 34 - i * 7, 34)], 1.1, 0.5);
  ink.stroke([shift(brow, 45, 15), shift(brow, 22, 17), shift(brow, -6, 14)], 1.8, 0.9);
  eye(ink, shift(brow, 2, 5), 3.4, colors.trim);
  // 背上附著的藤壺，像一片舊礁石
  for (const [x, y, r] of [[-20, -22, 3], [-8, -27, 4], [6, -25, 2.6], [24, -28, 3.2], [40, -24, 2.4]] as const) ink.shape(tube([shift(back, x, y * b), shift(back, x + 2, y * b - 2)], [r, r * 0.7]), colors.trim, 0.8);
  const fin = between(PT(brow.x - 20, -14), PT(brow.x + 46, brow.y + 34), strike);
  const flipper = ink.shape(tube([shift(brow, -26, 24), between(shift(brow, -22, 34), fin, 0.5), fin], [14 * b, 11, 1.5]), colors.robe);
  ink.wash(flipper, fin, shift(brow, -26, 24), 0.4);
  // 身下的墨浪
  for (const [x, y, w] of [[-84, -8, 46], [-20, -12, 58], [52, -8, 48]] as const) {
    const lap = wave(time, 460, x) * 3;
    const crest = ink.shape(tube([PT(x - w, -1), PT(x - w * 0.4, y + lap), PT(x + w * 0.3, y - 4 + lap), PT(x + w, -1)], [1, 8, 9, 1]), colors.skin, 1.1);
    ink.wash(crest, PT(x, 4), PT(x, y - 8), 0.35);
    ink.stroke([PT(x - w * 0.5, y + 2 + lap), PT(x, y - 4 + lap), PT(x + w * 0.5, y + 3 + lap)], 1.4, 0.8, colors.trim);
  }
  return { hand: shift(brow, 44, 18), chest: shift(back, 26, 4), tip: shift(brow, 50, 18) };
};

/** 九首虺：盤身為座，九頸錯落，醒著的那一首最前 */
const hydra: Painter = (ink, { lunge, strike, rear, nod, sink, time }, look, colors) => {
  const h = 1 - sink * 0.6;
  const b = Math.sqrt(look.bulk);
  const flick = wave(time, 480) * 5;
  ink.shape(tube([PT(-34, -12), PT(-76, -9), PT(-102, -20 * h), PT(-110 + flick, -42 * h)], [13 * b, 9, 5, 0.6]), colors.robe);
  const base = PT(-12 + lunge * 5, -40 * h);
  // 由後往前畫，後排的頭小一些、暗一些
  const heads = [[-74, -92, 0.7], [-52, -128, 0.74], [-18, -152, 0.78], [22, -156, 0.78], [56, -130, 0.8], [-34, -104, 0.86], [4, -122, 0.9], [66, -88, 0.92], [44, -100, 1.08]] as const;
  let mouth = PT(0, 0);
  heads.forEach(([x, y, size], i) => {
    const front = i === heads.length - 1;
    const reach = front ? strike * 40 : strike * 10;
    const drift = wave(time, 560 + i * 37, i * 1.7) * 4;
    const head = PT(x + lunge * 14 + reach + drift, (y - rear * 12 + nod * 6 + (front ? strike * 20 : 0) + drift * 0.6) * h);
    const from = shift(base, (x / 74) * 22, -8);
    const neck = [from, PT(from.x + (x < 0 ? -12 : 10), mix(from.y, head.y, 0.45)), shift(head, -15 * size, 7), head];
    const shape = ink.shape([tube(neck, [13 * size * b, 9 * size * b, 7 * size, 8 * size]), tube([shift(head, -3, 0), shift(head, 8 * size, 1), shift(head, 20 * size, 5 * size)], [8.6 * size, 7 * size, 2.6 * size])], front ? colors.robe : colors.skin, 1.3);
    ink.wash(shape, head, from, front ? 0.42 : 0.6);
    ink.stroke([shift(neck[1]!, 4 * size, 4), shift(neck[2]!, 2, 6 * size), shift(head, 4, 5 * size)], 2.6 * size, 0.7, colors.trim);
    ink.stroke([shift(head, 20 * size, 7 * size), shift(head, 6 * size, 6 * size)], 1, 0.8);
    // 腦後的兩道棘
    ink.stroke([shift(head, -5 * size, -7 * size), shift(head, -14 * size, -13 * size)], 2 * size, 0.9);
    ink.stroke([shift(head, 0, -8 * size), shift(head, -6 * size, -16 * size)], 1.7 * size, 0.9);
    // 遠處的頭還閉著眼
    if (i > 4) eye(ink, shift(head, 5 * size, -1), 2.6 * size, '#c9a24a');
    else ink.stroke([shift(head, 2 * size, -1), shift(head, 8 * size, 0)], 1.2, 0.8);
    if (front) mouth = shift(head, 22, 6);
  });
  const body = ink.shape([
    tube([PT(-58, -14), PT(-30, -30 * h), shift(base, 8, 0), PT(34, -26 * h), PT(50, -11)], [12 * b, 23 * b, 28 * b, 21 * b, 10]),
    tube([PT(-54, -9), PT(-10, -7), PT(46, -8), PT(62, -7)], [9, 11, 10, 3]),
  ], colors.robe);
  ink.wash(body, PT(0, 0), PT(0, -56 * h), 0.55);
  for (const x of [-40, -26, -12, 2, 16, 30]) ink.stroke([PT(x - 6, -20), PT(x, -25), PT(x + 6, -20)], 1.6, 0.6);
  for (const x of [-32, -18, -4, 10, 24]) ink.stroke([PT(x - 6, -31 * h), PT(x, -36 * h), PT(x + 6, -31 * h)], 1.4, 0.5);
  return { hand: mouth, chest: shift(base, 4, -6), tip: shift(mouth, 6, 2) };
};

/** 負天龜：背上馱著一座長了樹的小山，頭低低探出 */
const turtle: Painter = (ink, { lunge, strike, rear, nod, sink, stride, sway }, look, colors) => {
  const h = 1 - sink * 0.35;
  const b = 1 + (look.bulk - 1.5) * 0.4;
  const middle = PT(-14 + lunge * 6, (-48 + sway) * h);
  const paw = between(PT(48 + stride * 8, -5), PT(78, -40 - rear * 20), strike);
  ink.shape([...leg(PT(-34, -28), PT(-42, -5), -4, [15, 13, 12], 9), ...leg(PT(22, -28), PT(26, -5), 3, [14, 12, 11], 9)], colors.skin, 1.2);
  const head = PT(76 + lunge * 12 + strike * 12 - sink * 14, (-42 - rear * 18 + nod * 7) * h);
  const neck = ink.shape([
    tube([PT(34, -34 * h), PT(56, -34 * h), shift(head, -6, 0), shift(head, 8, 2), shift(head, 19, 7)], [17, 12, 11, 10, 4]),
    ...leg(PT(-56, -28), PT(-66 - stride * 6, -5), -5, [17, 14, 13], 11), ...leg(PT(36, -28), paw, 5, [17, 14, 12], 12),
    tube([PT(-74, -24), PT(-92, -16), PT(-102, -10)], [8, 5, 0.6]),
  ], colors.skin);
  ink.wash(neck, PT(0, 0), PT(0, -46), 0.45);
  for (const x of [42, 50, 58]) ink.stroke([PT(x, -44 * h), PT(x + 3, -36 * h), PT(x, -28 * h)], 1.1, 0.5);
  ink.stroke([shift(head, 20, 9), shift(head, 8, 9)], 1.2, 0.8);
  eye(ink, shift(head, 7, -1), 3, colors.trim);
  // 殼分兩層：下緣的裙甲與隆起的山背
  const dome = ink.shape(tube([shift(middle, -58, 14), shift(middle, -36, -6), shift(middle, 0, -18), shift(middle, 36, -6), shift(middle, 56, 14)], [12, 34 * b, 44 * b, 33 * b, 11]), colors.robe);
  ink.wash(dome, shift(middle, 0, 26), shift(middle, 0, -56), 0.55);
  for (const x of [-38, -13, 13, 38]) {
    const top = shift(middle, x, -30 + Math.abs(x) * 0.42);
    ink.stroke([shift(top, -11, 13), shift(top, -9, -6), shift(top, 1, -13), shift(top, 11, -5), shift(top, 11, 13), shift(top, 0, 20), shift(top, -11, 13)], 1.7, 0.65);
  }
  const rim = ink.shape(tube([shift(middle, -72, 20), shift(middle, -30, 27), shift(middle, 28, 27), shift(middle, 68, 18)], [4, 8, 8, 4]), colors.trim, 1.3);
  ink.wash(rim, shift(middle, 0, 36), shift(middle, 0, 18), 0.35);
  // 背上的樹都朝同一個方向斜
  for (const [x, y, size] of [[-30, -46, 0.8], [-10, -58, 1.15], [12, -59, 0.95], [28, -50, 0.7]] as const) {
    const foot = shift(middle, x, y * b);
    const crown = shift(foot, -9 * size, -22 * size);
    ink.stroke([foot, shift(foot, -3 * size, -11 * size), crown], 2.6 * size, 0.95);
    ink.shape([tube([shift(crown, -11 * size, 3), crown, shift(crown, 9 * size, 2)], [3 * size, 6 * size, 2.4 * size]), tube([shift(crown, -8 * size, -6 * size), shift(crown, 4 * size, -7 * size)], [3 * size, 3.6 * size])], ink.wet, 0.6);
  }
  return { hand: shift(paw, 6, 0), chest: shift(middle, 20, 0), tip: shift(paw, 14, 0) };
};

const BEASTS: Record<Exclude<Look['feature'], 'human' | 'masked'>, Painter> = { fox, bear, python, ape, eagle, spider, whale, hydra, turtle };

/** 站立時身軀向前探出的長度，近身時用來留出距離 */
export const BEAST_FRONT: Record<Exclude<Look['feature'], 'human' | 'masked'>, number> = { fox: 72, bear: 84, python: 60, ape: 52, eagle: 44, spider: 66, whale: 88, hydra: 66, turtle: 90 };

/** 異獸：重剪影、墨毛與神態，座標以腳下為原點、朝前為 +x */
export function drawBeast(ink: Ink, beast: Beast): Spots {
  const paint = BEASTS[beast.look.feature as keyof typeof BEASTS];
  return paint(ink, motionOf(beast), beast.look, beast.colors);
}
