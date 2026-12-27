import type { Point } from './camera';
import { clamp, mix } from './ink';

interface Node { x: number; y: number; vx: number; vy: number }

/** 根部與末端的擺動頻率（每毫秒）：愈靠末端愈慢，動作因此由內而外傳開 */
const FREQUENCY = { root: 0.032, tip: 0.013 };
/** 小於 1 時會盪過頭再回來 */
const DAMPING = 0.5;
const SUBSTEP = 8;
/** 隔太久沒畫時直接回到原位，不補演 */
const RESET = 240;

/**
 * 衣襬、廣袖、髮絲與獸尾的慣性。畫法照常算出每個控制點該在的位置，這裡讓它們在舞台上慢半拍跟上，
 * 所以走動、揮劍與受擊都會自然帶動衣料。換成分層的人物圖時，同樣的控制點可以拿來彎曲圖層。
 */
export class Cloth {
  /** 蓄力時衣袂鼓起的程度，0 到 1 */
  billow = 0;
  private readonly chains = new Map<string, Node[]>();
  private origin: Point = { x: 0, y: 0 };
  private facing: 1 | -1 = 1;
  private time = 0;
  private step = 0;

  /** 每畫一格前呼叫一次；origin 是人物原點在舞台上的位置，以人物自身的尺度計 */
  begin(origin: Point, facing: 1 | -1, time: number): void {
    this.step = time - this.time;
    this.time = time;
    this.origin = origin;
    this.facing = facing;
    if (this.step > RESET) this.chains.clear();
  }

  /** 第一點固定在身上，其餘依序擺動；slack 是最多能偏離原位的比例（相對於離根部的長度） */
  hang(key: string, points: Point[], slack = 1): Point[] {
    const { facing, origin, time, billow } = this;
    const last = points.length - 1;
    const goals = points.map((p, i) => {
      const loose = (i / last) * billow * slack;
      const flutter = Math.sin(time / 75 + i * 1.4 + key.length) * 2.2;
      return { x: origin.x + (p.x - loose * 11) * facing, y: origin.y + p.y - loose * (9 + flutter) };
    });
    const nodes = this.chains.get(key) ?? goals.map(({ x, y }) => ({ x, y, vx: 0, vy: 0 }));
    this.chains.set(key, nodes);

    const rounds = Math.ceil(this.step / SUBSTEP);
    const dt = rounds ? this.step / rounds : 0;
    let length = 0;
    nodes.forEach((node, i) => {
      const goal = goals[i]!;
      if (i === 0) {
        Object.assign(node, goal);
        return;
      }
      const pace = mix(FREQUENCY.root, FREQUENCY.tip, i / last);
      for (let round = 0; round < rounds; round++) {
        node.vx += ((goal.x - node.x) * pace - 2 * DAMPING * node.vx) * pace * dt;
        node.vy += ((goal.y - node.y) * pace - 2 * DAMPING * node.vy) * pace * dt;
        node.x += node.vx * dt;
        node.y += node.vy * dt;
      }
      // 布料會甩開，但不會被拉長
      const [above, over] = [nodes[i - 1]!, goals[i - 1]!];
      const rest = Math.hypot(goal.x - over.x, goal.y - over.y);
      length += rest;
      const drift = Math.hypot(node.x - goal.x, node.y - goal.y);
      const most = length * slack;
      if (drift > most) {
        node.x = goal.x + ((node.x - goal.x) * most) / drift;
        node.y = goal.y + ((node.y - goal.y) * most) / drift;
      }
      const span = Math.hypot(node.x - above.x, node.y - above.y) || 1;
      const kept = clamp(span, rest * 0.75, rest * 1.08) / span;
      node.x = above.x + (node.x - above.x) * kept;
      node.y = above.y + (node.y - above.y) * kept;
    });
    return nodes.map(({ x, y }) => ({ x: (x - origin.x) * facing, y: y - origin.y }));
  }
}

/** 沒有慣性的畫面（整備頁、召喚物、減少動態）照原位畫 */
export const hang = (cloth: Cloth | undefined, key: string, points: Point[], slack?: number): Point[] =>
  cloth ? cloth.hang(key, points, slack) : points;
