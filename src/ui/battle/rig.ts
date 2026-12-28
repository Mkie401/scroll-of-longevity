import type { Look } from '../../core/data';
import { drawBeast } from './beasts';
import type { Point } from './camera';
import type { Cloth } from './cloth';
import { drawCultivator } from './cultivator';
import { Ink, clamp, mix } from './ink';
import { drawTreasure } from './treasure';

export { drawTreasure };

/** 角度以度為單位：四肢 0 為垂下、正值朝前；手肘與膝蓋是相對上一節的角度。 */
export interface Pose {
  /** 整個身體的旋轉，負值為後仰倒下 */
  rot: number;
  lean: number;
  head: number;
  armF: [number, number];
  armB: [number, number];
  legF: [number, number];
  legB: [number, number];
  /** 兵刃相對前臂的角度 */
  wrist?: number;
  /** 伏低的程度，0 到 1；妖獸倒地時整個身軀跟著塌下 */
  sink?: number;
  /** 異獸伏身蓄勢，0 到 1；修士以腿部的角度表現，不看這一項 */
  crouch?: number;
  /** 雙手握拳 */
  fist?: boolean;
}

/** 動作幅度收斂，靠衣袖與步法傳達氣勢 */
export const POSES = {
  // 一手負後，一手自然垂下
  stand: { rot: 0, lean: 1, head: 0, armF: [10, 18], armB: [-36, 44], legF: [7, -5], legB: [-7, -4], wrist: 36 },
  // 後手捏劍訣置於胸前
  idle: { rot: 0, lean: 3, head: 2, armF: [8, 24], armB: [26, 88], legF: [13, -9], legB: [-13, -6], wrist: 34 },
  dash: { rot: 0, lean: 20, head: -8, armF: [-26, 26], armB: [28, 76], legF: [42, -44], legB: [-34, -22], wrist: -46 },
  windup: { rot: 0, lean: -5, head: 3, armF: [-32, 84], armB: [46, 46], legF: [15, -15], legB: [-19, -20], wrist: 60 },
  jab: { fist: true, rot: 0, lean: 11, head: -3, armF: [86, 2], armB: [-22, 64], legF: [28, -22], legB: [-28, -4] },
  cross: { fist: true, rot: 0, lean: 14, head: -4, armF: [-10, 78], armB: [88, 0], legF: [30, -24], legB: [-30, -4] },
  // 拳收腰後蓄滿，再沉馬一拳打直
  draw: { fist: true, rot: 0, lean: -4, head: 4, armF: [44, 60], armB: [-58, 104], legF: [40, -48], legB: [-34, -18], crouch: 0.8 },
  smash: { fist: true, rot: 0, lean: 24, head: -12, armF: [-46, 84], armB: [90, -1], legF: [52, -54], legB: [-46, -4], crouch: 0.5 },
  kick: { fist: true, rot: 0, lean: -11, head: 6, armF: [30, 50], armB: [-34, 30], legF: [64, -6], legB: [-6, -10] },
  // 沉身斂劍於後，力蓄在後腿
  coil: { rot: 0, lean: 7, head: -6, armF: [-52, 34], armB: [52, 62], legF: [34, -44], legB: [-22, -40], wrist: -52, crouch: 1 },
  // 舉劍過頂，身形後引
  loom: { rot: 0, lean: -9, head: 4, armF: [148, 42], armB: [64, 26], legF: [24, -34], legB: [-20, -28], wrist: 34, crouch: 0.6 },
  // 劍勢走盡，身隨劍去
  followDown: { rot: 0, lean: 21, head: -8, armF: [16, -2], armB: [-62, 22], legF: [44, -46], legB: [-40, -6], wrist: -26 },
  followUp: { rot: 0, lean: -8, head: -5, armF: [150, 24], armB: [-50, 24], legF: [22, -16], legB: [-28, -8], wrist: 40 },
  // 異獸撲擊
  pounce: { rot: 0, lean: 19, head: 2, armF: [92, 8], armB: [70, 10], legF: [34, -26], legB: [-32, -6] },
  // 雙手合攏掐訣
  charge: { rot: 0, lean: -1, head: 5, armF: [38, 86], armB: [30, 96], legF: [12, -9], legB: [-13, -7], wrist: 40 },
  // 背劍捏訣：劍反收在臂後，另一手劍指豎在胸前
  seal: { rot: 0, lean: -2, head: 5, armF: [-26, 8], armB: [36, 128], legF: [13, -9], legB: [-13, -7], wrist: -170 },
  // 劍指隨目光指向對手，號令已成形的法術
  bid: { rot: 0, lean: 9, head: -3, armF: [-38, 6], armB: [84, 4], legF: [25, -21], legB: [-24, -6], wrist: -158 },
  // 劍指朝天，引動天雷地氣
  invoke: { rot: 0, lean: -5, head: -10, armF: [-30, 8], armB: [152, 16], legF: [13, -9], legB: [-14, -8], wrist: -166 },
  // 紮馬沉身，雙拳收在腰際
  brace: { fist: true, rot: 0, lean: 1, head: 2, armF: [-34, 96], armB: [-24, 92], legF: [38, -44], legB: [-34, -14], wrist: -120 },
  // 沉馬，雙臂交叉架在面前
  guard: { fist: true, rot: 0, lean: 5, head: 4, armF: [52, 92], armB: [64, 74], legF: [38, -42], legB: [-34, -14], wrist: -100 },
  // 雙袖向兩側徐徐張開
  open: { rot: 0, lean: -5, head: -7, armF: [-62, -12], armB: [68, 22], legF: [11, -8], legB: [-12, -6], wrist: -150 },
  // 劍指點出，後袖拂開
  release: { rot: 0, lean: 8, head: -3, armF: [90, -2], armB: [-42, 22], legF: [24, -20], legB: [-24, -5], wrist: 6 },
  // 托印向天
  raise: { rot: 0, lean: -4, head: -9, armF: [124, 26], armB: [106, 34], legF: [11, -8], legB: [-12, -7] },
  slam: { rot: 0, lean: 11, head: 2, armF: [58, 12], armB: [48, 14], legF: [22, -22], legB: [-22, -10] },
  slashUp: { rot: 0, lean: -4, head: -2, armF: [128, 16], armB: [-38, 30], legF: [20, -16], legB: [-24, -10], wrist: 14 },
  slashDown: { rot: 0, lean: 15, head: -5, armF: [60, -4], armB: [-46, 28], legF: [34, -32], legB: [-32, -4], wrist: 10 },
  hurt: { rot: -4, lean: -13, head: -10, armF: [44, 18], armB: [-44, 12], legF: [14, -8], legB: [-22, -14], wrist: 30 },
  // 重擊之下弓身後仰
  reel: { rot: -7, lean: -22, head: -16, armF: [66, 22], armB: [-62, 16], legF: [30, -14], legB: [-26, -30], wrist: 40 },
  // 以手扶額，身形微晃
  dizzy: { rot: 0, lean: 9, head: 16, armF: [48, 104], armB: [-8, 16], legF: [9, -14], legB: [-12, -14], wrist: 60, sink: 0.12 },
  fall: { rot: -20, lean: -14, head: -12, armF: [78, 14], armB: [52, 18], legF: [38, -36], legB: [6, -40], wrist: 30, sink: 0.45 },
  // 單膝跪地
  down: { rot: 0, lean: 30, head: 24, armF: [20, 18], armB: [34, 22], legF: [86, -86], legB: [-4, -84], wrist: 14, sink: 1 },
  meditate: { rot: 0, lean: 0, head: 6, armF: [22, 78], armB: [18, 84], legF: [9, -7], legB: [-9, -5], wrist: 50 },
  win: { rot: 0, lean: -1, head: -5, armF: [6, 14], armB: [-38, 46], legF: [6, -4], legB: [-7, -3], wrist: 30 },
} satisfies Record<string, Pose>;

export type PoseName = keyof typeof POSES;

const WRIST = 18;

/** 依序發力：腿與腰先動，再到肩、肘，最後才是手腕。數字是各部位晚起步的比例 */
const LAG = { hips: 0, head: 0.08, shoulder: 0.1, elbow: 0.18, wrist: 0.28 };

/** 由 a 過渡到 b；ease 把 0 到 1 的時間換成各部位的進度 */
export function flow(a: Pose, b: Pose, t: number, ease: (t: number) => number): Pose {
  const at = (lag: number) => ease(clamp((t - lag) / (1 - LAG.wrist)));
  const [hips, head, shoulder, elbow, wrist] = [at(LAG.hips), at(LAG.head), at(LAG.shoulder), at(LAG.elbow), at(LAG.wrist)];
  const pair = (p: [number, number], q: [number, number], first: number, second: number): [number, number] => [mix(p[0], q[0], first), mix(p[1], q[1], second)];
  return {
    rot: mix(a.rot, b.rot, hips), lean: mix(a.lean, b.lean, hips), head: mix(a.head, b.head, head),
    armF: pair(a.armF, b.armF, shoulder, elbow), armB: pair(a.armB, b.armB, shoulder, elbow),
    legF: pair(a.legF, b.legF, hips, hips), legB: pair(a.legB, b.legB, hips, hips),
    wrist: mix(a.wrist ?? WRIST, b.wrist ?? WRIST, wrist), sink: mix(a.sink ?? 0, b.sink ?? 0, hips),
    crouch: mix(a.crouch ?? 0, b.crouch ?? 0, hips), fist: b.fist,
  };
}

/** 全身停在 a 與 b 之間的同一個進度 */
export const blend = (a: Pose, b: Pose, amount: number): Pose => flow(a, b, 1, (t) => t * amount);

/** 身形約七頭身：頭小、衣長 */
const BONES = { torso: 52, neck: 17, upperArm: 29, forearm: 28, thigh: 48, shin: 47, head: 13 };
/** 小人在舞台上的整體大小 */
export const FIGURE_SCALE = 1.25;
const INK = '#26231f';

export interface Figure {
  x: number;
  /** 離地高度 */
  lift: number;
  facing: 1 | -1;
  pose: Pose;
  look: Look;
  /** 受擊泛紅，0 到 1 */
  flash: number;
  opacity: number;
  weapon?: 'sword' | 'blade';
  /** 預設畫出腳下的影子；戰鬥舞台自己畫 */
  shadow?: boolean;
  /** 勾勒的線色，預設為墨；夜色中改用月白 */
  line?: string;
  /** 衣料的慣性；省略時衣料只隨時間輕晃 */
  cloth?: Cloth;
}

function tint(hex: string, amount: number): string {
  if (amount <= 0) return hex;
  const value = parseInt(hex.slice(1), 16);
  const channel = (offset: number, target: number) => Math.round(mix((value >> offset) & 255, target, amount)).toString(16).padStart(2, '0');
  return `#${channel(16, 168)}${channel(8, 58)}${channel(0, 44)}`;
}

/** 一肢的三個關節 */
export interface Limb { root: Point; joint: Point; tip: Point }
export interface Colors { robe: string; trim: string; skin: string; ink: string }
/** 以髖部為原點、朝前為 +x 的骨架 */
export interface Skeleton {
  /** 沿脊椎向上 along、朝前 across 的位置 */
  body: (along: number, across: number) => Point;
  head: Point;
  tilt: number;
  armF: Limb;
  armB: Limb;
  legF: Limb;
  legB: Limb;
  /** 地面的高度 */
  floor: number;
}

const rad = (deg: number) => (deg * Math.PI) / 180;
const along = (from: Point, deg: number, length: number): Point => ({ x: from.x + Math.sin(rad(deg)) * length, y: from.y + Math.cos(rad(deg)) * length });

function skeletonOf(pose: Pose): Skeleton {
  const hip: Point = { x: 0, y: 0 };
  const lean = rad(pose.lean + pose.rot);
  const body = (up: number, across: number): Point => ({
    x: Math.sin(lean) * up + Math.cos(lean) * across, y: -Math.cos(lean) * up + Math.sin(lean) * across,
  });
  const limb = (root: Point, [a, b]: [number, number], first: number, second: number): Limb => {
    const joint = along(root, a - pose.rot, first);
    return { root, joint, tip: along(joint, a + b - pose.rot, second) };
  };
  const tilt = pose.lean * 0.35 + pose.head + pose.rot;
  const head = along(body(BONES.torso, 0), 180 - tilt, BONES.neck);
  const legF = limb(hip, pose.legF, BONES.thigh, BONES.shin);
  const legB = limb(hip, pose.legB, BONES.thigh, BONES.shin);
  return {
    body, head, tilt: rad(tilt), legF, legB,
    armF: limb(body(45, 1), pose.armF, BONES.upperArm, BONES.forearm),
    armB: limb(body(45, -1), pose.armB, BONES.upperArm, BONES.forearm),
    // 最低的關節貼到地面，腳就不會浮空或穿地
    floor: Math.max(legF.tip.y, legB.tip.y, legF.joint.y, legB.joint.y, 10, head.y + BONES.head) + 4,
  };
}

/** 畫出一名修士或一頭異獸，並回傳出招點、兵刃尖端與身體中心供特效使用。 */
export function drawFigure(ctx: CanvasRenderingContext2D, figure: Figure, ground: number, time: number): { hand: Point; sign: Point; chest: Point; tip: Point } {
  const { pose, look, facing, flash } = figure;
  const s = look.scale * FIGURE_SCALE;
  const heat = clamp(flash) * 0.36;
  const colors: Colors = { robe: tint(look.robe, heat), trim: tint(look.trim, heat), skin: tint(look.skin, heat), ink: tint(INK, heat * 0.5) };
  const human = look.feature === 'human' || look.feature === 'masked';
  const bones = skeletonOf(pose);
  // 異獸以腳下為原點，修士以髖部為原點
  const origin: Point = { x: figure.x, y: ground - figure.lift - (human ? bones.floor * s : 0) };

  figure.cloth?.begin({ x: origin.x / s, y: origin.y / s }, facing, time);

  ctx.save();
  if (figure.shadow !== false) {
    ctx.globalAlpha = figure.opacity * 0.22;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(figure.x, ground + 1, 44 * s, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = figure.opacity;
  ctx.translate(origin.x, origin.y);
  ctx.scale(facing * s, s);
  const ink = new Ink(ctx, figure.line ?? INK, INK, s);
  // 錯開雙方的擺動，不會整齊劃一
  const beat = time + figure.x * 7;
  if (look.treasure) {
    // 靈寶懸在身後肩上，倒地時跟著落下；造型不隨人物轉向
    const at = bones.body(62, -40);
    ctx.save();
    ctx.translate(at.x, at.y + Math.sin(time / 620) * 4);
    ctx.scale(facing, 1);
    drawTreasure(ctx, look.treasure.shape, look.treasure.color, { x: 0, y: 0 }, 1, time);
    ctx.restore();
  }
  const spots: { hand: Point; sign?: Point; chest: Point; tip: Point } = human
    ? drawCultivator(ink, { bones, look, colors, weapon: figure.weapon, wrist: pose.wrist ?? WRIST, time: beat, fist: pose.fist, cloth: figure.cloth })
    : drawBeast(ink, { pose, look, colors, time: beat, lift: figure.lift / s, cloth: figure.cloth });
  ctx.restore();

  const world = (p: Point): Point => ({ x: origin.x + p.x * facing * s, y: origin.y + p.y * s });
  return { hand: world(spots.hand), sign: world(spots.sign ?? spots.hand), chest: world(spots.chest), tip: world(spots.tip) };
}
