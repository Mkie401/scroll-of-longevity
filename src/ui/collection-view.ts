import { artElement } from '../core/arts';
import { describeRelic } from '../core/relic-effects';
import { pairHints } from './relic-view';
import { isCollected } from '../core/collection';
import { PIECES as WHOLE, assembled } from '../core/formation';
import { arts, elementName, elements, elixirs, formations, gearItems, gearRules, heirlooms, pills, plates, relics, schools, skills, treasures, type Art, type Skill } from '../core/data';
import { describePassive } from '../core/gear';
import { describePill } from '../core/pills';
import type { Collection, Meta } from '../core/types';
import { h } from './dom';
import { chineseNumber } from './format';
import { artIcon, gearIcon, pillIcon, relicIcon, skillIcon } from './item-icon';
import { ART_GRADES, CURIO_GRADE, GEAR_GRADES, RANK_GRADES, RELIC_GRADE, gradeOfArt, gradeOfElixir, gradeOfPill } from './item-grade';
import { describeTreasure } from './treasure-text';
import { describeSkill } from './skill-text';

/** 圖鑑裡的一樣東西 */
interface Piece {
  retired?: boolean;
  kind: keyof Collection | 'relics';
  id: string;
  name: string;
  type: string;
  /** 0 起算的品階與它的稱呼 */
  grade: number;
  gradeName: string;
  /** 功法與技法才有屬性 */
  element?: string;
  icon: () => Element;
  lines: (meta: Meta) => string[];
}

/** 不屬任何靈根或流派 */
const ANY = 'none';
const elementLabel = (id: string): string => (id === ANY ? '不拘' : elementName(id));

const TYPES: { id: string; name: string }[] = [
  { id: 'art', name: '功法' }, { id: 'skill', name: '技法' }, ...gearRules.slots,
  { id: 'formation', name: '陣法' }, { id: 'heirloom', name: '秘傳' }, { id: 'pill', name: '丹藥' }, { id: 'relic', name: '飾品' }, { id: 'curio', name: '異寶' },
];

const artLines = ({ description, layers }: Art): string[] => layers
  ? layers.flatMap((layer, i) => [
    `第${chineseNumber(i + 1)}層：${layer.description}`,
    ...(layer.branches ?? []).map(({ name, description: effect }) => `道統「${name}」：${effect}`),
  ])
  : [description ?? ''];

const skillLines = (skill: Skill): string[] =>
  [describeSkill(skill), ...(skill.branches ?? []).map(({ name, description }) => `化境「${name}」：${description}`)];

const inArts = (grade: number) => ({ grade, gradeName: ART_GRADES[grade]! });
const inGear = (grade: number) => ({ grade, gradeName: GEAR_GRADES[grade]! });

/** 全部直接取自資料檔，新增內容會自動出現；屬於功法與技法的秘傳歸在那兩類 */
const PIECES: Piece[] = [
  ...arts.map((art): Piece => ({ kind: 'arts', id: art.id, name: art.name, type: 'art', ...inArts(gradeOfArt(art)), element: artElement(art) ?? ANY, icon: () => artIcon(art), lines: () => artLines(art) })),
  ...skills.map((skill): Piece => ({ kind: 'skills', id: skill.id, name: skill.name, type: 'skill', ...inArts(RANK_GRADES[skill.rank]), element: skill.element, icon: () => skillIcon(skill), lines: () => skillLines(skill) })),
  ...gearItems.map((item): Piece => ({ kind: 'gear', id: item.id, name: item.name, type: item.slot, ...inGear(item.tier), icon: () => gearIcon(item), lines: () => [describePassive(item.passive), item.lore] })),
  ...plates.map((item): Piece => ({ kind: 'plates', id: item.id, name: item.name, type: 'formation', retired: item.retired, ...inArts(1), icon: () => relicIcon(item), lines: () => [describePassive(item.passive), item.lore] })),
  ...formations.map((item): Piece => ({
    kind: 'formations', id: item.id, name: item.name, type: 'formation', ...inArts(WHOLE), icon: () => relicIcon(assembled(item, WHOLE)),
    lines: () => [describePassive(assembled(item, WHOLE).passive), item.lore],
  })),
  ...heirlooms.flatMap((item): Piece[] => item.passive ? [{
    kind: 'heirlooms', id: item.id, name: item.name, type: item.kind === 'formation' ? 'formation' : 'heirloom', ...inArts(RANK_GRADES.secret),
    icon: () => relicIcon(item), lines: () => [describePassive(item.passive!), item.lore],
  }] : []),
  ...pills.map((pill): Piece => ({ kind: 'pills', id: pill.id, name: pill.name, type: 'pill', ...inGear(gradeOfPill(pill)), icon: () => pillIcon(pill), lines: () => [`${describePill(pill)}，丹毒 +${pill.toxicity}`, pill.lore] })),
  ...elixirs.map((elixir): Piece => ({ kind: 'pills', id: elixir.id, name: elixir.name, type: 'pill', ...inGear(gradeOfElixir(elixir)), icon: () => pillIcon(elixir), lines: () => [`${elixir.description}，丹毒 +${elixir.toxicity}`, elixir.lore] })),
  ...relics.map((relic): Piece => ({ kind: 'relics', id: relic.id, name: relic.name, type: 'relic', ...inGear(RELIC_GRADE), icon: () => relicIcon(relic), lines: (meta) => [describeRelic(relic), ...pairHints(relic.id, meta), relic.lore] })),
  ...treasures.map((item): Piece => ({ kind: 'treasures', id: item.id, name: item.name, type: 'curio', ...inGear(CURIO_GRADE), icon: () => relicIcon(item), lines: () => [describeTreasure(item), item.lore] })),
].sort((a, b) => TYPES.findIndex(({ id }) => id === a.type) - TYPES.findIndex(({ id }) => id === b.type) || a.grade - b.grade);

const keyOf = ({ kind, id }: Piece): string => `${kind}-${id}`;

/** 收藏圖鑑：得到過的看得見樣子與效果，其餘只有問號 */
export function collectionView(meta: Meta): HTMLElement {
  let type: string | null = null;
  let grade: number | null = null;
  let element: string | null = null;
  let owned: boolean | null = null;
  let selected: string | null = null;
  const has = (piece: Piece) => isCollected(meta, piece.kind, piece.id);
  // 停止產出的只有得到過的人看得見
  const pieces = PIECES.filter((piece) => !piece.retired || has(piece));
  const content = h('div', { class: 'collection' });

  /** 重繪後把焦點移回原處供鍵盤操作 */
  function refresh(key: string): void {
    const scrolled = content.querySelector('.cells')?.scrollTop ?? 0;
    render();
    const cells = content.querySelector('.cells');
    if (cells && key.startsWith('piece:')) cells.scrollTop = scrolled;
    content.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus({ preventScroll: true });
  }

  function group<T extends string | number | boolean>(name: string, options: { value: T; label: string }[], current: T | null, choose: (value: T | null) => void): HTMLElement {
    return h('div', { role: 'group', 'aria-label': name }, h('b', {}, name),
      ...[{ value: null, label: '全部' }, ...options].map(({ value, label }) => {
        const key = `${name}:${value}`;
        return h('button', {
          type: 'button', 'data-key': key, 'aria-pressed': String(value === current), onClick: () => {
            choose(value);
            refresh(key);
          },
        }, label);
      }));
  }

  function filters(): HTMLElement {
    const inType = pieces.filter((piece) => piece.type === type);
    // 品階的稱呼依類型而異，選定類型後才能篩
    const grades = [...new Map(inType.map((piece) => [piece.grade, piece.gradeName]))].sort(([a], [b]) => a - b);
    const present = [...elements, ...schools, { id: ANY }].map(({ id }) => id).filter((id) => inType.some((piece) => piece.element === id));
    return h('div', { class: 'sieve' },
      group('類型', TYPES.map(({ id, name }) => {
        const all = pieces.filter((piece) => piece.type === id);
        return { value: id, label: `${name} ${all.filter(has).length}/${all.length}` };
      }), type, (value) => {
        type = value;
        grade = element = null;
      }),
      group('收集', [{ value: true, label: '已取得' }, { value: false, label: '未取得' }], owned, (value) => { owned = value; }),
      grades.length > 1 && group('品階', grades.map(([value, label]) => ({ value, label })), grade, (value) => { grade = value; }),
      present.length > 1 && group('屬性', present.map((value) => ({ value, label: elementLabel(value) })), element, (value) => { element = value; }));
  }

  function tile(piece: Piece): HTMLElement {
    const known = has(piece);
    const key = `piece:${keyOf(piece)}`;
    return h('button', {
      type: 'button', class: known ? 'tile' : 'tile unknown', 'data-key': key, 'data-grade': known && piece.grade,
      'aria-pressed': String(keyOf(piece) === selected), 'aria-label': known ? `${piece.name}，${piece.gradeName}` : `尚未取得的${typeName(piece)}`,
      onClick: () => {
        selected = keyOf(piece);
        refresh(key);
      },
    }, known ? piece.icon() : h('span', { 'aria-hidden': 'true' }, '？'), h('b', {}, known ? piece.name : '？？？'));
  }

  const typeName = (piece: Piece): string => TYPES.find(({ id }) => id === piece.type)!.name;

  function detail(piece: Piece | undefined): HTMLElement {
    if (!piece) return h('div', { class: 'item-detail' }, h('p', { class: 'note' }, '沒有符合的收藏，換個篩選條件看看。'));
    const known = has(piece);
    const facts = [typeName(piece), piece.gradeName, piece.element && (piece.element === ANY ? '不拘靈根' : `${elementName(piece.element)}屬性`)].filter(Boolean).join('，');
    return h('div', { class: 'item-detail' }, h('div', { 'aria-live': 'polite' },
      h('b', { 'data-grade': known && piece.grade }, known ? piece.name : '？？？'), h('span', { class: 'note' }, facts),
      ...(known ? piece.lines(meta) : ['歷世都還沒有得到過。']).map((line, i) => h('p', { class: i || !known ? 'note' : undefined }, line))));
  }

  function render(): void {
    const shown = pieces.filter((piece) =>
      (type === null || piece.type === type) && (grade === null || piece.grade === grade) &&
      (element === null || piece.element === element) && (owned === null || has(piece) === owned));
    const current = shown.find((piece) => keyOf(piece) === selected) ?? shown.find(has) ?? shown[0];
    selected = current ? keyOf(current) : null;
    content.replaceChildren(
      h('p', { class: 'note' }, `歷世得到過的東西都記在這裡，用掉或失去後仍在。已收 ${pieces.filter(has).length} / ${pieces.length}，目前列出 ${shown.length} 件`),
      filters(),
      h('div', { class: 'cells' }, ...shown.map(tile)),
      detail(current));
  }

  render();
  return content;
}
