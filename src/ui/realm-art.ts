import type { Delve } from '../core/types';
import { Rng } from '../core/rng';
import { h, svg } from './dom';

export type RealmKind = Exclude<Delve['kind'], 'disguise'>;

const WIDTH = 1348;
const HEIGHT = 565;

/** 顏色都由 style.css 依秘境與色系決定，這裡只給用途：far 遠、mid 中、near 近 */
type Tone = 'far' | 'mid' | 'near';

const shape = (d: string, className: string) => svg('path', { d, class: className });
const canvas = (className: string, ...children: Node[]) =>
  svg('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'xMidYMax slice', class: className }, ...children);

/** 中央實、邊緣透明的漸層，用來畫雲霧與光暈，不必用模糊濾鏡 */
const soft = (id: string, tone: string) => svg('radialGradient', { id },
  ...[[0, 0.95], [0.3, 0.62], [0.6, 0.24], [0.82, 0.06]].map(([offset, opacity]) => svg('stop', { offset, class: tone, 'stop-opacity': opacity })), svg('stop', { offset: 1, class: tone, 'stop-opacity': 0 }));

const blob = (gradient: string, cx: number, cy: number, rx: number, ry: number, className?: string) =>
  svg('ellipse', { cx, cy, rx, ry, fill: `url(#${gradient})`, class: className });

/** 緩慢橫移的雲霧，獨立成一層才能只動 transform */
const clouds = (kind: RealmKind, className: string, ...at: [number, number, number, number][]) =>
  canvas(`drift ${className}`, ...at.map(([cx, cy, rx, ry]) => blob(`${kind}-mist`, cx, cy, rx, ry)));

/** 飄雪、沙塵與靈塵；上下兩份相同，移動一份的高度剛好接回原處 */
function motes(className: string, seed: number, count: number, [small, large]: [number, number], stretch = 1): SVGSVGElement {
  const rng = new Rng(seed);
  const dots = Array.from({ length: count }, () => ({
    cx: rng.int(0, WIDTH), cy: rng.int(0, HEIGHT), r: rng.range(small, large), opacity: rng.range(0.35, 1),
  }));
  return svg('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT * 2}`, preserveAspectRatio: 'none', class: `motes ${className}` },
    ...[0, HEIGHT].flatMap((shift) => dots.map(({ cx, cy, r, opacity }) =>
      svg('ellipse', { cx, cy: cy + shift, rx: (r * stretch).toFixed(1), ry: r.toFixed(1), opacity: opacity.toFixed(2) }))));
}

/** 一座山：山體、背光面、山脊皴線與覆雪 */
function peak(rng: Rng, tone: Tone, x: number, top: number, half: number, snow: boolean): SVGGElement {
  const base = HEIGHT;
  const tall = base - top;
  const wobble = (amount: number) => rng.range(-amount, amount) * half;
  const at = (side: number, depth: number, amount = 0.04) => `${(x + side * half * depth + wobble(amount)).toFixed(1)} ${(top + tall * depth).toFixed(1)}`;
  const left = [0.82, 0.62, 0.45, 0.3, 0.16].map((depth) => at(-1, depth));
  const right = [0.16, 0.3, 0.45, 0.62, 0.82].map((depth) => at(1, depth));
  const spine = [0.14, 0.27, 0.42, 0.6, 1].map((depth) => at(0.18, depth, 0.07));
  const texture = [0.24, 0.36, 0.5].flatMap((depth) => [-1, 1].map((side) => {
    const [sx, sy] = [x + side * half * depth * 0.45, top + tall * depth];
    return `M${sx.toFixed(1)} ${sy.toFixed(1)}l${(side * half * 0.12).toFixed(1)} ${(tall * 0.1).toFixed(1)}l${(side * half * 0.03).toFixed(1)} ${(tall * 0.07).toFixed(1)}`;
  })).join('');
  const edge = (side: number, depth: number) => `${(x + side * half * depth).toFixed(1)} ${(top + tall * depth).toFixed(1)}`;
  return svg('g', {},
    shape(`M${x - half} ${base}L${left.join('L')}L${x} ${top}L${right.join('L')}L${x + half} ${base}Z`, tone),
    shape(`M${x} ${top}L${spine.join('L')}H${x + half}L${[...right].reverse().join('L')}Z`, 'shade'),
    shape(texture, 'texture'),
    ...(snow ? [
      shape(`M${x} ${top}L${edge(-0.96, 0.19)}L${edge(-0.62, 0.15)}L${edge(-0.42, 0.25)}L${edge(-0.1, 0.16)}L${edge(0.22, 0.27)}L${edge(0.5, 0.17)}L${edge(0.96, 0.2)}Z`, 'cap'),
      shape(`M${x} ${top}L${edge(0.3, 0.13)}L${edge(0.22, 0.27)}L${edge(0.5, 0.17)}L${edge(0.96, 0.2)}Z`, 'cap-shade'),
    ] : []));
}

function tower(): Element[] {
  const rng = new Rng(9);
  const range = (tone: Tone, snow: boolean, ...peaks: [number, number, number][]) => peaks.map(([x, top, half]) => peak(rng, tone, x, top, half, snow));
  return [
    canvas('ground',
      svg('defs', {}, soft('tower-mist', 'mist'), soft('tower-glow', 'glow')),
      blob('tower-glow', 700, 66, 150, 110), svg('circle', { cx: 700, cy: 66, r: 27, class: 'orb' }),
      ...range('far', true, [80, 150, 250], [330, 96, 290], [590, 176, 250], [860, 74, 320], [1130, 130, 270], [1330, 178, 230]),
      ...range('mid', true, [190, 262, 270], [500, 236, 300], [760, 300, 250], [1010, 232, 310], [1270, 272, 260])),
    clouds('tower', 'slow', [250, 372, 430, 66], [820, 350, 480, 58], [1220, 396, 360, 62]),
    canvas('ground', ...range('near', false, [30, 416, 330], [420, 440, 380], [830, 424, 390], [1240, 406, 370])),
    clouds('tower', 'fast', [120, 524, 420, 66], [640, 548, 520, 70], [1160, 520, 440, 64]),
    motes('snow', 21, 70, [0.9, 2.4]),
  ];
}

/** 沙丘的稜線與迎風面的流沙紋 */
function dune(tone: Tone, y: number, height: number, shift: number): SVGGElement {
  const line = (drop: number) => `M-20 ${y + drop}Q${200 + shift} ${y - height + drop} ${460 + shift} ${y - height * 0.25 + drop}T${920 + shift} ${y - height * 0.4 + drop}T1380 ${y - height * 0.55 + drop}`;
  return svg('g', {},
    shape(`${line(0)}V600H-20Z`, tone), shape(line(0), 'crest'),
    ...[12, 25, 40, 58].map((drop) => shape(line(drop), 'ripple')));
}

function maze(): Element[] {
  const palace = (x: number, y: number, scale: number) => svg('g', { transform: `translate(${x} ${y}) scale(${scale})` },
    shape('M-120 0V-34H-104V-52H-114L-88 -76L-62 -52H-72V-34H-44V-72H-60Q-30 -86 0 -122Q30 -86 60 -72H44V-34H72V-52H62L88 -76L114 -52H104V-34H120V0ZM-34 -78H34M0 -122V-140', 'mirage-shape'));
  return [
    canvas('ground',
      svg('defs', {}, soft('maze-mist', 'mist'), soft('maze-glow', 'glow')),
      blob('maze-glow', 690, 84, 260, 190), svg('circle', { cx: 690, cy: 84, r: 46, class: 'orb' })),
    canvas('mirage', palace(470, 236, 0.95), palace(912, 226, 1.25), palace(1236, 240, 0.8),
      shape('M330 246H640M740 238H1090M1140 250H1330M390 256H590M800 250H1030', 'heat')),
    clouds('maze', 'slow', [420, 244, 460, 30], [1010, 238, 480, 28]),
    canvas('ground', dune('far', 320, 72, 0), dune('mid', 404, 92, 170), dune('near', 505, 96, -130)),
    clouds('maze', 'fast', [260, 430, 440, 36], [960, 478, 520, 40]),
    motes('sand', 33, 54, [0.6, 1.3], 7),
  ];
}

const swell = (y: number, tone: Tone, length: number, shift: number): SVGGElement => {
  const crest = Array.from({ length: Math.ceil(1500 / length) }, () => `q${length / 4} -13 ${length / 2} 0t${length / 2} 0`).join('');
  return svg('g', {}, shape(`M${shift} ${y}${crest}V600H${shift}Z`, tone), shape(`M${shift} ${y}${crest}`, 'crest'),
    shape(`M${shift + 30} ${y + 18}${crest}`, 'ripple'));
};

function voyage(): Element[] {
  return [
    canvas('ground',
      svg('defs', {}, soft('voyage-mist', 'mist'), soft('voyage-glow', 'glow'),
        svg('linearGradient', { id: 'voyage-beam' }, ...[[0, 0], [0.5, 1], [1, 0]].map(([offset, opacity]) => svg('stop', { offset, class: 'glow', 'stop-opacity': opacity })))),
      shape('M520 196Q600 150 668 178T800 190ZM1060 196Q1120 160 1180 176T1330 196Z', 'far'),
      svg('path', { d: 'M832 64L300 0V126ZM832 64L1348 0V132Z', class: 'beam', fill: 'url(#voyage-beam)' })),
    canvas('beacon-light', blob('voyage-glow', 832, 64, 170, 120)),
    canvas('ground',
      shape('M822 196L826 82H838L842 196ZM820 82V76H844V82ZM825 76V56H839V76ZM821 56L832 44L843 56ZM800 198Q832 180 866 198Z', 'isle'),
      svg('circle', { cx: 832, cy: 66, r: 6, class: 'orb' }),
      swell(196, 'far', 150, -40), swell(286, 'mid', 220, -120), swell(404, 'near', 310, -60)),
    clouds('voyage', 'slow', [230, 206, 420, 60], [1010, 222, 430, 50], [640, 330, 520, 56]),
    clouds('voyage', 'fast', [120, 470, 440, 74], [760, 520, 560, 80], [1290, 440, 380, 70]),
  ];
}

/** 垂掛的鐘乳石；flip 時成為地上的石筍 */
function spikes(seed: number, tone: Tone, count: number, [short, long]: [number, number], flip = false): SVGPathElement {
  const rng = new Rng(seed);
  const [root, way] = flip ? [HEIGHT + 5, -1] : [-5, 1];
  const step = WIDTH / count;
  const d = Array.from({ length: count + 1 }, (_, i) => {
    const x = i * step + rng.range(-0.3, 0.3) * step;
    const wide = step * rng.range(0.28, 0.6);
    // 兩側長、中間短，讓出洞窟深處
    const tip = root + way * rng.range(short, long) * (0.55 + Math.abs(x / WIDTH - 0.5) * 0.9);
    return `M${(x - wide).toFixed(1)} ${root}Q${(x - wide * 0.22).toFixed(1)} ${((root + tip) / 2).toFixed(1)} ${x.toFixed(1)} ${tip.toFixed(1)}Q${(x + wide * 0.22).toFixed(1)} ${((root + tip) / 2).toFixed(1)} ${(x + wide).toFixed(1)} ${root}Z`;
  }).join('');
  return shape(d, tone);
}

function cave(): Element[] {
  const moss: [number, number, number][] = [[118, 300, 90], [300, 470, 120], [1010, 498, 130], [1236, 318, 100], [1130, 150, 70], [372, 92, 60]];
  return [
    canvas('ground',
      svg('defs', {}, soft('cave-mist', 'mist'), soft('cave-glow', 'glow'), soft('cave-moss', 'moss')),
      blob('cave-glow', 720, 300, 470, 260),
      shape('M-20 -20H1380V600H-20ZM250 470C180 330 290 150 470 116C600 84 860 70 990 130C1130 190 1170 340 1090 462C960 500 420 510 250 470Z', 'far hollow'),
      shape('M330 462Q720 424 1040 458Q900 506 700 504T330 462Z', 'pool'), shape('M470 466H640M700 480H900M560 490H690M860 462H960', 'ripple'),
      spikes(5, 'far', 34, [90, 260])),
    clouds('cave', 'slow', [560, 420, 420, 46], [930, 400, 360, 40]),
    canvas('ground',
      shape('M-20 -20H1380V600H-20ZM150 520C70 360 150 150 380 74C590 20 940 14 1110 96C1290 180 1310 400 1200 520C960 560 380 560 150 520Z', 'mid hollow'),
      spikes(12, 'mid', 24, [80, 290]), spikes(14, 'mid', 26, [40, 130], true),
      shape('M90 210q26 40 14 90t20 96M1250 190q-24 50 -8 104t-22 90M210 110q40 6 66 -16M1080 88q30 26 70 22', 'texture')),
    canvas('moss-light', ...moss.map(([cx, cy, r]) => blob('cave-moss', cx, cy, r, r * 0.62))),
    canvas('ground',
      ...moss.map(([cx, cy]) => shape(`M${cx - 26} ${cy + 6}q8 -12 15 -2q6 -14 14 -2q8 -11 14 1q7 -8 12 3q-26 9 -55 0Z`, 'moss-tuft')),
      spikes(27, 'near', 15, [40, 250]), spikes(31, 'near', 18, [30, 110], true)),
    motes('dust', 45, 46, [1, 2.6]),
  ];
}

/** 垂在石柱上的長幡 */
const banner = (x: number, top: number, long: number): SVGGElement => svg('g', {},
  shape(`M${x - 4} ${HEIGHT}V${top - 16}H${x + 4}V${HEIGHT}Z`, 'post'),
  shape(`M${x - 34} ${top}H${x + 34}V${top + 7}H${x - 34}ZM${x - 28} ${top + 7}H${x + 28}V${top + long}L${x} ${top + long - 16}L${x - 28} ${top + long}Z`, 'cloth'),
  shape(`M${x} ${top + 28}V${top + long - 44}M${x - 12} ${top + 44}H${x + 12}M${x - 12} ${top + 68}H${x + 12}`, 'sigil'));

function arena(): Element[] {
  const rng = new Rng(17);
  return [
    canvas('ground',
      svg('defs', {}, soft('arena-mist', 'mist'), soft('arena-glow', 'glow')),
      blob('arena-glow', 760, 120, 240, 170), svg('circle', { cx: 760, cy: 120, r: 38, class: 'orb' }),
      ...([[90, 190, 260], [360, 130, 300], [1080, 150, 320], [1330, 200, 240]] as const).map(([x, top, half]) => peak(rng, 'far', x, top, half, false)),
      ...([[210, 290, 280], [620, 316, 260], [960, 300, 270], [1260, 270, 290]] as const).map(([x, top, half]) => peak(rng, 'mid', x, top, half, false))),
    clouds('arena', 'slow', [260, 380, 440, 54], [980, 372, 460, 50]),
    canvas('ground',
      banner(440, 176, 168), banner(1120, 176, 168), banner(300, 214, 150), banner(1262, 214, 150),
      shape('M210 452L330 398H1230L1348 452V600H210Z', 'near'), shape('M210 452H1348V466H210Z', 'mid'),
      shape('M330 398H1230M270 425H1290M420 398L330 452M600 398L545 452M780 398V452M960 398L1015 452M1140 398L1230 452M250 492H1348M230 528H1348M420 466V492M700 466V492M980 466V492M560 492V528M840 492V528M1120 492V528', 'texture')),
    clouds('arena', 'fast', [200, 540, 420, 44], [900, 552, 520, 40]),
  ];
}

/** 論道會：城中央的圓臺，十二宗的旗號圍著它 */
function assembly(): Element[] {
  const rng = new Rng(31);
  const roof = (x: number, y: number, half: number) => svg('g', {},
    shape(`M${x - half} ${y}Q${x - half * 0.5} ${y - 6} ${x - half * 0.42} ${y - 34}H${x + half * 0.42}Q${x + half * 0.5} ${y - 6} ${x + half} ${y}Z`, 'near'),
    shape(`M${x - half * 0.74} ${y}H${x + half * 0.74}V600H${x - half * 0.74}Z`, 'mid'),
    shape(`M${x - half * 0.4} ${y + 18}V${y + 44}M${x} ${y + 18}V${y + 44}M${x + half * 0.4} ${y + 18}V${y + 44}M${x - half * 0.74} ${y + 56}H${x + half * 0.74}`, 'texture'));
  return [
    canvas('ground',
      svg('defs', {}, soft('assembly-mist', 'mist'), soft('assembly-glow', 'glow')),
      blob('assembly-glow', 780, 150, 280, 180), svg('circle', { cx: 780, cy: 140, r: 34, class: 'orb' }),
      ...([[120, 170, 280], [420, 120, 280], [1120, 140, 300], [1330, 190, 230]] as const).map(([x, top, half]) => peak(rng, 'far', x, top, half, false)),
      ...([[70, 316, 110], [270, 340, 96], [470, 326, 104], [1090, 330, 104], [1290, 312, 112]] as const).map(([x, y, half]) => roof(x, y, half))),
    clouds('assembly', 'slow', [260, 400, 440, 44], [1010, 392, 460, 42]),
    canvas('ground',
      ...[360, 460, 560, 1000, 1100, 1200].map((x, i) => banner(x, 236 + [26, 12, 0, 0, 12, 26][i]!, 120)),
      ...[210, 300, 1260, 1330].map((x) => banner(x, 296, 118)), banner(110, 316, 112), banner(660, 230, 120),
      svg('ellipse', { cx: 780, cy: 520, rx: 640, ry: 96, class: 'mid' }), shape('M140 500V600H1420V500A640 96 0 0 1 140 500Z', 'near'),
      svg('ellipse', { cx: 780, cy: 500, rx: 640, ry: 92, class: 'near' }),
      shape('M260 500A520 70 0 0 0 1300 500A520 70 0 0 0 260 500M480 500A300 38 0 0 0 1080 500A300 38 0 0 0 480 500M780 430V462M780 538V570M260 500H480M1080 500H1300', 'texture')),
    clouds('assembly', 'fast', [180, 552, 420, 34], [960, 558, 520, 30]),
  ];
}

/** 岩壁上的一簇晶石 */
const crystals = (x: number, y: number, size: number, flip = 1): SVGGElement => svg('g', { transform: `translate(${x} ${y}) scale(${size} ${size * flip})` },
  shape('M-30 6L-36 -26L-24 -44L-12 -24L-8 6ZM-12 8L-10 -58L4 -84L18 -56L16 8ZM14 8L22 -30L36 -46L42 -22L34 8Z', 'crystal'),
  shape('M-24 -44V4M4 -84V6M36 -46L28 6', 'facet'));

function vein(): Element[] {
  const seams = 'M-20 210Q120 190 210 262T420 300Q520 300 560 372M1380 176Q1240 196 1180 268T1000 330Q910 344 880 402M560 60Q610 130 700 146T860 96M180 470Q300 430 420 470T640 486';
  return [
    canvas('ground',
      svg('defs', {}, soft('vein-mist', 'mist'), soft('vein-glow', 'glow')),
      blob('vein-glow', 730, 330, 420, 230),
      shape('M-20 -20H1380V600H-20ZM290 480C210 350 330 180 520 140C680 104 900 110 1020 190C1140 270 1140 400 1060 480C900 512 450 516 290 480Z', 'far hollow'),
      spikes(6, 'far', 30, [70, 220])),
    canvas('moss-light', shape(seams, 'seam-light')),
    canvas('ground', shape(seams, 'seam'),
      shape('M-20 -20H1380V600H-20ZM170 520C90 380 170 190 380 110C590 40 930 40 1090 116C1270 200 1290 400 1190 520C950 556 390 556 170 520Z', 'mid hollow'),
      spikes(13, 'mid', 22, [60, 230]), spikes(15, 'mid', 24, [40, 120], true),
      crystals(214, 516, 1.25), crystals(1206, 520, 1.45), crystals(980, 538, 0.8), crystals(430, 540, 0.7),
      spikes(28, 'near', 14, [30, 190]), spikes(32, 'near', 18, [30, 90], true)),
    clouds('vein', 'slow', [560, 440, 420, 40], [960, 430, 360, 36]),
    motes('dust', 47, 40, [1, 2.4]),
  ];
}

/** 一塊立碑；lean 為傾斜的度數，broken 缺去一角 */
const slab = (tone: Tone, x: number, y: number, size: number, lean: number, broken = false): SVGGElement => svg('g', { transform: `translate(${x} ${y}) rotate(${lean}) scale(${size})` },
  shape(broken ? 'M-34 0V-112L-10 -96L4 -128L34 -118V0Z' : 'M-34 0V-124Q-32 -144 0 -148Q32 -144 34 -124V0Z', tone),
  shape('M-46 14V0H46V14Z', tone),
  shape('M-18 -104V-28M-6 -90V-22M6 -100V-34M18 -92V-26', 'texture'));

function stele(): Element[] {
  const rng = new Rng(23);
  return [
    canvas('ground',
      svg('defs', {}, soft('stele-mist', 'mist'), soft('stele-glow', 'glow')),
      blob('stele-glow', 930, 104, 210, 160), svg('circle', { cx: 930, cy: 104, r: 34, class: 'orb' }),
      ...([[140, 250, 300], [560, 226, 330], [1010, 262, 300], [1320, 230, 260]] as const).map(([x, top, half]) => peak(rng, 'far', x, top, half, false)),
      ...[470, 590, 700, 812, 934, 1050, 1170, 1290].map((x, i) => slab('far', x, 372 + (i % 3) * 6, 0.55, (i % 4) - 1.5, i % 3 === 1))),
    clouds('stele', 'slow', [420, 372, 460, 46], [1040, 366, 440, 44]),
    canvas('ground', ...[400, 556, 748, 960, 1130, 1306].map((x, i) => slab('mid', x, 456 + (i % 2) * 8, 0.95, (i % 3) * 2 - 2, i % 3 === 2))),
    clouds('stele', 'fast', [300, 462, 420, 42], [860, 470, 500, 40]),
    canvas('ground',
      shape('M-20 520Q300 470 700 506T1380 492V600H-20Z', 'near'),
      slab('near', 372, 528, 1.5, -5, true), slab('near', 1290, 524, 1.6, 4),
      shape('M60 600Q84 470 60 380Q52 330 96 270M66 420Q20 380 14 320M74 380Q120 350 150 356M90 290Q60 250 66 214M96 270Q130 240 136 200', 'branch')),
    motes('dust', 51, 34, [0.9, 2.2]),
  ];
}

/** 一座倒掛的殿宇：基座朝天，屋脊朝下 */
function hangingHall(tone: Tone, x: number, y: number, size: number, tiers: number): SVGGElement {
  const parts: Element[] = [shape('M-118 -30H118L104 0H-104Z', tone), shape('M-118 -30H118L114 -22H-114Z', 'shade')];
  let half = 86;
  let top = 0;
  for (let i = 0; i < tiers; i++) {
    const [foot, tip] = [top + 58, top + 92];
    const pillars = [-0.92, -0.46, 0, 0.46, 0.92].map((side) => `M${side * half - 4} ${top}V${foot + 6}H${side * half + 4}V${top}Z`).join('');
    parts.push(
      shape(`M${-half * 0.86} ${top}V${foot}H${half * 0.86}V${top}Z`, 'inner'),
      shape(pillars, tone),
      shape(`M${-half - 52} ${foot - 12}Q${-half - 20} ${foot + 8} ${-half + 14} ${tip}H${half - 14}Q${half + 20} ${foot + 8} ${half + 52} ${foot - 12}Q${half + 22} ${foot - 4} ${half} ${foot}H${-half}Q${-half - 22} ${foot - 4} ${-half - 52} ${foot - 12}Z`, tone),
      shape(Array.from({ length: 9 }, (_, n) => `M${(n - 4) * half * 0.25} ${foot + 3}L${(n - 4) * half * 0.2} ${tip - 3}`).join(''), 'texture'));
    top = tip;
    half *= 0.72;
  }
  parts.push(shape(`M${-half} ${top}H${half}L${half * 0.5} ${top + 10}H${-half * 0.5}ZM-3 ${top + 10}H3L0 ${top + 46}Z`, tone));
  return svg('g', { transform: `translate(${x} ${y}) scale(${size})` }, ...parts);
}

/** 倒掛的岩根，把殿宇懸在頭頂 */
const hangingRock = (tone: Tone, x: number, half: number, depth: number): SVGElement =>
  shape(`M${x - half} -20H${x + half}L${x + half * 0.82} ${depth * 0.42}L${x + half * 0.6} ${depth * 0.55}L${x + half * 0.5} ${depth}H${x - half * 0.5}L${x - half * 0.64} ${depth * 0.6}L${x - half * 0.86} ${depth * 0.34}Z`, tone);

function palace(): Element[] {
  // 朝上倒掛的長階：一級一級往天頂退去
  const stair = (x: number, y: number, side: number) => Array.from({ length: 9 }, (_, i) => `M${x + side * i * 30} ${y - i * 17}h${side * 44}v-8h${-side * 44}Z`).join('');
  return [
    canvas('ground',
      svg('defs', {}, soft('palace-mist', 'mist'), soft('palace-glow', 'glow')),
      blob('palace-glow', 700, 520, 520, 150), svg('circle', { cx: 700, cy: 520, r: 30, class: 'orb' }),
      hangingRock('far', 250, 230, 92), hangingHall('far', 250, 120, 0.72, 2),
      hangingRock('far', 1120, 260, 84), hangingHall('far', 1120, 112, 0.8, 2),
      shape(stair(430, 300, 1), 'far'), shape(stair(960, 320, -1), 'far')),
    clouds('palace', 'slow', [320, 214, 420, 40], [1080, 236, 430, 42]),
    canvas('ground', hangingRock('mid', 690, 330, 80), hangingHall('mid', 690, 108, 1.3, 3)),
    clouds('palace', 'fast', [180, 476, 460, 54], [760, 508, 520, 50], [1240, 470, 420, 52]),
    canvas('ground',
      hangingRock('near', -14, 74, 250), hangingRock('near', 1366, 78, 270),
      // 天在腳下：碎裂的階石浮在下方
      ...[[120, 520, 1.1], [330, 548, 0.8], [1010, 540, 0.9], [1210, 516, 1.2]].map(([x, y, size]) =>
        svg('g', { transform: `translate(${x} ${y}) scale(${size})` }, shape('M-62 -8L-40 -20H46L64 -6L40 8L8 22L-30 10Z', 'near'), shape('M-40 -20H46L64 -6H-62Z', 'shade')))),
    motes('dust', 61, 40, [0.9, 2.1]),
  ];
}

/** 天劫：黑雲之上一座斷橋，橋身往高處去，到半空便沒有了 */
function tribulation(): Element[] {
  // 橋面由左往右緩緩升高，斷在右側
  const deck = (x: number) => 372 - x * 0.19 - Math.sin((x / 1070) * Math.PI) * 34;
  const top = Array.from({ length: 23 }, (_, i) => `${-30 + i * 50} ${deck(-30 + i * 50).toFixed(1)}`).join('L');
  const under = Array.from({ length: 6 }, (_, i) => {
    const [from, to] = [1010 - i * 210, 800 - i * 210];
    return `L${from - 46} ${(deck(from) + 40).toFixed(1)}Q${(from + to) / 2 - 23} ${(deck((from + to) / 2) - 2 + 28).toFixed(1)} ${to + 4} ${(deck(to) + 128).toFixed(1)}V600H${to - 46}V${(deck(to) + 128).toFixed(1)}`;
  }).join('');
  const posts = Array.from({ length: 27 }, (_, i) => `M${i * 40 - 4} ${deck(i * 40).toFixed(1)}v-22h8v22Z`).join('');
  const rail = Array.from({ length: 21 }, (_, i) => `${i * 52} ${(deck(i * 52) - 15).toFixed(1)}`).join('L');
  const shard = (x: number, y: number, size: number, turn: number) =>
    svg('g', { transform: `translate(${x} ${y}) rotate(${turn}) scale(${size})` }, shape('M-24 -8L-6 -14L22 -9L26 5L4 12L-20 9Z', 'near'), shape('M-24 -8L-6 -14L22 -9L2 -3Z', 'shade'));
  return [
    canvas('ground',
      svg('defs', {}, soft('tribulation-mist', 'mist'), soft('tribulation-glow', 'glow')),
      blob('tribulation-glow', 1130, 150, 330, 170),
      // 界壁的陣紋，隔著雲只看得見幾道弧
      shape('M860 40A300 300 0 0 0 1348 330M930 -10A230 230 0 0 0 1348 244M812 128A380 380 0 0 0 1190 470', 'crest'),
      ...([[180, 470, 260], [520, 490, 280], [900, 480, 300], [1240, 462, 280]] as const).map(([x, y, half]) => peak(new Rng(x), 'far', x, y, half, false))),
    clouds('tribulation', 'slow', [220, 60, 520, 90], [760, 26, 560, 84], [1240, 70, 420, 80]),
    canvas('ground',
      shape(`M${top}L1078 ${(deck(1070) + 9).toFixed(1)}L1060 ${(deck(1060) + 17).toFixed(1)}L1072 ${(deck(1060) + 30).toFixed(1)}L1034 ${(deck(1040) + 38).toFixed(1)}${under}V600H-30Z`, 'near'),
      shape(posts, 'near'), shape(`M${rail}`, 'texture'),
      shard(1118, 214, 0.9, 18), shard(1162, 268, 0.62, -24), shard(1108, 322, 0.5, 40), shard(1204, 356, 0.36, 12)),
    clouds('tribulation', 'fast', [160, 540, 480, 84], [700, 560, 560, 88], [1210, 536, 440, 80]),
  ];
}

const SCENES: Record<RealmKind, () => Element[]> = { tribulation, cave, tower, maze, voyage, palace, arena, vein, stele, assembly };
const painted = new Map<RealmKind, HTMLElement>();

/** 秘境的遠景與暗角。每種只畫一次，之後沿用同一個節點，動效才不會在每次行動後重頭開始 */
export function realmArt(kind: RealmKind): HTMLElement {
  let art = painted.get(kind);
  if (!art) {
    art = h('div', { class: 'realm-art', 'aria-hidden': 'true' }, ...SCENES[kind](), h('div', { class: 'vignette' }), h('div', { class: 'vignette closing' }));
    painted.set(kind, art);
  }
  return art;
}

const EMBLEMS: Record<RealmKind, string> = {
  tribulation: 'M4 40Q20 24 40 22L43 27L39 30Q22 32 4 48ZM14 34V25M24 29V20M34 26V17M14 44V58M28 36V58M50 30L55 28L56 33ZM52 42L56 41L55 45ZM8 14Q14 6 22 10Q28 2 38 8Q48 4 54 13',
  cave: 'M8 52C8 22 18 10 32 10S56 22 56 52M20 52C20 34 25 25 32 25S44 34 44 52M22 13V24M32 10V18M42 13V22M4 52H60',
  tower: 'M20 56L23 14H41L44 56M14 56H50M16 45H48L44 41H20ZM17 33H47L43 29H21ZM19 21H45L41 17H23ZM24 14L32 5L40 14ZM28 56V49Q32 45 36 49V56',
  maze: 'M10 34V25H6L15 16L24 25H20V34M25 34V18H20L32 5L44 18H39V34M44 34V25H40L49 16L58 25H54V34M4 42Q14 35 24 42T44 42T60 41M9 52Q20 45 31 52T55 52',
  palace: 'M8 8H56L52 14H12ZM16 14V28M26 14V28M38 14V28M48 14V28M4 25Q12 28 18 36H46Q52 28 60 25M22 36V44M42 36V44M14 42Q20 44 25 50H39Q44 44 50 42M32 50V60',
  assembly: 'M6 46A26 9 0 0 0 58 46A26 9 0 0 0 6 46V52A26 9 0 0 0 58 52V46M12 38V10H22V26L17 22L12 26M52 38V10H42V26L47 22L52 26M32 36V6H40V20L36 17L32 20M22 46A10 3 0 0 0 42 46A10 3 0 0 0 22 46',
  arena: 'M6 52H58M12 52V44H52V52M18 44V12M46 44V12M18 14H8V32L13 28L18 32M46 14H56V32L51 28L46 32M26 38L38 18M38 38L26 18M24 34L30 40M40 34L34 40',
  vein: 'M14 54L10 34L18 22L26 34L24 54ZM24 54L26 20L34 6L42 20L40 54ZM40 54L44 36L52 28L56 40L50 54ZM34 6V54M4 54H60',
  stele: 'M18 52V16Q20 7 32 6Q44 7 46 16V52M10 58V52H54V58ZM26 16V40M32 14V44M38 16V36',
  voyage: 'M8 38H56L46 52H18ZM32 38V8M32 10L50 32H32M18 38V27M13 27H23V17H13ZM18 17V13M3 59Q12 53 21 59T39 59T61 58',
};

/** 入口彈窗上的主題印記 */
export const realmEmblem = (kind: RealmKind): SVGSVGElement =>
  svg('svg', { viewBox: '0 0 64 64', class: 'emblem', 'aria-hidden': 'true' }, svg('path', { d: EMBLEMS[kind] }));
