import { arts, byId, clueEntries, elements, goods, heirlooms, missions, pills, ranks, sectRules, skills, type Heirloom, type Sect } from '../core/data';
import type { Action } from '../core/game';
import { describeArt } from '../core/arts';
import { describePassive } from '../core/gear';
import { conditionsOf, heirloomOf, trialEncounter, trialRate } from '../core/heirloom';
import { describePill } from '../core/pills';
import { scaleStones } from '../core/rewards';
import { canPromote, nextRank, rankOf, rivalsOf, sectAt, whyCannotJoin } from '../core/sect';
import { isHome, missionMerit, offersFor, tournamentSchedule, type Offer } from '../core/sect-hall';
import { stageName } from '../core/stages';
import { estimateWinRate } from '../core/travel';
import type { Life, LivingSave } from '../core/types';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h } from './dom';
import { duration, percent } from './format';
import { relicIcon } from './item-icon';
import { describeSkill } from './skill-text';

export const sectFacts = (sect: Sect): [string, string][] => [
  ['陣營', sect.faction === 'righteous' ? '正派' : '魔道'],
  ['收徒', sect.element ? `須有${byId(elements, sect.element).name}靈根` : '不拘靈根'],
  ['所長', sect.style],
  ['技法', sect.skills.map((id) => byId(skills, id).name).join('、')],
  ...heirlooms.filter((item) => item.sect === sect.id).map(({ name }): [string, string] => ['秘傳', name]),
];

/** 主畫面上宗門按鈕的說明 */
export function sectNote(save: LivingSave, sect: Sect): string {
  const { life } = save;
  if (!isHome(life)) return whyCannotJoin(life, sect) ? '拜訪山門' : '可以拜入';
  if (canPromote(life)) return '可以晉升';
  const { open, edition } = tournamentSchedule(save.worldMonths);
  return open && life.lastTournament !== edition ? '大比舉行中' : '差事與傳功';
}

/** 所在山門的對話框：外人看到入門條件，弟子看到宗門事務 */
export function openSect(context: AppContext): void {
  const { currentSave, dispatch } = context;
  const start = currentSave();
  if (start.phase !== 'life') return;
  const sect = sectAt(start.life.location)!;
  if (!isHome(start.life)) {
    openGate(sect, start.life, dispatch);
    return;
  }
  const body = h('div', { class: 'slip-body' });
  const close = () => body.closest('dialog')?.close();
  const button = (label: string, onClick: () => void, disabled = false) =>
    h('button', { type: 'button', class: 'button', disabled, onClick }, label);
  /** 會花時間或引發戰鬥的事，先關上對話框再進行 */
  const leaveWith = (action: Action) => () => {
    close();
    dispatch(action);
  };
  /** 當場完成的事，留在對話框裡更新 */
  const stayWith = (action: Action) => () => {
    dispatch(action);
    render();
    body.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus();
  };
  const row = (name: string, note: string, ...controls: (Node | false)[]) =>
    h('li', {}, h('div', {}, h('b', {}, name), h('span', {}, note)), h('span', {}, ...controls));

  function render(): void {
    const save = currentSave();
    if (save.phase !== 'life' || !save.life.sect) return;
    const { life } = save;
    const { rank, merit, totalMerit } = save.life.sect;
    const next = nextRank(life);
    const { open, months, edition } = tournamentSchedule(save.worldMonths);
    const compete = open && life.lastTournament !== edition;
    const cost = scaleStones(life, sectRules.donation.stones);
    body.replaceChildren(
      h('p', { class: 'balance' }, `${rankOf(life)!.name}，可用貢獻 `, h('strong', {}, String(merit)), `，累計 ${totalMerit}`),
      h('ul', {},
        next
          ? row(`晉升${next.name}`, `須達${stageName(next.minStage)}，累計貢獻 ${next.merit}`, button('晉升', stayWith({ type: 'promote' }), !canPromote(life)))
          : row('宗主之位', '須大乘修為，此卷尚未寫到那一頁'),
        row('宗門大比', compete ? `三場同門較技，${duration(months)}後結束` : open ? '這一屆已經比過' : `每十年一次，${duration(months)}後舉行`,
          button('登臺', leaveWith({ type: 'tournament' }), !compete))),
      h('h3', {}, '差事'),
      h('ul', {}, ...missions.map((mission) => row(
        mission.name, `${mission.description}，貢獻 +${missionMerit(life, mission)}`,
        button(rank < mission.minRank ? `須為${ranks[mission.minRank]!.name}` : '領取', leaveWith({ type: 'mission', id: mission.id }), rank < mission.minRank),
      )),
      row('上繳靈石', `繳 ${cost} 靈石，貢獻 +${sectRules.donation.merit}。現有 ${life.stones}`, button('上繳', stayWith({ type: 'donate' }), life.stones < cost))),
      h('h3', {}, '兌換'),
      h('ul', {}, ...offersFor(life).map((offer) => row(
        offer.name, describeOffer(life, offer),
        button(offer.blocked ?? `${offer.merit} 貢獻`, stayWith({ type: 'exchange', id: offer.id }), offer.blocked !== null),
      ))),
      ...heirloomSection(save),
      h('h3', {}, '去留'),
      h('p', { class: 'note' }, `敵對宗門：${rivalsOf(sect).map((s) => s.name).join('、')}。`),
      h('div', { class: 'row' }, button('離開宗門', () => {
        close();
        confirmLeaving(sect, life, dispatch);
      })),
    );
  }

  /** 秘傳：條件逐項列出，達成的打勾，全部滿足才能求取 */
  function heirloomSection({ life, meta }: LivingSave): Node[] {
    const item = heirloomOf(life);
    if (!item) return [];
    const owned = life.heirlooms.includes(item.id);
    const conditions = conditionsOf(life, item);
    const ready = !owned && conditions.every(({ met }) => met);
    const guardian = ready ? trialEncounter(life, item) : null;
    // 動身前就看得到勝算，不必先花上半年
    const rate = guardian ? estimateWinRate(life, guardian) : trialRate(life, item);
    const clue = meta.clues.includes(item.clue) ? '線索已得，再次取得不會重複' : `另得主線線索「${byId(clueEntries, item.clue).name}」`;
    return [
      h('h3', {}, '秘傳'),
      h('div', { class: 'heirloom' },
        relicIcon(item),
        h('div', {},
          h('b', {}, item.name),
          h('p', {}, describeHeirloom(item)),
          h('p', { class: 'note lore' }, item.lore),
          ...(owned ? [] : [
            h('ul', { class: 'conditions' }, ...conditions.map(({ text, met }) => h('li', { class: met ? 'met' : undefined }, h('span', {}, met ? '已達' : '未達'), text))),
            h('p', { class: 'note' }, `${item.trialText}${rate === null ? '' : `（目前${guardian ? '勝算約' : ''} ${percent(rate)}）`}。費時${duration(item.cost.months)}，${clue}。`),
          ])),
        button(owned ? '已得' : '求取', leaveWith({ type: 'seekHeirloom' }), !ready)),
    ];
  }

  render();
  openDialog({ title: sect.name, className: 'loadout sect', body: [body], choices: [{ label: '離開大殿', primary: true }] });
}

/** 秘傳的效果；技法與功法各有自己的說明 */
export function describeHeirloom({ skill, art, passive }: Heirloom): string {
  if (skill) return `技法。${describeSkill(byId(skills, skill))}`;
  if (art) return `功法。${byId(arts, art).description}`;
  return describePassive(passive!);
}

function describeOffer(life: Life, { id, kind, merit, blocked }: Offer): string {
  const price = blocked && blocked !== '已習得' ? `${merit} 貢獻。` : '';
  if (kind === 'art') return `${price}鎮派功法，隨大境界加深。${describeArt(life, byId(arts, id))}`;
  if (kind === 'skill') return `${price}${describeSkill(byId(skills, id))}`;
  if (kind === 'breakPill') return `${price}${describePill(byId(pills, id))}`;
  return `${price}${byId(goods, id).description}`;
}

function openGate(sect: Sect, life: Life, dispatch: AppContext['dispatch']): void {
  const reason = whyCannotJoin(life, sect);
  openDialog({
    title: sect.name,
    className: 'place-card',
    body: [
      h('dl', { class: 'facts' }, ...sectFacts(sect).map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
      h('p', { class: 'note' }, sect.faction === 'righteous'
        ? '入門後可領差事、學鎮派功法、參加大比。日後想離開，須通過比試或繳納靈石。'
        : '入門後可領差事、學鎮派功法、參加大比。魔宗只進不出，日後想離開只能叛門，並會遭到追殺。'),
      ...(reason ? [h('p', { class: 'warning' }, `${reason}。`)] : []),
    ],
    choices: reason
      ? [{ label: '離去', primary: true }]
      : [
        { label: '拜入門下', primary: true, onChoose: () => dispatch({ type: 'joinSect', id: sect.id }) },
        { label: '再想想' },
      ],
  });
}

function confirmLeaving(sect: Sect, life: Life, dispatch: AppContext['dispatch']): void {
  const righteous = sect.faction === 'righteous';
  const cost = scaleStones(life, sectRules.leaving.stones);
  openDialog({
    title: `離開${sect.name}`,
    body: [
      h('p', {}, righteous
        ? `依門規，離宗須勝過一名同門，或繳納 ${cost} 靈石。不告而別則視為叛門。`
        : '魔宗沒有離開的規矩，只有叛門一途。'),
      h('p', { class: 'warning' }, `叛門後會有${sectRules.pursuit.hunters}批追兵找上門，每一戰都是死鬥。`),
      h('p', { class: 'note' }, '學會的功法與技法都會留下，鎮派功法停在目前的層數。離開後，這一世不能再回來。'),
    ],
    choices: [
      { label: '留下', primary: true },
      ...(righteous ? [
        { label: '同門比試', onChoose: () => dispatch({ type: 'leaveSect', way: 'duel' }) },
        ...(life.stones >= cost ? [{ label: `繳納 ${cost} 靈石`, onChoose: () => dispatch({ type: 'leaveSect', way: 'pay' }) }] : []),
      ] : []),
      { label: '叛門', onChoose: () => dispatch({ type: 'leaveSect', way: 'betray' }) },
    ],
  });
}
