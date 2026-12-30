import type { PlaceKind } from '../core/data';
import {
  banner, block, bolt, cloud, disc, flame, flat, gate, hall, lotus, pagoda, peak, place, stele, stroke, sword, tree, wall, type Art,
} from './ink-props';

/** 宗門地圖上的建築，直接立在山水裡，不加外框。畫在 64x52 的格子裡，地面在 y 50 */

/** 屋旁的一汪水，邊緣收成橢圓才能融進山水 */
const pond = (y: number): Art => [flat('water', `M1 ${y}Q32 ${y - 11} 63 ${y}Q60 ${y + 9} 32 ${y + 9}T1 ${y}Z`), stroke(`M8 ${y + 1}q5 -3 10 0t10 0M34 ${y + 4}q5 -3 10 0t10 0`, 1.3, 'water-light')];
/** 屋前的石階 */
const steps = (x: number, half: number): Art => block('rock-light', `M${x - half} 47H${x + half}L${x + half + 4} 52H${x - half - 4}Z`, `M${x + half * 0.4} 47H${x + half}L${x + half + 4} 52H${x + half * 0.5}Z`);
/** 盤坐或站立的門人 */
const figure = (x: number, base: number, s: number, robe: string): Art => [place(`translate(${x} ${base}) scale(${s})`,
  ...block(robe, 'M0 -22C-7 -20 -7 -10 -11 0Q0 3 11 0C7 -10 7 -20 0 -22Z', 'M0 -22C7 -20 7 -10 11 0Q6 2 3 1Q5 -12 0 -22Z'), stroke('M-4 -20L0 -13L4 -20', 1.4, 'lit'),
  ...block('skin', 'M0 -33A5.4 5.4 0 0 1 0 -22A5.4 5.4 0 0 1 0 -33Z'), flat('line', 'M-6 -28Q-6 -35 0 -35T6 -28Q0 -32 -6 -28Z'), disc(0, -36, 2.4, 'line'))];
const spring = (x: number, y: number): Art => [stroke(`M${x} ${y}q-5 -5 0 -10t0 -10`, 3, 'spirit'), stroke(`M${x} ${y}q-5 -5 0 -10t0 -10`, 1.2, 'lit')];

const PLACES: Record<Exclude<PlaceKind, 'room' | 'facility'>, () => Art> = {
  gate: () => [
    ...block('red', 'M12 50V20H17V50ZM47 50V20H52V50Z', 'M15 20H17V50H15ZM50 20H52V50H50Z'), ...block('rock-light', 'M9 46H20V51H9ZM44 46H55V51H44Z'),
    ...block('wood', 'M8 22H56V27H8Z'), ...block('gold', 'M24 20H40V31H24Z'), stroke('M28 24H36M28 27.5H36', 1.4),
    ...block('roof', 'M2 17Q12 16 15 9H49Q52 16 62 17L58 21H6Z', 'M40 9H49Q52 16 62 17L58 21H43Z'), stroke('M13 9H51', 2.4),
  ],
  hall: () => [...steps(32, 18), ...hall(32, 47, 20, 13, 9), ...hall(32, 26, 12, 7, 9, 'roof', false), stroke('M17 47V35M25 47V35M39 47V35M47 47V35', 2.2, 'red'), stroke('M32 9V5', 2, 'gold')],
  missions: () => [
    stroke('M12 51V14M52 51V14', 4.4), stroke('M12 51V14M52 51V14', 2.4, 'wood'), ...block('wood', 'M10 18H54V44H10Z', 'M46 18H54V44H46Z'),
    ...block('lit', 'M15 22H25V33H15ZM29 22H39V29H29ZM43 22H50V35H43ZM29 33H38V41H29Z'), ...block('red', 'M16 36H24V41H16Z'), stroke('M17 25H23M17 28H22M31 25H37M45 25H48M45 28H48M31 36H36', 1.1),
    ...block('roof', 'M4 16Q14 13 18 7H46Q50 13 60 16L56 19H8Z', 'M38 7H46Q50 13 60 16L56 19H41Z'),
  ],
  library: () => [...steps(32, 14), ...pagoda(32, 48, 15, 3), stroke('M21 38h22', 1, 'line', 0.4), ...block('lit', 'M47 48V41Q51 39 54 41T61 41V48Q57 46 54 48T47 48Z'), stroke('M54 41V48', 1)],
  vault: () => [
    ...hall(32, 48, 19, 20, 8), ...block('iron', 'M22 48V31H42V48Z', 'M34 31H42V48H34Z'), stroke('M32 31V48M22 36.5H42M22 42.5H42', 1.2), disc(32, 39.5, 3, 'gold'),
    ...block('wood', 'M46 51V43H60V51Z', 'M55 43H60V51H55Z'), ...block('gold', 'M46 43Q53 37 60 43Z'), ...block('lit', 'M4 51V45H14V51Z'), stroke('M9 45V51M4 48H14', 1.1),
  ],
  pills: () => [
    ...hall(20, 46, 13, 11, 8), stroke('M46 20q-4 -4 0 -8t0 -8', 2.6, 'mist'), ...flame(46, 52, 0.5), stroke('M38 42L35 51M54 42L57 51', 3.4),
    ...block('bronze', 'M34 29H58Q61 45 46 45T34 29Z', 'M52 29H58Q61 45 46 45Q54 40 52 29Z'), ...block('bronze', 'M36 29Q38 22 46 22T56 29Z'), disc(46, 21, 2, 'gold'), stroke('M39 36Q46 40 53 36', 1.4, 'gold'),
  ],
  arena: () => [
    ...banner(9, 40, 26), ...banner(47, 40, 26), ...block('rock-light', 'M8 38L15 31H49L56 38Z'), ...block('rock', 'M8 38H56V45H8Z', 'M44 38H56V45H44Z'), ...block('rock', 'M4 45H60V51H4Z', 'M46 45H60V51H46Z'),
    ...block('rock-light', 'M26 38H38L40 51H24Z'), stroke('M25.5 42H38.5M25 46.5H39', 1.1), ...sword(28, 34, 0.6, 32), ...sword(36, 34, 0.6, -32),
  ],
  ancestral: () => [...hall(32, 48, 20, 17, 9), flat('line', 'M18 48V33H46V48Z', 0.72), ...stele(24, 48, 3.4, 12, 'gold'), ...stele(40, 48, 3.4, 12, 'gold'), ...stele(32, 48, 4.2, 15, 'gold'), stroke('M10 51V46M54 51V46', 2, 'red'), stroke('M10 43q-3 -4 0 -7M54 43q3 -4 0 -7', 1.6, 'mist')],
  lecture: () => [...hall(32, 44, 19, 14, 10), flat('line', 'M17 44V32H47V44Z', 0.6), ...figure(32, 44, 0.42, 'lit'), ...figure(17, 52, 0.42, 'accent'), ...figure(32, 54, 0.42, 'accent'), ...figure(47, 52, 0.42, 'accent')],
  mentor: () => [...figure(16, 50, 0.85, 'accent'), ...figure(49, 50, 0.85, 'rose'), ...figure(32, 51, 1.15, 'lit'), stroke('M30 27L32 33L34 27', 1.6, 'iron')],
  vein: () => [...peak(14, 22, 12, 51), ...peak(50, 20, 12, 51), ...peak(32, 4, 20, 51), gate(32, 51, 8, 21), gate(32, 51, 5.5, 16, 'spirit'), ...spring(32, 32), ...spring(18, 40), ...spring(47, 40), disc(32, 45, 3, 'lit')],
};

/** 住處依各宗的名稱而不同 */
const hut = (roof: string): Art => [...tree(54, 50, 0.7), ...hall(28, 50, 15, 14, 12, roof), ...block('glow', 'M16 39H22V45H16ZM35 39H40V45H35Z')];
const cave = (light: string): Art => [...block('rock', 'M4 51L8 30L18 17L30 9L44 15L55 29L60 51Z', 'M30 9L44 15L55 29L60 51H46L45 30Z'), gate(31, 51, 11, 27), gate(31, 51, 8, 21, light), stroke('M23 33V51M31 30V51M39 33V51', 1.4, 'wood'), stroke('M14 28l-4 9M46 22l5 8', 1.2, 'line', 0.5)];
const lantern = (x: number, y: number, light: string): Art => [stroke(`M${x} ${y - 6}V${y}`), ...block(light, `M${x - 4} ${y}H${x + 4}Q${x + 7} ${y + 5} ${x + 4} ${y + 10}H${x - 4}Q${x - 7} ${y + 5} ${x - 4} ${y}Z`), stroke(`M${x} ${y + 10}v4`)];
const ROOMS: Record<string, () => Art> = {
  changqing: () => [stroke('M32 52V34M32 44L18 34M32 42L47 33', 8), stroke('M32 52V34M32 44L18 34M32 42L47 33', 5.4, 'wood'), ...tree(13, 36, 1.2), ...tree(51, 36, 1.25), ...block('wood', 'M16 33H48V37H16Z'), ...hall(32, 33, 11, 11, 10, 'thatch'), stroke('M43 37V51M48 37V51M43 41H48M43 46H48', 1.4)],
  canglan: () => [...pond(44), stroke('M16 48V37M48 48V37', 3), ...block('wood', 'M8 37H56V41H8Z'), ...hall(32, 37, 15, 13, 10), stroke('M10 37V32H54V37', 1.4)],
  zhenyue: () => [...tree(55, 50, 0.7), ...block('rock-light', 'M9 51L12 30H46L49 51Z', 'M38 30H46L49 51H40Z'), stroke('M12 37H46M11 44H48M22 30V37M36 30V37M17 37V44M42 37V44', 1.1, 'line', 0.5), gate(29, 51, 5.5, 14), ...block('rock', 'M5 30L14 18H44L53 30Z', 'M36 18H44L53 30H42Z')],
  taibai: () => [...hut('thatch'), ...sword(52, 50, 0.95, 8)],
  wuxiang: () => [...hut('violet'), ...block('lit', 'M22 24Q28 21 34 24V29Q32 35 28 36Q24 35 22 29Z'), flat('line', 'M24 28h3v1.6h-3ZM29 28h3v1.6h-3Z')],
  jiuxiao: () => [...hut('iron'), ...cloud(38, 15, 1, 'violet'), ...bolt(50, 16, 0.95)],
  lingshuang: () => [...block('water-light', 'M50 51V34L55 27L60 35V51ZM4 51V38L8 32L12 39V51Z', 'M55 27L60 35V51H55Z'), ...hall(31, 50, 16, 14, 11, 'accent'), ...block('snow', 'M22 25Q31 21 40 25L42 29Q38 27 35 30T28 29T20 29Z'), stroke('M12 38v5M20 38v3M43 38v5', 2, 'snow')],
  jingang: () => [...hut('gold'), ...lotus(54, 53, 0.45, 'rose')],
  danding: () => [...hall(23, 50, 14, 13, 11), ...flame(51, 53, 0.4), ...block('bronze', 'M42 34H60Q62 47 51 47T42 34Z', 'M56 34H60Q62 47 51 47Q57 43 56 34Z'), ...block('bronze', 'M44 34Q45 29 51 29T58 34Z'), stroke('M51 27q-4 -4 0 -8t0 -7', 2.4, 'mist')],
  qiangu: () => [stroke('M15 52V36M27 52V36M39 52V36M50 52V36', 4), stroke('M15 52V36M27 52V36M39 52V36M50 52V36', 2.2, 'leaf-light'), ...hall(32, 37, 16, 13, 12, 'thatch'), stroke('M10 38H54', 4), stroke('M10 38H54', 2.2, 'leaf-light'), stroke('M42 38L49 52M46 38L53 52M44 42H48M46 47H51', 1.3)],
  canjian: () => [...cave('iron'), ...sword(10, 53, 0.7, -14, 'iron'), ...sword(54, 53, 0.7, 14, 'iron')],
  wanhun: () => [...hut('violet'), ...lantern(8, 26, 'spirit'), ...lantern(48, 26, 'spirit')],
  hehuan: () => [...tree(8, 50, 0.9, 'rose'), ...hall(33, 50, 14, 13, 11, 'red'), ...tree(56, 51, 1, 'rose')],
  shiyin: () => [...hut('iron'), place('translate(52 53) rotate(8)', ...block('wood', 'M-5 -27H5L9 -19L5 0H-5L-9 -19Z', 'M5 -27L9 -19L5 0H1L4 -19Z'), ...block('gold', 'M-3 -19H3V-9H-3Z'))],
};
/** 鑿山而居的，洞口透出各自的光 */
const CAVES: Record<string, string> = { gengjin: 'gold', lieyang: 'fire', xuesha: 'blood' };

const FACILITIES: Record<string, () => Art> = {
  temperingForge: () => [...flame(14, 50, 1), ...block('rock', 'M20 51L24 42H54L59 51Z', 'M44 42H54L59 51H47Z'), ...block('iron', 'M24 33H57Q55 39 47 39V42H32V39Q26 38 24 33Z', 'M47 33H57Q55 39 47 39V42H42Z'), place('rotate(68 40 30)', ...sword(40, 44, 0.95)), stroke('M44 24l5 -7M50 26l8 -5M37 23l-1 -8', 2, 'glow')],
  herbGarden: () => [...block('wood', 'M3 41H61L57 51H7Z', 'M46 41H61L57 51H48Z'), ...block('earth', 'M5 41Q32 34 59 41Z'), ...[[14, 40, 17], [27, 39, 26], [41, 39, 21], [52, 40, 14]].flatMap(([x, y, tall]) => [stroke(`M${x} ${y}V${y! - tall!}`, 2.4, 'leaf-dark'), ...block('leaf', `M${x} ${y! - 5}q-8 0 -8 -7q8 0 8 7q8 0 8 -7q-8 0 -8 7Z`)]), ...lotus(27, 17, 0.42, 'rose'), disc(41, 17, 3.4, 'gold'), disc(14, 22, 3, 'red'), disc(52, 25, 2.6, 'gold')],
  tideCliff: () => [...pond(44), ...block('rock', 'M2 52V12L22 6L30 12L25 24L28 38L23 52Z', 'M22 6L30 12L25 24L28 38L23 52H15L18 28Z'), ...figure(14, 12, 0.36, 'lit'), ...block('water-light', 'M27 47Q32 25 48 26Q59 28 57 38Q50 31 45 37Q43 46 62 48V52H25Z'), stroke('M33 45Q38 33 48 31M42 49Q50 51 58 49', 1.4, 'water')],
  firePool: () => [...flame(20, 40, 0.75), ...flame(46, 40, 0.75), ...flame(33, 41, 1.45), ...block('rock', 'M3 40Q32 28 61 40Q60 53 32 53T3 40Z'), flat('fire', 'M9 41Q32 33 55 41Q50 48 32 48T9 41Z'), flat('glow', 'M16 42Q32 37 47 42Q32 46 16 42Z'), ...flame(33, 44, 0.9)],
  stoneArray: () => [...block('rock-light', 'M2 45Q32 34 62 45Q32 57 2 45Z'), stroke('M10 45Q32 38 54 45Q32 52 10 45Z', 1.5, 'spirit'), ...stele(19, 41, 5, 24), ...stele(45, 41, 5, 24), ...stele(32, 45, 7, 38), ...stele(9, 48, 4.4, 20), ...stele(55, 48, 4.4, 20)],
  swordTomb: () => [...sword(14, 45, 0.75, -24, 'iron'), ...sword(50, 45, 0.75, 24, 'iron'), ...sword(24, 45, 0.85, -10), ...sword(41, 45, 0.85, 11), ...sword(32, 44, 1.1), ...block('rock', 'M2 52Q10 41 22 41T42 39T62 52Z', 'M42 39Q54 41 62 52H46Z')],
  myriadPrison: () => [...wall(32, 51, 27, 34), flat('line', 'M13 47V25H51V47Z'), disc(24, 36, 1.7, 'glow'), disc(29, 36, 1.7, 'glow'), stroke('M19 47V25M26.5 47V25M34 47V25M41.5 47V25M48 47V25M13 36H51', 3.4), stroke('M19 47V25M26.5 47V25M34 47V25M41.5 47V25M48 47V25M13 36H51', 1.7, 'iron'), ...block('gold', 'M29 33H39V42H29Z'), stroke('M34 36V39', 2)],
};

/** 宗門地圖上一處建築的樣子；專屬設施以 `facility` 指定 */
export function groundScene(kind: PlaceKind, sect: string, facility?: string): Art {
  if (kind === 'room') return ROOMS[sect]?.() ?? (CAVES[sect] ? cave(CAVES[sect]) : hut('roof'));
  if (kind === 'facility') return (FACILITIES[facility!] ?? PLACES.hall)();
  return PLACES[kind]();
}
