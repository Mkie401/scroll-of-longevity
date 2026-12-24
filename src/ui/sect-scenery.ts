import { Rng } from '../core/rng';
import { svg } from './dom';

const WIDTH = 1600;
const HEIGHT = 720;

/** 散在各處的小景：一條線稿與填色 */
interface Motif { d: string; fill: string; scale: [number, number]; /** 傾斜的角度範圍 */ tilt?: [number, number] }
/** 整張圖的主景，固定位置 */
interface Feature { d: string; fill?: string; stroke?: string; width?: number; opacity?: number }

interface Scenery {
  /** 天色、地色 */
  sky: string;
  earth: string;
  ridge: string;
  features: Feature[];
  motifs: Motif[];
  count: number;
}

const PEAK = 'M-46 0L-14 -56L-4 -42L10 -70L46 0Z';
const ROUND_HILL = 'M-50 0Q-34 -40 -8 -44Q24 -46 50 0Z';
const PINE = 'M-4 0V-14H-22L-8 -30H-16L0 -58L16 -30H8L22 -14H4V0Z';
const TREE = 'M-5 0V-22C-34 -20 -36 -46 -18 -50C-14 -72 16 -72 20 -50C38 -44 32 -20 5 -22V0Z';
const ROCK = 'M-26 0L-20 -20L-4 -30L16 -24L27 0Z';
const CLOUD = 'M-48 0C-62 -2 -58 -20 -40 -18C-36 -38 -4 -40 2 -24C18 -36 40 -28 38 -14C56 -14 54 0 44 0Z';
/** 劍尖朝上、護手收窄上翹，柄尾有劍首與劍穗；一律斜著擺，直立的直線加橫線會像十字架 */
const SWORD = 'M-5 -20L-4 -74L0 -88L4 -74L5 -20ZM0 -80V-22M-11 -24Q-7 -18 0 -19Q7 -18 11 -24L9 -15Q0 -11 -9 -15ZM-2.5 -13H2.5V0H-2.5ZM0 0A3.5 3.5 0 0 1 0 7A3.5 3.5 0 0 1 0 0ZM0 7Q-6 14 -1 20T-3 32L2 31Q5 24 2 19T0 7Z';
/** 斷在半途的劍，斷口參差 */
const BROKEN_SWORD = 'M-6 -20L-5.5 -46L-1 -41L1 -52L6 -47L6 -20ZM0 -40V-22M-12 -24Q-7 -18 0 -19Q7 -18 12 -24L10 -15Q0 -11 -10 -15ZM-2.5 -13H2.5V0H-2.5ZM0 0A3.5 3.5 0 0 1 0 7A3.5 3.5 0 0 1 0 0Z';
const HALL = 'M-34 0V-22H34V0ZM-46 -22Q-20 -28 0 -46Q20 -28 46 -22ZM-7 0V-14H7V0Z';

const SCENERIES: Record<string, Scenery> = {
  gengjin: {
    sky: '#e6cf94', earth: '#cdb47c', ridge: '#a98a48', count: 26,
    features: [
      { d: 'M430 330L520 130L570 200L660 40L740 170L800 90L900 250L980 130L1120 330Z', fill: '#b79a5a' },
      { d: 'M520 130L540 230L520 300M660 40L650 150L690 240L670 310M800 90L815 200L790 290M980 130L970 230L1000 300', stroke: '#f2d472', width: 7 },
    ],
    motifs: [{ d: PEAK, fill: '#b99b5c', scale: [0.7, 1.2] }, { d: 'M-14 0L-20 -22L-4 -44L8 -30L18 -36L22 -8L14 0Z', fill: '#e2c15e', scale: [0.6, 1] }],
  },
  changqing: {
    sky: '#d5ddb1', earth: '#a9bd84', ridge: '#6f9160', count: 46,
    features: [
      { d: 'M610 720C650 560 620 420 560 300C520 230 560 150 640 190C660 90 830 70 850 170C960 130 1000 230 930 290C880 420 850 560 900 720Z', fill: '#7da06a', opacity: 0.55 },
      { d: 'M330 420Q560 500 760 380Q960 480 1230 400M360 440L380 470M480 462L486 490M640 440L650 470M900 420L890 450M1060 436L1056 466', stroke: '#7a5a34', width: 5 },
    ],
    motifs: [{ d: TREE, fill: '#5f8d5a', scale: [0.8, 1.6] }, { d: TREE, fill: '#86a865', scale: [0.6, 1.1] }],
  },
  canglan: {
    sky: '#cfe0dc', earth: '#a9c8c2', ridge: '#5d8d95', count: 26,
    features: [
      { d: 'M430 200Q560 60 700 110Q800 30 920 110Q1060 70 1150 200V300H430Z', fill: '#6f9a92' },
      { d: 'M690 105L650 720H960L910 105Q800 80 690 105Z', fill: '#dff0ee', stroke: '#6d9fa8', width: 3, opacity: 0.9 },
      { d: 'M720 130L690 700M765 120L750 700M810 115L812 700M855 120L875 700M890 130L925 700', stroke: '#7fb2bd', width: 4 },
      { d: 'M560 690Q610 660 660 690T760 690T860 690T960 690T1060 690M500 710Q550 684 600 710T700 710T800 710T900 710T1000 710T1100 710', stroke: '#4f8794', width: 4 },
    ],
    motifs: [{ d: ROCK, fill: '#7f9f98', scale: [0.8, 1.5] }, { d: PINE, fill: '#5e8c7c', scale: [0.6, 1] }],
  },
  lieyang: {
    sky: '#efbf8c', earth: '#c98c5e', ridge: '#8a4a30', count: 28,
    features: [
      { d: 'M380 420L650 90Q700 120 740 96Q800 124 860 90L1200 420Z', fill: '#99573a' },
      { d: 'M650 90Q700 120 740 96Q800 124 860 90L842 130Q790 160 740 134Q700 156 672 124Z', fill: '#f0a23c' },
      { d: 'M740 134C720 220 790 260 750 340C720 420 640 440 620 540C600 620 540 660 520 720M800 146C830 230 800 300 860 370C930 440 920 540 1000 600C1060 640 1060 690 1080 720', stroke: '#e8662c', width: 13 },
      { d: 'M720 80C690 40 740 20 720 -20M790 84C820 50 770 20 800 -20', stroke: '#7d6a5e', width: 14, opacity: 0.35 },
    ],
    motifs: [{ d: PEAK, fill: '#a3613f', scale: [0.6, 1.1] }, { d: 'M0 0C-20 -10 -8 -26 -4 -44C12 -30 18 -10 0 0Z', fill: '#ee9438', scale: [0.6, 1] }],
  },
  zhenyue: {
    sky: '#dccfa8', earth: '#bba679', ridge: '#7d6844', count: 26,
    features: [
      { d: 'M470 460L620 190L690 230L800 20L920 230L990 180L1140 460Z', fill: '#a08a5e' },
      { d: 'M640 720L770 60H830L960 720Z', fill: '#d9caa0', stroke: '#7d6844', width: 3 },
      { d: Array.from({ length: 24 }, (_, i) => `M${640 + (i * 130) / 24} ${720 - i * 27.5}H${960 - (i * 130) / 24}`).join(''), stroke: '#7d6844', width: 2.5 },
    ],
    motifs: [{ d: PEAK, fill: '#a99264', scale: [0.8, 1.4] }, { d: ROCK, fill: '#94815a', scale: [0.8, 1.3] }],
  },
  taibai: {
    sky: '#dfe3dc', earth: '#c5cabd', ridge: '#7f8a88', count: 24,
    features: [
      { d: 'M740 720L755 140L800 -20L845 140L860 720Z', fill: '#aab4b0' },
      { d: 'M800 -20V500', stroke: '#6d7977', width: 3 },
      { d: 'M590 470Q690 522 800 506Q910 522 1010 470L970 548Q800 580 630 548Z', fill: '#98a4a0', stroke: '#6d7977', width: 3 },
      { d: 'M500 720L512 380L530 310L548 380L560 720ZM1060 720L1072 340L1092 260L1112 340L1124 720Z', fill: '#bcc4be' },
      { d: 'M300 640C420 600 520 660 660 620S900 660 1040 610S1300 650 1420 610V720H300Z', fill: '#eef0e6', opacity: 0.85 },
    ],
    motifs: [{ d: SWORD, fill: '#d3dad6', scale: [0.7, 1.2], tilt: [28, 48] }, { d: CLOUD, fill: '#eff1e8', scale: [0.8, 1.6] }],
  },
  wuxiang: {
    sky: '#c3bcb8', earth: '#a39b98', ridge: '#625866', count: 28,
    features: [
      { d: 'M640 150Q800 80 960 150V300Q960 440 800 500Q640 440 640 300Z', fill: '#d8cfc6', opacity: 0.75 },
      { d: 'M690 240Q730 210 765 246Q728 262 690 240ZM835 246Q870 210 910 240Q872 262 835 246ZM730 370Q800 430 870 370', fill: '#3a3140', stroke: '#3a3140', width: 4, opacity: 0.75 },
      { d: 'M200 560C400 500 560 600 800 550S1200 600 1420 540V620C1200 660 1000 600 800 640S400 660 200 620Z', fill: '#e2dcd8', opacity: 0.6 },
    ],
    motifs: [{ d: 'M-18 -40Q0 -50 18 -40V-22Q18 -4 0 0Q-18 -4 -18 -22ZM-10 -28H-3M3 -28H10M-6 -13Q0 -8 6 -13', fill: '#e6ddd2', scale: [0.8, 1.2] }, { d: CLOUD, fill: '#d6cfcc', scale: [1, 1.8] }],
  },
  jiuxiao: {
    sky: '#a9a5bd', earth: '#b7b0bb', ridge: '#5b5478', count: 26,
    features: [
      { d: 'M400 170C330 160 340 80 430 90C450 10 610 0 640 60C700 0 860 0 890 60C950 10 1100 30 1110 100C1190 100 1190 170 1120 176Z', fill: '#77708f' },
      { d: 'M560 176L520 290H570L530 420L650 250H600L640 176M960 176L930 270H975L945 380L1050 230H1000L1030 176', fill: '#f0dc7c', stroke: '#8a7736', width: 3 },
    ],
    motifs: [{ d: CLOUD, fill: '#8a83a2', scale: [0.8, 1.5] }, { d: PEAK, fill: '#8f88a0', scale: [0.7, 1.2] }],
  },
  lingshuang: {
    sky: '#dce9ec', earth: '#c6dbe0', ridge: '#7da4b0', count: 30,
    features: [
      { d: 'M430 380L540 120L600 240L720 30L790 220L880 70L960 260L1040 140L1170 380Z', fill: '#b3d3dc' },
      { d: 'M720 30L700 170L735 300M880 70L870 200L900 320M540 120L545 250L520 340M1040 140L1030 250L1060 350', stroke: '#f4fbfc', width: 6 },
    ],
    motifs: [{ d: 'M-22 0L-14 -40L-4 -20L4 -62L14 -24L20 -38L26 0Z', fill: '#bfe0e8', scale: [0.7, 1.3] }, { d: PINE, fill: '#9dbdbd', scale: [0.6, 1.1] }],
  },
  jingang: {
    sky: '#ecd9ab', earth: '#cfb98a', ridge: '#94743e', count: 28,
    features: [
      { d: 'M700 480V400H900V480ZM660 400H940L900 360H700ZM720 360V290H880V360ZM684 290H916L880 252H720ZM740 252V190H860V252ZM706 190H894L856 154H744ZM758 154V104H842V154ZM726 104H874L800 40Z', fill: '#c48f4e' },
      { d: 'M800 40V30A9 9 0 0 1 800 12A9 9 0 0 1 800 30M800 12V2', fill: '#c48f4e', stroke: '#8a5a24', width: 4 },
    ],
    motifs: [{ d: 'M-14 0V-6H14V0ZM-10 -6V-16H10V-6ZM-16 -16H16L9 -23H-9ZM-7 -23V-31H7V-23ZM-12 -31H12L0 -46Z', fill: '#a97c48', scale: [0.8, 1.2] }, { d: TREE, fill: '#a8a65a', scale: [0.7, 1.1] }],
  },
  danding: {
    sky: '#ebd6b4', earth: '#c8b78a', ridge: '#8d7048', count: 30,
    features: [
      { d: 'M620 210H980C1040 370 940 440 800 440S560 370 620 210ZM590 180H1010V210H590ZM660 420L630 500H670L710 432M940 420L970 500H930L890 432', fill: '#a9794a' },
      { d: 'M700 170C660 120 740 90 700 30M800 170C840 110 760 80 800 10M900 170C860 120 940 90 900 30', stroke: '#f4ead4', width: 16, opacity: 0.75 },
    ],
    motifs: [{ d: ROUND_HILL, fill: '#a7a66c', scale: [0.8, 1.4] }, { d: 'M-10 0C-22 -10 -14 -26 -5 -28V-36H5V-28C14 -26 22 -10 10 0Z', fill: '#c98a4e', scale: [0.8, 1.2] }],
  },
  taiqing: {
    sky: '#d4dfe4', earth: '#c0cdd0', ridge: '#6f8a9c', count: 24,
    features: [
      { d: 'M480 260Q800 -40 1120 260Q800 560 480 260Z', fill: '#e4ecec', stroke: '#6f8a9c', width: 4, opacity: 0.8 },
      { d: 'M800 150A110 110 0 1 0 800 370A110 110 0 1 0 800 150ZM800 215A45 45 0 1 0 800 305A45 45 0 1 0 800 215Z', fill: '#9db7c4', stroke: '#56748a', width: 3, opacity: 0.7 },
    ],
    motifs: [{ d: HALL, fill: '#dfe7e6', scale: [0.7, 1.1] }, { d: CLOUD, fill: '#eaf0ef', scale: [0.8, 1.5] }],
  },
  qiangu: {
    sky: '#cfd6a6', earth: '#9fae78', ridge: '#5f7446', count: 44,
    features: [
      { d: 'M-20 560C200 520 360 640 560 600S900 640 1100 590S1420 620 1620 580V720H-20Z', fill: '#7f9466', opacity: 0.6 },
      { d: 'M600 330V210H1000V330M570 210H1030L950 130H650ZM640 330V430M740 330V430M860 330V430M960 330V430M600 330H1000', fill: '#b79a64', stroke: '#6b5532', width: 4 },
    ],
    motifs: [{ d: 'M-3 0V-70H3V0ZM3 -40L20 -54L10 -34ZM-3 -56L-20 -66L-8 -46Z', fill: '#7d9a55', scale: [0.8, 1.4] }, { d: 'M-5 0V-16C-30 -14 -24 -42 0 -42S30 -14 5 -16V0ZM-10 -28H-8M6 -32H8', fill: '#a85f6e', scale: [0.6, 1] }],
  },
  canjian: {
    sky: '#cfc0ae', earth: '#a99680', ridge: '#655445', count: 40,
    features: [
      { d: 'M300 720L460 200L540 260L620 720ZM980 720L1070 240L1150 180L1310 720Z', fill: '#86735f' },
      { d: 'M740 560L752 170L786 210L812 150L846 190L860 560ZM670 535Q730 572 800 562Q870 572 930 535L905 592Q800 612 695 592ZM775 600H825V672H775ZM800 672A20 20 0 0 1 800 712A20 20 0 0 1 800 672Z', fill: '#b9b7b0' },
    ],
    motifs: [{ d: BROKEN_SWORD, fill: '#c4c2ba', scale: [0.8, 1.3], tilt: [-60, 60] }, { d: ROCK, fill: '#8d7a66', scale: [0.7, 1.2] }],
  },
  wanhun: {
    sky: '#a7b0ab', earth: '#8f9a93', ridge: '#46564f', count: 40,
    features: [
      { d: 'M520 440V230H1080V440ZM460 230H1140L1020 120H580ZM640 120L800 50L960 120ZM740 440V320H860V440Z', fill: '#5f6f68' },
      { d: 'M400 60V130M480 30V90M1120 30V90M1200 60V130', stroke: '#46564f', width: 3 },
    ],
    motifs: [{ d: 'M-10 -8H10L13 -34H-13ZM-8 -34V-40H8V-34M0 -14Q7 -20 0 -29Q-7 -20 0 -14Z', fill: '#d9d38e', scale: [0.8, 1.3] }],
  },
  xuesha: {
    sky: '#d5ab98', earth: '#b27f6d', ridge: '#6d2f28', count: 28,
    features: [
      { d: 'M420 330Q520 90 640 180Q700 40 830 130Q950 50 1030 190Q1130 130 1190 330Z', fill: '#8f4b40' },
      { d: 'M470 640C500 520 1100 520 1130 640C1100 730 500 730 470 640Z', fill: '#9e2a22', stroke: '#5e1a16', width: 4 },
      { d: 'M720 170C700 300 760 380 740 540M900 140C930 280 860 400 890 540', stroke: '#a3302a', width: 12 },
    ],
    motifs: [{ d: PEAK, fill: '#8d5044', scale: [0.6, 1.2] }, { d: ROCK, fill: '#a5594b', scale: [0.7, 1.2] }],
  },
  hehuan: {
    sky: '#f0d3cd', earth: '#dcb9ac', ridge: '#a3657a', count: 48,
    features: [
      { d: 'M-20 600C260 540 420 660 700 600S1160 650 1620 570V640C1200 700 900 650 700 670S260 700 -20 660Z', fill: '#c9d3cc', opacity: 0.8 },
      { d: 'M560 330V230H1040V330ZM510 230H1090Q1000 210 960 160H640Q600 210 510 230Z', fill: '#d79a94' },
    ],
    motifs: [{ d: TREE, fill: '#e59bab', scale: [0.8, 1.5] }, { d: TREE, fill: '#f0bcc2', scale: [0.6, 1.1] }],
  },
  shiyin: {
    sky: '#b3b09c', earth: '#918d79', ridge: '#4d4a3c', count: 42,
    features: [
      { d: 'M400 480Q420 90 800 70T1200 480H1080Q1060 200 800 190T520 480Z', fill: '#6c6856' },
      { d: 'M560 480Q580 210 800 200T1040 480Z', fill: '#3f3d34', opacity: 0.55 },
    ],
    motifs: [{ d: 'M-12 0L-17 -40L-9 -54H9L17 -40L12 0ZM-13 -42H13M-14 -12H14M-4 -38H4V-18H-4Z', fill: '#7d6a50', scale: [0.8, 1.2] }, { d: 'M-14 0V-30Q0 -48 14 -30V0Z', fill: '#a5a28e', scale: [0.7, 1.1] }],
  },
};

/** 宗門內部的景色；taken 為要留白的地方 */
export function sectScenery(sect: string, taken: (x: number, y: number) => boolean): SVGElement[] {
  const { sky, earth, ridge, features, motifs, count } = SCENERIES[sect]!;
  const rng = new Rng([...sect].reduce((sum, c) => sum * 31 + c.charCodeAt(0), 7));
  const spots: { x: number; y: number }[] = [];
  for (let i = 0; i < 900 && spots.length < count; i++) {
    const spot = { x: rng.range(20, WIDTH - 20), y: rng.range(110, HEIGHT - 6) };
    if (!taken(spot.x, spot.y - 20) && spots.every(({ x, y }) => Math.hypot(x - spot.x, (y - spot.y) * 1.6) > 78)) spots.push(spot);
  }
  spots.sort((a, b) => a.y - b.y);
  const id = `${sect}-sky`;
  return [
    svg('defs', {}, svg('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, svg('stop', { offset: 0, 'stop-color': sky }), svg('stop', { offset: 1, 'stop-color': earth }))),
    svg('rect', { width: WIDTH, height: HEIGHT, fill: `url(#${id})` }),
    // 主景退到後方，前景的建築與文字才看得清楚
    svg('g', { opacity: 0.72 }, ...features.map(({ d, fill = 'none', stroke = ridge, width = 2.5, opacity = 1 }) =>
      svg('path', { d, fill, stroke, 'stroke-width': width, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity }))),
    ...spots.map(({ x, y }) => {
      const { d, fill, scale, tilt } = rng.pick(motifs);
      const size = rng.range(...scale);
      const turn = tilt ? ` rotate(${rng.range(...tilt).toFixed(0)})` : '';
      return svg('path', { d, fill, stroke: ridge, 'stroke-width': 1.8, 'stroke-linejoin': 'round', transform: `translate(${x.toFixed(0)} ${y.toFixed(0)})${turn} scale(${(rng.chance(0.5) ? size : -size).toFixed(2)} ${size.toFixed(2)})` });
    }),
  ];
}
