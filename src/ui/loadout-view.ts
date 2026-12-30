import { activeResonances, artBranch, artLayer, canSettleArt, canStudy, canStudySecond, canUseSkill, describeArt, extraSkillSlots, isWhole, resonancesOf, secondFactor, skillSlots } from '../core/arts';
import { boostedStats } from '../core/battle';
import { boonSum } from '../core/boons';
import { homemade, superbNote, whyCannotTake } from '../core/alchemy';
import { bodyAllowsSkill } from '../core/crippled';
import {
  arts, balance, byId, domains, elements, elixirRules, elixirs, gearItems, legends, gearRules, heirlooms, pills, plates, realms, relics, skillConditions, skills, treasures, type Art, type Elixir, type GearItem, type Heirloom, type Pill, type Plate, type Relic, type Skill, type SkillConditionId, type Treasure,
} from '../core/data';
import { STAT_NAMES, describePassive, slotName, wornItem } from '../core/gear';
import { signedPercent } from '../core/numbers';
import type { Action } from '../core/game';
import { activeBranch, artLevel, canAttain, canRecast, masteredSkill, masteryLevel, masteryName, masteryPoints, nextNeed, ownSkill, refineSkill } from '../core/mastery';
import { describePill, pillCount } from '../core/pills';
import { stageName } from '../core/stages';
import { describeToxicity, toxicityFrom, whyCannotDetox } from '../core/toxicity';
import { playerFighter } from '../core/fighter';
import type { CombatId, GearSlot, Life, Loadout } from '../core/types';
import type { AppContext } from './app';
import { playerLook } from './battle/look';
import { POSES, drawFigure } from './battle/rig';
import { canUnfold, defaultDomain, domainOf, openDomains, secondDomainOf } from '../core/domains';
import { assembled, heldFormations, isComplete, piecesOf, PIECES } from '../core/formation';
import { formationOf } from '../core/heirloom';
import { heldTreasures } from '../core/treasure';
import { treasureFact } from './treasure-text';
import { traitsOf } from '../core/life';
import { activePairs, describeRelic } from '../core/relic-effects';
import { COMPASS } from '../core/relics';
import { relicProgress } from './relic-text';
import { h } from './dom';
import { chineseNumber, percent, tally } from './format';
import { artIcon, gearIcon, pillIcon, relicIcon, skillIcon } from './item-icon';
import { ART_GRADES, CURIO_GRADE, GEAR_GRADES, RANK_GRADES, RELIC_GRADE, gradeOfArt, gradeOfElixir, gradeOfPill } from './item-grade';
import { describeSkill, skillLabel } from './skill-text';
import { themeButton } from './theme';

type Tab = 'gear' | 'arts';
const TABS: { id: Tab; name: string }[] = [{ id: 'gear', name: '裝備' }, { id: 'arts', name: '功法與技法' }];

/** 物品欄每頁至少畫出的格數，空格也畫出來才像物品欄 */
const MIN_CELLS = 20;
/** 人物畫布的尺寸 */
const FIGURE = { width: 300, height: 340 };

/** 物品欄中的一樣東西；裝備、丹藥、技法與功法共用同一種格子 */
interface Item {
  id: string;
  name: string;
  /** 0 起算的品階，決定顏色與篩選 */
  grade: number;
  type: string;
  icon: () => Element;
  /** 右上角的小字：數量或熟練度 */
  mark?: string;
  /** 有待玩家決定的事，角標換成醒目的顏色 */
  pending?: boolean;
  worn: boolean;
}

/** 人物身旁的欄位 */
interface Slot {
  label: string;
  side: 'left' | 'right';
  item?: Item;
  /** 尚未開放時的說明 */
  locked?: string;
  /** 點擊空欄位時篩選出放得進來的東西 */
  type: string;
  /** 裝著技法時的順位，供設定施放條件 */
  order?: string;
  /** 格位名稱下的補充 */
  note?: string;
}

const gradeNames = (tab: Tab): string[] => (tab === 'gear' ? GEAR_GRADES : ART_GRADES);

const TYPES: Record<Tab, { id: string; name: string }[]> = {
  gear: [...gearRules.slots, { id: 'pill', name: '丹藥' }, { id: 'relic', name: '飾品' }, { id: 'curio', name: '異寶' }],
  arts: [{ id: 'skill', name: '技法' }, { id: 'art', name: '功法' }, { id: 'formation', name: '陣法' }, { id: 'heirloom', name: '秘傳' }],
};

/** 五行相剋一覽，例如「金剋木」 */
const relations = elements
  .flatMap((e) => (e.overcomes ? [`${e.name}剋${byId(elements, e.overcomes).name}`] : []))
  .join('，');
const NOTES: Record<Tab, string> = {
  gear: '裝備只在戰鬥中生效，這一世結束後不會留下。飾品跨世保留，投胎前選定要帶的幾件；異寶只留這一世。',
  arts: `輪到你出手時，依格位由上而下施放第一門能用的技法，格位下方可設施放條件。${relations}，相剋時傷害提高。`,
};

const gearEntry = (life: Life, item: GearItem): Item => ({
  id: item.id, name: item.name, grade: item.tier, type: item.slot, icon: () => gearIcon(item), worn: life.gear.worn[item.slot] === item.id,
});
const pillEntry = (life: Life, pill: Pill): Item => ({
  id: pill.id, name: pill.name, grade: gradeOfPill(pill), type: 'pill', icon: () => pillIcon(pill), mark: String(pillCount(life, pill.id)), worn: false,
});
/** 隨時能服的丹藥，品階依丹方要求的丹房等級 */
const elixirEntry = (life: Life, elixir: Elixir): Item => ({
  id: elixir.id, name: elixir.name, grade: gradeOfElixir(elixir), type: 'pill', icon: () => pillIcon(elixir),
  mark: String(life.medicines.filter((id) => id === elixir.id).length), worn: false,
});
/** 清毒散收在宗門修練的成果裡，物品欄中另給一個 id */
const ANTIDOTE = 'antidote';
const antidoteEntry = ({ training }: Life): Item => ({
  id: ANTIDOTE, name: '清毒散', grade: 1, type: 'pill', icon: () => pillIcon({ color: '#c9cdb4' }), mark: String(training.antidotes), worn: false,
});
const relicEntry = (relic: Relic): Item => ({
  id: relic.id, name: relic.name, grade: RELIC_GRADE, type: 'relic', icon: () => relicIcon(relic), worn: true,
});
const curioEntry = (item: Treasure): Item => ({
  id: item.id, name: item.name, grade: CURIO_GRADE, type: 'curio', icon: () => relicIcon(item), worn: true,
});
/** 陣法要佈下才生效；異火與丹靈得到後一直生效 */
const heirloomEntry = (life: Life, item: Heirloom): Item => ({
  id: item.id, name: item.name, grade: RANK_GRADES.secret, type: item.kind === 'formation' ? 'formation' : 'heirloom', icon: () => relicIcon(item),
  worn: item.kind !== 'formation' || life.loadout.formation === item.id,
});
/** 功法與技法類的秘傳歸在功法與技法，不另外列出 */
const standalone = (life: Life): Heirloom[] => heirlooms.filter(({ id, passive }) => passive && life.heirlooms.includes(id));
const plateEntry = (life: Life, item: Plate): Item => ({
  id: item.id, name: item.name, grade: item.passive.array ? piecesOf(life, item.id) : 1, type: 'formation', icon: () => relicIcon(item), worn: life.loadout.formation === item.id,
  ...(item.passive.array && !isComplete(life, item.id) && { mark: `殘陣 ${piecesOf(life, item.id)}/${PIECES}` }),
});
const formationEntry = (life: Life, id: string): Item => {
  const item = formationOf(life, id);
  return 'kind' in item ? heirloomEntry(life, item) : plateEntry(life, item);
};
const skillEntry = (life: Life, skill: Skill): Item => ({
  id: skill.id, name: skill.name, grade: RANK_GRADES[skill.rank], type: 'skill', icon: () => skillIcon(skill),
  ...(canAttain(life, skill.id) ? { mark: '可參悟化境', pending: true } : { mark: activeBranch(life, skill.id)?.name ?? masteryName(masteryLevel(life, skill.id)) }), worn: life.loadout.skills.includes(skill.id),
});
const artEntry = (life: Life, art: Art): Item => ({
  id: art.id, name: art.name, grade: gradeOfArt(art), type: 'art', icon: () => artIcon(art), worn: [life.loadout.art, life.loadout.second].includes(art.id),
  ...(canSettleArt(life, art) ? { mark: '可定道統', pending: true } : { mark: artBranch(life, art)?.name ?? (resonatesWithMain(life, art) ? '共鳴' : undefined) }),
});

/** 拿來輔修能與目前的主修共鳴 */
const resonatesWithMain = (life: Life, art: Art): boolean =>
  canStudySecond(life) && canStudy(life, art) && life.loadout.art !== null && resonancesOf(byId(arts, life.loadout.art), art).length > 0;

/** 這一世擁有的東西，品階高的在前；飾品不必整備，排在最後 */
function itemsOf(life: Life, tab: Tab): Item[] {
  const items = tab === 'gear'
    ? [
      ...gearItems.filter(({ id }) => life.gear.owned.includes(id)).map((item) => gearEntry(life, item)),
      ...pills.filter(({ id }) => life.pills.includes(id)).map((pill) => pillEntry(life, pill)),
      ...elixirs.filter(({ id }) => life.medicines.includes(id)).map((elixir) => elixirEntry(life, elixir)),
      ...(life.training.antidotes ? [antidoteEntry(life)] : []),
    ]
    : [
      ...life.knownSkills.map((id) => skillEntry(life, byId(skills, id))),
      ...life.knownArts.map((id) => artEntry(life, byId(arts, id))),
      ...standalone(life).map((item) => heirloomEntry(life, item)),
      ...life.plates.map((id) => plateEntry(life, byId(plates, id))),
      ...heldFormations(life).map((item) => plateEntry(life, assembled(item, piecesOf(life, item.id)))),
    ];
  items.sort((a, b) => b.grade - a.grade);
  return tab === 'gear' ? [...items, ...heldTreasures(life).map(curioEntry), ...relics.filter(({ id }) => life.relics.includes(id)).map(relicEntry)] : items;
}

function slotsOf(life: Life, tab: Tab): Slot[] {
  if (tab === 'gear') {
    return gearRules.slots.map(({ id, name }) => {
      const worn = life.gear.worn[id];
      return { label: name, side: id === 'treasure' ? 'left' : 'right', type: id, item: worn ? gearEntry(life, byId(gearItems, worn)) : undefined };
    });
  }
  const { art, second, formation, skills: equipped } = life.loadout;
  const artSlot = (label: string, id: string | null, locked?: string): Slot =>
    ({ label, side: 'left', type: 'art', locked, item: id ? artEntry(life, byId(arts, id)) : undefined });
  const open = skillSlots(life);
  const extra = extraSkillSlots(life);
  const most = Math.max(boonSum(life, 'skillSlots'), ...realms.map((realm) => realm.skillSlots)) + extra;
  return [
    artSlot('主修', art),
    { ...artSlot('輔修', second, canStudySecond(life) ? undefined : `${stageName(balance.secondArt.minStage).slice(0, 2)}\n後開啟`), ...(isWhole(life) && { note: '合體圓融・完整生效' }) },
    { label: '陣法', side: 'left', type: 'formation', item: formation ? formationEntry(life, formation) : undefined },
    ...Array.from({ length: most }, (_, i): Slot => {
      const id = equipped[i];
      return {
        label: `技法${chineseNumber(i + 1)}`, side: 'right', type: 'skill', order: chineseNumber(i + 1),
        locked: i < open ? undefined : `${realms.find((realm) => realm.skillSlots + extra > i)!.name}\n後開啟`,
        item: id ? skillEntry(life, byId(skills, id)) : undefined,
      };
    }),
  ];
}

/** 記住上次看的分頁，遇敵時反覆調整比較順手 */
let tab: Tab = 'gear';

/** 整備：左邊是人物與已裝備的欄位，右邊是物品欄，下方是選中物品的說明 */
/** 功法修到第幾重，以及離下一重還有多久 */
function artProgress(life: Life, id: string): string {
  const level = artLevel(life, id);
  const next = balance.artYears[level];
  const years = Math.floor((life.artMonths[id] ?? 0) / 12);
  return `修至${masteryName(level)}，${next === undefined ? '已臻圓滿' : `主修 ${years} / ${next} 年`}。重數愈高，結丹評分愈高`;
}

export function openLoadout({ currentSave, dispatch }: AppContext): void {
  let grade: number | null = null;
  let type: string | null = null;
  let selected: string | null = null;

  const button = (label: string, onClick: () => void, { disabled = false, primary = false } = {}) =>
    h('button', { type: 'button', class: primary ? 'button primary' : 'button', disabled, onClick }, label);
  const toggle = (label: string, pressed: boolean, onClick: () => void) =>
    h('button', { type: 'button', class: 'button', 'aria-pressed': String(pressed), onClick }, label);

  function lifeNow(): Life | null {
    const save = currentSave();
    return save.phase === 'life' ? save.life : null;
  }

  /** 重繪後焦點會遺失，依 selector 移回原處供鍵盤操作 */
  function refresh(selector: string): void {
    render();
    (dialog.querySelector<HTMLElement>(selector) ?? dialog.querySelector<HTMLElement>('.tabs [aria-pressed="true"]'))?.focus({ preventScroll: true });
  }

  function select(id: string): void {
    selected = id;
    pondering = null;
    refresh(`.bag [data-item="${id}"]`);
  }

  function change(life: Life, next: Partial<Loadout>): void {
    const loadout = { ...life.loadout, ...next };
    if (loadout.second === loadout.art) loadout.second = null;
    // 停修無相心法後，靈根不合的技法一併卸下
    loadout.skills = loadout.skills.filter((id) => canUseSkill(life, byId(skills, id), loadout));
    dispatch({ type: 'equip', loadout });
    refresh('.item-detail .button:not(:disabled)');
  }

  function tile(item: Item, onClick: () => void, label?: string): HTMLElement {
    return h('button', {
      type: 'button', class: item.worn ? 'tile worn' : 'tile', 'data-item': item.id, 'data-grade': item.grade,
      'aria-pressed': String(item.id === selected), 'aria-label': `${label ? `${label}：` : ''}${item.name}，${gradeNames(tab)[item.grade]}${item.worn ? '，使用中' : ''}`, onClick,
    }, item.icon(), item.mark && h('i', { class: item.pending ? 'pending' : undefined }, item.mark), h('b', { class: item.name.length > 5 ? 'long' : undefined }, item.name));
  }

  /** 施放條件：平時只是格位下的一行小字，點開才是選單 */
  function conditionPicker(life: Life, id: string, order: string): HTMLElement {
    const current = life.loadout.conditions[id] ?? 'always';
    const { description } = byId(skillConditions, current);
    const picker = h('select', {
      'data-condition': id, 'aria-label': `${byId(skills, id).name}的施放條件`, title: description,
      onChange: () => {
        const conditions = { ...life.loadout.conditions, [id]: picker.value as SkillConditionId };
        dispatch({ type: 'equip', loadout: { ...life.loadout, conditions } });
        refresh(`[data-condition="${id}"]`);
      },
    }, ...skillConditions.map(({ id: value, name }) => h('option', { value, selected: value === current }, name)));
    return h('label', { class: current === 'always' ? 'condition' : 'condition set' }, h('span', { 'aria-hidden': 'true' }, order), picker);
  }

  /** 天忌劫體專用：落雷前一回合不施放這門技法，免得出手太重或氣血壓得不是時候 */
  function holdToggle(life: Life, id: string): HTMLElement {
    const held = life.loadout.holds?.includes(id) ?? false;
    return h('button', {
      type: 'button', class: 'hold', 'data-hold': id, 'aria-pressed': String(held), title: '落雷前一回合不施放這門技法',
      onClick: () => {
        const holds = (life.loadout.holds ?? []).filter((each) => each !== id);
        dispatch({ type: 'equip', loadout: { ...life.loadout, holds: held ? holds : [...holds, id] } });
        refresh(`[data-hold="${id}"]`);
      },
    }, '雷前收招');
  }

  function slotView(life: Life, slot: Slot): HTMLElement {
    const cell = slot.item && !slot.locked
      ? tile(slot.item, () => select(slot.item!.id), slot.label)
      : h('button', {
        type: 'button', class: 'tile empty', disabled: slot.locked !== undefined, 'aria-label': `${slot.label}，${slot.locked ?? '空著'}`,
        onClick: () => {
          type = slot.type;
          grade = null;
          refresh('.bag .tile[data-item]');
        },
      }, h('span', {}, slot.locked ?? '空'));
    return h('div', { class: 'slot' }, cell, slot.item && !slot.locked && slot.order ? conditionPicker(life, slot.item.id, slot.order) : h('span', {}, slot.label), life.storm && slot.item && !slot.locked && slot.order && holdToggle(life, slot.item.id), slot.note && h('em', {}, slot.note));
  }

  function figure(life: Life): HTMLCanvasElement {
    const { width, height } = FIGURE;
    const canvas = h('canvas', { width: width * 2, height: height * 2, 'aria-hidden': 'true' });
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const look = playerLook(Object.values(life.gear.worn).filter((id) => id !== null));
      ctx.scale(2.4, 2.4);
      drawFigure(ctx, { x: 108, lift: 0, facing: 1, pose: POSES.stand, look, flash: 0, opacity: 1, weapon: look.weapon }, height / 1.2 - 12, 0);
    }
    return canvas;
  }

  /** 煉虛後展開的領域；不指定時跟著主修功法走，只有一種可用時不必選 */
  function domainPicker(life: Life): HTMLElement {
    const current = domainOf(life)!;
    const open = openDomains(life);
    if (open.length === 1) return h('div', { class: 'domain-row' }, h('p', {}, h('b', {}, '領域'), `${current.name}（隨主修功法而定）`), h('span', {}, `${current.description}。`));
    const picker = h('select', {
      'data-domain': '', 'aria-label': '戰鬥開場時展開的領域',
      onChange: () => {
        dispatch({ type: 'equip', loadout: { ...life.loadout, domain: (picker.value || null) as Loadout['domain'] } });
        refresh('[data-domain]');
      },
    },
    h('option', { value: '', selected: life.loadout.domain === null }, `隨主修（${defaultDomain(life).name}）`),
    ...open.map(({ id, name }) => h('option', { value: id, selected: life.loadout.domain === id }, name)));
    return h('div', { class: 'domain-row' }, h('label', {}, h('b', {}, '領域'), picker), h('span', {}, `${current.description}。`));
  }

  /** 三刻斬天劍：上陣前先立誓 */
  function oathPicker(life: Life): HTMLElement | false {
    const rule = wornItem(life, 'sword')?.passive.signature;
    if (rule?.type !== 'oath') return false;
    const picker = h('select', { 'data-oath': '', 'aria-label': '三刻斬天劍立下的誓', onChange: () => {
      dispatch({ type: 'equip', loadout: { ...life.loadout, vow: Number(picker.value) } });
      refresh('[data-oath]');
    } }, ...rule.vows.map(({ name, rounds, attack }, index) => h('option', { value: String(index), selected: index === (life.loadout.vow ?? 1) }, `${name}，${rounds} 回合，攻擊 ${signedPercent(attack)}`)));
    return h('div', { class: 'domain-row' }, h('label', {}, h('b', {}, '立誓'), picker), h('span', {}, `過了時限還沒分出勝負，攻擊改為 ${signedPercent(rule.after)}。`));
  }

  /** 仙體的雙域：第二座不受主修功法限制 */
  function secondPicker(life: Life): HTMLElement {
    const current = secondDomainOf(life)!;
    const picker = h('select', { 'data-second-domain': '', 'aria-label': '同時展開的第二座領域', onChange: () => {
      dispatch({ type: 'chooseSecondDomain', id: picker.value });
      refresh('[data-second-domain]');
    } }, ...domains.filter(({ id }) => id !== domainOf(life)!.id).map(({ id, name }) => h('option', { value: id, selected: id === current.id }, name)));
    return h('div', { class: 'domain-row' }, h('label', {}, h('b', {}, '雙域'), picker), h('span', {}, `${current.description}。`));
  }

  function wardrobe(life: Life): HTMLElement {
    const slots = slotsOf(life, tab);
    const column = (side: Slot['side']) => h('div', { class: 'slots' }, ...slots.filter((slot) => slot.side === side).map((slot) => slotView(life, slot)));
    const stats = boostedStats(playerFighter(life));
    const resonances = tab === 'arts' ? activeResonances(life) : [];
    return h('section', { class: 'wardrobe', 'aria-label': '已裝備' },
      h('div', { class: slots.filter(({ side }) => side === 'right').length > 3 ? 'dressing wide' : 'dressing' }, column('left'), figure(life), column('right')),
      tab === 'gear' && oathPicker(life),
      tab === 'arts' && canUnfold(life) && domainPicker(life),
      tab === 'arts' && secondDomainOf(life) && secondPicker(life),
      resonances.length > 0 && h('ul', { class: 'resonances', 'aria-label': '主輔共鳴' }, ...resonances.map(({ name, description, whole }) => {
        const effect = (isWhole(life) && whole) || description;
        return h('li', { title: effect }, h('b', {}, name), effect);
      })),
      h('dl', {}, ...(Object.keys(STAT_NAMES) as CombatId[]).map((id) => h('div', {}, h('dt', {}, STAT_NAMES[id]), h('dd', {}, String(stats[id]))))));
  }

  function filters(): HTMLElement {
    const group = <T>(name: string, options: { value: T | null; label: string }[], current: T | null, choose: (value: T | null) => void) =>
      h('div', { role: 'group', 'aria-label': name }, h('b', {}, name), ...options.map(({ value, label }) => {
        const pressed = value === current;
        return h('button', {
          type: 'button', 'data-filter': `${name}${label}`, 'aria-pressed': String(pressed), onClick: () => {
            choose(value);
            refresh(`[data-filter="${name}${label}"]`);
          },
        }, label);
      }));
    return h('div', { class: 'filters' },
      group('品階', [{ value: null, label: '全部' }, ...gradeNames(tab).map((label, value) => ({ value, label }))], grade, (value) => {
        grade = value;
      }),
      group('類型', [{ value: null, label: '全部' }, ...TYPES[tab].map(({ id, name }) => ({ value: id, label: name }))], type, (value) => {
        type = value;
      }));
  }

  function bag(life: Life, items: Item[]): HTMLElement {
    const shown = items.filter((item) => (grade === null || item.grade === grade) && (type === null || item.type === type));
    const blanks = Math.max(0, MIN_CELLS - shown.length);
    return h('section', { class: 'bag', 'aria-label': '物品欄' }, filters(),
      h('div', { class: 'cells' },
        ...shown.map((item) => tile(item, () => select(item.id))),
        ...Array.from({ length: blanks }, () => h('div', { class: 'tile blank', 'aria-hidden': 'true' }))),
      h('p', { class: 'purse' }, h('span', {}, `${shown.length} / ${items.length} 件`), h('span', {}, `靈石 ${life.stones}`)));
  }

  function detail(life: Life, item: Item | undefined): HTMLElement {
    if (!item) return h('div', { class: 'item-detail' }, h('p', { class: 'note' }, tab === 'gear' ? '遊歷、奇遇與宗門差事都可能得到裝備。' : '選一門功法或技法查看效果。'));
    const { title, lines, controls, extra } = item.type === 'skill' ? skillDetail(life, byId(skills, item.id))
      : item.type === 'art' ? artDetail(life, byId(arts, item.id))
        : item.id === ANTIDOTE ? antidoteDetail(life)
          : item.type === 'pill' ? (life.medicines.includes(item.id) ? elixirDetail(life, byId(elixirs, item.id)) : pillDetail(life, byId(pills, item.id)))
            : item.type === 'formation' ? formationDetail(life, formationOf(life, item.id))
              : item.type === 'heirloom' ? heirloomDetail(byId(heirlooms, item.id))
          : item.type === 'curio' ? curioDetail(life, byId(treasures, item.id))
          : item.type === 'relic' ? relicDetail(life, byId(relics, item.id))
            : gearDetail(life, byId(gearItems, item.id));
    return h('div', { class: 'item-detail' },
      h('div', { 'aria-live': 'polite' },
        h('b', { 'data-grade': item.grade }, title), h('span', { class: 'note' }, gradeNames(tab)[item.grade]),
        ...lines.map((line, i) => h('p', { class: i ? 'note' : undefined }, line)),
        extra),
      h('div', { class: 'controls' }, ...controls));
  }

  interface Detail { title: string; lines: string[]; controls: (Node | false)[]; extra?: Node }

  /** 收魂甕裡住著誰 */
  const urnLines = ({ urn: { held, found } }: Life, { passive }: GearItem): string[] =>
    (passive.signature?.type !== 'urn' ? [] : [held ? `甕裡住著${stageName(held.stage)}的${held.name}。${found ? `${stageName(found.stage)}的${found.name}在甕口徘徊，換進來會放走原本那一縷。` : ''}` : '甕裡還沒有人。']);

  function gearDetail(life: Life, item: GearItem): Detail {
    const slot: GearSlot = item.slot;
    const worn = life.gear.worn[slot] === item.id;
    const set = life.legends.cores[item.id];
    return {
      title: `${item.name}（${slotName(slot)}）`,
      lines: [describePassive(item.passive), ...(set ? [`已嵌${byId(legends, set).core!.name}：${byId(legends, set).core!.description}。`] : []), ...urnLines(life, item), item.lore],
      controls: traitsOf(life).noGear ? [h('p', { class: 'note' }, '體質留不住外物，不能裝備')] : [button(worn ? '卸下' : '裝備', () => {
        dispatch({ type: 'wear', slot, id: worn ? null : item.id });
        refresh('.item-detail .button:not(:disabled)');
      }, { primary: !worn }), ...(item.passive.signature?.type === 'urn' && life.urn.found ? [button(`換成${life.urn.found.name}`, () => {
        dispatch({ type: 'swapSoul' });
        refresh('.item-detail .button:not(:disabled)');
      })] : []), ...(set ? [] : life.legends.spare.map((id) => button(`嵌入${byId(legends, id).core!.name}`, () => {
        dispatch({ type: 'embedCore', core: id, gear: item.id });
        refresh('.item-detail .button:not(:disabled)');
      })))],
      ...(!set && life.legends.spare.length && { extra: h('div', {}, ...life.legends.spare.map((id) => h('p', { class: 'note' }, `${byId(legends, id).core!.name}：${byId(legends, id).core!.description}。`)), h('p', { class: 'note' }, '獸核嵌下就取不出來，一件裝備只容得下一枚。')) }),
    };
  }

  const pillDetail = (life: Life, pill: Pill): Detail => ({ title: pill.name, lines: [`${describePill(pill)}，丹毒 +${Math.ceil(toxicityFrom(life, pill.toxicity))}${superbNote(life, pill.id)}`, pill.lore], controls: [] });

  /** 服用丹藥；眼前有事未了時不能服 */
  const dose = (life: Life, reason: string | null, action: Action): Node => {
    const busy = life.encounter || life.adventure || life.delve ? '眼前的事還沒了結' : reason;
    return button(busy ?? '服用', () => {
      dispatch(action);
      refresh('.item-detail .button:not(:disabled)');
    }, { disabled: busy !== null, primary: true });
  };

  function elixirDetail(life: Life, elixir: Elixir): Detail {
    return {
      title: elixir.name,
      lines: [
        `${elixir.description}，丹毒 +${Math.ceil(toxicityFrom(life, homemade(elixir).toxicity))}${superbNote(life, elixir.id)}`,
        `目前丹毒 ${describeToxicity(life)}。`,
        elixir.lore,
      ],
      controls: [dose(life, whyCannotTake(life, elixir.id), { type: 'takeMedicine', id: elixir.id })],
    };
  }

  const antidoteDetail = (life: Life): Detail => ({
    title: '清毒散',
    lines: [`化去 ${elixirRules.toxicity.antidote} 點丹毒，${elixirRules.toxicity.antidoteWait} 個月內只能服一份`, `目前丹毒 ${describeToxicity(life)}。`],
    controls: [dose(life, whyCannotDetox(life), { type: 'takeAntidote' })],
  });

  const curioDetail = (life: Life, item: Treasure): Detail => ({ title: `${item.name}（秘境異寶）`, lines: [treasureFact(life, item), item.lore], controls: [] });

  const relicDetail = (life: Life, relic: Relic): Detail => ({
    title: relic.name,
    lines: [
      describeRelic(relic, life.relicState.past), ...relicProgress(life, relic),
      ...(relic.rules?.slip ? copyable(life).map((id) => `可抄${byId(skills, id).name}：${describeSkill(byId(skills, id))}`) : []),
      ...activePairs(life).filter((pair) => pair.relics.includes(relic.id)).map((pair) => `成對．${pair.name}：${pair.description}`), relic.lore,
    ],
    controls: relic.rules?.slip ? copyable(life).map((id) => button(`抄下${byId(skills, id).name}`, () => {
      dispatch({ type: 'copySkill', id });
      refresh(`.bag [data-item="${relic.id}"]`);
    })) : [],
    extra: relic.rules?.compassWeight ? h('div', { class: 'compass-ways', role: 'group', 'aria-label': '羅盤所指' }, ...COMPASS.map(({ id, name }, i) => {
      const on = life.relicState.compass === id;
      return toggle(name, on, () => {
        dispatch({ type: 'setCompass', category: on ? null : id });
        refresh(`.compass-ways :nth-child(${i + 1})`);
      });
    })) : undefined,
  });

  /** 玉簡此刻抄得下的技法 */
  const copyable = ({ relicState, knownSkills }: Life): string[] => relicState.seen.filter((id) => !knownSkills.includes(id));

  const heirloomDetail = (item: Heirloom): Detail => ({ title: `${item.name}（一直生效）`, lines: [describePassive(item.passive!), item.lore], controls: [] });

  function formationDetail(life: Life, item: Heirloom | Plate): Detail {
    const laid = life.loadout.formation === item.id;
    const grown = heldFormations(life).find(({ id }) => id === item.id)?.levels[piecesOf(life, item.id)];
    return {
      title: `${item.name}（${item.passive!.array && !isComplete(life, item.id) ? `殘陣 ${piecesOf(life, item.id)}/${PIECES}` : '陣法'}）`,
      lines: [describePassive(item.passive!), ...(grown ? [`再得一片：${grown.description}`] : []), item.lore],
      controls: [button(laid ? '收起' : '佈陣', () => change(life, { formation: laid ? null : item.id }), { primary: !laid })],
    };
  }

  function skillDetail(life: Life, skill: Skill): Detail {
    const { id } = skill;
    const equipped = life.loadout.skills;
    const position = equipped.indexOf(id);
    const level = masteryLevel(life, id);
    const need = nextNeed(level);
    const branch = activeBranch(life, id);
    const attaining = canAttain(life, id);
    const progress = need === null
      ? `熟練度${masteryName(level)}，${branch ? `化境「${branch.name}」：${branch.description}` : attaining ? `可參悟化境，以下二選一，${finality(life)}` : '已臻圓熟'}`
      : `熟練度${masteryName(level)}（${tally(masteryPoints(life, id))} / ${need}，戰鬥中施放可累積）。下一重：${describeSkill(refineSkill(skill, level + 1))}`;
    const controls = position >= 0
      ? [
        position > 0 && button('移到最前', () => change(life, { skills: [id, ...equipped.filter((s) => s !== id)] })),
        button('卸下', () => change(life, { skills: equipped.filter((s) => s !== id) })),
      ]
      : !canUseSkill(life, skill)
        ? [button(bodyAllowsSkill(life, skill) ? '靈根不合' : '殘軀難施', () => {}, { disabled: true })]
        : equipped.length < skillSlots(life)
          ? [button('裝上', () => change(life, { skills: [...equipped, id] }), { primary: true })]
          // 欄位滿了就直接頂替其中一門，順位不變
          : equipped.map((old) => button(`換下${byId(skills, old).name}`, () => change(life, { skills: equipped.map((s) => (s === old ? id : s)) })));
    const chosen = skill.branches?.find((b) => b.id === life.masteryBranches[id]);
    const outlook = need !== null && skill.branches ? [`五重化境：${chosen ? `已選「${chosen.name}」，練回五重後生效` : skill.branches.map(({ name, description }) => `「${name}」${description}`).join('；或')}`] : [];
    return { title: skillLabel(skill), lines: [describeSkill(ownSkill(life, id)), progress, ...outlook], controls: [recastButton(life, 'skill', id), ...controls], extra: attaining ? attainment(skill) : undefined };
  }

  /** 有化境重參的人還有一次反悔的機會 */
  const finality = (life: Life): string => (canRecast(life) ? '選定後這一世還能重參一次' : '選定後這一世不能更改');

  /** 化境重參：抹去已選的路，再按一次確認 */
  function recastButton(life: Life, target: 'skill' | 'art', id: string): Node | false {
    if (!canRecast(life) || !(target === 'skill' ? life.masteryBranches : life.artBranches)[id]) return false;
    const key = `recast:${id}`;
    const sure = pondering === key;
    return h('button', {
      type: 'button', class: 'button', 'data-branch': key, onClick: () => {
        pondering = sure ? null : key;
        if (sure) dispatch({ type: 'recast', target, id });
        refresh(sure ? '.item-detail .button:not(:disabled)' : `[data-branch="${key}"]`);
      },
    }, sure ? '確定，此世僅此一次' : target === 'skill' ? '重參化境' : '重參道統');
  }

  /** 正要參悟、還沒確認的化境 */
  let pondering: string | null = null;

  /** 化境二選一；選定後不能反悔，所以要再按一次確認 */
  const attainment = (skill: Skill): HTMLElement => crossroads('參悟化境', '參悟', skill.id, skill.branches!.map((branch) => ({
    ...branch, effect: describeSkill(masteredSkill(skill.id, masteryLevel(lifeNow()!, skill.id), branch.id)),
    action: { type: 'chooseMasteryBranch', skillId: skill.id, branchId: branch.id },
  })));

  /** 第三層的道統二選一 */
  const settlement = (art: Art): HTMLElement => crossroads('定下道統', '承此道統', art.id, art.layers![artLayer(lifeNow()!, art) - 1]!.branches!.map((branch) => ({
    id: branch.id, name: branch.name, description: '', effect: branch.description, action: { type: 'chooseArtBranch', artId: art.id, branchId: branch.id },
  })));

  function crossroads(label: string, verb: string, owner: string, ways: { id: string; name: string; description: string; effect: string; action: Action }[]): HTMLElement {
    return h('div', { class: 'attainment', role: 'group', 'aria-label': label }, ...ways.map((branch) => {
      const key = `${owner}:${branch.id}`;
      const sure = pondering === key;
      return h('section', {},
        h('b', {}, branch.name), h('span', { class: 'note' }, branch.description),
        h('p', {}, branch.effect),
        h('button', {
          type: 'button', class: sure ? 'button primary' : 'button', 'data-branch': key, onClick: () => {
            pondering = sure ? null : key;
            if (sure) dispatch(branch.action);
            refresh(sure ? '.item-detail .button:not(:disabled)' : `[data-branch="${key}"]`);
          },
        }, sure ? (canRecast(lifeNow()!) ? '確定' : '確定，此世不改') : verb));
    }));
  }

  function artDetail(life: Life, art: Art): Detail {
    const active = life.loadout.art === art.id;
    const second = life.loadout.second === art.id;
    const settling = canSettleArt(life, art);
    const main = life.loadout.art && byId(arts, life.loadout.art);
    // 已經在輔修的，共鳴列在人物下方
    const partnered = active ? life.loadout : { ...life.loadout, second: art.id };
    const echoes = main && !active && !second && canStudySecond(life) ? resonancesOf(main, art) : [];
    return {
      title: `${art.name}${active ? '（主修）' : second ? '（輔修）' : ''}`,
      lines: [
        describeArt(life, art), [artProgress(life, art.id), canStudySecond(life) && `輔修時效果為 ${percent(secondFactor(life, partnered))}`].filter(Boolean).join('。'),
        ...(settling ? [`已修至第三層，可定下道統，以下二選一，${finality(life)}`] : []),
        ...(echoes.length && main ? [`可與主修「${main.name}」共鳴：${echoes.map(({ name, description }) => `「${name}」${description}`).join('；')}`] : []),
      ],
      extra: settling ? settlement(art) : undefined,
      controls: !canStudy(life, art) ? [button('殘軀難修', () => {}, { disabled: true })] : [
        recastButton(life, 'art', art.id),
        canStudySecond(life) && !active && button(second ? '停止輔修' : '輔修', () => change(life, { second: second ? null : art.id })),
        button(active ? '停修' : '主修', () => change(life, { art: active ? null : art.id }), { primary: !active }),
      ],
    };
  }

  const content = h('div', { class: 'loadout-page' });

  function render(): void {
    const life = lifeNow();
    if (!life) return;
    const items = itemsOf(life, tab);
    selected = items.some(({ id }) => id === selected) ? selected : (items.find(({ worn }) => worn) ?? items[0])?.id ?? null;
    const scrolled = content.querySelector('.cells')?.scrollTop ?? 0;
    content.replaceChildren(
      h('header', {},
        h('h2', { id: 'loadout-title' }, '整備'),
        h('div', { class: 'tabs', role: 'group', 'aria-label': '整備項目' }, ...TABS.map(({ id, name }) => toggle(name, id === tab, () => {
          tab = id;
          grade = type = selected = null;
          refresh('.tabs [aria-pressed="true"]');
        }))),
        h('div', { class: 'row' }, themeButton(), button('完成', () => dialog.close()))),
      h('p', { class: 'note' }, NOTES[tab]),
      h('div', { class: 'loadout-main' }, wardrobe(life), bag(life, items)),
      detail(life, items.find(({ id }) => id === selected)),
    );
    content.querySelector('.cells')!.scrollTop = scrolled;
  }

  const dialog = h('dialog', { class: 'slip outfit', 'aria-labelledby': 'loadout-title' }, content);
  dialog.addEventListener('close', () => dialog.remove());
  render();
  document.body.append(dialog);
  dialog.showModal();
  refresh('.tabs [aria-pressed="true"]');
}
