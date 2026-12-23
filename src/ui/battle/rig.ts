import type { Look, TreasureShape } from '../../core/data';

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
}

export const POSES = {
  stand: { rot: 0, lean: 2, head: 0, armF: [26, 24], armB: [-14, 22], legF: [12, -8], legB: [-12, -6] },
  idle: { rot: 0, lean: 8, head: 0, armF: [48, 78], armB: [18, 98], legF: [28, -20], legB: [-24, -22] },
  dash: { rot: 0, lean: 30, head: -10, armF: [30, 90], armB: [-40, 80], legF: [58, -62], legB: [-42, -28] },
  windup: { rot: 0, lean: -8, head: 4, armF: [34, 104], armB: [-58, 112], legF: [18, -24], legB: [-30, -34] },
  jab: { rot: 0, lean: 20, head: -4, armF: [94, -4], armB: [-8, 118], legF: [44, -34], legB: [-40, -6] },
  cross: { rot: 0, lean: 28, head: -6, armF: [16, 112], armB: [97, -3], legF: [46, -40], legB: [-44, -4] },
  kick: { rot: 0, lean: -26, head: 12, armF: [18, 92], armB: [-26, 78], legF: [106, -4], legB: [-6, -12] },
  charge: { rot: 0, lean: -4, head: 4, armF: [62, 100], armB: [48, 112], legF: [34, -32], legB: [-32, -22] },
  release: { rot: 0, lean: 16, head: -4, armF: [94, 0], armB: [84, 6], legF: [42, -32], legB: [-40, -8] },
  raise: { rot: 0, lean: -8, head: -12, armF: [166, 6], armB: [150, 12], legF: [24, -16], legB: [-24, -14] },
  slam: { rot: 0, lean: 40, head: -8, armF: [66, 0], armB: [54, 6], legF: [58, -66], legB: [-44, -30] },
  slashUp: { rot: 0, lean: -10, head: 0, armF: [150, 20], armB: [-30, 60], legF: [30, -24], legB: [-34, -16] },
  slashDown: { rot: 0, lean: 32, head: -8, armF: [70, -10], armB: [-50, 40], legF: [52, -46], legB: [-46, -6] },
  hurt: { rot: -6, lean: -24, head: -22, armF: [14, 44], armB: [-34, 34], legF: [22, -14], legB: [-32, -20] },
  dizzy: { rot: 0, lean: 12, head: 26, armF: [8, 8], armB: [-6, 10], legF: [12, -22], legB: [-14, -18] },
  fall: { rot: -58, lean: -8, head: -16, armF: [116, 12], armB: [94, 20], legF: [46, -40], legB: [12, -30] },
  down: { rot: -90, lean: 0, head: -6, armF: [150, 10], armB: [30, 10], legF: [6, -14], legB: [-2, -4] },
  meditate: { rot: 0, lean: 0, head: 6, armF: [44, 92], armB: [40, 98], legF: [24, -22], legB: [-24, -20] },
  win: { rot: 0, lean: -4, head: -10, armF: [172, -10], armB: [-22, 84], legF: [12, -6], legB: [-14, -6] },
} satisfies Record<string, Pose>;

export type PoseName = keyof typeof POSES;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function blend(a: Pose, b: Pose, t: number): Pose {
  const pair = (p: [number, number], q: [number, number]): [number, number] => [mix(p[0], q[0], t), mix(p[1], q[1], t)];
  return {
    rot: mix(a.rot, b.rot, t), lean: mix(a.lean, b.lean, t), head: mix(a.head, b.head, t),
    armF: pair(a.armF, b.armF), armB: pair(a.armB, b.armB),
    legF: pair(a.legF, b.legF), legB: pair(a.legB, b.legB),
  };
}

interface Point { x: number; y: number }

const BONES = { torso: 60, neck: 22, head: 16, upperArm: 31, forearm: 31, thigh: 43, shin: 43 };
/** 小人在舞台上的整體大小 */
export const FIGURE_SCALE = 1.25;
const INK = '#241f18';

export interface Figure {
  x: number;
  /** 離地高度 */
  lift: number;
  facing: 1 | -1;
  pose: Pose;
  look: Look;
  /** 受擊閃紅，0 到 1 */
  flash: number;
  opacity: number;
  weapon?: 'sword' | 'blade';
  /** 預設畫出腳下的影子；戰鬥舞台自己畫 */
  shadow?: boolean;
}

function tint(hex: string, amount: number): string {
  if (amount <= 0) return hex;
  const value = parseInt(hex.slice(1), 16);
  const channel = (shift: number, target: number) =>
    Math.round(mix((value >> shift) & 255, target, amount));
  return `rgb(${channel(16, 226)} ${channel(8, 48)} ${channel(0, 30)})`;
}

/** 以骨架畫出水墨風小人，並回傳出招點、兵刃尖端與身體中心供特效使用。 */
export function drawFigure(ctx: CanvasRenderingContext2D, figure: Figure, ground: number, time: number): { hand: Point; chest: Point; tip: Point } {
  const { pose, look, facing } = figure;
  const s = look.scale * FIGURE_SCALE;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const along = (from: Point, deg: number, length: number): Point => ({
    x: from.x + Math.sin(rad(deg)) * length * s * facing,
    y: from.y + Math.cos(rad(deg)) * length * s,
  });
  const armLength = look.feature === 'ape' ? 1.28 : 1;

  // 先以髖部為原點求出關節，再把最低點貼到地面，腳就不會浮空或穿地
  const hip: Point = { x: 0, y: 0 };
  const up = 180 - (pose.lean + pose.rot);
  const neck = along(hip, up, BONES.torso);
  const head = along(neck, 180 - (pose.lean * 0.4 + pose.head + pose.rot), BONES.neck);
  const limb = (root: Point, [a, b]: [number, number], first: number, second: number) => {
    const joint = along(root, a - pose.rot, first);
    return { root, joint, tip: along(joint, a + b - pose.rot, second) };
  };
  const shoulder = along(hip, up, BONES.torso - 6);
  const armF = limb(shoulder, pose.armF, BONES.upperArm * armLength, BONES.forearm * armLength);
  const armB = limb(shoulder, pose.armB, BONES.upperArm * armLength, BONES.forearm * armLength);
  const legF = limb(hip, pose.legF, BONES.thigh, BONES.shin);
  const legB = limb(hip, pose.legB, BONES.thigh, BONES.shin);
  const lowest = Math.max(legF.tip.y, legB.tip.y, legF.joint.y, legB.joint.y, hip.y + 8 * s, neck.y + 8 * s, head.y + BONES.head * s);
  const offset = { x: figure.x, y: ground - lowest - 5 * s - figure.lift };

  const color = {
    robe: tint(look.robe, figure.flash), trim: tint(look.trim, figure.flash),
    skin: tint(look.skin, figure.flash), ink: tint(INK, figure.flash * 0.6),
  };

  ctx.save();
  if (figure.shadow !== false) {
    ctx.globalAlpha = figure.opacity * 0.28;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(figure.x + ((head.x + legB.tip.x) / 2) * 0.5, ground + 4, (46 + Math.abs(head.x) * 0.5) * s, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = figure.opacity;
  ctx.translate(offset.x, offset.y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const taper = (a: Point, b: Point, wa: number, wb: number, fill: string) => {
    const angle = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
    const [ra, rb] = [wa * s, wb * s];
    ctx.beginPath();
    ctx.arc(a.x, a.y, ra, angle, angle + Math.PI);
    ctx.arc(b.x, b.y, rb, angle + Math.PI, angle + Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = color.ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  };
  const dot = (p: Point, r: number, fill: string) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * s, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = color.ink;
    ctx.stroke();
  };
  const brush = (points: Point[], width: number, stroke: string) => {
    const [first, second, third] = points;
    if (!first || !second || !third) return;
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    ctx.quadraticCurveTo(second.x, second.y, third.x, third.y);
    for (const [w, c] of [[width + 4, color.ink], [width, stroke]] as const) {
      ctx.lineWidth = w * s;
      ctx.strokeStyle = c;
      ctx.stroke();
    }
  };
  const drawLeg = ({ root, joint, tip }: typeof legF) => {
    taper(root, joint, 10 * look.bulk, 8, color.trim);
    taper(joint, tip, 8, 5.5, color.trim);
    taper(tip, { x: tip.x + 11 * facing * s * Math.cos(rad(pose.rot)), y: tip.y + 11 * s * Math.sin(rad(pose.rot)) }, 5.5, 4, color.ink);
  };
  const drawArm = ({ root, joint, tip }: typeof armF) => {
    dot(tip, 6.5 * Math.sqrt(look.bulk), color.skin);
    taper(root, joint, 8.5 * look.bulk, 8.5, color.robe);
    // 寬袖：越靠近手腕越寬
    taper(joint, { x: mix(joint.x, tip.x, 0.78), y: mix(joint.y, tip.y, 0.78) }, 7, 10.5, color.robe);
  };

  const sway = Math.sin(time / 420 + figure.x) * 5;
  const behind = (dx: number, dy: number): Point => ({ x: hip.x - dx * facing * s, y: hip.y + dy * s });
  if (look.feature === 'fox') brush([hip, behind(52, 20 + sway), behind(66, -34 + sway * 2)], 15, color.robe);
  if (look.feature === 'python') brush([hip, behind(34, 70), behind(86, 62 + sway)], 13, color.skin);
  if (look.feature === 'ape') brush([hip, behind(50, 26), behind(52, -30 + sway)], 6, color.skin);
  if (look.feature === 'spider') {
    for (const [reach, height] of [[62, -92], [76, -58], [70, -18]] as const) {
      brush([shoulder, { x: shoulder.x - reach * 0.6 * facing * s, y: shoulder.y + (height - 20) * s * 0.6 }, { x: shoulder.x - reach * facing * s, y: shoulder.y + (height * 0.2 + 34 + sway) * s }], 4, color.skin);
    }
  }
  if (look.feature === 'eagle') {
    for (const spread of [0, 1, 2]) {
      brush([shoulder, { x: shoulder.x - (40 + spread * 8) * facing * s, y: shoulder.y - (30 - spread * 22) * s }, { x: shoulder.x - (78 - spread * 6) * facing * s, y: shoulder.y + (6 + spread * 26 + sway) * s }], 10, color.robe);
    }
  }

  if (look.treasure) {
    // 靈寶懸在身後肩上，倒地時跟著落下
    const float = { x: shoulder.x - 46 * facing * s, y: shoulder.y + (Math.sin(time / 520) * 5 - 26) * s };
    drawTreasure(ctx, look.treasure.shape, look.treasure.color, float, s, time);
  }

  drawArm(armB);
  drawLeg(legB);
  drawLeg(legF);

  // 衣襬隨雙腿張開，軀幹與腰帶
  const hem = (leg: typeof legF, spread: number): Point => ({
    x: mix(leg.root.x, leg.joint.x, 0.92) + spread * s * facing, y: mix(leg.root.y, leg.joint.y, 0.92),
  });
  const [front, back] = [hem(legF, 9), hem(legB, -10)];
  ctx.beginPath();
  ctx.moveTo(hip.x + 11 * look.bulk * s * facing, hip.y - 4 * s);
  ctx.lineTo(front.x, front.y);
  ctx.quadraticCurveTo((front.x + back.x) / 2, Math.max(front.y, back.y) + 8 * s, back.x + sway * 0.4, back.y);
  ctx.lineTo(hip.x - 11 * look.bulk * s * facing, hip.y - 4 * s);
  ctx.closePath();
  ctx.fillStyle = color.robe;
  ctx.fill();
  ctx.strokeStyle = color.ink;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  taper(hip, along(hip, up, BONES.torso - 10), 11.5 * look.bulk, 14.5 * look.bulk, color.robe);
  const collar = along(hip, up, BONES.torso - 2);
  ctx.beginPath();
  ctx.moveTo(collar.x - 4 * facing * s, collar.y);
  ctx.lineTo(along(hip, up, 22).x + 8 * facing * s, along(hip, up, 22).y);
  ctx.strokeStyle = color.trim;
  ctx.lineWidth = 5 * s;
  ctx.stroke();
  taper(along(hip, up + 90, 9 * look.bulk), along(hip, up - 90, 9 * look.bulk), 4.5, 4.5, color.trim);
  brush([hip, behind(16, 16), behind(26 + sway, 34)], 3.5, color.trim);

  drawHead(ctx, { head, facing, s, look, color, tilt: rad((pose.lean * 0.4 + pose.head + pose.rot) * facing), sway });

  let tip = armF.tip;
  if (figure.weapon) {
    const angle = pose.armF[0] + pose.armF[1] - pose.rot;
    tip = along(armF.tip, angle + 18, figure.weapon === 'sword' ? 74 : 56);
    ctx.beginPath();
    ctx.moveTo(armF.tip.x, armF.tip.y);
    ctx.lineTo(tip.x, tip.y);
    const width = figure.weapon === 'sword' ? 5 : 10;
    for (const [w, c] of [[width + 4, INK], [width, look.blade ?? '#dfe6e6']] as const) {
      ctx.lineWidth = w;
      ctx.strokeStyle = c;
      ctx.stroke();
    }
  }
  drawArm(armF);
  ctx.restore();

  const world = (p: Point): Point => ({ x: p.x + offset.x, y: p.y + offset.y });
  return { hand: world(armF.tip), chest: world(along(hip, up, BONES.torso * 0.6)), tip: world(tip) };
}

/** 靈寶的簡筆造型，以自身為中心，約 24 單位見方 */
export function drawTreasure(ctx: CanvasRenderingContext2D, shape: TreasureShape, color: string, at: Point, s: number, time: number): void {
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.scale(s, s);
  const draw = (path: () => void, fill: string | null = color) => {
    ctx.beginPath();
    path();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();
  };
  const circle = (x: number, y: number, r: number, fill: string | null = color) => draw(() => ctx.arc(x, y, r, 0, Math.PI * 2), fill);
  const polygon = (...points: [number, number][]) => draw(() => {
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
  });

  const { globalAlpha } = ctx;
  ctx.globalAlpha = globalAlpha * (0.24 + Math.sin(time / 380) * 0.08);
  ctx.beginPath();
  ctx.arc(0, 0, 21, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = globalAlpha;

  switch (shape) {
    case 'orb':
      circle(0, 0, 10);
      break;
    case 'ring':
      draw(() => {
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.moveTo(4, 0);
        ctx.arc(0, 0, 4, 0, Math.PI * 2, true);
      });
      break;
    case 'gourd':
      circle(0, 6, 9);
      circle(0, -6, 6);
      polygon([-2, -15], [2, -15], [2, -11], [-2, -11]);
      break;
    case 'mirror':
      circle(0, -2, 11);
      circle(0, -2, 7, '#f4f1e4');
      polygon([-2, 9], [2, 9], [2, 17], [-2, 17]);
      break;
    case 'bell':
      draw(() => {
        ctx.moveTo(-11, 9);
        ctx.quadraticCurveTo(-7, 4, -7, -4);
        ctx.quadraticCurveTo(0, -17, 7, -4);
        ctx.quadraticCurveTo(7, 4, 11, 9);
        ctx.closePath();
      });
      circle(0, 12, 2.5);
      break;
    case 'banner':
      polygon([-9, -14], [10, -10], [6, -2], [11, 7], [-9, 5]);
      draw(() => {
        ctx.moveTo(-9, -17);
        ctx.lineTo(-9, 17);
      }, null);
      break;
    case 'paper':
      circle(0, -9, 5);
      polygon([-10, -3], [10, -3], [4, 3], [7, 15], [0, 9], [-7, 15], [-4, 3]);
      break;
    case 'seal':
      polygon([-11, 0], [11, 0], [11, 11], [-11, 11]);
      polygon([-5, -10], [5, -10], [8, 0], [-8, 0]);
      break;
    case 'lamp':
      polygon([-10, 2], [10, 2], [5, 11], [-5, 11]);
      draw(() => {
        ctx.moveTo(0, -13);
        ctx.quadraticCurveTo(8, -2, 0, 1);
        ctx.quadraticCurveTo(-8, -2, 0, -13);
      }, '#f6d27a');
      break;
    case 'hourglass':
      polygon([-7, -10], [7, -10], [1.5, 0], [7, 10], [-7, 10], [-1.5, 0]);
      polygon([-10, -14], [10, -14], [10, -10], [-10, -10]);
      polygon([-10, 10], [10, 10], [10, 14], [-10, 14]);
      break;
    case 'scale':
      draw(() => {
        ctx.moveTo(0, -14);
        ctx.quadraticCurveTo(14, -8, 11, 3);
        ctx.quadraticCurveTo(8, 11, 0, 15);
        ctx.quadraticCurveTo(-8, 11, -11, 3);
        ctx.quadraticCurveTo(-14, -8, 0, -14);
      });
      draw(() => {
        ctx.moveTo(0, -8);
        ctx.lineTo(0, 9);
        ctx.moveTo(-6, -3);
        ctx.quadraticCurveTo(-5, 4, 0, 9);
        ctx.quadraticCurveTo(5, 4, 6, -3);
      }, null);
      break;
    case 'tassel':
      polygon([0, -17], [4, -9], [2.5, -3], [-2.5, -3], [-4, -9]);
      draw(() => {
        ctx.moveTo(-3, 2);
        ctx.lineTo(-7, 16);
        ctx.lineTo(7, 16);
        ctx.lineTo(3, 2);
        ctx.closePath();
        ctx.moveTo(-1.5, 5);
        ctx.lineTo(-2.5, 16);
        ctx.moveTo(1.5, 5);
        ctx.lineTo(2.5, 16);
      });
      circle(0, 0, 3.5, '#d8b45c');
      break;
    case 'slip':
      polygon([-7, -14], [7, -14], [7, 14], [-7, 14]);
      draw(() => {
        ctx.moveTo(-7, -9);
        ctx.lineTo(7, -9);
        ctx.moveTo(-7, 9);
        ctx.lineTo(7, 9);
      }, null);
      break;
    case 'coin':
      circle(0, 0, 12);
      polygon([-4, -4], [4, -4], [4, 4], [-4, 4]);
      break;
    case 'compass':
      circle(0, 0, 13);
      circle(0, 0, 9, '#f4f1e4');
      draw(() => {
        ctx.moveTo(4, -7);
        ctx.lineTo(2, 2);
        ctx.lineTo(-4, 7);
        ctx.lineTo(-2, -2);
        ctx.closePath();
      }, '#b8433a');
      break;
    case 'flame':
      draw(() => {
        ctx.moveTo(-2, -17);
        ctx.bezierCurveTo(4, -9, 13, -4, 11, 6);
        ctx.bezierCurveTo(9, 16, -9, 16, -11, 6);
        ctx.bezierCurveTo(-12, -2, -5, -7, -2, -17);
      });
      draw(() => {
        ctx.moveTo(1, -3);
        ctx.bezierCurveTo(8, 4, 5, 11, 0, 11);
        ctx.bezierCurveTo(-6, 11, -6, 4, 1, -3);
      }, '#f8c24e');
      break;
    case 'array':
      circle(0, 0, 14, null);
      for (const turn of [0, 1, 2]) {
        ctx.save();
        ctx.rotate((turn * Math.PI * 2) / 3);
        polygon([-2, 3], [-2, -11], [0, -16], [2, -11], [2, 3]);
        polygon([-5, 3], [5, 3], [5, 5], [-5, 5]);
        ctx.restore();
      }
      break;
    case 'pouch':
      draw(() => {
        ctx.moveTo(-5, -5);
        ctx.quadraticCurveTo(-16, 6, -9, 14);
        ctx.lineTo(9, 14);
        ctx.quadraticCurveTo(16, 6, 5, -5);
        ctx.closePath();
      });
      polygon([-8, -13], [-3, -10], [0, -14], [3, -10], [8, -13], [5, -5], [-5, -5]);
      break;
  }
  ctx.restore();
}

interface HeadInfo {
  head: Point;
  facing: 1 | -1;
  s: number;
  look: Look;
  color: { robe: string; trim: string; skin: string; ink: string };
  tilt: number;
  sway: number;
}

/** 頭部在自己的座標系繪製：x 朝前、y 朝下 */
function drawHead(ctx: CanvasRenderingContext2D, { head, facing, s, look, color, tilt, sway }: HeadInfo): void {
  const r = BONES.head;
  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(tilt);
  ctx.scale(facing * s, s);
  ctx.strokeStyle = color.ink;
  ctx.lineWidth = 2.2;

  const shape = (fill: string, draw: () => void) => {
    ctx.beginPath();
    draw();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
  };
  const circle = (x: number, y: number, radius: number, fill: string) =>
    shape(fill, () => ctx.arc(x, y, radius, 0, Math.PI * 2));
  const polygon = (fill: string, ...points: [number, number][]) =>
    shape(fill, () => {
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
    });
  const { feature } = look;

  if (feature === 'fox') {
    polygon(color.robe, [-13, -8], [-12, -32], [-1, -14]);
    polygon(color.robe, [0, -14], [8, -31], [12, -9]);
  }
  if (feature === 'bear' || feature === 'ape') {
    circle(-9, -13, 6, color.skin);
    circle(8, -14, 5.5, color.skin);
  }
  if (feature === 'python') polygon(color.robe, [-8, -18], [-26, -2], [-18, 22], [4, 18], [10, -14]);

  circle(0, 0, r, color.skin);

  switch (feature) {
    case 'human':
    case 'masked':
      // 髮髻與垂髮
      shape(color.ink, () => {
        ctx.arc(0, 0, r, Math.PI * 0.72, Math.PI * 1.82);
        ctx.quadraticCurveTo(0, -4, -6, 12);
        ctx.closePath();
      });
      circle(-3, -r - 5, 6, color.ink);
      ctx.beginPath();
      ctx.moveTo(-12, 6);
      ctx.quadraticCurveTo(-24, 14, -26 - sway * 0.6, 32);
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-15, -6);
      ctx.lineTo(14, -7);
      ctx.strokeStyle = color.trim;
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.strokeStyle = color.ink;
      ctx.lineWidth = 2.2;
      if (feature === 'masked') polygon(color.trim, [15, 2], [14, 11], [2, 17], [-8, 12], [-4, 2]);
      break;
    case 'fox':
      polygon(color.trim, [10, -2], [30, 7], [8, 12]);
      break;
    case 'bear':
      circle(13, 5, 7.5, color.trim);
      circle(19, 3, 2.5, color.ink);
      break;
    case 'ape':
      circle(9, 4, 9, color.trim);
      break;
    case 'python':
      polygon(color.skin, [6, -8], [28, 2], [26, 8], [4, 12]);
      ctx.beginPath();
      ctx.moveTo(27, 6);
      ctx.lineTo(37, 8 + sway * 0.4);
      ctx.strokeStyle = '#a5321f';
      ctx.stroke();
      break;
    case 'eagle':
      polygon(color.trim, [-14, -8], [-26, -16], [-8, -16], [-10, -26], [4, -15]);
      polygon('#c9782a', [12, -4], [30, 3], [24, 11], [10, 8]);
      break;
    case 'spider':
      for (const [x, y] of [[4, -8], [10, -7], [13, 5], [6, 5]] as const) circle(x, y, 2, '#8ff0a0');
      break;
  }
  if (feature !== 'spider') {
    ctx.beginPath();
    ctx.ellipse(8, -1, 2, 3.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = color.ink;
    ctx.fill();
  }
  ctx.restore();
}
