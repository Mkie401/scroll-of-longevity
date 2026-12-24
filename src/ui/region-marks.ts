import type { Rng } from '../core/rng';
import { svg } from './dom';
import { fill, grove, ink, line, mist, n, shape, shards, solid, thorns, tone, type Point } from './ink-land';

/** 六州大地圖的主景，一州一座，座標就是地圖的 1600x720 */
interface RegionMark {
  /** 天上的東西，畫在遠山之後 */
  sky: (rng: Rng) => SVGElement[];
  /** 主景，立在中景山峰之前 */
  mark: (rng: Rng) => SVGElement[];
  /** 最近處 */
  front: (rng: Rng) => SVGElement[];
}

const nothing = (): SVGElement[] => [];
const at = (transform: string, ...children: SVGElement[]) => svg('g', { transform }, ...children);
/** 山腳往下沒入霧裡，遮罩在 map-terrain.ts */
const sinking = (...children: SVGElement[]) => svg('g', { mask: 'url(#sink)' }, ...children);
const disc = (cx: number, cy: number, r: number, color: string, opacity = 1) => svg('circle', { cx, cy, r, fill: tone(color), opacity });

/** 一層飛簷與底下的樓身，回傳時由上往下排好 */
function storey(id: string, y: number, half: number, wall: number, eave: number): SVGElement[] {
  const w = half * 1.42;
  const posts = Array.from({ length: 6 }, (_, i) => `M${n(-half + (i / 5) * half * 2)} ${y}V${y - wall}`).join('');
  const windows = Array.from({ length: 5 }, (_, i) => {
    const x = -half + ((i + 0.5) / 5) * half * 2;
    return `M${n(x - half * 0.12)} ${y - 5}V${y - wall * 0.74}H${n(x + half * 0.12)}V${y - 5}Z`;
  }).join('');
  const roof = y - wall;
  return [
    solid(`${id}w`, `M${-half} ${y}V${roof}H${half}V${y}Z`, 'lit', { shade: `M${n(half * 0.3)} ${y}V${roof}H${half}V${y}ZM${-half} ${roof}H${half}V${roof + 7}H${-half}Z`, inner: [fill(windows, 'glow', 0.9)], width: 1.8 }),
    ink(posts, 3.2, 0.9, 'main'),
    ink(`M${n(-half * 1.1)} ${y - 8}H${n(half * 1.1)}M${n(-half * 1.1)} ${y}H${n(half * 1.1)}`, 2.4, 0.7, 'main'),
    solid(`${id}r`, `M${n(-w)} ${roof - 7}Q${n(-w * 0.66)} ${roof - 2} ${n(-half * 0.72)} ${roof - eave}H${n(half * 0.72)}Q${n(w * 0.66)} ${roof - 2} ${n(w)} ${roof - 7}L${n(w * 0.9)} ${roof + 7}Q0 ${roof + 1} ${n(-w * 0.9)} ${roof + 7}Z`, 'accent', {
      light: `M${n(-w)} ${roof + 9}V${roof - eave}H${n(-half * 0.3)}L${n(-half * 0.6)} ${roof + 9}Z`, shade: `M${n(half * 0.2)} ${roof - eave}L${n(half * 0.4)} ${roof + 9}H${n(w)}V${roof - eave}Z`, width: 1.8,
      inner: [ink(Array.from({ length: 11 }, (_, i) => `M${n((i - 5) * half * 0.13)} ${roof - eave}L${n((i - 5) * w * 0.17)} ${roof + 7}`).join(''), 1.1, 0.35)],
    }),
  ];
}

/** 遊歷四方的雁陣 */
const geese = (x: number, y: number) => ink([[0, 0], [26, 12], [52, 25], [79, 37], [24, -14], [50, -27], [76, -41]]
  .map(([dx, dy]) => `M${x + dx! - 11} ${y + dy! - 5}Q${x + dx! - 4} ${y + dy! - 6} ${x + dx!} ${y + dy!}Q${x + dx! + 4} ${y + dy! - 6} ${x + dx! + 11} ${y + dy! - 5}`).join(''), 2, 0.7);

/** 落霞郡：巨大的落日沉在江上，臨江一座高閣 */
const sunset: RegionMark = {
  sky: () => [
    mist('peak-aura', 880, 216, 264, 264), disc(880, 216, 148, 'sun'),
    ...[[790, 262, 250, 11], [960, 296, 270, 13], [860, 330, 330, 14], [1010, 226, 170, 8]].map(([x, y, w, h]) => fill(`M${x! - w! / 2} ${y}Q${x} ${y! - h!} ${x! + w! / 2} ${y}Q${x} ${y! + h!} ${x! - w! / 2} ${y}Z`, 'sky-low', 0.85)),
    geese(1004, 122),
  ],
  mark: nothing,
  front: (rng) => [
    at('translate(1322 588) scale(0.9)',
      solid('terrace', 'M-122 56L-112 0H112L122 56Z', 'rock-light', { shade: 'M30 0H112L122 56H40Z', inner: [ink('M-116 18H116M-120 38H120M-60 0V18M10 0V18M70 0V18M-90 18V38M-20 18V38M50 18V38', 1.6, 0.4)] }),
      ...storey('a', 0, 86, 44, 26), ...storey('b', -70, 64, 38, 24), ...storey('c', -132, 44, 34, 30),
      ink('M0 -196V-226', 5, 0.9), fill('M0 -240L8 -222L0 -208L-8 -222Z', 'glow'), ink('M0 -240L8 -222L0 -208L-8 -222Z', 1.4, 0.7)),
    ...grove(rng, [[1206, 640], [1228, 648], [1252, 646], [1396, 648], [1420, 640], [1442, 646]], 20),
  ],
};

/** 中洲：撐天的神山，雲環繞腰，山上層層宮闕 */
const skyMountain: RegionMark = {
  sky: () => [mist('peak-aura', 830, 150, 345, 345)],
  mark: (rng) => {
    const left: Point[] = [[470, 560], [524, 500], [560, 476], [586, 410], [640, 372], [652, 320], [694, 292], [704, 226], [738, 204], [746, 130], [772, 104], [782, 44]];
    const right: Point[] = [[842, 30], [866, 88], [888, 110], [894, 176], [930, 206], [942, 268], [986, 300], [1000, 356], [1050, 394], [1074, 452], [1130, 490], [1180, 560]];
    const outline = shape([...left, [812, 14], ...right]);
    const veins = Array.from({ length: 34 }, () => {
      const y = rng.range(60, 500);
      const reach = 24 + (y - 40) * 0.56;
      const x = 818 + rng.range(-0.8, 0.8) * reach;
      return `M${n(x)} ${n(y)}l${n((x - 818) * 0.05 + rng.range(-4, 4))} ${n(rng.range(20, 40))}l${n((x - 818) * 0.08 + rng.range(-5, 5))} ${n(rng.range(16, 44))}`;
    }).join('');
    const palace = (id: string, x: number, y: number, s: number) => at(`translate(${x} ${y}) scale(${s})`, ...storey(`${id}a`, 0, 46, 26, 18), ...storey(`${id}b`, -44, 28, 20, 20));
    const ledges = [...left, ...right].filter(([, y]) => y > 90 && y < 500);
    return [sinking(at('translate(0 74)',
      solid('mount', outline, 'main', {
        light: 'M470 560L640 340L700 230L770 80L790 20L806 60L776 220L742 380L700 560Z', shade: 'M812 0L852 120L858 260L910 380L930 560H1200V0Z', width: 2.4,
        inner: [ink(veins, 1.7, 0.36), fill('M806 96C796 190 822 250 806 330C796 400 826 450 812 560H846C852 460 826 410 834 330C842 250 818 190 824 96Z', 'water-light', 0.95), ink('M812 110C806 200 830 260 816 340C808 410 834 460 826 560', 2.4, 0.6, 'water')],
      }),
      ...grove(rng, ledges.flatMap(([x, y]): Point[] => [[x, y + 4], [x + (x < 818 ? 13 : -13), y + 1], [x + (x < 818 ? 26 : -26), y + 4]]), 11),
      palace('p', 812, 48, 0.8), palace('q', 662, 336, 0.62), palace('r', 988, 324, 0.62),
      )),
      // 繞山的雲環
      ...[[826, 236, 190, 20], [800, 350, 260, 24], [850, 480, 380, 34]].map(([x, y, rx, ry]) => mist('peak-mist', x!, y!, rx!, ry!)),
    ];
  },
  front: nothing,
};

/** 南荒：橫臥瘴澤的上古蛇骨 */
const serpentBones: RegionMark = {
  sky: () => [mist('peak-aura', 860, 250, 180, 180)],
  mark: () => {
    // 脊骨由左側沼澤拱起，越過天際，落在右側的蛇首
    const spine = (t: number): Point => [
      (1 - t) ** 3 * 250 + 3 * (1 - t) ** 2 * t * 380 + 3 * (1 - t) * t ** 2 * 1090 + t ** 3 * 1330,
      (1 - t) ** 3 * 610 + 3 * (1 - t) ** 2 * t * -60 + 3 * (1 - t) * t ** 2 * -60 + t ** 3 * 440,
    ];
    const count = 34;
    const joints = Array.from({ length: count }, (_, i) => {
      const t = i / (count - 1);
      const [x, y] = spine(t);
      const [ax, ay] = spine(Math.min(1, t + 0.01));
      const [bx, by] = spine(Math.max(0, t - 0.01));
      return { t, x, y, turn: (Math.atan2(ay - by, ax - bx) * 180) / Math.PI, size: 9 + Math.sin(Math.PI * Math.min(1, t * 1.02)) * 13 };
    });
    const ribs = joints.filter(({ t }) => t > 0.12 && t < 0.92).map(({ t, x, y }) => {
      const reach = 60 + Math.sin(Math.PI * (t - 0.1)) * 150;
      const bow = (t - 0.5) * 70;
      return (side: number) => `M${n(x)} ${n(y)}C${n(x + side * 44 + bow * 0.4)} ${n(y + reach * 0.3)} ${n(x + side * 48 + bow)} ${n(y + reach * 0.8)} ${n(x + side * 10 + bow)} ${n(y + reach)}C${n(x + side * 34 + bow)} ${n(y + reach * 0.74)} ${n(x + side * 30 + bow * 0.4)} ${n(y + reach * 0.34)} ${n(x)} ${n(y + 9)}Z`;
    });
    const inner = ribs.map((rib) => rib(-1)).join('');
    const outer = ribs.map((rib) => rib(1)).join('');
    return [
      fill(inner, 'rock-dark', 0.8),
      fill(outer, 'main'), ink(outer, 1.3, 0.5),
      ...joints.map(({ x, y, turn, size }) => at(`translate(${n(x)} ${n(y)}) rotate(${n(turn)})`,
        fill(`M${n(-size * 0.72)} ${n(-size * 0.5)}L${n(-size * 0.2)} ${n(-size * 0.62)}L${n(size * 0.1)} ${n(-size * 1.5)}L${n(size * 0.34)} ${n(-size * 0.6)}L${n(size * 0.76)} ${n(-size * 0.46)}V${n(size * 0.5)}H${n(-size * 0.72)}Z`, 'main'),
        ink(`M${n(-size * 0.72)} ${n(-size * 0.5)}L${n(-size * 0.2)} ${n(-size * 0.62)}L${n(size * 0.1)} ${n(-size * 1.5)}L${n(size * 0.34)} ${n(-size * 0.6)}L${n(size * 0.76)} ${n(-size * 0.46)}V${n(size * 0.5)}H${n(-size * 0.72)}Z`, 1.5, 0.65))),
      at('translate(1346 446) rotate(26) scale(1.15)',
        solid('jaw', 'M-46 22C-10 40 60 52 132 40C138 52 128 62 108 64C50 70 -20 60 -54 40Z', 'main', { shade: 'M-60 48H140V80H-60Z' }),
        fill('M14 34L22 8L30 36ZM46 40L53 18L60 41ZM78 42L84 22L90 42ZM108 42L113 26L118 41Z', 'lit'), ink('M14 34L22 8L30 36M46 40L53 18L60 41M78 42L84 22L90 42M108 42L113 26L118 41', 1.2, 0.6),
        solid('skull', 'M-60 -6C-64 -48 -20 -72 24 -62C64 -54 116 -36 146 -8C154 4 146 14 130 14L118 40L106 12L80 10L70 30L60 8L0 14C-30 20 -56 16 -60 -6Z', 'main', {
          light: 'M-70 -80H160V-40C110 -52 40 -70 -20 -50L-70 -20Z', shade: 'M-70 2C-10 10 70 -6 150 4V50H-70Z',
          inner: [ink('M-30 -56C-10 -46 0 -40 6 -30M60 -50L70 -34L64 -22M112 -26L104 -14', 2, 0.5)],
        }),
        fill('M2 -24C2 -42 24 -50 42 -40C54 -34 58 -22 50 -14L34 -18L24 -8C12 -6 4 -12 2 -24Z', 'line', 0.92), svg('g', { class: 'mark-glow' }, disc(30, -27, 4.5, 'glow')),
        ink('M-52 -34Q-30 -30 -22 -12T-34 10M64 -36L78 -22L74 -8M-6 -58L-12 -44L-2 -34', 1.8, 0.55),
        fill('M120 -14L132 -8L122 -4Z', 'line')),
      ink([0.2, 0.34, 0.46, 0.6, 0.74].map((t) => { const [x, y] = spine(t); return `M${n(x)} ${n(y + 8)}q-7 34 2 66`; }).join(''), 3, 0.85, 'leaf-dark'),
    ];
  },
  front: () => [svg('g', { class: 'mark-glow' }, ...[[330, 520], [470, 600], [900, 460], [1160, 470], [1290, 610], [250, 430], [720, 520], [1080, 640]].map(([x, y]) => disc(x!, y!, 4, 'glow')))],
};

/** 朔北：極光下的萬丈雪峰，長城橫過山腳 */
const snowWall: RegionMark = {
  sky: () => [
    fill('M200 250C430 60 600 190 800 90C1000 0 1150 130 1470 10C1180 210 1010 80 820 180C620 280 450 150 200 250Z', 'aurora', 0.4),
    fill('M300 160C520 20 700 130 900 40C1050 -20 1180 60 1400 -10C1200 120 1050 40 910 104C710 200 540 90 300 160Z', 'glow', 0.32),
    ...[[140, 70], [470, 40], [620, 100], [1010, 30], [1190, 150], [1290, 60], [1500, 110], [360, 60]].map(([x, y]) => disc(x!, y!, 2, 'lit', 0.8)),
  ],
  mark: (rng) => {
    const outline: Point[] = [[330, 580], [430, 480], [486, 452], [548, 360], [596, 338], [640, 262], [676, 274], [738, 160], [762, 166], [826, 46], [866, 118], [892, 112], [944, 214], [974, 206], [1032, 312], [1078, 330], [1140, 430], [1206, 466], [1290, 580]];
    const peaks = outline.slice(3, 14);
    const cap = shape([...peaks, ...[...peaks].reverse().map(([x, y], i): Point => [x + (826 - x) * 0.12, y + (i % 2 ? 26 : 92) * (1.3 - y / 500)])]);
    const wall: Point[] = [[-20, 500], [120, 470], [250, 494], [400, 456], [560, 478], [690, 462], [850, 462], [980, 486], [1110, 454], [1260, 484], [1410, 450], [1620, 486]];
    const height = 40;
    const teeth = wall.slice(0, -1).flatMap(([x, y], i) => {
      const [nx, ny] = wall[i + 1]!;
      const steps = Math.round((nx - x) / 18);
      return Array.from({ length: steps }, (_, k) => { const t = k / steps; return `M${n(x + (nx - x) * t)} ${n(y + (ny - y) * t + 1)}v-8h10v8Z`; });
    }).join('');
    const tower = ([x, y]: Point, i: number) => at(`translate(${x} ${y})`, solid(`tower${i}`, 'M-25 52L-21 -28H21L25 52Z', 'rock', { light: 'M-26 52V-30H-9V52Z', shade: 'M9 -30H26V52H9Z', width: 1.8 }), fill('M-26 -28V-38H-17V-32H-6V-38H6V-32H17V-38H26V-28Z', 'rock-light'), ink('M-26 -28V-38H-17V-32H-6V-38H6V-32H17V-38H26V-28Z', 1.6, 0.7), fill('M-6 2V-12Q0 -19 6 -12V2Z', 'glow', 0.9));
    return [
      sinking(solid('mount', shape(outline), 'main', {
        light: 'M330 580L640 262L738 160L826 46L812 180L760 320L720 580Z', shade: 'M826 46L866 200L850 330L910 430L930 580H1300V46Z', width: 2,
        inner: [fill(cap, 'snow'), fill('M826 46L866 118L892 112L944 214L974 206L1032 312L960 300L930 262L900 270L872 200L850 196Z', 'main', 0.28), ink(Array.from({ length: 26 }, () => { const y = rng.range(190, 480); const x = 826 + rng.range(-0.85, 0.85) * (y - 40) * 0.86; return `M${n(x)} ${n(y)}l${n((x - 826) * 0.1)} ${n(rng.range(24, 54))}l${n((x - 826) * 0.04 + rng.range(-10, 10))} ${n(rng.range(16, 40))}`; }).join(''), 1.7, 0.32)],
      })),
      mist('peak-mist', 800, 440, 620, 70),
      fill(shape([...wall, ...[...wall].reverse().map(([x, y]): Point => [x, y + height])]), 'rock'),
      fill(shape([...wall.map(([x, y]): Point => [x, y + height * 0.62]), ...[...wall].reverse().map(([x, y]): Point => [x, y + height])]), 'rock-dark', 0.7),
      fill(teeth, 'rock-light'), ink(teeth, 1.1, 0.45), ink(`${line(wall)}${line(wall.map(([x, y]) => [x, y + 11]))}`, 1.8, 0.55),
      ...wall.filter((_, i) => [1, 3, 7, 8, 10].includes(i)).map(tower),
    ];
  },
  front: (rng) => Array.from({ length: 80 }, () => disc(Math.round(rng.range(0, 1600)), Math.round(rng.range(20, 680)), n(rng.range(1.4, 3.4)), 'snow', 0.8)),
};

/** 西漠：烈日下半埋黃沙的古國巨像 */
const buriedKing: RegionMark = {
  sky: () => [mist('peak-aura', 1010, 176, 225, 225), disc(1010, 176, 112, 'sun')],
  mark: () => [
    // 遠方露出沙面的殘柱
    ...[[330, 366, 0.7, -5], [396, 350, 0.9, 3], [462, 372, 0.6, 8]].map(([x, y, s, turn], i) => at(`translate(${x} ${y}) rotate(${turn}) scale(${s})`, solid(`post${i}`, 'M-16 90V-90L-8 -100L2 -88L14 -98L16 90Z', 'rock-light', { shade: 'M3 -110H20V90H3Z', inner: [ink('M-6 -90V90M6 -90V90', 1.4, 0.4)], width: 1.8 }), fill('M-24 -60H24V-48H-24Z', 'rock'), ink('M-24 -60H24V-48H-24Z', 1.6, 0.6))),
    at('translate(1284 572) rotate(-8) scale(0.94)',
      solid('robe', 'M-250 130C-230 40 -190 -14 -96 -34L-60 -70H64L100 -34C190 -14 232 40 250 130Z', 'main', { light: 'M-260 130V-60H-90C-150 0 -180 60 -186 130Z', shade: 'M60 -80L110 0L130 130H260V-80Z', inner: [ink('M-96 -34Q0 40 100 -34M-120 -26Q0 72 124 -26M-146 -14Q0 106 150 -14M-60 40L-70 130M60 40L74 130', 2.6, 0.5)] }),
      // 頭巾與臉
      solid('hood', 'M-104 -34C-124 -110 -112 -196 -84 -236H84C112 -196 124 -110 104 -34L62 -54H-62Z', 'accent', { light: 'M-130 -30V-240H-70L-84 -40Z', shade: 'M70 -240H130V-30H78Z', inner: [ink(Array.from({ length: 9 }, (_, i) => `M-122 ${-60 - i * 20}H122`).join(''), 3, 0.32)] }),
      solid('face', 'M-66 -214C-74 -130 -60 -66 -26 -42Q0 -32 26 -42C60 -66 74 -130 66 -214Z', 'main', {
        light: 'M-80 -30V-220H-34C-50 -140 -44 -80 -20 -36Z', shade: 'M30 -220C48 -150 44 -80 14 -34H80V-220Z',
        inner: [
          fill('M-50 -150Q-32 -164 -12 -150Q-32 -140 -50 -150ZM12 -150Q32 -164 50 -150Q32 -140 12 -150Z', 'line', 0.8),
          ink('M-54 -168Q-32 -182 -10 -168M10 -168Q32 -182 54 -168M-4 -156C-4 -130 -12 -112 -9 -104Q0 -98 9 -104M-24 -78Q0 -70 24 -78M-14 -66Q0 -62 14 -66', 3, 0.65),
          ink('M58 -200L36 -176L46 -150L30 -120L42 -96M-62 -110L-44 -100L-48 -80', 2.4, 0.6),
        ],
      }),
      // 冠冕，右側崩去一角
      solid('crown', 'M-90 -214L-104 -300L-64 -262L-36 -326L0 -272L34 -330L52 -284L66 -290L60 -262L90 -250L88 -214Z', 'accent', { light: 'M-110 -210V-330H-50L-58 -210Z', shade: 'M30 -340H100V-210H44Z', inner: [ink('M-94 -238H88', 3, 0.5)] }),
      svg('g', { class: 'mark-glow' }, fill('M0 -262L12 -244L0 -226L-12 -244Z', 'glow')), ink('M0 -262L12 -244L0 -226L-12 -244Z', 1.8, 0.8)),
    fill('M900 740C1040 640 1170 630 1270 642C1390 656 1480 600 1620 590V740Z', 'close'), ink('M900 740C1040 640 1170 630 1270 642C1390 656 1480 600 1620 590M1130 662Q1210 654 1290 676M1380 660Q1470 640 1560 636', 1.8, 0.35),
  ],
  front: nothing,
};

/** 東海：定海神柱，龍影盤柱而上 */
const seaPillar: RegionMark = {
  sky: () => [mist('peak-aura', 1088, 160, 315, 315)],
  mark: (rng) => {
    const bands = [70, 170, 280, 390];
    const runes = ['M-9 0H9M0 0V20M-9 10H9M-9 20H9', 'M-9 0V18H9V0M0 -2V18', 'M0 -2L-9 8H9ZM0 8V22M-8 15H8', 'M-9 0H9V9H-9V19H9', 'M-9 0V9H9V0M0 9V21M-8 21H8'];
    // 龍身分成前後兩段，前段壓在柱上
    const coils = [420, 318, 216, 114];
    const front = coils.map((y) => `M1030 ${y}C1060 ${y + 34} 1120 ${y + 16} 1150 ${y - 34}`);
    const back = coils.map((y) => `M1150 ${y - 34}C1156 ${y - 62} 1050 ${y - 66} 1030 ${y - 102}`).slice(0, 3);
    const body = (d: string) => [ink(d, 27, 0.95, 'line'), ink(d, 23, 1, 'accent'), svg('path', { d, fill: 'none', stroke: tone('glow'), 'stroke-width': 15, 'stroke-dasharray': '3 9', opacity: 0.45 })];
    return [
      ...back.flatMap(body),
      solid('shaft', 'M1046 500L1050 44H1130L1134 500Z', 'main', { light: 'M1040 500V40H1070L1068 500Z', shade: 'M1104 40H1140V500H1108Z', inner: [ink(Array.from({ length: 16 }, () => `M${n(rng.range(1054, 1126))} ${n(rng.range(60, 440))}l${n(rng.range(-5, 5))} ${n(rng.range(18, 46))}`).join(''), 1.5, 0.35)] }),
      ...bands.map((y, i) => solid(`band${i}`, `M1042 ${y}H1138V${y + 20}H1042Z`, 'gold', { shade: `M1100 ${y}H1140V${y + 20}H1100Z`, inner: [ink(`M1042 ${y + 10}H1138`, 2, 0.5)], width: 1.8 })),
      svg('g', { class: 'mark-glow' }, ...runes.map((d, i) => at(`translate(1090 ${104 + i * 74})`, ink(d, 3, 1, 'glow')))),
      solid('cap', 'M1036 46L1046 26H1134L1144 46Z', 'gold', { shade: 'M1096 20H1150V50H1096Z' }),
      fill('M1062 26Q1090 -14 1118 26Z', 'gold'), ink('M1062 26Q1090 -14 1118 26Z', 2, 0.8),
      ...front.flatMap(body),
      // 龍首由柱側探出
      at('translate(1150 78) rotate(-14) scale(1.05)',
        ink('M6 -14C-6 -40 -26 -46 -40 -44M14 -16C10 -42 -6 -58 -22 -62', 5, 1, 'gold'), ink('M62 10C84 20 92 6 110 14M60 0C84 -8 96 -22 112 -18', 2.4, 0.9, 'gold'),
        solid('dragon', 'M-22 -6C-12 -26 18 -28 34 -18L66 -14C76 -10 76 2 66 4L36 8L64 14C62 24 44 26 28 22C6 24 -20 20 -22 -6Z', 'accent', { shade: 'M-24 6H80V30H-24Z', width: 2 }),
        fill('M42 6L46 14L50 6ZM54 5L58 12L62 4Z', 'lit'), svg('g', { class: 'mark-glow' }, svg('ellipse', { cx: 22, cy: -9, rx: 5.5, ry: 4, fill: tone('glow') }))),
      // 柱腳的漩渦
      ...[[1090, 506, 150, 30], [1090, 500, 104, 20], [1090, 496, 66, 12]].map(([cx, cy, rx, ry]) => svg('ellipse', { cx, cy, rx, ry, fill: 'none', stroke: tone('water-light'), 'stroke-width': 3.4, 'stroke-dasharray': '90 22 40 16', opacity: 0.85 })),
      fill('M1030 502C1040 474 1056 490 1064 478C1076 494 1090 472 1102 488C1116 474 1130 488 1150 502C1120 520 1060 520 1030 502Z', 'water-light', 0.9),
    ];
  },
  front: () => [
    at('translate(870 420)', fill('M-34 0H36L26 16H-24Z', 'near'), fill('M2 -6V-58Q34 -40 30 -6ZM-4 -6V-50Q-28 -34 -26 -6Z', 'lit'), ink('M-34 0H36L26 16H-24ZM2 -6V-58Q34 -40 30 -6ZM-4 -6V-50Q-28 -34 -26 -6ZM0 0V-62', 1.7, 0.75), ink('M-52 20Q-30 12 0 20T54 20', 2.4, 0.8, 'water-light')),
  ],
};

/** 天外古域：星霧之下斷成數截的巨碑，上半截懸在空中，始終沒有落下 */
const brokenStele: RegionMark = {
  sky: (rng) => [
    // 斜過天際的稀薄星霧
    svg('g', { transform: 'rotate(-14 800 200)' }, mist('peak-aura', 800, 190, 900, 74), mist('peak-aura', 1040, 150, 420, 50), mist('peak-aura', 520, 230, 460, 44)),
    ...Array.from({ length: 90 }, () => { const x = rng.range(0, 1600); return disc(n(x), n(rng.next() < 0.6 ? 390 - x * 0.25 + rng.range(-80, 80) : rng.range(10, 360)), n(rng.range(0.8, 2.3)), 'lit', n(rng.range(0.4, 0.95))); }),
  ],
  mark: (rng) => {
    /** 碑面的古篆，每個字三兩筆 */
    const script = (columns: number[], from: number, to: number) => columns.flatMap((x) => Array.from({ length: Math.floor((to - from) / 34) }, (_, i) => {
      const y = from + i * 34;
      if (rng.chance(0.25)) return '';
      return rng.pick([
        `M${x - 8} ${y - 6}h16M${x} ${y - 6}q-2 12 -9 18M${x} ${y + 2}q4 6 9 9`, `M${x - 7} ${y - 8}q7 4 14 0M${x - 9} ${y + 2}h18M${x} ${y - 4}v18`,
        `M${x - 6} ${y - 8}v18q6 4 12 0v-18M${x - 2} ${y - 2}h5`, `M${x} ${y - 10}q-9 8 0 12t0 12M${x - 8} ${y - 2}h15`, `M${x - 8} ${y - 6}q8 -5 16 0M${x - 8} ${y + 3}q8 -5 16 0M${x} ${y + 1}v11`,
      ]);
    })).join('');
    return [
      sinking(
        solid('stele-root', 'M690 640L702 384L716 378L728 352L744 356L758 380L776 374L790 344L806 336L816 352L834 366L846 360L862 328L880 324L892 344L908 350L926 640Z', 'main', {
          light: 'M680 640L700 340H752L738 640Z', shade: 'M852 300L866 640H940V300Z', width: 2.4,
          inner: [ink(script([762, 806, 850], 408, 600), 2.2, 0.36), ink('M806 338L798 420L816 470L802 540M872 330L880 396L868 440', 2.2, 0.55)],
        }),
      ),
      mist('peak-mist', 810, 600, 420, 60),
      at('translate(8 -18) rotate(5 820 180)',
        solid('stele-crown', 'M716 296L708 70Q716 34 752 30L884 30Q922 34 930 72L926 252L910 262L900 284L884 280L868 262L852 268L838 296L822 304L808 286L790 276L778 284L764 310L746 316L734 300L716 296Z', 'main', {
          light: 'M700 310V20H756L744 310Z', shade: 'M876 20L884 310H940V20Z', width: 2.4,
          inner: [
            // 碑額盤著兩條已看不清的龍
            ink('M740 92Q760 50 800 66T870 56Q904 60 900 96M748 108Q788 84 818 104T894 108', 5, 0.32), ink('M722 124H916', 2.4, 0.5),
            ink(script([766, 820, 874], 156, 262), 2.2, 0.36), ink('M930 72L900 128L910 170L884 214M716 220L748 236L752 270', 2.2, 0.55),
          ],
        }),
        svg('g', { class: 'mark-glow' }, ink('M812 180h16M820 180q-2 12 -9 18M820 188q4 6 9 9', 2.4, 0.9, 'glow'))),
      ...shards(rng, [[700, 326, 15], [748, 334, 9], [948, 312, 17], [984, 262, 10], [664, 268, 11], [1012, 336, 8], [640, 356, 8], [900, 318, 8], [820, 322, 7], [1030, 196, 9], [622, 196, 7]]),
    ];
  },
  front: (rng) => [
    // 倒在近處的碎碑
    at('translate(1010 640) rotate(-24)', solid('stele-chip', 'M-70 26L-64 -22L-8 -30L4 -18L52 -26L66 22Z', 'main', { shade: 'M-80 6H80V40H-80Z', inner: [ink('M-44 -14v22M-30 -12h12M-24 -18v24M4 -8h18M12 -16v26M36 -14v20', 2, 0.5)], width: 2 })),
    ...thorns(rng, Array.from({ length: 10 }, (_, i): Point => [930 + i * 18, 672 + rng.range(-6, 6)]), 15),
  ],
};

export const REGION_MARKS: Record<string, RegionMark> = {
  home: sunset, central: skyMountain, south: serpentBones, north: snowWall, west: buriedKing, east: seaPillar, outerVoid: brokenStele,
};
