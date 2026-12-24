import { abodeSite, describeFacility, improveCost, inAbode, whyCannotOpen } from '../core/abode';
import { brewCost, brewRate, productOf, whyCannotBrew } from '../core/alchemy';
import { abodeRules, byId } from '../core/data';
import type { Action } from '../core/game';
import { auraOf } from '../core/life';
import type { Abode, AbodeFacilityId, Entry, Life, LivingSave } from '../core/types';
import { describeToxicity } from '../core/toxicity';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h, svg } from './dom';
import { duration, percent } from './format';
import { pillIcon } from './item-icon';

const WIDTH = 1600;
const HEIGHT = 720;
const path = (d: string, kind: string) => svg('path', { d, class: kind });

/** 三處設施在畫面上的位置，單位為百分比：左、上、寬、高 */
const SPOTS: Record<AbodeFacilityId, [number, number, number, number]> = {
  furnace: [15, 56, 17, 37],
  array: [38, 66, 25, 27],
  chamber: [70, 57, 17, 36],
};

/** 石室與洞口外的山色，不隨等級改變 */
function room(): SVGElement[] {
  const leaf = (x: number, y: number, size: number) => path(`M${x} ${y}q${size} ${-size * 1.1} ${size * 2} 0q${size * 0.5} ${size} ${-size * 0.5} ${size * 1.2}q${-size} ${size * 0.6} ${-size * 1.8} 0q${-size * 0.6} ${-size * 0.6} ${size * 0.3} ${-size * 1.2}Z`, 'maple');
  return [
    svg('rect', { width: WIDTH, height: HEIGHT, class: 'wall' }),
    // 洞口外：棲霞山的黃昏
    path('M520 470C500 330 530 190 640 110C740 50 900 58 990 130C1080 210 1096 340 1072 470Z', 'sky'),
    svg('circle', { cx: 900, cy: 218, r: 40, class: 'sun' }),
    path('M516 420C570 350 620 320 680 336C740 270 810 268 868 330C930 290 1010 310 1086 380V470H516Z', 'far'),
    path('M514 470C540 410 610 390 676 412C740 380 800 396 856 420C930 384 1020 398 1084 440V480H514Z', 'near'),
    ...[[560, 404, 13], [604, 392, 16], [652, 406, 12], [930, 400, 14], [978, 396, 17], [1030, 416, 13]].map(([x, y, size]) => leaf(x!, y!, size!)),
    path('M640 110C560 170 516 300 520 470M990 130C1080 210 1096 340 1072 470M640 110C740 50 900 58 990 130', 'edge'),
    // 岩壁的層次與裂隙
    path('M0 0H1600V130C1500 96 1420 118 1330 84C1200 40 1090 66 980 40C850 10 700 22 610 52C480 92 360 60 250 96C150 128 70 104 0 140Z', 'shade'),
    path('M0 140C60 220 48 330 86 420C60 480 40 520 0 540Z', 'shade'),
    path('M1600 130C1540 230 1556 340 1512 430C1540 480 1570 510 1600 530Z', 'shade'),
    path('M130 210l60 40l-20 50M1390 190l-46 60l30 44M410 130l24 60M1180 150l-30 50l16 40M330 330l40 30M1290 330l-30 40', 'crack'),
    path('M300 78l12 62l14-66ZM372 66l10 44l12-46ZM1188 48l14 74l16-68ZM1262 62l10 46l12-40ZM470 66l8 36l10-40Z', 'fang'),
    path('M566 178c-14 40 8 60-6 100M590 148c-10 30 10 52 0 86M1056 214c14 34-6 62 6 96M1036 176c10 26-6 44 2 70', 'vine'),
    // 地面
    path('M0 520C200 478 420 486 560 468H1060C1220 486 1420 480 1600 516V720H0Z', 'floor'),
    path('M0 520C200 478 420 486 560 468H1060C1220 486 1420 480 1600 516', 'edge'),
    path('M90 580c80-14 150-10 210 0M1330 640c70-12 130-8 200 4M470 690c60-8 110-6 160 2M1040 560c50-8 90-6 130 2M180 672c50-8 90-4 130 4', 'crack'),
    path('M480 470C560 500 640 512 800 512S1040 500 1110 470H1060L560 468Z', 'light'),
  ];
}

/** 沒修建的設施只有粉筆畫的輪廓 */
const outline = (d: string) => [path(d, 'plan')];

function furnace(level: number): SVGElement[] {
  const [x, y] = [376, 604];
  if (level === 0) return outline(`M${x - 62} ${y - 86}H${x + 62}C${x + 86} ${y - 20} ${x + 50} ${y} ${x} ${y}S${x - 86} ${y - 20} ${x - 62} ${y - 86}ZM${x - 44} ${y - 8}l-14 34M${x + 44} ${y - 8}l14 34`);
  const size = 0.85 + level * 0.07;
  return [
    svg('g', { transform: `translate(${x} ${y + 26}) scale(${size})` },
      path('M-60 0C-40-14 40-14 60 0C40 12-40 12-60 0Z', 'shade'),
      svg('g', { class: 'abode-fire' },
        path('M-34 0C-40-20-22-26-24-46C-6-36-10-22 0-18C4-34 14-34 16-52C34-34 38-16 30 0Z', 'flame'),
        path('M-14 0C-18-12-6-16-6-28C6-20 14-12 10 0Z', 'ember')),
      path('M-52-34l-16 34M52-34l16 34M0-26V0', 'leg'),
      path('M-64-112H64C90-46 52-24 0-24S-90-46-64-112Z', 'bronze'),
      path('M-74-112H74V-124H-74ZM-46-124C-40-152 40-152 46-124ZM-8-150H8V-164H-8Z', 'bronze'),
      path('M-78-104c-20 0-20 26-2 26M78-104c20 0 20 26 2 26', 'ring'),
      path('M-58-82H58M-40-62q10-14 20 0t20 0t20 0t20 0', 'inlay'),
      level >= 3 && path('M-14-172c-14-16 12-22 0-40M12-170c14-18-10-24 4-46', 'fume')),
    // 等級愈高，架上的丹瓶愈多
    path(`M196 566H300M204 566V628M292 566V628`, 'leg'),
    ...Array.from({ length: level }, (_, i) => path(`M${204 + i * 19} 566v-16q0-6 4-8v-8h7v8q4 2 4 8v16Z`, i % 2 ? 'jar other' : 'jar')),
  ];
}

function array(level: number): SVGElement[] {
  const [x, y] = [808, 594];
  const oval = (r: number, kind: string) => svg('ellipse', { cx: x, cy: y, rx: r, ry: r * 0.32, class: kind });
  if (level === 0) return [oval(150, 'plan'), oval(96, 'plan')];
  const nodes = level + 3;
  const point = (i: number, r: number) => {
    const angle = (i / nodes) * Math.PI * 2 - Math.PI / 2;
    return [x + Math.cos(angle) * r, y + Math.sin(angle) * r * 0.32] as const;
  };
  const step = nodes % 2 ? 2 : 1;
  return [
    oval(188, 'dais'),
    ...Array.from({ length: Math.min(3, Math.ceil(level / 2)) }, (_, i) => oval(170 - i * 38, 'rune')),
    path(Array.from({ length: nodes }, (_, i) => `M${point(i, 170).join(' ')}L${point(i + step, 170).join(' ')}M${point(i, 170).join(' ')}L${x} ${y}`).join(''), 'rune thin'),
    svg('ellipse', { cx: x, cy: y, rx: 46, ry: 15, class: 'mat' }),
    svg('ellipse', { cx: x, cy: y, rx: 28, ry: 9, class: 'mat inner' }),
    ...Array.from({ length: nodes }, (_, i) => {
      const [px, py] = point(i, 170);
      return path(`M${px} ${py - 28}l9 13l-9 17l-9-17Z`, 'crystal');
    }),
  ];
}

function chamber(level: number): SVGElement[] {
  const door = 'M1186 612V470C1186 420 1214 396 1258 396S1330 420 1330 470V612Z';
  if (level === 0) return outline(door);
  return [
    path('M1166 616V466C1166 404 1204 374 1258 374S1350 404 1350 466V616Z', 'frame'),
    path(door, 'door'),
    path('M1258 396V612M1200 470H1244M1200 540H1244M1272 470H1316M1272 540H1316', 'crack'),
    svg('circle', { cx: 1248, cy: 512, r: 5, class: 'knob' }),
    svg('circle', { cx: 1268, cy: 512, r: 5, class: 'knob' }),
    path('M1156 616H1360L1376 636H1140Z', 'dais'),
    // 每升一級，門邊多點一盞燈
    ...[[1132, 604], [1384, 604], [1132, 520], [1384, 520], [1258, 356]].slice(0, level).flatMap(([x, y]) => [
      path(`M${x! - 13} ${y}H${x! + 13}L${x! + 8} ${y! + 10}H${x! - 8}Z`, 'bronze'), path(`M${x} ${y! - 2}c-10-8-2-14 0-26c8 10 10 18 0 26Z`, 'flame'),
    ]),
  ];
}

const DRAWINGS: Record<AbodeFacilityId, (level: number) => SVGElement[]> = { furnace, array, chamber };

export interface AbodeView {
  element: HTMLElement;
  update: (life: Life) => void;
}

/** 洞府內部。只在人在洞府時更新與顯示 */
export function createAbode(onEnter: (id: AbodeFacilityId) => void): AbodeView {
  const spots = h('div', { class: 'ground-spots' });
  const element = h('div', { class: 'ground abode', role: 'group', 'aria-label': '洞府' }, spots);
  let drawn = '';

  function update({ abode }: Life): void {
    const levels = abode as Abode;
    const state = JSON.stringify(levels);
    if (state === drawn) return;
    drawn = state;
    element.querySelector('.ground-art')?.remove();
    element.prepend(svg('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'none', class: 'ground-art', 'aria-hidden': 'true' },
      ...room(), ...abodeRules.facilities.flatMap(({ id }) => DRAWINGS[id](levels[id]))));
    const focused = spots.querySelector(':focus')?.getAttribute('data-place');
    spots.replaceChildren(...abodeRules.facilities.map(({ id, name }) => {
      const note = levels[id] ? `${levels[id]} 級` : '尚未修建';
      const node = h('button', { type: 'button', class: 'ground-spot abode-spot', 'data-place': id, 'aria-label': `${name}，${note}`, onClick: () => onEnter(id) },
        h('b', {}, name), h('span', {}, note));
      const [left, top, width, height] = SPOTS[id].map((value) => `${value}%`);
      Object.assign(node.style, { left, top, width, height });
      return node;
    }));
    if (focused) spots.querySelector<HTMLButtonElement>(`[data-place="${focused}"]`)?.focus();
  }
  return { element, update };
}

/** 洞府各設施的等級，例如「聚靈陣 2 級，丹房 1 級，靜室尚未修建」 */
export const abodeSummary = (abode: Abode): string =>
  abodeRules.facilities.map(({ id, name }) => (abode[id] ? `${name} ${abode[id]} 級` : `${name}尚未修建`)).join('，');

/** 開闢洞府前的說明 */
export function openAbodeGate({ currentSave, dispatch }: AppContext): void {
  const save = currentSave();
  if (save.phase !== 'life') return;
  const reason = whyCannotOpen(save.life);
  openDialog({
    title: '開闢洞府',
    className: 'place-card',
    body: [
      h('p', {}, `${abodeSite().name}半腰有一處向西的石洞，地脈在下頭打了個彎。你站在洞口看了很久的晚霞，覺得可以住下來。`),
      h('dl', { class: 'facts' }, ...abodeRules.facilities.map(({ id, name }) => h('div', {}, h('dt', {}, name), h('dd', {}, { array: '提高打坐倍率與結丹評分', furnace: '以靈石煉丹', chamber: '提高突破成功率' }[id])))),
      h('p', { class: 'note' }, `洞府與修好的設施跨世保留，往後每一世築基後走到${abodeSite().name}就能使用。設施只有人在洞府時才有作用，修建與升級另需靈石。`),
      ...(reason ? [h('p', { class: 'note' }, `現在還不行：${reason}（現有 ${save.life.stones} 靈石）。`)] : []),
    ],
    choices: reason ? [{ label: '關閉', primary: true }] : [
      { label: `開闢（${abodeRules.openCost} 靈石）`, primary: true, onChoose: () => dispatch({ type: 'openAbode' }) },
      { label: '再想想' },
    ],
  });
}

/** 洞府裡的一處設施：升級，丹房另可煉丹 */
export function openFacility({ currentSave, dispatch }: AppContext, id: AbodeFacilityId): void {
  const start = currentSave();
  if (start.phase !== 'life' || !inAbode(start.life)) return;
  if (start.life.encounter || start.life.adventure) {
    openDialog({ title: '眼前的事還沒了結', body: [h('p', {}, '先處理完眼前的事，再到別處走動。')], choices: [{ label: '關閉', primary: true }] });
    return;
  }
  const { name, text, costs } = byId(abodeRules.facilities, id);
  const body = h('div', { class: 'slip-body' });
  let result: Entry | undefined;

  const act = (action: Action, mark: string) => () => {
    dispatch(action);
    const after = currentSave();
    if (after.phase !== 'life') {
      body.closest('dialog')?.close();
      return;
    }
    // 煉丹途中修為圓滿會另記一則，所以找最近一則成敗
    result = after.life.log.filter(({ kind }) => kind !== 'normal').at(-1);
    const dialog = body.closest('dialog')!;
    const { scrollTop } = dialog;
    render();
    (body.querySelector<HTMLButtonElement>(`[data-mark="${mark}"]:not([disabled])`) ?? body.querySelector<HTMLButtonElement>('button:not([disabled])'))?.focus({ preventScroll: true });
    dialog.scrollTop = scrollTop;
  };
  const button = (label: string, action: Action, mark: string, disabled: boolean) =>
    h('button', { type: 'button', class: 'button', 'data-mark': mark, disabled, onClick: act(action, mark) }, label);

  function upgrade({ life, meta }: LivingSave): HTMLElement {
    const abode = meta.abode!;
    const cost = improveCost(abode, id);
    const level = abode[id];
    return h('li', {},
      h('div', {}, h('b', {}, level ? `${level} 級，共 ${costs.length} 級` : '尚未修建'),
        level > 0 && h('span', {}, describeFacility(id, level)),
        cost !== null && h('span', {}, `${level ? '下一級' : '修建後'}：${describeFacility(id, level + 1)}`)),
      h('span', {}, cost === null ? h('span', { class: 'note' }, '已修至極致')
        : button(`${level ? '升級' : '修建'}，${cost} 靈石${cost > life.stones ? '，不足' : ''}`, { type: 'improveAbode', facility: id }, 'improve', cost > life.stones)));
  }

  function recipes({ life }: LivingSave): Node[] {
    return [
      h('h3', {}, '丹方'),
      h('ul', { class: 'recipes' }, ...abodeRules.recipes.map((recipe) => {
        const product = productOf(recipe);
        const reason = whyCannotBrew(life, recipe);
        const locked = life.abode!.furnace < recipe.level;
        return h('li', { class: locked ? 'locked' : undefined }, pillIcon(product),
          h('div', {}, h('b', {}, product.name),
            h('span', {}, `${product.description}，丹毒 +${product.toxicity}`),
            !locked && h('span', {}, `成功率 ${percent(brewRate(life, recipe))}，一爐 ${recipe.batch} 枚，費時${duration(recipe.months)}`)),
          h('span', {}, button(locked ? reason! : `${brewCost(life, recipe)} 靈石${reason ? `，${reason}` : ''}`, { type: 'brew', recipe: recipe.id }, recipe.id, reason !== null)));
      })),
      h('p', { class: 'note' }, `煉不成也會耗去靈石與時間，成功率隨丹房等級與悟性提高。煉成的丹藥收在整備的物品欄。目前丹毒 ${describeToxicity(life)}。`),
    ];
  }

  function render(): void {
    const save = currentSave();
    if (save.phase !== 'life') return;
    const { life } = save;
    body.replaceChildren(
      h('p', { class: 'note' }, text),
      ...(result ? [h('p', { class: `result ${result.kind}`, role: 'status' }, result.text)] : []),
      h('p', { class: 'balance' }, '靈石 ', h('strong', {}, String(life.stones)), id === 'array' && `，此處打坐倍率 ${+auraOf(life).toFixed(2)}`),
      h('ul', {}, upgrade(save)),
      ...(id === 'furnace' ? recipes(save) : []),
    );
  }

  render();
  openDialog({ title: `${abodeRules.name}．${name}`, className: 'loadout sect', body: [body], choices: [{ label: '關閉', primary: true }] });
}
