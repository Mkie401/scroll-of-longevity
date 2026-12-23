import type { Delve } from '../core/types';
import { Rng } from '../core/rng';
import { h, svg } from './dom';

export type RealmKind = Delve['kind'];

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

const SCENES: Record<RealmKind, () => Element[]> = { cave, tower, maze, voyage };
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
  cave: 'M8 52C8 22 18 10 32 10S56 22 56 52M20 52C20 34 25 25 32 25S44 34 44 52M22 13V24M32 10V18M42 13V22M4 52H60',
  tower: 'M20 56L23 14H41L44 56M14 56H50M16 45H48L44 41H20ZM17 33H47L43 29H21ZM19 21H45L41 17H23ZM24 14L32 5L40 14ZM28 56V49Q32 45 36 49V56',
  maze: 'M10 34V25H6L15 16L24 25H20V34M25 34V18H20L32 5L44 18H39V34M44 34V25H40L49 16L58 25H54V34M4 42Q14 35 24 42T44 42T60 41M9 52Q20 45 31 52T55 52',
  voyage: 'M8 38H56L46 52H18ZM32 38V8M32 10L50 32H32M18 38V27M13 27H23V17H13ZM18 17V13M3 59Q12 53 21 59T39 59T61 58',
};

/** 入口彈窗上的主題印記 */
export const realmEmblem = (kind: RealmKind): SVGSVGElement =>
  svg('svg', { viewBox: '0 0 64 64', class: 'emblem', 'aria-hidden': 'true' }, svg('path', { d: EMBLEMS[kind] }));
