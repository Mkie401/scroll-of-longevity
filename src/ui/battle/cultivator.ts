import type { Look } from '../../core/data';
import type { Point } from './camera';
import { hang, type Cloth } from './cloth';
import { drawGrip, drawHand, type HandKind } from './hands';
import { between, clamp, mix, shift, tube, type Ink } from './ink';
import type { Colors, Limb, Skeleton } from './rig';

const LINEN = '#ece6d6';
const JADE = '#a9c4b2';
const STEEL = '#cfd6d4';
const BRONZE = '#8d7544';
/** 劍收在臂後時，手腕反折到這個角度以外 */
const REVERSED = 100;
const IRON = '#474b50';

interface Cultivator {
  bones: Skeleton;
  look: Look;
  colors: Colors;
  weapon?: 'sword' | 'blade';
  wrist: number;
  time: number;
  /** 拳腳招式握拳，其餘空手捏劍指或放鬆 */
  fist?: boolean;
  cloth?: Cloth;
}

const direction = (from: Point, to: Point): Point => {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  return { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
};
const move = (p: Point, along: Point, length: number): Point => ({ x: p.x + along.x * length, y: p.y + along.y * length });

/**
 * 身著道袍的修士，座標以髖部為原點、朝前為 +x。
 * 由後往前疊：後袖、內襯與雲履、長袍下裳、上衣、腰封、垂髮、頭、兵刃、前袖。
 */
export function drawCultivator(ink: Ink, { bones, look, colors, weapon, wrist, time, fist, cloth }: Cultivator): { hand: Point; sign: Point; chest: Point; tip: Point } {
  const { body, floor, armF, armB } = bones;
  const sway = Math.sin(time / 680);
  const above = (p: Point, margin = 2): Point => ({ x: p.x, y: Math.min(p.y, floor - margin) });

  const empty = ({ tip }: Limb): HandKind => (fist ? 'fist' : tip.y < 0 ? 'sign' : 'rest');
  // 握劍的手露在袖口之外
  const grip = weapon ? move(armF.tip, direction(armF.joint, armF.tip), 5) : armF.tip;
  const held = weapon && { grip, from: armF.joint, wrist, floor, kind: weapon, look, colors, time, cloth };
  const reversed = Math.abs(wrist) > REVERSED;
  let blade: Point | undefined;
  // 背劍時劍身貼在臂後，先畫才會被身體遮住
  if (held && reversed) blade = drawWeapon(ink, held);
  drawSleeve(ink, armB, { look, colors, floor, cloth, back: true, hand: empty(armB) });
  drawSkirt(ink, bones, look, colors, sway, cloth);
  drawTorso(ink, bones, look, colors);

  // 腰間兩條長帶
  const knot = body(2, 4);
  [[-3, 46, 0], [4, 38, 0.9]].forEach(([x, length, phase]) => {
    const drift = Math.sin(time / 560 + phase!) * 4;
    const points = hang(cloth, `sash${x}`, [knot, shift(knot, x! * 0.6 + 1, length! * 0.35), shift(knot, x! - 1 + drift * 0.6, length! * 0.7), shift(knot, x! - 3 + drift, length!)], 1.1).map((p) => above(p));
    ink.shape(tube(points, [0.9, 1.5, 1.7, 0.9]), colors.trim, 0.7);
  });

  drawHair(ink, bones, colors, time, cloth);
  drawHead(ink, bones, look, colors, time, cloth);

  if (held && !reversed) blade = drawWeapon(ink, held);
  drawSleeve(ink, armF, { look, colors, floor, cloth, back: false, hand: blade ? 'grip' : empty(armF), hilt: blade && direction(grip, blade) });
  return {
    hand: grip, sign: move(armB.tip, direction(armB.joint, armB.tip), 14), chest: body(30, 2),
    tip: blade ?? move(grip, direction(armF.joint, grip), 8),
  };
}

/** 廣袖：上緣沿著手臂，下緣自袖口垂落，再收回腋下 */
function drawSleeve(ink: Ink, { root, joint, tip }: Limb, { look, colors, floor, cloth, back, hand, hilt }: {
  look: Look; colors: Colors; floor: number; cloth?: Cloth; back: boolean; hand: HandKind; /** 握著兵刃時，朝劍尖的方向 */ hilt?: Point;
}): void {
  const { ctx } = ink;
  const upper = direction(root, joint);
  const fore = direction(joint, tip);
  // 手臂的下側：垂手時朝後、平舉時朝下
  const under = (d: Point): Point => ({ x: -d.y, y: d.x });
  const [u, f] = [under(upper), under(fore)];
  const lift = Math.max(0, -fore.y);
  const fall = direction({ x: 0, y: 0 }, { x: f.x * (1 - lift * 0.6) - fore.x * lift * 0.5, y: Math.max(0, f.y) + 0.5 + lift * 0.7 });
  const wide = 8 * Math.sqrt(look.bulk);

  if (hand !== 'grip') drawHand(ink, hand, tip, fore, colors.skin);
  else if (hilt) drawGrip(ink, tip, fore, move(tip, fore, 5), hilt, colors.skin);

  const cuffTop = move(move(tip, f, -4), fore, -2);
  const corner = hang(cloth, back ? 'sleeveB' : 'sleeveF', [cuffTop, move(move(tip, fall, 25 + look.bulk * 3), fore, -5)], 0.8)[1]!;
  corner.y = Math.min(corner.y, floor - 2);
  const outer = move(root, u, -wide);
  const armpit = move(move(root, u, wide * 1.1), upper, 5);
  const elbow = move(joint, { x: u.x + f.x, y: u.y + f.y }, -3.6);
  const belly = move(between(joint, corner, 0.5), fall, 8);
  belly.y = Math.min(belly.y, floor - 2);
  const sleeve = new Path2D();
  sleeve.moveTo(outer.x, outer.y);
  sleeve.quadraticCurveTo(elbow.x, elbow.y, cuffTop.x, cuffTop.y);
  const cuffBow = move(between(cuffTop, corner, 0.5), fore, 4);
  sleeve.quadraticCurveTo(cuffBow.x, cuffBow.y, corner.x, corner.y);
  sleeve.bezierCurveTo(belly.x, belly.y, mix(joint.x, armpit.x, 0.4) + fall.x * 9, mix(joint.y, armpit.y, 0.4) + fall.y * 9, armpit.x, armpit.y);
  const cap = move(root, upper, -wide * 0.9);
  sleeve.quadraticCurveTo(cap.x, cap.y, outer.x, outer.y);
  sleeve.closePath();

  ink.shape(sleeve, colors.robe);
  if (back) {
    ctx.save();
    ctx.globalAlpha *= 0.16;
    ctx.fillStyle = ink.wet;
    ctx.fill(sleeve);
    ctx.restore();
  }
  ink.wash(sleeve, corner, move(corner, fall, -24), 0.3);

  ctx.save();
  ctx.clip(sleeve);
  const rim = new Path2D();
  rim.moveTo(cuffTop.x, cuffTop.y);
  rim.quadraticCurveTo(cuffBow.x, cuffBow.y, corner.x, corner.y);
  ctx.strokeStyle = colors.trim;
  ctx.lineWidth = 6;
  ctx.stroke(rim);
  ctx.restore();
  // 自肘彎與肩頭落下的衣褶
  ink.stroke([move(joint, f, 1), between(joint, corner, 0.5), move(between(joint, corner, 0.86), fore, -1)], 1, 0.6);
  ink.stroke([move(root, upper, 9), between(root, belly, 0.55), between(joint, belly, 0.85)], 0.9, 0.45);
}

function drawSkirt(ink: Ink, { body, legF, legB, floor }: Skeleton, look: Look, colors: Colors, sway: number, cloth?: Cloth): void {
  const { ctx } = ink;
  const b = Math.sqrt(look.bulk);
  // 雲履與中衣
  for (const { joint, tip } of [legB, legF]) {
    ink.shape(tube([between(joint, tip, 0.15), between(joint, tip, 0.6), between(joint, tip, 0.96)], [5.5 * b, 4.6, 3.4]), LINEN, 1);
    const flat = clamp(Math.abs(direction(joint, tip).x) * 1.4 - 0.5);
    const toe = { x: tip.x + mix(11, -3, flat), y: tip.y + mix(1.4, 3, flat) };
    ink.shape(tube([shift(tip, -3, 0.5), shift(tip, 2, 0.6), toe, shift(toe, 2, -2.4)], [2.6, 3, 1.8, 0.8]), colors.ink, 0.8);
  }

  const reach = (leg: Limb) => 0.95 - 0.42 * clamp((Math.abs(leg.joint.x - leg.root.x) - 16) / 26);
  // 後襬最鬆，前襬貼著腿
  const waist = body(5, 0);
  const front = hang(cloth, 'hemF', [waist, shift(between(legF.joint, legF.tip, reach(legF)), 8, 0)], 0.16)[1]!;
  const back = hang(cloth, 'hemB', [waist, shift(between(legB.joint, legB.tip, reach(legB)), -11 + sway * 2.5, 1)], 0.42)[1]!;
  if (front.x < back.x + 16) front.x = back.x + 16;
  front.y = Math.min(front.y, floor - 5);
  back.y = Math.min(back.y, floor - 3);
  const [waistF, waistB] = [body(5, 7.5 * b), body(5, -8.5 * b)];
  const low = Math.min(floor - 2, Math.max(front.y, back.y) + 4);
  const middle = { x: mix(front.x, back.x, 0.5) + sway * 2, y: low };
  const kneeF = shift(legF.joint, 9 * b, 0);
  const kneeB = shift(legB.joint, -9 * b, 0);
  const skirt = new Path2D();
  skirt.moveTo(waistF.x, waistF.y);
  skirt.bezierCurveTo(waistF.x + 5, waistF.y + 14, kneeF.x, kneeF.y - 6, front.x, front.y);
  skirt.bezierCurveTo(mix(front.x, middle.x, 0.4), front.y + 5, mix(front.x, middle.x, 0.7), middle.y - 3, middle.x, middle.y);
  skirt.bezierCurveTo(mix(middle.x, back.x, 0.4), middle.y + 1, mix(middle.x, back.x, 0.7), back.y - 2, back.x, back.y);
  skirt.bezierCurveTo(kneeB.x - 1, kneeB.y + 4, waistB.x - 6, waistB.y + 16, waistB.x, waistB.y);
  skirt.closePath();
  ink.shape(skirt, colors.robe);
  ink.wash(skirt, { x: middle.x, y: low }, { x: middle.x, y: low - 46 }, 0.34);
  ink.wash(skirt, { x: Math.min(back.x, kneeB.x), y: 30 }, { x: mix(back.x, front.x, 0.55), y: 30 }, 0.2);

  ctx.save();
  ctx.clip(skirt);
  // 前襟的滾邊由腰際斜落到下襬
  const lapel = [body(5, 1), shift(between(waistF, front, 0.5), -7, 0), { x: mix(front.x, back.x, 0.26), y: low + 2 }] as const;
  ctx.lineWidth = 4.4;
  ctx.strokeStyle = ink.line;
  const edge = new Path2D();
  edge.moveTo(lapel[0].x, lapel[0].y);
  edge.quadraticCurveTo(lapel[1].x, lapel[1].y, lapel[2].x, lapel[2].y);
  ctx.globalAlpha *= 0.7;
  ctx.stroke(edge);
  ctx.globalAlpha /= 0.7;
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = colors.trim;
  ctx.stroke(edge);
  for (const [top, bottom, start, width] of [[-2, 0.5, 0.12, 1.1], [-5, 0.7, 0.2, 1], [-7, 0.88, 0.45, 0.9], [4, 0.1, 0.4, 0.8]] as const) {
    const from = body(5, top);
    const to = { x: mix(front.x, back.x, bottom), y: low - 3 };
    const bend = shift(between(from, to, 0.55), (0.45 - bottom) * 8, 0);
    ink.stroke([between(from, bend, start), bend, to], width, 0.55);
  }
  ctx.restore();
}

function drawTorso(ink: Ink, { body }: Skeleton, look: Look, colors: Colors): void {
  const { ctx } = ink;
  const b = Math.sqrt(look.bulk);
  const go = (path: Path2D, points: [number, number][]) => {
    const [first, ...rest] = points.map(([up, across]) => body(up, across));
    path.moveTo(first!.x, first!.y);
    for (let i = 0; i < rest.length; i += 3) path.bezierCurveTo(rest[i]!.x, rest[i]!.y, rest[i + 1]!.x, rest[i + 1]!.y, rest[i + 2]!.x, rest[i + 2]!.y);
  };
  const coat = new Path2D();
  go(coat, [[53, -3.4], [51, -7], [49, -10 * b], [43, -11 * b], [32, -12 * b], [16, -9 * b], [3, -8.6 * b],
    [1, -3], [1, 3], [3, 7.6 * b], [14, 9 * b], [26, 11 * b], [38, 9.6 * b], [46, 8 * b], [50, 5], [52, 3.4], [53, 1], [54, -1], [53, -3.4]]);
  coat.closePath();
  ink.shape(coat, colors.robe);
  ink.wash(coat, body(24, -12 * b), body(24, 3), 0.24);

  // 交領右衽：中衣一層、滾邊一層
  ctx.save();
  ctx.clip(coat);
  const collar = (points: [number, number][], width: number, color: string) => {
    const path = new Path2D();
    const [a, c, d] = points.map(([up, across]) => body(up, across));
    path.moveTo(a!.x, a!.y);
    path.quadraticCurveTo(c!.x, c!.y, d!.x, d!.y);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke(path);
  };
  collar([[54, 4], [44, 7], [34, 3]], 5, LINEN);
  collar([[54, 5], [45, 8.6], [36, 5]], 2.8, colors.trim);
  collar([[55, -2.6], [40, 5], [6, 5.4]], 7.4, ink.line);
  collar([[55, -2.6], [40, 5], [6, 5.4]], 6.4, LINEN);
  collar([[55, -4], [40, 2.6], [6, 3.4]], 4.2, colors.trim);
  ctx.restore();
  ink.stroke([body(36, -6 * b), body(22, -4 * b), body(9, -5 * b)], 0.9, 0.45);

  // 腰封與玉飾
  ink.shape(tube([body(4.5, -7.4 * b), body(4, 0), body(4.5, 6.6 * b)], [3.2, 3.6, 3.2]), colors.trim, 1);
  ink.stroke([body(6.4, -8 * b), body(6, 0), body(6.4, 7 * b)], 0.7, 0.4);
  const buckle = body(4.2, 4.6);
  const jade = new Path2D();
  jade.ellipse(buckle.x, buckle.y, 2.5, 3.2, 0, 0, Math.PI * 2);
  ink.shape(jade, JADE, 0.8);
}

/** 頭部自身的座標：x 朝前、y 朝下，換算回骨架座標 */
const onHead = ({ head, tilt }: Skeleton) => (x: number, y: number): Point => ({
  x: head.x + Math.cos(tilt) * x - Math.sin(tilt) * y, y: head.y + Math.sin(tilt) * x + Math.cos(tilt) * y,
});

/** 垂落肩後的長髮，受重力牽引，不跟著頭轉 */
function drawHair(ink: Ink, bones: Skeleton, colors: Colors, time: number, cloth?: Cloth): void {
  const at = onHead(bones);
  const root = at(-6.5, -1);
  const drift = Math.sin(time / 620) * 2.4;
  const away = -0.32 * bones.body(50, 0).x;
  const strand = (x: number, length: number, phase: number): Point[] => {
    const wave = Math.sin(time / 520 + phase) * 1.6;
    return hang(cloth, `hair${x}`, [root, shift(root, x - 3 + away * 0.2, length * 0.3), shift(root, x - 5 + drift + wave + away * 0.6, length * 0.68), shift(root, x - 9 + drift * 2 + wave * 2 + away, length)])
      .map((p) => ({ x: p.x, y: Math.min(p.y, bones.floor - 2) }));
  };
  ink.shape([tube(strand(0, 60, 0), [4.6, 5.2, 3.8, 0.4]), tube(strand(-3, 48, 1.2), [3.6, 4, 2.6, 0.3]), tube(strand(3, 52, 2.1), [3, 3.4, 2, 0.3])], colors.ink, 0.8);
  for (const x of [-2, 2]) ink.stroke(strand(x, 50, 0.4), 0.8, 0.5, '#6f7376');
}

function drawHead(ink: Ink, bones: Skeleton, look: Look, colors: Colors, time: number, cloth?: Cloth): void {
  const { ctx } = ink;
  const { head, tilt, body } = bones;
  const chin = onHead(bones)(-1.5, 8);
  ink.shape(tube([body(50, -0.6), between(body(50, -0.6), chin, 0.6), chin], [4, 3.3, 3.5]), colors.skin, 1);

  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(tilt);
  // 微側的臉：額、眉弓、鼻尖、唇、下頜
  const face = new Path2D('M6.4 -9.5C8.4 -7.4 8.7 -5 8.5 -3C9 -1.6 10.2 .4 10.3 1.3C10.3 2 9.3 2.1 8.9 2.4C9.2 3.2 9.2 3.8 8.7 4.3C9 5 8.8 5.6 8.4 6C8.6 7.6 7.6 9.6 5.6 10.4C2.6 10.8 -1.6 8.4 -4.4 5C-8 1 -8 -8 -2 -11.6Z');
  ink.shape(face, colors.skin, 1);
  ink.wash(face, { x: -4, y: 7 }, { x: 5, y: 1 }, 0.16);
  const line = (d: [number, number][], width: number, opacity = 1) => ink.stroke(d.map(([x, y]) => ({ x, y })), width, opacity, colors.ink);
  if (look.feature === 'masked') {
    // 遮住上半張臉的素面鐵具，只在眼處開一道細縫
    const mask = new Path2D('M7.4 -7.6C8.9 -5.4 9 -3.4 8.9 -2.4C9.6 -.8 10.7 .6 10.8 1.6C9.4 2.6 6.4 3.4 3.6 5.2C1 4.6 -1.4 2.4 -2.6 -1.4L-1.6 -7.2Z');
    ink.shape(mask, IRON, 0.9);
    ink.wash(mask, { x: -2, y: 3 }, { x: 8, y: -4 }, 0.5);
    ink.stroke([{ x: 3, y: -2 }, { x: 5.6, y: -2.7 }, { x: 8.3, y: -2.6 }], 1.7, 1, '#ddd6c2');
    ink.stroke([{ x: 3.6, y: 4.6 }, { x: 7, y: 2.7 }, { x: 10.4, y: 1.5 }], 1.3, 1, colors.trim);
  } else {
    line([[3, -4.7], [5.6, -5.7], [8.4, -4.9]], 1.5);
    line([[3.4, -2], [5.6, -2.9], [7.7, -2.1]], 1.5);
    line([[5.6, -2.4], [6, -1.7], [5.9, -1]], 1.7, 0.85);
  }
  line([[6.4, 4.9], [7.6, 4.7], [8.7, 4.5]], 1, 0.75);

  // 束髮、髮髻與鬢角
  const cap = new Path2D('M8 -8.6C7.6 -14 .6 -15.8 -5.4 -12.8C-12 -9.4 -12.2 1 -7.6 6.2C-5.6 5.2 -4.4 2.4 -3.8 -.6C-3.2 -4.6 2.8 -8.2 8 -8.6Z');
  ink.shape([cap, tube([{ x: -4.6, y: -12 }, { x: -5.8, y: -17 }, { x: -8.4, y: -21.4 }], [3, 4.4, 1.8])], colors.ink, 0.8);
  ink.shape(tube([{ x: -2.8, y: -5 }, { x: -1.6, y: 1.5 }, { x: -2.4, y: 7 }, { x: -1.4, y: 14 + Math.sin(time / 480) }], [1.6, 1.5, 0.9, 0.2]), colors.ink, 0.4);
  for (const [x, y] of [[-1, -13.2], [-5, -10.6]] as const) ink.stroke([{ x: x + 6, y: y + 3.4 }, { x: x + 1, y: y + 1.4 }, { x: x - 4, y: y + 3 }], 0.7, 0.6, '#6f7376');
  // 髮冠與玉簪
  ink.stroke([{ x: 3.4, y: -18.4 }, { x: -5, y: -16.6 }, { x: -13.6, y: -14.6 }], 2.6, 1, colors.ink);
  ink.stroke([{ x: 3.4, y: -18.4 }, { x: -5, y: -16.6 }, { x: -13.6, y: -14.6 }], 1.5, 1, JADE);
  ink.shape(new Path2D('M-9 -13.6L-7.8 -17.6L-5 -19.4L-2.6 -18.4L-1.4 -14.6Q-5 -13 -9 -13.6Z'), colors.trim, 0.8);
  ctx.restore();

  // 髮帶自髻後垂下
  const tie = onHead(bones)(-8, -14);
  for (const [x, length, phase] of [[-13, 30, 0], [-9, 38, 1.4]] as const) {
    const drift = Math.sin(time / 440 + phase) * 3;
    const points = hang(cloth, `tie${x}`, [tie, shift(tie, x * 0.6, length * 0.25), shift(tie, x + drift * 0.5, length * 0.65), shift(tie, x - 2 + drift, length)], 1.2).map((p) => ({ x: p.x, y: Math.min(p.y, bones.floor - 2) }));
    ink.shape(tube(points, [0.7, 1.1, 1.1, 0.8]), colors.trim, 0.6);
  }
}

function drawWeapon(ink: Ink, { grip, from, wrist, floor, kind, look, colors, time, cloth }: {
  grip: Point; from: Point; wrist: number; floor: number; kind: 'sword' | 'blade'; look: Look; colors: Colors; time: number; cloth?: Cloth;
}): Point {
  const { ctx } = ink;
  const length = kind === 'sword' ? 84 : 72;
  const fore = direction(from, grip);
  // 以朝下為 0、朝前為正
  let angle = Math.atan2(fore.x, fore.y) + (wrist * Math.PI) / 180;
  const tipAt = () => move(grip, { x: Math.sin(angle), y: Math.cos(angle) }, length);
  // 不讓劍尖沒入地面
  for (let i = 0; i < 30 && tipAt().y > floor; i++) angle += 0.05;
  const metal = look.blade ?? STEEL;
  const facing = (path: Path2D, color: string, opacity: number) => {
    ctx.save();
    ctx.globalAlpha *= opacity;
    ctx.fillStyle = color;
    ctx.fill(path);
    ctx.restore();
  };

  // 劍穗與環首的繫帶受重力垂下
  const pommel = move(grip, { x: Math.sin(angle), y: Math.cos(angle) }, -14);
  const swing = Math.sin(time / 460) * 2.4;
  const cord = hang(cloth, 'tassel', [pommel, shift(pommel, -2 + swing * 0.3, 5), shift(pommel, -3 + swing, 11)], 1.3);
  ink.stroke([...cord].reverse(), 1.2, 1, colors.trim);
  const knot = cord[2]!;
  ink.shape(tube([knot, shift(knot, swing * 0.4, 7), shift(knot, swing, 16)], [0.9, 1.6, 1.9]), colors.trim, 0.6);
  for (const x of [-0.7, 0.7]) ink.stroke([shift(knot, x * 0.5, 2), shift(knot, swing * 0.4 + x, 8), shift(knot, swing + x, 16)], 0.6, 0.5);

  ctx.save();
  ctx.translate(grip.x, grip.y);
  ctx.rotate(Math.PI / 2 - angle);
  if (kind === 'sword') {
    // 劍身修長，自護手起微微收窄；中央一道劍脊，兩面一明一暗
    const shoulder = length - 11;
    const outline = new Path2D(`M4 -2.5L${shoulder} -1.75Q${length - 4} -1.2 ${length} 0Q${length - 4} 1.2 ${shoulder} 1.75L4 2.5Z`);
    ink.shape(outline, metal, 0.75);
    facing(new Path2D(`M4 0L${length} 0Q${length - 4} 1.2 ${shoulder} 1.75L4 2.5Z`), ink.wet, 0.3);
    facing(new Path2D(`M4 -2.5L${shoulder} -1.75L${shoulder} -1.15L4 -1.7Z`), '#ffffff', 0.55);
    // 鋼面的深淺：近護手處略沉，中段與鋒尖各有一截冷光
    facing(new Path2D(`M4 -2.5L20 -2.35L15 0L4 0Z`), ink.wet, 0.2);
    facing(new Path2D(`M${length * 0.46} -2.1L${length * 0.62} -2L${length * 0.58} 0L${length * 0.42} 0Z`), '#ffffff', 0.5);
    ink.stroke([{ x: length - 1, y: 0 }, { x: length / 2, y: 0 }, { x: 5, y: 0 }], 0.75, 0.75);
    // 近護手處的淺刻雲紋
    ink.trace(new Path2D('M9 -.9q1.6 -1 3 0t3 0t3 0'), 0.55, 0.5);
    drawHilt(ink, colors);
  } else {
    // 刀背厚、刀刃薄：背上一道深色，刃口一線亮
    const outline = new Path2D(`M4 -2.4Q${length * 0.55} -4.2 ${length} -7.4Q${length * 0.93} -.6 ${length * 0.6} 1.2Q${length * 0.3} 2.4 4 2.6Z`);
    ink.shape(outline, metal, 0.75);
    facing(new Path2D(`M4 -2.4Q${length * 0.55} -4.2 ${length} -7.4Q${length * 0.6} -2.2 4 -.4Z`), ink.wet, 0.34);
    facing(new Path2D(`M${length} -7.4Q${length * 0.93} -.6 ${length * 0.6} 1.2Q${length * 0.3} 2.4 4 2.6L4 1.7Q${length * 0.56} 1.2 ${length} -7.4Z`), '#ffffff', 0.55);
    ink.stroke([{ x: length * 0.9, y: -5 }, { x: length * 0.5, y: -1.9 }, { x: 6, y: -0.5 }], 0.7, 0.6);
    drawHilt(ink, colors);
    ctx.beginPath();
    ctx.arc(-17.4, 0, 2.6, 0, Math.PI * 2);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = BRONZE;
    ctx.stroke();
  }
  ctx.restore();
  return tipAt();
}

/** 古銅護手、纏繩劍柄與劍首，朝劍尖為 +x */
function drawHilt(ink: Ink, colors: Colors): void {
  const wrap = ink.shape(new Path2D('M1 -1.7L-11 -1.5L-11 1.5L1 1.7Z'), colors.ink, 0.6);
  ink.ctx.save();
  ink.ctx.clip(wrap);
  // 斜纏的細繩
  for (let x = -12; x < 2; x += 2.2) ink.trace(new Path2D(`M${x} -2L${x + 1.8} 2`), 0.8, 0.8, colors.trim);
  ink.ctx.restore();
  // 護手兩翼微微朝劍身收起，中央起一道稜
  const guard = ink.shape(new Path2D('M.6 -2.2C.8 -3.8 1.6 -5 3.4 -5.8C4.6 -5.6 4.6 -4 4.2 -2.6L5.8 0L4.2 2.6C4.6 4 4.6 5.6 3.4 5.8C1.6 5 .8 3.8 .6 2.2Z'), BRONZE, 0.7);
  ink.wash(guard, { x: 2, y: 6 }, { x: 2, y: -4 }, 0.5);
  ink.trace(new Path2D('M2.6 -4.2Q1.8 0 2.6 4.2'), 0.6, 0.55);
  const cap = ink.shape(new Path2D('M-10.6 -2C-12 -2.6 -14 -2.2 -14.6 -1.2L-14.6 1.2C-14 2.2 -12 2.6 -10.6 2Z'), BRONZE, 0.6);
  ink.wash(cap, { x: -12, y: 3 }, { x: -12, y: -2 }, 0.5);
}
