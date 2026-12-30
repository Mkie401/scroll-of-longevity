import type { Art, GearItem, Heirloom, Pill, Plate, Relic, Skill, Treasure, TreasureShape } from '../core/data';
import { drawTreasure } from './battle/rig';
import { h, svg } from './dom';

const SIZE = 56;
const INK = '#241f18';

type Paint = (ctx: CanvasRenderingContext2D) => void;

/** 以 56 單位見方的畫布作畫，放大兩倍讓高解析度螢幕也清晰 */
function canvasIcon(paint: Paint): HTMLCanvasElement {
  const canvas = h('canvas', { class: 'icon', width: SIZE * 2, height: SIZE * 2, 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(2, 2);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    paint(ctx);
  }
  return canvas;
}

function shape(ctx: CanvasRenderingContext2D, fill: string, ...points: [number, number][]): void {
  ctx.beginPath();
  points.forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.stroke();
}

const sword = (color: string): Paint => (ctx) => {
  ctx.translate(28, 28);
  ctx.rotate(Math.PI / 4);
  shape(ctx, color, [-3.5, 10], [-3.5, -22], [0, -30], [3.5, -22], [3.5, 10]);
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(0, 8);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.lineWidth = 2;
  shape(ctx, '#b08a45', [-9, 10], [9, 10], [7, 14], [-7, 14]);
  shape(ctx, '#5b3a28', [-2.5, 14], [2.5, 14], [2.5, 25], [-2.5, 25]);
};

const robe = (color: string): Paint => (ctx) => {
  // 對襟寬袖，攤開掛著的樣子
  shape(ctx, color, [20, 8], [36, 8], [54, 20], [50, 34], [39, 28], [42, 50], [14, 50], [17, 28], [6, 34], [2, 20]);
  ctx.strokeStyle = '#1f5474';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(21, 9);
  ctx.lineTo(29, 24);
  ctx.moveTo(35, 9);
  ctx.lineTo(26, 28);
  ctx.moveTo(17, 32);
  ctx.lineTo(39, 32);
  ctx.stroke();
};

const pill = (color: string): Paint => (ctx) => {
  const ball = (x: number, y: number, r: number, fill: string) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  ball(28, 28, 16, color);
  ctx.stroke();
  ball(22, 22, 4, 'rgb(255 255 255 / 0.55)');
};

const treasure = (shape: TreasureShape, color: string): Paint => (ctx) => drawTreasure(ctx, shape, color, { x: 28, y: 28 }, 1.35, 0);

export const relicIcon = ({ look }: Relic | Heirloom | Plate | Treasure): Element => canvasIcon(treasure(look.shape, look.color));

export function gearIcon({ slot, look }: GearItem): Element {
  if (slot === 'sword') return canvasIcon(sword(look.color));
  if (slot === 'robe') return canvasIcon(robe(look.color));
  return canvasIcon(treasure(look.shape!, look.color));
}

export const pillIcon = ({ color }: Pick<Pill, 'color'>): Element => canvasIcon(pill(color));

const glyph = (name: string, y: number) => svg('text', { x: 28, y, 'text-anchor': 'middle', 'font-size': 22 }, name.slice(0, 1));

/** 技法是一枚玉簡，顏色隨屬性 */
export const skillIcon = ({ name, element }: Skill): Element =>
  svg('svg', { class: 'icon slip-icon', viewBox: '0 0 56 56', 'data-element': element, 'aria-hidden': 'true' },
    svg('path', { class: 'cord', d: 'M28 4v8M28 48v5M24 53h8' }),
    svg('path', { class: 'body', d: 'M15 10h26l3 4v29l-3 4H15l-3-4V14z' }),
    svg('path', { class: 'rim', d: 'M17 15h22M17 42h22' }),
    glyph(name, 36.5));

/** 功法是一冊線裝書 */
export const artIcon = ({ name }: Art): Element =>
  svg('svg', { class: 'icon book-icon', viewBox: '0 0 56 56', 'aria-hidden': 'true' },
    svg('path', { class: 'pages', d: 'M13 9h33v41H13z' }),
    svg('path', { class: 'body', d: 'M10 6h33v41H10z' }),
    svg('path', { class: 'rim', d: 'M16 6v41M10 13h6M10 22h6M10 31h6M10 40h6' }),
    svg('path', { class: 'label', d: 'M20 11h19v28H20z' }),
    svg('text', { x: 29.5, y: 32.5, 'text-anchor': 'middle', 'font-size': 18 }, name.slice(0, 1)));

/** 寶庫的消耗品與珍品，借用現有的器物造型 */
const WARES: Record<string, () => Element> = {
  herb: () => canvasIcon(treasure('gourd', '#7f9a6a')),
  rareHerb: () => canvasIcon(treasure('gourd', '#b08d57')),
  essence: () => pillIcon({ color: '#6f93b5' }),
  splendor: () => pillIcon({ color: '#a98bb8' }),
  antidote: () => canvasIcon(treasure('paper', '#8fa38a')),
  practice: () => canvasIcon(treasure('slip', '#8b7a5e')),
  forge: () => canvasIcon(treasure('paper', '#a8573c')),
  pass: () => canvasIcon(treasure('seal', '#6f9a86')),
  peach: () => pillIcon({ color: '#c98a7a' }),
  notes: () => canvasIcon(treasure('slip', '#b89a5a')),
  pillBox: () => canvasIcon(treasure('pouch', '#b08d3f')),
};
export const wareIcon = (id: string): Element => WARES[id]!();
