import { svg } from './dom';
import { n, tone } from './ink-land';

/**
 * 地點小景與宗門建築共用的筆法，畫在 64x64 的格子裡。
 * 與底圖一致：平塗、右側背光、墨線勾邊。山水的顏色沿用 --t-*，屋瓦、火焰等器物的顏色寫在 style.css 的 .place-icon。
 */

export type Art = SVGElement[];

export const flat = (color: string, d: string, opacity = 1) => svg('path', { d, fill: tone(color), opacity });
export const stroke = (d: string, width = 1.3, color = 'line', opacity = 1) =>
  svg('path', { d, fill: 'none', stroke: tone(color), 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity });
/** 平塗的一塊，`shade` 是背光面 */
export const block = (color: string, d: string, shade = ''): Art => [flat(color, d), ...(shade ? [flat('line', shade, 0.24)] : []), stroke(d)];
export const disc = (x: number, y: number, r: number, color: string, opacity = 1) => svg('circle', { cx: x, cy: y, r, fill: tone(color), opacity });
export const place = (transform: string, ...art: SVGElement[]) => svg('g', { transform }, ...art);

/* 地勢 */
export const earth = (y = 45, color = 'leaf'): Art => block(color, `M0 ${y + 1}Q16 ${y - 3} 32 ${y}T64 ${y - 1}V64H0Z`);
export const sea = (y = 42): Art => [
  flat('water', `M0 ${y}H64V64H0Z`), stroke(`M0 ${y}H64`, 1, 'line', 0.5),
  stroke(`M7 ${y + 5}q4 -3 8 0t8 0M40 ${y + 4}q4 -3 8 0t8 0M22 ${y + 10}q4 -3 8 0t8 0`, 1.3, 'water-light'),
];
export const fog = (y: number, opacity = 0.75) => flat('mist', `M2 ${y}Q14 ${y - 4} 26 ${y - 1}T62 ${y - 1}Q54 ${y + 4} 38 ${y + 3}T2 ${y}Z`, opacity);
export const peak = (x: number, top: number, half: number, base = 48, color = 'rock'): Art => {
  const drop = base - top;
  const right = `L${n(x + half * 0.3)} ${n(top + drop * 0.16)}L${n(x + half * 0.44)} ${n(top + drop * 0.42)}L${n(x + half * 0.8)} ${n(top + drop * 0.66)}L${x + half} ${base}`;
  return [
    ...block(color, `M${x - half} ${base}L${n(x - half * 0.7)} ${n(top + drop * 0.6)}L${n(x - half * 0.42)} ${n(top + drop * 0.46)}L${n(x - half * 0.22)} ${n(top + drop * 0.12)}L${x} ${top}${right}Z`,
      `M${x} ${top}${right}H${n(x + half * 0.24)}L${n(x + half * 0.02)} ${n(top + drop * 0.6)}L${n(x + half * 0.14)} ${n(top + drop * 0.34)}Z`),
    stroke(`M${n(x - half * 0.3)} ${n(top + drop * 0.52)}l-1 ${n(drop * 0.2)}`, 1, 'line', 0.5),
  ];
};
/** 峰頂的積雪 */
export const snowcap = (x: number, top: number, half: number, base = 48): Art => {
  const drop = (base - top) * 0.3;
  const d = `M${x} ${top}L${n(x + half * 0.3)} ${n(top + drop * 0.53)}L${n(x + half * 0.37)} ${n(top + drop)}L${n(x + half * 0.14)} ${n(top + drop * 0.76)}L${x} ${n(top + drop * 1.24)}L${n(x - half * 0.16)} ${n(top + drop * 0.8)}L${n(x - half * 0.31)} ${n(top + drop)}L${n(x - half * 0.22)} ${n(top + drop * 0.4)}Z`;
  return block('snow', d);
};

/* 草木 */
export const tree = (x: number, base: number, s = 1, color = 'leaf'): Art => [place(`translate(${x} ${base}) scale(${s})`,
  stroke('M0 0V-9M0 -5L4 -9', 2.4, 'wood'),
  ...block(color, 'M-8 -7C-13 -9 -11 -16 -6 -15C-6 -22 5 -23 6 -16C12 -17 13 -8 7 -7Q0 -4 -8 -7Z'), flat('lit', 'M-7 -13Q-4 -20 2 -18Q-2 -15 -3 -12Z', 0.32))];
export const pine = (x: number, base: number, s = 1): Art => [place(`translate(${x} ${base}) scale(${s})`,
  stroke('M0 0V-6', 2.6, 'wood'),
  ...block('leaf', 'M0 -27L5 -19H3L8 -12H5L10 -4H-10L-5 -12H-8L-3 -19H-5Z', 'M0 -27L5 -19H3L8 -12H5L10 -4H2Z'))];

/* 屋舍 */
/** 飛簷屋宇：half 是牆的半寬，h 是牆高，rise 是屋頂高 */
export const hall = (x: number, base: number, half: number, h: number, rise = 7, roof = 'roof', door = true): Art => {
  const top = base - h;
  const w = half * 1.5;
  return [
    ...block('wall', `M${x - half} ${base}V${top}H${x + half}V${base}Z`, `M${n(x + half * 0.35)} ${base}V${top}H${x + half}V${base}ZM${x - half} ${top}H${x + half}V${top + 2}H${x - half}Z`),
    ...(door ? [flat('wood', `M${n(x - half * 0.28)} ${base}V${n(base - h * 0.68)}H${n(x + half * 0.28)}V${base}Z`)] : []),
    ...block(roof, `M${n(x - w)} ${top - 1}Q${n(x - half * 0.8)} ${top - 2} ${n(x - half * 0.55)} ${top - rise}H${n(x + half * 0.55)}Q${n(x + half * 0.8)} ${top - 2} ${n(x + w)} ${top - 1}L${n(x + w * 0.86)} ${top + 2}H${n(x - w * 0.86)}Z`,
      `M${n(x + half * 0.2)} ${top - rise}H${n(x + half * 0.55)}Q${n(x + half * 0.8)} ${top - 2} ${n(x + w)} ${top - 1}L${n(x + w * 0.86)} ${top + 2}H${n(x + half * 0.3)}Z`),
    stroke(`M${n(x - half * 0.7)} ${top - rise}H${n(x + half * 0.7)}`, 2),
  ];
};
/** 層層收窄的樓閣 */
export const pagoda = (x: number, base: number, half: number, floors: number, roof = 'roof'): Art => [
  ...Array.from({ length: floors }, (_, i) => hall(x, base - i * 9, half * (1 - i * 0.2), 6, 4.5, roof, i === 0)).flat(),
  stroke(`M${x} ${base - floors * 9 - 1}v-5`, 2, 'gold'),
];
/** 城牆，雉堞由寬度排出 */
export const wall = (x: number, base: number, half: number, h: number, color = 'rock'): Art => {
  const count = Math.max(2, Math.round(half / 3.4));
  const step = (half * 2) / (count * 2 - 1);
  const teeth = Array.from({ length: count * 2 - 1 }, (_, i) => `V${base - h - (i % 2 ? 0 : 3)}H${n(x - half + (i + 1) * step)}`).join('');
  return block(color, `M${x - half} ${base}${teeth}V${base}Z`, `M${n(x + half * 0.5)} ${base}V${base - h}H${x + half}V${base}Z`);
};
export const gate = (x: number, base: number, half: number, h: number, color = 'line') => flat(color, `M${x - half} ${base}V${base - h + half}A${half} ${half} 0 0 1 ${x + half} ${base - h + half}V${base}Z`);

/* 器物 */
export const stele = (x: number, base: number, half: number, h: number, marks = 'line'): Art => [
  ...block('rock-light', `M${x - half} ${base}V${base - h + half}Q${x} ${n(base - h - half * 0.7)} ${x + half} ${base - h + half}V${base}Z`, `M${n(x + half * 0.4)} ${base}V${n(base - h + 1)}L${x + half} ${base - h + half}V${base}Z`),
  stroke(Array.from({ length: Math.max(1, Math.floor((h - half * 1.6) / 5)) }, (_, i) => `M${n(x - half * 0.45)} ${n(base - h + half * 1.2 + i * 4.5)}h${n(half * 0.7)}`).join(''), 1.2, marks),
];
export const flame = (x: number, base: number, s = 1): Art => [place(`translate(${x} ${base}) scale(${s})`,
  ...block('fire', 'M0 0C-9 -1 -9 -9 -4 -13C-4 -10 -2 -9 -1 -10C-3 -16 1 -20 4 -23C3 -17 9 -13 8 -6C8 -2 4 0 0 0Z'), flat('glow', 'M1 -1C-4 -2 -3 -7 1 -11C1 -8 5 -7 4 -4Q3 -1 1 -1Z'))];
export const banner = (x: number, base: number, h: number, color = 'red'): Art => [stroke(`M${x} ${base}V${base - h}`, 1.8), ...block(color, `M${x} ${base - h}Q${x + 5} ${base - h - 2} ${x + 11} ${base - h + 1}L${x + 8} ${base - h + 4}L${x + 11} ${base - h + 8}Q${x + 5} ${base - h + 5} ${x} ${base - h + 7}Z`)];
/** 插在地上的劍，劍格收成下彎的短弧，不作十字 */
export const sword = (x: number, base: number, s = 1, turn = 0, blade = 'lit'): Art => [place(`translate(${x} ${base}) rotate(${turn}) scale(${s})`,
  ...block(blade, 'M-3 -26L-2.4 0H2.4L3 -26Z', 'M0 -26V0H2.4L3 -26Z'), stroke('M0 -34V-28', 3.4, 'wood'), ...block('gold', 'M-5 -25Q-4 -29 0 -29T5 -25Q0 -27 -5 -25Z'), disc(0, -35, 1.8, 'gold'))];
export const boat = (x: number, y: number, s = 1): Art => [place(`translate(${x} ${y}) scale(${s})`,
  stroke('M0 0V-26', 1.8, 'wood'), ...block('lit', 'M2 -25Q14 -18 13 -4L2 -3ZM-2 -21Q-10 -14 -11 -4L-2 -3Z', 'M9 -18Q14 -14 13 -4L8 -4Z'), ...block('wood', 'M-15 -1Q0 3 17 -3L12 6H-10Z', 'M4 1Q12 0 17 -3L12 6H3Z'))];
export const bones = (d: string): Art => [stroke(d, 5), stroke(d, 2.6, 'bone')];
export const star = (x: number, y: number, r: number, color = 'glow'): Art =>
  block(color, `M${Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5 - Math.PI / 2; const k = i % 2 ? r * 0.45 : r; return `${n(x + Math.cos(a) * k)} ${n(y + Math.sin(a) * k)}`; }).join('L')}Z`);
export const cloud = (x: number, y: number, s = 1, color = 'mist'): Art => [place(`translate(${x} ${y}) scale(${s})`, ...block(color, 'M-14 0C-20 0 -19 -8 -13 -7C-13 -14 -4 -15 -2 -10C2 -15 11 -13 10 -7C17 -8 19 0 13 0Z'))];
export const flakes = (...spots: [number, number][]) => spots.map(([x, y]) => disc(x, y, 1.3, 'snow'));
export const bolt = (x: number, y: number, s = 1): Art => [place(`translate(${x} ${y}) scale(${s})`, ...block('glow', 'M2 0L-5 11H0L-3 22L7 8H2L6 0Z'))];
export const lotus = (x: number, y: number, s: number, color: string): Art => [place(`translate(${x} ${y}) scale(${s})`,
  ...block(color, 'M-8 0C-20 -1 -20 -9 -18 -11C-10 -11 -6 -6 0 0C6 -6 10 -11 18 -11C20 -9 20 -1 8 0Z'), ...block(color, 'M0 1C-12 -3 -13 -14 -10 -19C-4 -16 0 -9 0 1C0 -9 4 -16 10 -19C13 -14 12 -3 0 1Z'), ...block('lit', 'M0 1C-7 -6 -6 -18 0 -24C6 -18 7 -6 0 1Z', 'M0 -24C6 -18 7 -6 0 1Z'))];

export const skull = (x: number, y: number, s = 1): Art => [place(`translate(${x} ${y}) scale(${s})`,
  ...block('bone', 'M-9 0C-13 -10 -6 -17 0 -17S13 -10 9 0L5 1V6H-5V1Z', 'M3 -17C11 -15 12 -7 9 0L5 1V6H2Z'), flat('line', 'M-7 -5Q-4 -9 -1.5 -5Q-4 -1 -7 -5ZM1.5 -5Q4 -9 7 -5Q4 -1 1.5 -5ZM0 -2L1.4 1H-1.4Z'), stroke('M-2 3V6M2 3V6', 1))];
