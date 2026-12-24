import type { Rng } from '../core/rng';
import { svg } from './dom';
import { fill, grove, ink, line, mist, n, shape, solid, tone, type Point } from './ink-land';

/** 各宗的主景，一宗一座。原點在山頭，往上為負，寬約 400、高約 500 */
export type Landmark = (rng: Rng) => SVGElement[];

const glow = (...children: SVGElement[]) => svg('g', { class: 'peak-rune' }, ...children);
const at = (transform: string, ...children: SVGElement[]) => svg('g', { transform }, ...children);
/** 刻在石上的字 */
const carve = (text: string, size: number, color = 'glow') => {
  const node = svg('text', { 'text-anchor': 'middle', 'font-size': size, fill: tone(color), stroke: tone('line'), 'stroke-width': 1.4 });
  node.textContent = text;
  return node;
};
const mirror = (d: SVGElement[]) => at('scale(-1 1)', ...d);

/** 一枚稜柱晶石 */
function prism(id: string, x: number, half: number, height: number, lean: number): SVGElement {
  const d = shape([[x - half, 40], [x - half * 0.92 + lean * 0.8, -height * 0.78], [x + lean, -height], [x + half * 0.96 + lean * 0.72, -height * 0.7], [x + half, 40]]);
  const ridge: Point[] = [[x + lean, -height], [x + half * 0.16 + lean * 0.68, -height * 0.66], [x + half * 0.12, 40]];
  return solid(id, d, 'main', {
    light: shape([[x - half * 2 + lean, -height], [x + lean, -height], [x - half * 0.42 + lean * 0.7, -height * 0.7], [x - half * 0.5, 40], [x - half * 2, 40]]),
    shade: shape([...ridge, [x + half * 2, 40], [x + half * 2 + lean, -height]]),
    inner: [ink(line(ridge), 1.8, 0.5), ink(`M${n(x - half * 0.42 + lean * 0.7)} ${n(-height * 0.7)}L${n(x - half * 0.5)} 40M${n(x - half * 0.92 + lean * 0.8)} ${n(-height * 0.78)}L${n(x - half * 0.42 + lean * 0.7)} ${n(-height * 0.7)}L${n(x + half * 0.16 + lean * 0.68)} ${n(-height * 0.66)}`, 1.3, 0.4)],
  });
}

/** 庚金宗：破山而出的金脈 */
const goldVein: Landmark = () => [
  prism('m1', 128, 34, 300, 58), prism('m2', -132, 36, 330, -52), prism('m3', 62, 44, 410, 26), prism('m4', -66, 40, 395, -22),
  prism('m5', 0, 60, 505, 8), prism('m6', 104, 38, 200, 40), prism('m7', -108, 36, 190, -46), prism('m8', 40, 28, 150, 12),
  glow(ink('M-22 -20L-8 -96L-26 -170L-4 -250L-16 -330M34 -60L44 -150L30 -230M-86 -40L-92 -120L-80 -200L-96 -262M82 -80L88 -170L76 -240M-132 -60L-146 -140', 4.5, 1, 'accent')),
];

/** 長青門：抱著山頭長的古樹 */
const elderTree: Landmark = (rng) => {
  const crown = (count: number, cx: number, cy: number, rx: number, ry: number) => Array.from({ length: count }, (): Point => {
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next());
    return [cx + Math.cos(a) * r * rx, cy + Math.sin(a) * r * ry];
  }).sort((a, b) => a[1] - b[1]);
  const trunk = 'M-150 34C-110 6 -84 -10 -74 -60C-62 -130 -84 -190 -112 -240L-86 -262C-60 -230 -44 -214 -30 -196C-34 -260 -24 -320 -10 -380H22C18 -330 22 -280 34 -224C56 -240 84 -262 110 -300L134 -282C112 -230 78 -180 70 -120C66 -60 88 -20 156 34L88 22L62 44L20 20L-14 46L-50 20L-94 44Z';
  return [
    ...grove(rng, crown(26, 0, -372, 176, 80), 46),
    solid('m1', trunk, 'main', {
      light: 'M-200 60L-120 -260L-40 -260L-46 -120L-60 -40L-90 60Z', shade: 'M10 -400L20 -200L30 -100L22 60H220V-400Z',
      inner: [ink('M-60 20C-40 -20 -48 -90 -52 -140M-24 30C-10 -30 -20 -110 -18 -190M20 26C10 -30 24 -100 14 -220M50 30C40 -30 40 -80 48 -150M4 -230C0 -280 6 -330 6 -370', 2, 0.5)],
    }),
    solid('m2', 'M-16 -58C-20 -96 16 -100 18 -60C18 -36 -12 -34 -16 -58Z', 'line', {}),
    glow(fill('M-7 -56C-8 -78 9 -80 9 -58C8 -44 -6 -44 -7 -56Z', 'glow')),
    ...grove(rng, crown(9, -128, -262, 62, 32), 34), ...grove(rng, crown(9, 138, -298, 56, 34), 34), ...grove(rng, crown(12, 8, -418, 104, 34), 38),
    ink([[-170, -240, 70], [-104, -236, 46], [96, -262, 60], [172, -270, 76], [-40, -300, 60], [58, -310, 50]].map(([x, y, l]) => `M${x} ${y}q${n(rng.range(-6, 6))} ${l! / 2} 0 ${l}`).join(''), 2, 0.8, 'leaf-dark'),
    ...[[-104, -186], [96, -198], [-40, -236]].map(([x, y]) => glow(fill(`M${x! - 8} ${y}Q${x} ${y! - 8} ${x! + 8} ${y}V${y! + 14}Q${x} ${y! + 20} ${x! - 8} ${y! + 14}Z`, 'accent'))),
  ];
};

/** 滄瀾宗：天門懸瀑 */
const heavenFall: Landmark = (rng) => {
  const left = 'M-260 90L-236 -120L-250 -260L-206 -400L-150 -462L-96 -476L-66 -440L-78 -300L-62 -160L-84 90Z';
  const right = 'M270 90L250 -90L262 -230L214 -350L170 -436L112 -492L70 -462L80 -300L64 -150L88 90Z';
  return [
    fill('M-100 -430Q0 -474 100 -430V-300H-100Z', 'rock-dark'),
    fill('M-84 -428Q0 -452 88 -432L78 -300L74 -150L92 96H-88L-70 -150L-80 -300Z', 'water-light'),
    ink('M-52 -430L-46 -280L-40 -90L-50 80M-20 -438L-16 -300L-18 -110L-10 90M14 -440L16 -260L22 -60L18 90M46 -434L44 -280L50 -110L48 84M66 -430L62 -200L70 60M-68 -400L-58 -160L-70 60', 4, 0.75, 'water'),
    ink('M-34 -400L-32 -200M2 -380L4 -160M30 -330L34 -120M-6 -120L0 60', 5, 0.9, 'mist'),
    solid('m1', left, 'main', { light: 'M-280 90L-240 -420L-150 -480L-170 -300L-200 -100L-196 90Z', shade: 'M-110 -480L-120 -300L-104 -160L-126 90H-40V-480Z', inner: [ink('M-190 -380L-170 -280L-188 -170L-170 -40M-140 -440L-134 -330L-150 -240L-130 -110L-142 30M-226 -230L-212 -110L-224 20', 2, 0.45)] }),
    solid('m2', right, 'main', { light: 'M60 -490L112 -500L104 -300L92 -150L112 90H50Z', shade: 'M170 -440L176 -250L160 -100L180 90H300V-440Z', inner: [ink('M130 -450L142 -330L126 -210L144 -80L132 40M196 -380L206 -260L192 -150L212 -20', 2, 0.45)] }),
    ...grove(rng, [[-206, -396], [-176, -428], [-146, -456], [-112, -470], [-84, -462]], 20), ...grove(rng, [[84, -470], [112, -486], [144, -458], [172, -430], [204, -366]], 20),
    ...grove(rng, [[-240, -238], [-222, -246], [244, -214], [226, -224]], 15),
    ink('M-104 -300Q0 -262 104 -300', 5, 0.7), ink('M-104 -318Q0 -280 104 -318M-70 -306V-290M-36 -298V-280M0 -294V-276M36 -298V-280M70 -306V-290', 2.4, 0.7),
    mist('peak-mist', 0, 76, 230, 62), mist('peak-mist', 0, 96, 150, 40),
  ];
};

/** 烈陽谷：吐著煙火的火山 */
const fireMountain: Landmark = () => {
  const cone = 'M-330 170L-262 40L-190 -90L-150 -200L-104 -292L-84 -340Q-20 -318 10 -334Q50 -320 88 -346L118 -280L158 -180L210 -70L280 50L350 170Z';
  const flow = 'M-34 -330C-52 -260 6 -230 -18 -160C-40 -90 -96 -60 -88 10C-82 70 -130 110 -140 170H-84C-70 110 -34 80 -46 16C-48 -40 10 -80 24 -150C36 -220 -4 -250 14 -334Z';
  const side = 'M50 -332C44 -270 84 -230 78 -170C76 -110 130 -70 136 -6C142 60 190 100 206 170H164C156 110 104 70 100 4C96 -60 44 -100 50 -170C54 -230 24 -270 28 -332Z';
  return [
    svg('g', { opacity: 0.85 },
      fill('M-60 -330C-120 -360 -110 -420 -56 -420C-70 -480 0 -510 34 -478C70 -540 170 -520 160 -460C214 -456 206 -396 150 -396C140 -356 90 -350 66 -334Z', 'smoke'),
      fill('M-40 -336C-80 -362 -60 -400 -24 -392C-20 -430 40 -436 56 -404C92 -416 116 -376 80 -362L60 -336Z', 'line', 0.22),
      ink('M-56 -420C-40 -426 -26 -418 -20 -408M34 -478C22 -470 16 -458 20 -446M160 -460C140 -460 126 -448 124 -434', 2.4, 0.4)),
    solid('m1', cone, 'main', {
      light: 'M-340 170L-200 -90L-90 -350L-60 -330L-120 -170L-170 -40L-240 170Z', shade: 'M40 -340L100 -200L130 -60L180 60L190 170H360L100 -350Z',
      inner: [ink('M-130 -230L-146 -130L-190 -30M-70 -290L-84 -200L-120 -120L-130 -50M110 -260L140 -140L190 -40L220 60M-230 0L-250 80M-180 40L-200 130', 2.2, 0.45)],
    }),
    solid('m2', flow, 'accent', { width: 1.6 }), solid('m3', side, 'accent', { width: 1.6 }),
    glow(ink('M-10 -320C-20 -250 26 -220 2 -156C-20 -90 -72 -60 -66 12C-64 70 -104 110 -112 166M40 -320C34 -260 66 -220 64 -168C62 -110 112 -60 118 0C124 60 172 110 184 166', 6, 1, 'glow')),
    fill('M-84 -340Q-20 -318 10 -334Q50 -320 88 -346Q60 -362 0 -358Q-60 -360 -84 -340Z', 'accent'),
    ink('M-84 -340Q-20 -318 10 -334Q50 -320 88 -346Q60 -362 0 -358Q-60 -360 -84 -340Z', 2, 0.7),
    glow(fill('M-46 -344Q0 -330 52 -346Q10 -356 -46 -344Z', 'glow')),
  ];
};

/** 鎮嶽門：一方巨印鎮在山上 */
const mountainSeal: Landmark = () => {
  const block = 'M-150 -330L142 -346L156 -176L-140 -158Z';
  return [
    solid('m1', 'M-170 60L-150 -60L-164 -160L166 -178L156 -60L186 60Z', 'rock', { light: 'M-190 60L-170 -170L-110 -170L-96 -60L-120 60Z', shade: 'M60 -180L74 -60L60 60H200V-190Z', inner: [ink('M-120 -140L-104 -60L-124 20M124 -150L112 -70L136 20M90 -160L84 -100', 2, 0.45)] }),
    // 直上山頂的石階
    fill('M-44 60L-22 -166L26 -168L56 60Z', 'main'), ink('M-44 60L-22 -166M26 -168L56 60', 2, 0.7),
    ink(Array.from({ length: 17 }, (_, i) => `M${n(-22 - (i * 22) / 17)} ${-160 + i * 13}H${n(26 + (i * 30) / 17)}`).join(''), 1.8, 0.55),
    solid('m2', block, 'main', { light: 'M-160 -340H-108L-98 -150H-150Z', shade: 'M88 -350L100 -160H180V-350Z', inner: [ink('M-128 -312L122 -326L133 -196L-119 -180Z', 3, 0.55)] }),
    glow(at('translate(6 -226) rotate(-3)', carve('鎮嶽', 104))),
    solid('m3', 'M-168 -330L160 -348L138 -378L-142 -362Z', 'main', { light: 'M-168 -330L-142 -362H-80L-90 -330Z', shade: 'M60 -390L70 -330H170V-390Z' }),
    // 印鈕：馱山的石龜
    solid('m4', 'M96 -384C120 -396 126 -424 150 -432C174 -438 190 -420 184 -404C180 -388 156 -386 146 -368L96 -362Z', 'main', { shade: 'M90 -392L190 -406V-360H90Z', inner: [ink('M160 -416L166 -415M150 -398Q168 -396 182 -402', 3, 0.7)] }),
    solid('m5', 'M-112 -360C-116 -430 -60 -478 6 -480C76 -480 118 -430 116 -372Z', 'main', { light: 'M-120 -350V-490H-10C-60 -460 -80 -410 -80 -350Z', shade: 'M50 -490C90 -450 90 -400 84 -350H130V-490Z', inner: [ink('M-36 -476L-52 -432L-14 -404L34 -406L62 -438L40 -474M-52 -432L-98 -412M-14 -404L-22 -364M34 -406L44 -370M62 -438L104 -420M-104 -384Q0 -372 114 -392', 2.6, 0.6)] }),
    solid('m6', 'M-124 -346C-128 -372 -104 -382 -78 -376L-74 -350ZM58 -356L62 -384C86 -392 110 -380 108 -358Z', 'main'),
    // 四道鐵鍊鎖入山體
    ...['M-140 -166C-190 -120 -204 -40 -250 44', 'M152 -182C196 -130 214 -40 262 44'].map((d) => svg('path', { d, fill: 'none', stroke: tone('line'), 'stroke-width': 8, 'stroke-dasharray': '14 5', opacity: 0.8 })),
  ];
};

/** 無相魔宗：半埋在山裡的無面石像 */
const facelessMask: Landmark = () => {
  const face = 'M-150 40C-186 -110 -196 -300 -130 -396C-86 -458 60 -470 118 -402C186 -316 178 -120 142 40Z';
  return [at('rotate(-6) scale(0.9 0.98)',
    solid('m1', 'M-176 40C-226 -140 -232 -340 -150 -430C-90 -500 76 -508 146 -436C224 -350 214 -130 174 40Z', 'rock', { light: 'M-250 40V-480H-120L-170 -300L-170 40Z', shade: 'M120 -500H250V40H160L176 -200Z', inner: [ink('M-196 -260L-172 -250M-200 -180L-170 -184M190 -260L170 -252M192 -160L166 -170M-120 -446L-108 -424M-40 -478L-38 -452M50 -476L46 -450M118 -442L104 -418', 3, 0.5)] }),
    solid('m2', face, 'main', {
      light: 'M-200 40V-460H-60C-130 -380 -140 -200 -110 40Z', shade: 'M60 -470C110 -330 100 -120 76 40H200V-470Z',
      inner: [
        // 只有眼縫與鼻脊，沒有口
        ink('M2 -300C-4 -240 -14 -210 -22 -186C-12 -172 10 -170 22 -180', 3, 0.5),
        ink('M-104 -306Q-64 -336 -26 -302M34 -304Q74 -336 108 -308', 3.4, 0.5),
        ink('M60 -440L44 -390L62 -350L50 -300M-90 -110L-60 -90L-66 -50L-38 -20M100 -150L78 -120L88 -80', 2.4, 0.6),
      ],
    }),
    fill('M-112 -262Q-68 -290 -26 -256Q-68 -240 -112 -262ZM30 -258Q74 -290 114 -264Q72 -240 30 -258Z', 'line'),
    glow(fill('M-96 -262Q-68 -274 -42 -258Q-68 -252 -96 -262ZM46 -260Q74 -274 100 -264Q72 -252 46 -260Z', 'glow')),
    glow(ink('M6 -404A16 16 0 1 1 5.9 -404M-68 -250V-212M74 -250V-204', 3, 0.9, 'glow'))),
  mist('peak-mist', -120, 10, 230, 46, 'peak-drift'), mist('peak-mist', 120, -60, 190, 30, 'peak-drift late'),
  ];
};

/** 九霄雷宮：引雷的孤峰 */
const thunderSpire: Landmark = () => {
  const cloud = (d: string, opacity: number) => fill(d, 'smoke', opacity);
  const eave = (y: number, w: number, h: number) => solid(`m${w}`, `M${-w} ${y - 6}Q${n(-w * 0.6)} ${y - 2} ${n(-w * 0.42)} ${y - h}H${n(w * 0.42)}Q${n(w * 0.6)} ${y - 2} ${w} ${y - 6}L${n(w * 0.86)} ${y + 8}Q0 ${y + 2} ${n(-w * 0.86)} ${y + 8}Z`, 'main', { shade: `M0 ${y - h}H${w + 9}V${y + 20}H0Z` });
  const wall = (y: number, w: number, h: number) => solid(`w${w}`, `M${-w} ${y}V${y - h}H${w}V${y}Z`, 'rock-light', { shade: `M0 ${y}V${y - h}H${w}V${y}Z`, inner: [fill(`M${n(-w * 0.62)} ${y}V${y - h * 0.62}H${n(-w * 0.2)}V${y}ZM${n(w * 0.2)} ${y}V${y - h * 0.62}H${n(w * 0.62)}V${y}Z`, 'glow', 0.75)] });
  return [
    at('scale(0.8 1)', cloud('M-330 -400C-370 -440 -310 -486 -258 -468C-230 -520 -120 -524 -90 -488C-40 -530 90 -528 110 -488C160 -522 270 -506 274 -462C340 -470 372 -410 318 -392C250 -372 -260 -372 -330 -400Z', 0.9),
    fill('M-330 -400C-250 -420 -200 -392 -130 -402C-60 -420 0 -388 70 -404C150 -424 210 -392 318 -392C250 -366 -260 -366 -330 -400Z', 'line', 0.3),
    ink('M-250 -440C-220 -470 -170 -456 -172 -430C-176 -412 -204 -414 -200 -430M-60 -452C-30 -494 40 -482 40 -446C38 -418 -6 -420 -2 -444C2 -456 18 -456 18 -446M170 -440C196 -472 246 -460 242 -434C236 -414 208 -420 214 -436', 3, 0.5)),
    ...[1, -1].map((side) => at(`scale(${side} 1)`, glow(
      ink('M196 -388L176 -340L206 -322L172 -258L200 -238L166 -150L184 -96', 6, 1, 'accent'), ink('M172 -258L136 -226L142 -190L118 -160M206 -322L238 -286L232 -250', 3, 1, 'accent'),
      ink('M196 -388L176 -340L206 -322L172 -258L200 -238L166 -150', 2, 1, 'glow')))),
    glow(ink('M8 -392L-8 -376L10 -366L0 -350', 5, 1, 'accent')),
    solid('m1', 'M-130 50L-96 -40L-84 -110L-60 -150H62L88 -100L98 -30L136 50Z', 'rock', { light: 'M-140 50L-70 -160H-36L-60 -60L-70 50Z', shade: 'M20 -160L34 -60L20 50H150V-160Z', inner: [ink('M-60 -130L-66 -60L-84 0M60 -130L62 -70L90 10M-20 -100L-14 -30M24 -90L20 0', 2, 0.45)] }),
    wall(-150, 66, 44), eave(-190, 112, 32), wall(-218, 48, 36), eave(-250, 84, 28), wall(-274, 32, 26), eave(-296, 58, 26),
    ink('M0 -320V-360', 6, 0.9), fill('M0 -386L9 -360L0 -346L-9 -360Z', 'accent'), ink('M0 -386L9 -360L0 -346L-9 -360Z', 1.8, 0.8),
  ];
};

/** 凌霜閣：開在絕頂的冰蓮 */
const iceLotus: Landmark = () => {
  const petal = (id: string, angle: number, length: number, half: number) => at(`translate(0 10) rotate(${angle})`, solid(id,
    shape([[-half * 0.35, 0], [-half * 0.9, -length * 0.42], [-half * 0.72, -length * 0.7], [0, -length], [half * 0.7, -length * 0.68], [half * 0.92, -length * 0.4], [half * 0.35, 0]]), 'main', {
      light: shape([[-half * 1.2, 0], [-half * 1.2, -length], [0, -length], [-half * 0.2, -length * 0.62], [-half * 0.14, 0]]),
      shade: shape([[half * 0.12, 0], [half * 0.24, -length * 0.6], [0, -length], [half * 1.2, -length], [half * 1.2, 0]]),
      inner: [ink(`M0 ${-length}L${n(half * 0.24)} ${n(-length * 0.6)}L${n(half * 0.12)} 0M0 ${-length}L${n(-half * 0.2)} ${n(-length * 0.62)}L${n(-half * 0.14)} 0M${n(-half * 0.9)} ${n(-length * 0.42)}L${n(-half * 0.2)} ${n(-length * 0.62)}L${n(half * 0.24)} ${n(-length * 0.6)}L${n(half * 0.92)} ${n(-length * 0.4)}`, 1.4, 0.45)],
    }));
  return [
    petal('m1', -62, 270, 46), petal('m2', 62, 270, 46), petal('m3', -36, 390, 58), petal('m4', 36, 390, 58), petal('m5', 0, 480, 66),
    petal('m6', -19, 350, 54), petal('m7', 19, 350, 54), petal('m8', -48, 210, 44), petal('m9', 48, 210, 44),
    glow(fill('M0 -260L20 -190L10 -120L0 -100L-10 -120L-20 -190Z', 'glow')), ink('M0 -260L20 -190L10 -120L0 -100L-10 -120L-20 -190Z', 1.6, 0.6),
    petal('m10', -26, 190, 44), petal('m11', 26, 190, 44), petal('m12', 0, 150, 42),
  ];
};

/** 金剛寺：依山鑿成的大佛 */
const greatBuddha: Landmark = () => {
  const half = [
    ink('M52 -196C60 -150 40 -120 10 -104M66 -180C84 -120 84 -90 70 -60M30 -60C70 -40 120 -36 170 -20M20 -30C70 -14 110 -10 150 6', 2.4, 0.55),
  ];
  return [
    solid('m0', 'M-250 60L-226 -110L-206 -240L-150 -400L-70 -486L40 -500L140 -430L204 -270L232 -110L256 60Z', 'rock', { light: 'M-260 60L-210 -260L-80 -500L-60 -470L-150 -260L-190 60Z', shade: 'M100 -480L170 -260L196 60H270V-480Z', inner: [ink('M-200 -160L-182 -80L-200 10M200 -170L186 -90L210 0M-130 -400L-120 -370M130 -410L120 -380', 2, 0.45)] }),
    glow(svg('circle', { cx: 0, cy: -330, r: 122, fill: tone('glow'), opacity: 0.35 })),
    ink('M0 -452A122 122 0 1 1 -0.1 -452M0 -434A104 104 0 1 1 -0.1 -434', 3, 0.6, 'accent'),
    solid('m1', 'M-58 -226C-110 -214 -142 -186 -148 -130C-152 -84 -136 -56 -190 -26C-222 -8 -214 34 -160 38C-60 52 60 52 160 38C214 34 222 -8 190 -26C136 -56 152 -84 148 -130C142 -186 110 -214 58 -226Z', 'main', {
      light: 'M-230 50V-240H-60L-110 -150L-104 -70L-150 0L-140 50Z', shade: 'M70 -240L104 -150L96 -70L140 -10L120 50H230V-240Z',
      inner: [...half, mirror(half), fill('M-50 -226Q0 -170 50 -226L34 -140Q0 -112 -34 -140Z', 'lit', 0.2), ink('M-52 -226C-40 -170 -20 -130 14 -112M-60 -60Q0 -28 60 -60M-90 14Q0 34 90 14', 2.6, 0.6)],
    }),
    solid('m2', 'M-48 -74C-30 -60 30 -60 48 -74C56 -54 36 -40 0 -38C-36 -40 -56 -54 -48 -74Z', 'main', { shade: 'M-60 -54H60V-30H-60Z', inner: [ink('M-20 -64Q0 -76 20 -64', 2.4, 0.6)] }),
    solid('m3', 'M-26 -262H26V-222Q0 -206 -26 -222Z', 'main', { shade: 'M-30 -262H30V-240Q0 -226 -30 -240Z' }),
    fill('M-66 -340C-80 -330 -76 -276 -62 -262L-54 -280ZM66 -340C80 -330 76 -276 62 -262L54 -280Z', 'main'), ink('M-66 -340C-80 -330 -76 -276 -62 -262M66 -340C80 -330 76 -276 62 -262', 2.2, 0.7),
    solid('m4', 'M-62 -350C-62 -390 -36 -408 -24 -412C-20 -436 20 -436 24 -412C36 -408 62 -390 62 -350C64 -290 38 -246 0 -244C-38 -246 -64 -290 -62 -350Z', 'main', {
      light: 'M-70 -240V-420H-30L-40 -330L-34 -250Z', shade: 'M24 -430L36 -330L20 -240H70V-430Z',
      inner: [fill('M-70 -360C-40 -384 -14 -386 0 -376C14 -386 40 -384 70 -360V-440H-70Z', 'line', 0.4), ink('M-62 -352C-40 -384 -14 -386 0 -376C14 -386 40 -384 62 -352', 2, 0.6),
        ink('M-44 -334Q-28 -346 -10 -336M10 -336Q28 -346 44 -334M-40 -320Q-26 -312 -12 -320M12 -320Q26 -312 40 -320M-6 -330C-6 -310 -14 -296 -8 -290Q0 -286 8 -290M-16 -272Q0 -264 16 -272M-10 -262Q0 -258 10 -262', 2.6, 0.75)],
    }),
    glow(svg('circle', { cx: 0, cy: -350, r: 5, fill: tone('glow') })),
  ];
};

/** 丹鼎閣：坐在山頭的巨鼎 */
const greatCauldron: Landmark = () => [
  svg('g', { opacity: 0.75 },
    fill('M-40 -330C-90 -380 -20 -410 -54 -460C-70 -490 -40 -520 -10 -510C-36 -480 10 -460 -4 -420C-14 -390 20 -370 8 -330Z', 'smoke'),
    fill('M20 -330C60 -370 20 -400 60 -440C84 -470 70 -500 100 -510C120 -480 104 -450 92 -430C70 -396 90 -360 62 -330Z', 'smoke'),
    ink('M-20 -340C-46 -386 4 -410 -24 -456M44 -340C68 -376 44 -400 76 -446', 2, 0.35)),
  // 雙耳
  ...[-1, 1].map((s) => at(`scale(${s} 1)`, fill('M96 -302V-372Q98 -392 120 -392H146Q166 -392 166 -372V-300H144V-366H118V-302Z', 'main'), ink('M96 -302V-372Q98 -392 120 -392H146Q166 -392 166 -372V-300H144V-366H118V-302Z', 2.2, 0.8))),
  solid('m0', 'M-16 -90L-22 30L-34 46H34L22 30L16 -90Z', 'main', { shade: 'M-40 -90H40V46H-40Z' }),
  glow(fill('M-70 40C-90 0 -56 -16 -62 -56C-34 -40 -34 -10 -20 -20C-22 -50 0 -60 4 -84C28 -56 20 -30 34 -16C40 -34 54 -40 58 -56C74 -20 92 0 68 40Z', 'accent'), fill('M-34 40C-44 14 -20 4 -14 -20C4 -4 0 10 14 0C30 14 38 20 30 40Z', 'glow')),
  ...[-1, 1].map((s) => solid(`leg${s + 1}`, shape(([[84, -110], [150, -132], [152, -50], [142, 10], [168, 44], [108, 46], [112, 10], [100, -50]] as Point[]).map(([x, y]) => [x * s, y])), 'main', { ...(s > 0 && { shade: 'M130 -140L124 50H180V-140Z' }), ...(s < 0 && { light: 'M-180 -140H-130L-126 50H-180Z' }), inner: [ink(`M${s * 104} -80Q${s * 126} -64 ${s * 148} -84M${s * 110} -20H${s * 144}`, 2.4, 0.6)] })),
  solid('m1', 'M-186 -300C-206 -190 -170 -96 -70 -78H70C170 -96 206 -190 186 -300Z', 'main', {
    light: 'M-210 -300H-130C-150 -200 -126 -120 -60 -76H-210Z', shade: 'M96 -300C116 -200 90 -110 40 -76H210V-300Z',
    inner: [
      ink('M-200 -262H200M-200 -186H200M-190 -170H190', 3, 0.55),
      ink([-150, -90, 60, 120].map((x) => `M${x} -206V-242H${x + 34}V-218H${x + 14}V-228`).join(''), 4, 0.6),
      ink('M-130 -130Q-90 -150 -60 -126T0 -126T60 -126T130 -130', 3, 0.5),
    ],
  }),
  ink('M0 -258A34 34 0 1 1 -0.1 -258', 3, 0.6), glow(at('translate(0 -208)', carve('丹', 46))),
  solid('m2', 'M-206 -326H206L196 -296H-196Z', 'main', { light: 'M-210 -330H-120V-290H-210Z', shade: 'M100 -330H210V-290H100Z' }),
  fill('M-196 -326Q0 -344 196 -326Q0 -314 -196 -326Z', 'line', 0.7), glow(fill('M-120 -326Q0 -334 120 -326Q0 -320 -120 -326Z', 'accent')),
];

/** 太清神宮：懸在宮殿上的太極儀 */
const heavenDial: Landmark = () => {
  const ring = (rx: number, ry: number, tilt: number, front: boolean) => at(`translate(0 -330) rotate(${tilt})`,
    ink(`M${-rx} 0A${rx} ${ry} 0 0 ${front ? 0 : 1} ${rx} 0`, 11, 0.85, 'line'), ink(`M${-rx} 0A${rx} ${ry} 0 0 ${front ? 0 : 1} ${rx} 0`, 7, 1, 'accent'));
  const roof = (y: number, w: number, h: number) => solid(`r${w}`, `M${-w} ${y - 8}Q${n(-w * 0.62)} ${y - 2} ${n(-w * 0.4)} ${y - h}H${n(w * 0.4)}Q${n(w * 0.62)} ${y - 2} ${w} ${y - 8}L${n(w * 0.9)} ${y + 8}Q0 ${y + 2} ${n(-w * 0.9)} ${y + 8}Z`, 'leaf', { light: `M${-w} ${y + 10}V${y - h}H${n(-w * 0.3)}L${n(-w * 0.5)} ${y + 10}Z`, shade: `M${n(w * 0.2)} ${y - h}L${n(w * 0.3)} ${y + 10}H${w}V${y - h}Z`, inner: [ink(Array.from({ length: 11 }, (_, i) => `M${n((i - 5) * w * 0.075)} ${y - h}L${n((i - 5) * w * 0.17)} ${y + 8}`).join(''), 1.2, 0.35)] });
  const hall = (y: number, w: number, h: number) => solid(`h${w}`, `M${-w} ${y}V${y - h}H${w}V${y}Z`, 'lit', { shade: `M${n(w * 0.3)} ${y}V${y - h}H${w}V${y}ZM${-w} ${y - h}H${w}V${y - h + 8}H${-w}Z`, inner: [ink(Array.from({ length: 7 }, (_, i) => `M${n((i - 3) * w * 0.29)} ${y}V${y - h}`).join(''), 3.4, 0.55), fill(`M${n(-w * 0.12)} ${y}V${y - h * 0.7}H${n(w * 0.12)}V${y}Z`, 'line', 0.6)] });
  return [
    svg('circle', { cx: 0, cy: -330, r: 190, fill: 'url(#peak-aura)' }),
    ring(196, 46, -20, false), ring(182, 60, 34, false),
    solid('m1', 'M0 -462A132 132 0 1 1 -0.1 -462Z', 'main', { shade: 'M60 -480A170 170 0 0 1 20 -200H180V-480Z', inner: [
      fill('M0 -462A132 132 0 0 1 0 -198A66 66 0 0 1 0 -330A66 66 0 0 0 0 -462Z', 'line', 0.72),
      svg('circle', { cx: 0, cy: -396, r: 19, fill: tone('line'), opacity: 0.72 }), glow(svg('circle', { cx: 0, cy: -264, r: 19, fill: tone('glow') })),
      ink('M0 -450A120 120 0 1 1 -0.1 -450', 2, 0.4)] }),
    ring(182, 60, 34, true), ring(196, 46, -20, true),
    fill('M-6 -196L-26 -80H26L6 -196Z', 'glow', 0.28),
    solid('b1', 'M-176 40L-160 -6H160L176 40Z', 'rock-light', { shade: 'M40 -6H180V40H40Z', inner: [ink('M-170 16H170M-26 40L-18 -6M26 40L18 -6M-24 28H24M-22 16H22M-20 4H20', 2, 0.5)] }),
    hall(-4, 122, 44), roof(-48, 166, 32), hall(-78, 76, 26), roof(-104, 112, 32),
    ink('M-46 -136H46M0 -136V-152', 5, 0.8),
  ];
};

/** 千蠱門：毒沼裡的巨菇 */
const giantFungi: Landmark = (rng) => {
  const fungus = (id: string, x: number, y: number, r: number, stem: number, lean: number, cap: string) => {
    const [tx, ty] = [x + lean, y - stem];
    return [
      solid(`${id}s`, `M${x - r * 0.24} ${y + 20}C${n(x - r * 0.1)} ${n(y - stem * 0.4)} ${n(tx - r * 0.2)} ${n(ty + stem * 0.3)} ${n(tx - r * 0.18)} ${ty}H${n(tx + r * 0.18)}C${n(tx + r * 0.2)} ${n(ty + stem * 0.3)} ${n(x + r * 0.16)} ${n(y - stem * 0.4)} ${x + r * 0.3} ${y + 20}Z`, 'lit', { shade: `M${n(tx)} ${ty}Q${n((x + tx) / 2 + 6)} ${n(y - stem / 2)} ${x + 4} ${y + 20}H${n(Math.max(x, tx) + r)}V${ty}Z`, inner: [ink(`M${n(tx - r * 0.06)} ${ty + 30}Q${n((x + tx) / 2)} ${n(y - stem / 2)} ${n(x - r * 0.06)} ${y}`, 1.8, 0.4)] }),
      fill(`M${n(tx - r)} ${ty + 6}Q${tx} ${n(ty + r * 0.34)} ${n(tx + r)} ${ty + 6}Q${tx} ${n(ty - r * 0.14)} ${n(tx - r)} ${ty + 6}Z`, 'rock-dark'),
      ink(Array.from({ length: 13 }, (_, i) => `M${n(tx + (i - 6) * r * 0.04)} ${n(ty)}L${n(tx + (i - 6) * r * 0.15)} ${n(ty + r * 0.2 * (1 - ((i - 6) / 6.6) ** 2) + 4)}`).join(''), 1.4, 0.7, 'glow'),
      solid(`${id}c`, `M${n(tx - r)} ${ty + 8}C${n(tx - r * 1.06)} ${n(ty - r * 0.5)} ${n(tx - r * 0.44)} ${n(ty - r * 0.86)} ${n(tx + r * 0.06)} ${n(ty - r * 0.84)}C${n(tx + r * 0.6)} ${n(ty - r * 0.8)} ${n(tx + r * 1.06)} ${n(ty - r * 0.4)} ${n(tx + r)} ${ty + 8}Q${tx} ${n(ty - r * 0.12)} ${n(tx - r)} ${ty + 8}Z`, cap, {
        light: `M${n(tx - r * 1.1)} ${ty + 10}V${n(ty - r)}H${n(tx)}Q${n(tx - r * 0.6)} ${n(ty - r * 0.5)} ${n(tx - r * 0.66)} ${ty + 10}Z`, shade: `M${n(tx + r * 0.36)} ${n(ty - r)}Q${n(tx + r * 0.6)} ${n(ty - r * 0.4)} ${n(tx + r * 0.4)} ${ty + 10}H${n(tx + r * 1.1)}V${n(ty - r)}Z`,
        inner: [glow(...([[-0.56, -0.3, 0.1], [-0.2, -0.56, 0.13], [0.24, -0.34, 0.12], [0.6, -0.36, 0.08], [-0.3, -0.2, 0.06], [0.3, -0.66, 0.06]] as const).map(([dx, dy, s]) => svg('ellipse', { cx: n(tx + dx * r), cy: n(ty + dy * r), rx: n(s * r), ry: n(s * r * 0.78), fill: tone('glow'), opacity: 0.85 })))],
      }),
      ink([-0.8, -0.5, 0.46, 0.76].map((k) => `M${n(tx + k * r)} ${n(ty + 8 + (1 - k * k) * r * 0.1)}q${n(rng.range(-5, 5))} ${n(r * 0.2)} 0 ${n(r * rng.range(0.26, 0.5))}`).join(''), 1.8, 0.7, 'leaf-dark'),
    ];
  };
  return [
    ...fungus('a', 96, 20, 96, 250, 46, 'accent'), ...fungus('b', -100, 20, 92, 200, -44, 'accent'), ...fungus('c', -6, 26, 176, 320, 4, 'main'),
    ...fungus('d', 80, 36, 56, 78, 22, 'main'), ...fungus('e', -76, 38, 48, 66, -18, 'accent'), ...fungus('f', -128, 40, 32, 36, -8, 'main'),
    glow(...([[-170, -300], [180, -330], [150, -130], [-150, -80], [-210, -190], [214, -210], [40, -130], [-40, -160]] as const).map(([x, y]) => svg('circle', { cx: x, cy: y, r: 4, fill: tone('glow') }))),
  ];
};

/** 殘劍谷：折斷的巨刃，斷鋒埋在山裡 */
const brokenBlade: Landmark = (rng) => {
  const nicks = Array.from({ length: 9 }, (_, i) => `M${n(rng.range(-60, 60))} ${n(-60 - i * 42)}l${n(rng.range(-10, 10))} ${n(rng.range(16, 40))}`).join('');
  return [
    // 崩飛的劍身
    at('translate(178 -70) rotate(48)', solid('m0', 'M-40 80L-46 -60L-20 -40L-4 -78L18 -46L44 -70L40 66L14 48L-6 84Z', 'main', { light: 'M-50 90V-80H-22L-20 90Z', shade: 'M8 -80V90H50V-80Z', inner: [ink('M0 -70V80', 2, 0.5)] })),
    at('rotate(-19)',
      solid('m1', 'M-78 50L-88 -340L-56 -392L-40 -352L-14 -452L10 -384L30 -416L48 -352L84 -386L76 50Z', 'main', {
        light: 'M-100 50V-460H-52L-46 50Z', shade: 'M16 -460L12 50H100V-460Z',
        inner: [ink('M-14 -452L-10 50M14 -384L10 50', 1.8, 0.5), fill('M-14 -430L10 -384L8 50H-10Z', 'line', 0.3), ink(nicks, 2, 0.4), fill('M-88 -300L-60 -270L-80 -220L-62 -180L-88 -150ZM86 -180L60 -150L78 -110L58 -70L84 -40Z', 'accent', 0.55)],
      }),
      glow(ink('M-56 -392L-40 -352L-14 -452L10 -384L30 -416L48 -352L84 -386', 4, 1, 'glow'), ink('M-34 -300L-22 -240L-42 -190L-26 -130L-38 -70M44 -260L34 -200L50 -150L36 -90', 3, 0.9, 'accent'))),
  ];
};

/** 萬魂殿：不滅的魂燈 */
const soulLantern: Landmark = () => {
  const wisp = (x: number, y: number, s: number, flip = 1) => at(`translate(${x} ${y}) scale(${s * flip} ${s})`, fill('M0 0C-16 -6 -14 -30 4 -30C22 -28 20 -6 10 4C6 24 -20 26 -46 48C-34 24 -14 22 0 0Z', 'glow', 0.75));
  return [
    solid('m1', 'M-120 50L-86 14L-60 -40L-44 -110H44L60 -40L86 14L120 50Z', 'rock', { light: 'M-130 50L-50 -110H-20L-50 50Z', shade: 'M10 -110L24 50H130L50 -110Z', inner: [ink('M-70 -10H70M-56 -50H56', 3, 0.5)] }),
    solid('m2', 'M-150 -104L-120 -140H120L150 -104Q0 -84 -150 -104Z', 'main', { shade: 'M20 -150H160V-80H20Z' }),
    solid('m3', 'M-104 -138L-124 -330H124L104 -138Z', 'lamp', { inner: [
      svg('ellipse', { cx: 0, cy: -210, rx: 120, ry: 110, fill: 'url(#peak-aura)' }),
      glow(fill('M0 -152C-52 -160 -46 -214 -16 -240C-18 -270 2 -290 8 -314C36 -280 54 -240 50 -206C48 -170 28 -152 0 -152Z', 'accent'), fill('M2 -156C-24 -162 -22 -196 -4 -214C-2 -230 8 -244 8 -254C26 -226 30 -206 26 -188C22 -166 14 -156 2 -156Z', 'glow'))] }),
    ink('M-62 -138L-74 -330M62 -138L74 -330M-108 -176H108M-118 -290H118M-96 -290L-68 -250M96 -290L68 -250M-96 -176L-70 -210M96 -176L70 -210', 5, 0.85),
    solid('m4', 'M-206 -340Q-150 -334 -112 -372Q-60 -410 -34 -430H34Q60 -410 112 -372Q150 -334 206 -340L190 -314Q0 -334 -190 -314Z', 'main', { light: 'M-210 -310V-430H-40L-110 -350L-130 -310Z', shade: 'M10 -440L40 -310H210V-440Z', inner: [ink('M-20 -430L-60 -322M20 -430L60 -322M-34 -430L-120 -320M34 -430L120 -320', 2, 0.5)] }),
    solid('m5', 'M-20 -430L-26 -448L0 -486L26 -448L20 -430Z', 'main', { shade: 'M4 -490H30V-430H4Z' }),
    // 簷角垂著的小燈
    ...[-198, 198].map((x) => svg('g', {}, ink(`M${x} -336V-292`, 2, 0.8), glow(fill(`M${x - 11} -292H${x + 11}L${x + 8} -262H${x - 8}Z`, 'glow')), ink(`M${x - 13} -292H${x + 13}M${x - 10} -262H${x + 10}M${x} -262V-242`, 3, 0.8))),
    glow(wisp(-196, -186, 0.9), wisp(214, -120, 0.8, -1), wisp(-150, -60, 0.6, -1), wisp(166, -440, 0.6), wisp(-150, -450, 0.7, -1)),
  ];
};

/** 血煞宗：半沉在血湖裡的巨獸頭骨 */
const bloodSkull: Landmark = () => {
  const horn = 'M104 -300C150 -330 216 -330 246 -390C264 -430 250 -474 216 -500C286 -486 320 -424 300 -352C282 -286 220 -236 140 -228Z';
  const rings = ink('M136 -314L156 -236M168 -322L196 -248M200 -336L238 -272M228 -358L276 -306M246 -390L302 -362M248 -430L298 -420', 2.4, 0.5);
  const socket = 'M34 -196C62 -232 116 -228 126 -186C126 -150 84 -128 48 -146C32 -158 28 -180 34 -196Z';
  const drop = (x: number, y: number, w: number, end: number) => fill(`M${x - w} ${y}Q${x} ${y + 10} ${x + w} ${y}L${n(x + w * 0.7)} ${end}H${n(x - w * 0.8)}Z`, 'accent');
  return [
    at('translate(-6 10) scale(0.84)',
    solid('horn', horn, 'main', { shade: 'M130 -220L200 -270L270 -350L290 -450L330 -470V-210Z', inner: [rings] }),
    at('scale(-1 1)', solid('horn2', horn, 'main', { light: 'M130 -220L200 -270L270 -350L290 -450L330 -470V-210Z', inner: [rings] })),
    solid('m1', 'M-150 -210C-172 -300 -110 -384 -40 -392L0 -372L40 -392C110 -384 172 -300 150 -210C166 -178 150 -138 122 -122C116 -70 98 -20 84 60H-84C-98 -20 -116 -70 -122 -122C-150 -138 -166 -178 -150 -210Z', 'main', {
      light: 'M-180 80V-400H-60C-110 -330 -120 -260 -96 -200L-108 -120L-60 80Z', shade: 'M50 -400C110 -340 130 -270 100 -200L108 -120L50 80H180V-400Z',
      inner: [
        ink('M0 -372L-8 -320L6 -280L-4 -240M-70 -372L-88 -330L-72 -300M92 -350L80 -310L96 -280M-122 -122C-92 -114 -76 -90 -72 -50M122 -122C92 -114 76 -90 72 -50M-130 -232Q-80 -258 -30 -220M130 -232Q80 -258 30 -220', 3, 0.6),
        ink('M-66 0L-60 60M-34 -10L-32 60M0 -14V60M34 -10L32 60M66 0L60 60M-84 -6Q0 -36 84 -6', 2.6, 0.55),
      ],
    }),
    fill(socket, 'line'), mirror([fill(socket, 'line')]), fill('M-6 -132L-30 -70Q-16 -58 -4 -72ZM6 -132L30 -70Q16 -58 4 -72Z', 'line', 0.92),
    glow(svg('ellipse', { cx: 80, cy: -182, rx: 17, ry: 12, fill: tone('glow') }), svg('ellipse', { cx: -80, cy: -182, rx: 17, ry: 12, fill: tone('glow') })),
    // 眼眶與牙縫淌下的血
    drop(66, -146, 9, 70), drop(94, -148, 5, -40), drop(-72, -146, 8, 60), drop(-96, -146, 4, -70), drop(-46, -148, 4, -90)),
    svg('ellipse', { cx: 0, cy: 78, rx: 330, ry: 34, fill: tone('water') }), ink('M-250 72q60 -14 120 0M120 80q60 -14 120 0M-90 92q90 -14 180 0', 3, 0.7, 'water-light'),
    mist('peak-mist', -150, 64, 200, 30, 'peak-drift'),
  ];
};

/** 合歡宗：月下的桃花老樹 */
const peachMoon: Landmark = (rng) => {
  const bloom = (cx: number, cy: number, rx: number, ry: number, count: number, size: number) => grove(rng, Array.from({ length: count }, (): Point => {
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next());
    return [cx + Math.cos(a) * r * rx, cy + Math.sin(a) * r * ry];
  }).sort((a, b) => a[1] - b[1]), size);
  const trunk = 'M-70 40C-30 10 -26 -30 -40 -80C-60 -140 -50 -190 0 -220C40 -244 54 -280 44 -340L62 -346C80 -300 78 -262 50 -226C90 -236 130 -256 156 -296L172 -286C150 -234 100 -204 40 -186C6 -172 2 -140 16 -90C28 -40 30 10 84 40L40 32L10 46L-20 30Z';
  return [
    glow(svg('circle', { cx: 26, cy: -330, r: 172, fill: tone('glow'), opacity: 0.8 })),
    ink('M26 -502A172 172 0 1 1 25.9 -502', 2, 0.25),
    ink('M-60 -360q30 -10 60 0t60 0M40 -250q26 -8 52 0M-90 -290q20 -8 44 0', 2.4, 0.16),
    ...bloom(-40, -350, 90, 40, 9, 34),
    solid('m1', trunk, 'main', { light: 'M-100 40L-70 -200L10 -230L-20 -150L-20 -60L-50 40Z', shade: 'M4 -200L-10 -140L6 -60L10 46H100L30 -60L20 -150L180 -250V-200Z', inner: [ink('M-26 20C-10 -30 -30 -90 -26 -130M10 26C6 -20 -6 -70 -8 -120', 2, 0.5)] }),
    ink('M-40 -150C-90 -170 -120 -200 -140 -250M-92 -182C-110 -176 -140 -176 -164 -186', 10, 0.9, 'main'),
    ...bloom(-146, -258, 66, 32, 9, 32), ...bloom(60, -376, 104, 42, 13, 38), ...bloom(172, -296, 60, 34, 9, 32), ...bloom(-176, -190, 34, 16, 4, 22), ...bloom(110, -226, 40, 16, 5, 22), ...bloom(-20, -412, 70, 26, 7, 30),
    // 枝上繫的紅綢
    ...[[-132, -222, 60], [150, -262, 74], [60, -250, 56]].map(([x, y, l]) => fill(`M${x} ${y}q10 ${l! / 2} -4 ${l}l12 4q12 -${l! / 2} 0 -${l! + 2}Z`, 'accent')),
  ];
};

/** 屍陰宗：鎖在山洞裡的懸棺 */
const hangingCoffin: Landmark = () => {
  const chain = (d: string) => svg('path', { d, fill: 'none', stroke: tone('line'), 'stroke-width': 9, 'stroke-dasharray': '15 5', opacity: 0.9 });
  return [
    fill('M-210 60C-230 -170 -170 -400 0 -420C170 -400 230 -170 210 60Z', 'line', 0.7),
    svg('ellipse', { cx: 0, cy: -190, rx: 190, ry: 190, fill: 'url(#peak-aura)' }),
    solid('m0', 'M-270 70L-262 -180L-230 -350L-150 -470L-20 -510L130 -480L226 -370L262 -190L274 70H206L212 -120L176 -270L150 -250L136 -330L100 -300L74 -372L40 -330L10 -388L-22 -336L-60 -376L-86 -306L-124 -334L-140 -256L-172 -278L-208 -130L-200 70Z', 'rock', {
      light: 'M-280 70V-420L-150 -490L-170 -340L-226 -200L-230 70Z', shade: 'M120 -500L190 -300L232 -130L230 70H290V-500Z', inner: [ink('M-236 -240L-216 -160L-232 -60M-160 -430L-140 -380M-40 -490L-30 -420M100 -470L90 -400M210 -330L196 -270M244 -150L232 -60', 2.2, 0.5)] }),
    chain('M-104 -330L-96 -236'), chain('M108 -330L112 -250'),
    // 棺尾、棺身、棺蓋與棺頭
    solid('m1', 'M-60 -90L-54 -196L170 -214L176 -120Z', 'main', { shade: 'M-70 -130L190 -156V-80H-70Z', inner: [ink('M-56 -166L172 -186M-58 -126L176 -148', 2.4, 0.5), ink('M10 -150Q30 -170 50 -154T90 -158T130 -162', 3, 0.8, 'accent')] }),
    solid('m2', 'M-160 -196C-160 -248 -60 -252 -46 -200L188 -218C190 -244 150 -262 120 -258L-90 -252C-130 -250 -160 -230 -160 -196Z', 'main', { light: 'M-160 -260H180L190 -240L-60 -226L-160 -200Z', shade: 'M-60 -210L190 -230V-210L-60 -190Z' }),
    solid('m3', 'M-156 -196C-154 -238 -58 -240 -50 -196L-40 -70H-166Z', 'main', { light: 'M-170 -60V-240H-128L-134 -60Z', shade: 'M-70 -240L-62 -60H-30V-240Z', inner: [ink('M-144 -190C-142 -222 -70 -224 -64 -190L-56 -84H-150Z', 2.6, 0.6)] }),
    // 貼在棺頭的符
    fill('M-122 -200H-84L-82 -110L-92 -104L-104 -112L-114 -102L-122 -110Z', 'talisman'), ink('M-122 -200H-84L-82 -110L-92 -104L-104 -112L-114 -102L-122 -110Z', 1.6, 0.7),
    at('translate(-103 -140)', carve('鎮', 34, 'accent')),
    glow(...([[-160, -40], [170, -60], [-10, -20], [60, 0], [-90, 10]] as const).map(([x, y]) => fill(`M${x} ${y}C${x - 14} ${y - 4} ${x - 8} ${y - 24} ${x + 2} ${y - 40}C${x + 6} ${y - 24} ${x + 16} ${y - 8} ${x} ${y}Z`, 'glow'))),
  ];
};

export const LANDMARKS: Record<string, Landmark> = {
  gengjin: goldVein, changqing: elderTree, canglan: heavenFall, lieyang: fireMountain, zhenyue: mountainSeal, wuxiang: facelessMask,
  jiuxiao: thunderSpire, lingshuang: iceLotus, jingang: greatBuddha, danding: greatCauldron, taiqing: heavenDial, qiangu: giantFungi,
  canjian: brokenBlade, wanhun: soulLantern, xuesha: bloodSkull, hehuan: peachMoon, shiyin: hangingCoffin,
};
