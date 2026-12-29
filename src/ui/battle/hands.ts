import type { Point } from './camera';
import type { Ink } from './ink';

/** grip 握著兵刃、sign 劍指、fist 握拳、rest 自然放鬆 */
export type HandKind = 'grip' | 'sign' | 'fist' | 'rest';

/** 指縫與指節：比輪廓細、也淡一些 */
const CREASE = { width: 0.8, opacity: 0.6 };

/**
 * 手自身的座標：原點在腕，x 朝指尖，y 朝掌心一側（手臂平舉時朝下）。長度約為臉長的四分之三。
 * 由後往前疊：掌、伸直或彎曲的手指、拇指。
 */
const SHAPES: Record<Exclude<HandKind, 'grip'>, { parts: string[]; creases: string[] }> = {
  // 食指與中指併攏伸直，拇指壓住蜷起的無名指與小指
  sign: {
    parts: [
      'M-4 -2.1C-1 -2.3 1.4 -3 4 -3.1C5.6 -3.1 6.8 -2.6 7.2 -1.6L7 2.6C5.4 4 2.6 3.6 .6 2.7C-1 2.1 -2.6 2.1 -4 2.1Z',
      'M5 -3C8.2 -3.4 11.6 -3.5 14.6 -3.1C16.3 -2.8 16.7 -1.8 15.4 -1.4C15.7 -.6 15 -.2 14 -.1C11.4 .2 8.6 .3 5.6 .3Z',
      'M4.4 .5C6.4 -.3 9 0 9.7 1.3C10.3 2.5 9.4 3.9 7.7 4.3C5.8 4.8 3.9 4.3 3.3 3.1Z',
      'M.6 .6C2.4 -.3 4.8 .1 6.6 1C7.8 1.6 7.7 2.8 6.5 2.9C4.6 3 2.2 2.8 .8 2.4Z',
    ],
    creases: ['M6.4 -1.3C9.2 -1.6 12.6 -1.6 15.4 -1.4', 'M7.6 2.9C8.3 2.8 9 2.5 9.4 2.1'],
  },
  fist: {
    parts: [
      'M-4 -2.2C-1.4 -2.4 1 -3.5 3.8 -3.7C7 -3.8 9.2 -2.6 9.5 -.3C9.8 2.1 8.6 4 6 4.4C3.6 4.7 1.6 3.4 0 2.5C-1.4 2.1 -2.8 2.2 -4 2.2Z',
      'M1.4 -.2C3.4 -.7 5.6 -.1 7 1C7.9 1.8 7.3 3 6.1 2.8C4.4 2.6 2.6 2.4 1.4 1.8Z',
    ],
    creases: ['M6.6 -3.3C7.4 -2.3 7.6 -1.2 7.5 -.1', 'M8.3 -2.4C8.8 -1.4 8.9 -.6 8.8 .4'],
  },
  // 四指微屈相疊，拇指自然垂在掌側
  rest: {
    parts: [
      'M-4 -2.1C-1.2 -2.3 1.2 -3.1 3.8 -3.1C6.4 -3 8.6 -2.2 10.4 -.7C11.8 .4 12.9 2 13.1 3.5C13.1 4.4 12 4.6 11.4 3.9C10.4 2.8 9.4 2.2 8.2 2.1C6.2 3 3 3.1 .8 2.5C-.8 2.1 -2.6 2.1 -4 2.1Z',
      'M1.6 .6C3.2 .3 5 1.2 6.6 2.6C7.8 3.7 8.3 5 7.5 5.4C6.5 5.7 5.3 4.6 4.1 3.7C2.9 3 1.8 2.6 1.2 2Z',
    ],
    creases: ['M7 -1.2C9 -.5 10.8 .8 12 2.4', 'M7.4 .5C8.8 .7 10 1.3 10.9 2.2'],
  },
};

const placed = (d: string, turn: DOMMatrix): Path2D => {
  const path = new Path2D();
  path.addPath(new Path2D(d), turn);
  return path;
};

/** 畫一隻手。palm 是手臂末端，fore 是前臂的方向 */
export function drawHand(ink: Ink, kind: Exclude<HandKind, 'grip'>, wrist: Point, fore: Point, skin: string): void {
  const turn = new DOMMatrix([fore.x, fore.y, -fore.y, fore.x, wrist.x, wrist.y]);
  const { parts, creases } = SHAPES[kind];
  parts.forEach((d, i) => {
    const part = ink.shape(placed(d, turn), skin, i ? 0.7 : 0.9);
    if (i === 0) ink.wash(part, { x: wrist.x - fore.x * 4, y: wrist.y - fore.y * 4 }, { x: wrist.x + fore.x * 6, y: wrist.y + fore.y * 6 }, 0.2);
  });
  creases.forEach((d) => ink.trace(placed(d, turn), CREASE.width, CREASE.opacity));
}

/** 握住劍柄的手：四指橫扣劍柄，拇指抵著護手。hilt 是朝劍尖的方向 */
export function drawGrip(ink: Ink, wrist: Point, fore: Point, grip: Point, hilt: Point, skin: string): void {
  // 腕與掌背接到劍柄；指節一律朝向前臂的另一側
  const side = fore.x * -hilt.y + fore.y * hilt.x >= 0 ? 1 : -1;
  const turn = new DOMMatrix([hilt.x, hilt.y, -hilt.y * side, hilt.x * side, grip.x, grip.y]);
  const back = new DOMMatrix([fore.x, fore.y, -fore.y, fore.x, wrist.x, wrist.y]);
  ink.shape([placed('M-4 -2.2L1 -2.7L5 -2.4L5 2.4L1 2.6L-4 2.2Z', back), placed('M-4.2 -3.4C-2 -4.6 2 -4.6 3.9 -3.4L4.2 1C2 2.4 -2.4 2.4 -4.4 1Z', turn)], skin, 0.9);
  // 四指由掌背繞過劍柄
  for (const [x, reach] of [[-3.6, 2.7], [-1.4, 3.3], [0.8, 3.5], [2.9, 3.1]] as const) {
    ink.shape(placed(`M${x - 1.1} -2C${x - 1.3} 0 ${x - 1.2} ${reach - 0.6} ${x - 0.3} ${reach}C${x + 0.8} ${reach + 0.3} ${x + 1.2} ${reach - 1} ${x + 1.1} -2Z`, turn), skin, 0.55);
  }
  ink.shape(placed('M-1.2 -4C1.2 -4.7 4 -3.6 5.6 -1.9C6.2 -1 5.3 -.2 4.4 -.7C2.8 -1.6 .8 -2 -1 -2Z', turn), skin, 0.65);
}
