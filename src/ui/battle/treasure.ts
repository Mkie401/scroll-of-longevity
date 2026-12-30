import type { TreasureShape } from '../../core/data';
import type { Point } from './camera';

const INK = '#241f18';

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
    case 'cauldron':
      polygon([-7, 6], [-4, 6], [-6, 16], [-9, 16]);
      polygon([7, 6], [4, 6], [6, 16], [9, 16]);
      draw(() => {
        ctx.moveTo(-12, -5);
        ctx.quadraticCurveTo(-13, 10, 0, 10);
        ctx.quadraticCurveTo(13, 10, 12, -5);
        ctx.closePath();
      });
      polygon([-14, -8], [14, -8], [14, -4], [-14, -4]);
      draw(() => {
        ctx.moveTo(-10, -8);
        ctx.lineTo(-10, -14);
        ctx.lineTo(-5, -14);
        ctx.lineTo(-5, -8);
        ctx.moveTo(10, -8);
        ctx.lineTo(10, -14);
        ctx.lineTo(5, -14);
        ctx.lineTo(5, -8);
      }, null);
      break;
    case 'gate':
      polygon([-13, -11], [13, -11], [16, -15], [-16, -15]);
      polygon([-11, -11], [0, -11], [0, 14], [-11, 14]);
      polygon([0, -11], [11, -11], [11, 14], [0, 14]);
      circle(-3.5, 2, 1.8, '#c9a24a');
      circle(3.5, 2, 1.8, '#c9a24a');
      break;
    case 'bowl':
      polygon([-5, 9], [5, 9], [6, 13], [-6, 13]);
      draw(() => {
        ctx.moveTo(-14, -5);
        ctx.quadraticCurveTo(-11, 10, 0, 10);
        ctx.quadraticCurveTo(11, 10, 14, -5);
        ctx.closePath();
      });
      draw(() => ctx.ellipse(0, -5, 14, 3.5, 0, 0, Math.PI * 2), '#f4f1e4');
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
