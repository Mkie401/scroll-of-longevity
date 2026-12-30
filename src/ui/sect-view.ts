import { addressed } from '../core/seniority';
import { boonFactor } from '../core/boons';
import { arts, balance, byId, clueEntries, commons, elements, elixirRules, elixirs, factionRules, gearItems, goods, grounds, heirlooms, missions, pills, raidRules, ranks, sectPlaces, sectRules, skills, tribulation, gearRules, plates, vaultRules, type FacilityEffect, type FacilityOption, type Heirloom, type PlaceKind, type Sect, type GearItem } from '../core/data';
import type { Action } from '../core/game';
import { TRUSTED, USURPED, circleOf, hallOf, isAround, isGuarded, mentorBookOf, mentorOf, nameOf, stanceOf, visitWait } from '../core/circle';
import { ELDER, duesOf, dispatchLeft, dispatchOf, stockOf, termLeft, whyCannotDraw, influence } from '../core/duty';
import { approachCost, canAscend, duelWait, holderOf, infamyName, preyOf, whyNoWrit, writTask, writTasks } from '../core/demonic';
import { arenaPause, whyNoArena } from '../core/blood-arena';
import { billOf, captiveOf, collects, cutOf, enforcerOf, owesTithe, titheWait, whyCannotPay, type TitheWay } from '../core/tithe';
import { gatekeeper } from '../core/raid-rules';
import { canRaid, listWait, markTier, quarryOf, siegeWait, wayCost } from '../core/raids';
import { offenseOf, refugeCost, stipendOf } from '../core/discipline';
import { describeArt } from '../core/arts';
import { facilityOf, insightChance, usesLeft, whyCannotUse, costOf } from '../core/facility';
import { describePassive, slotName, tierName, wornItem } from '../core/gear';
import { auraOf, isFull, isRootless, monthlyGain } from '../core/life';
import { hasForgotten } from '../core/heaven-rules';
import { conditionsOf, heirloomOf, trialEncounter, trialRate } from '../core/heirloom';
import { describePill } from '../core/pills';
import { scaleStones } from '../core/rewards';
import { boutsWon, canPromote, huntersFor, nextRank, promotionNeeds, rankOf, rivalsOf, sectAt, sectOf, whyCannotJoin } from '../core/sect';
import { whyCannotTry } from '../core/sect-trial';
import { missionMerit, offersFor, quotaSchedule, tournamentSchedule, whyCannotContend, type Offer } from '../core/sect-hall';
import { realmIndex, stageName } from '../core/stages';
import { estimateWinRate } from '../core/travel';
import { offersGuard, whyCannotGuard } from '../core/tribulation';
import { customOf, describeTraining, isHome, swordInsights } from '../core/training';
import { heldRegalia, regaliaLeft, regaliaPrice, whyNoRegalia } from '../core/regalia';
import { bequestStep, bequestWorth, canForge, forgeTier, signatureOf, vaultName, vaultOffer, vaultWait, whyCannotBequeath, whyCannotReclaim, whyNoReshuffle, whyNoSignature } from '../core/vault';
import type { CircleRole, Entry, Life, LivingSave, VaultItem } from '../core/types';
import { alchemyPanel } from './alchemy-view';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h } from './dom';
import { chineseNumber, duration, percent, tally, whole } from './format';
import { gearIcon, pillIcon, relicIcon, wareIcon } from './item-icon';
import { sectFormationOf } from '../core/formation';
import { trialSection } from './trial-view';
import { describeSkill } from './skill-text';

export const sectFacts = (sect: Sect): [string, string][] => [
  ['陣營', sect.faction === 'righteous' ? '正派' : '魔道'],
  ['收徒', sect.element ? `須有${byId(elements, sect.element).name}靈根` : '不拘靈根'],
  ['所長', sect.style],
  ['技法', sect.skills.map((id) => byId(skills, id).name).join('、')],
  ['陣法', sectFormationOf(sect.id)!.name],
  ...heirlooms.filter((item) => item.sect === sect.id).map(({ name }): [string, string] => ['秘傳', name]),
];

/** 大殿裡對宗主的認識：外門與內門只有傳聞，真傳知其名，長老才見過本人 */
function leaderLine({ leader }: Sect, rank: number): Node[] {
  if (!leader) return [];
  const { name, rumor, creed, motto } = leader;
  if (rank < 2) return [h('p', { class: 'note' }, rumor)];
  return [h('p', { class: 'leader' }, h('b', {}, name), rank < ELDER ? rumor : `${creed}。「${motto}」`)];
}

/** 主畫面上宗門按鈕的說明 */
export function sectNote(save: LivingSave, sect: Sect): string {
  const { life } = save;
  if (!isHome(life)) return whyCannotJoin(life, sect) ? '拜訪山門' : '可以拜入';
  return canPromote(life) ? '可以晉升' : canAscend(life) ? '可以奪位' : '身份與宗風';
}

/** 宗門地圖上各處要提醒的事；urgent 會標成醒目的顏色 */
export function placeNote(save: LivingSave, place: PlaceKind): { text: string; urgent?: boolean } {
  const { life } = save;
  switch (place) {
    case 'hall': return canPromote(life) ? { text: '可以晉升', urgent: true } : canAscend(life) && (!duelWait(life) || whyNoWrit(life) === null) ? { text: '可以奪位', urgent: true } : owesTithe(life) ? { text: '血稅未繳', urgent: true } : dutyNote(life) ?? { text: rankOf(life)!.name };
    case 'mentor':
      if (!circleOf(life)) return { text: `須為${ranks[1]!.name}` };
      return mentorOf(life) ? { text: '' } : { text: mentorBookOf(life) ? '尚未接手舊稿' : '尚未拜師', urgent: true };
    case 'vein': return { text: life.sect!.rank < 2 ? `須為${ranks[2]!.name}` : '' };
    case 'arena': {
      const { open, edition } = tournamentSchedule(save.worldMonths);
      if (open && life.lastTournament !== edition) return { text: sectOf(life)!.faction === 'demonic' ? '血擂已開' : '大比舉行中', urgent: true };
      if (whyCannotTry(save) === null) return { text: '秘境開啟', urgent: true };
      return whyCannotContend(save) ? { text: '' } : { text: '爭奪秘境名額', urgent: true };
    }
    case 'ancestral': {
      const item = heirloomOf(life);
      if (!item || life.heirlooms.includes(item.id)) return { text: '' };
      return conditionsOf(life, item).every(({ met }) => met) ? { text: '秘傳可求', urgent: true } : { text: '' };
    }
    case 'facility': {
      const { minRank } = facilityOf(life)!;
      return { text: life.sect!.rank < minRank ? `須為${ranks[minRank]!.name}` : '本宗獨有' };
    }
    case 'vault': {
      const { vault, regalia } = life.sect!;
      if (regalia) return { text: `已請出${heldRegalia(life)!.name}` };
      return { text: vault?.items.some((item) => vaultOffer(life, item).blocked === null) ? '有貨可換' : '' };
    }
    default: return { text: '' };
  }
}

/** 長老的堂口有事要處理時的提醒 */
function dutyNote(life: Life): { text: string; urgent?: boolean } | null {
  const { rank, duty } = life.sect!;
  if (rank < ELDER) return null;
  if (!duty) return { text: '可執掌堂口', urgent: true };
  const ready = duty.hall === 'affairs' ? !dispatchLeft(life) : stockOf(life, duty) >= hallOf(duty.hall).cap;
  return ready ? { text: `${hallOf(duty.hall).name}有事`, urgent: true } : null;
}

/** 獵名榜要一次估十幾種勝算，場數少些才不會卡住 */
const ODDS_TRIALS = 60;

const sectName = (id: string): string => byId(sectRules.sects, id).name;

const BONDS: [number, string][] = [[60, '莫逆'], [40, '信任'], [10, '相熟'], [-9, '平淡'], [-39, '疏遠']];
const bondWord = (bond: number): string => BONDS.find(([least]) => bond >= least)?.[1] ?? '交惡';

/** 所在山門的對話框：外人看到入門條件，弟子進到大殿 */
export function openSect(context: AppContext): void {
  const { currentSave, dispatch } = context;
  const start = currentSave();
  if (start.phase !== 'life') return;
  if (isHome(start.life)) openGround(context, 'hall');
  else openGate(sectAt(start.life.location)!, start.life, dispatch);
}

/** 宗門地圖上的一處 */
export function openGround(context: AppContext, place: PlaceKind): void {
  const { currentSave, dispatch } = context;
  const start = currentSave();
  if (start.phase !== 'life' || !isHome(start.life)) return;
  // 遇敵或奇遇還沒了結時，地圖上的建築先不能進
  if (start.life.encounter || start.life.adventure || start.life.delve || arenaPause(start.life)) {
    openDialog({ title: '眼前的事還沒了結', body: [h('p', {}, '先處理完眼前的事，再到別處走動。')], choices: [{ label: '關閉', primary: true }] });
    return;
  }
  const sect = sectOf(start.life)!;
  const facility = facilityOf(start.life);
  const { room } = grounds.find((ground) => ground.sect === sect.id)!;
  const { name, text } = place === 'room' ? room
    : place === 'facility' ? { name: facility!.name, text: facility!.description }
    : place === 'vault' ? vaultName(start.life)
    : byId(sectPlaces, place);
  const body = h('div', { class: 'slip-body' });
  /** 剛做完的事，寫在最上面 */
  let result: Entry | undefined;
  const close = () => body.closest('dialog')?.close();
  const button = (label: string, onClick: () => void, disabled = false) =>
    h('button', { type: 'button', class: 'button', disabled, onClick }, label);
  /** 會引發戰鬥或另有畫面的事，先關上對話框再進行 */
  const leaveWith = (action: Action) => () => {
    close();
    dispatch(action);
  };
  /** 當場看得到結果的事，留在原處更新；壽元耗盡或敵人出現時才離開 */
  const stayWith = (action: Action) => () => {
    dispatch(action);
    const after = currentSave();
    if (after.phase !== 'life' || after.life.encounter || after.life.adventure) {
      close();
      return;
    }
    result = after.life.log.at(-1);
    const { scrollTop } = body.closest('dialog')!;
    render();
    body.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus({ preventScroll: true });
    body.closest('dialog')!.scrollTop = scrollTop;
  };
  const row = (title: string, note: string, ...controls: (Node | false)[]) =>
    h('li', {}, h('div', {}, h('b', {}, title), h('span', {}, note)), h('span', {}, ...controls));

  function render(): void {
    const save = currentSave();
    if (save.phase !== 'life' || !save.life.sect) return;
    body.replaceChildren(
      h('p', { class: 'note' }, text),
      ...(result ? [h('p', { class: `result ${result.kind}`, role: 'status' }, result.text)] : []),
      ...sections[place](save),
    );
  }

  const purse = ({ life }: LivingSave) =>
    h('p', { class: 'balance' }, '可用貢獻 ', h('strong', {}, String(life.sect!.merit)), `，靈石 ${life.stones}`);
  const offers = ({ life }: LivingSave, kinds: Offer['kind'][]) =>
    h('ul', {}, ...offersFor(life).filter(({ kind }) => kinds.includes(kind)).map((offer) => row(
      offer.name, describeOffer(life, offer),
      button(offer.blocked ?? `${offer.merit} 貢獻`, stayWith({ type: 'exchange', id: offer.id }), offer.blocked !== null),
    )));
  const optionRow = (life: Life, option: FacilityOption) => {
    const blocked = whyCannotUse(life, option);
    return row(option.label, describeOption(life, option),
      button(blocked ?? '進行', (option.effect.type === 'prison' ? leaveWith : stayWith)({ type: 'useFacility', option: option.id }), blocked !== null));
  };

  const sections: Record<PlaceKind, (save: LivingSave) => Node[]> = {
    hall: (save) => {
      const { life } = save;
      const next = nextRank(life);
      const custom = customOf(life);
      const cost = scaleStones(life, sectRules.donation.stones);
      const needs = promotionNeeds(life);
      return [
        ...leaderLine(sect, life.sect!.rank),
        h('p', { class: 'balance' }, `${rankOf(life)!.name}，可用貢獻 `, h('strong', {}, String(life.sect!.merit)), `，累計 ${life.sect!.totalMerit}`),
        h('h3', {}, '宗風'),
        ...(custom
          ? [h('p', {}, custom.text), ...(custom.pending ? [h('p', { class: 'warning' }, `尚未生效：${custom.pending}`)] : [])]
          : [h('p', { class: 'note' }, '本宗的宗風與專屬設施尚未寫成，目前沒有效果。')]),
        h('h3', {}, '身份'),
        ...(needs.length ? [h('ul', { class: 'conditions' }, ...needs.map(({ text: need, met }) => h('li', { class: met ? 'met' : undefined }, h('span', {}, met ? '已達' : '未達'), need)))] : []),
        h('ul', {},
          ...(!next ? [row('宗主之位', '這一代的宗主尚在位上，此卷不寫傳位之事')]
            : sect.faction === 'righteous' ? [row(`晉升${next.name}`, '以上條件全部達成即可晉升', button('晉升', stayWith({ type: 'promote' }), !canPromote(life)))]
            : []),
          ...(sect.faction === 'righteous' ? [stipendRow(life)] : []),
          ...(offersGuard(life, 'sect') ? [guardRow(life)] : []),
          row('上繳靈石', `繳 ${cost} 靈石，貢獻 +${sectRules.donation.merit}。現有 ${life.stones}`, button('上繳', stayWith({ type: 'donate' }), life.stones < cost)),
          ...(custom?.sacrifices ?? []).map((option) => optionRow(life, option))),
        ...(sect.faction === 'demonic' ? [...titheSection(life), ...ascentSection(life)] : ruleSection(life)),
        ...(canRaid(life) ? raidSection(life) : []),
        ...(life.sect!.rank >= ELDER ? dutySection(life) : []),
      ];
    },
    missions: (save) => [
      purse(save),
      h('ul', {}, ...missions.filter(({ maxRank, faction }) => save.life.sect!.rank <= maxRank && (!faction || faction === sect.faction)).map((mission) => row(
        addressed(mission.name, save.life.stage), `${addressed(mission.description, save.life.stage)}，貢獻 +${missionMerit(save.life, mission)}${mission.stones ? `，靈石 +${scaleStones(save.life, mission.stones)}` : ''}`,
        button(save.life.sect!.rank < mission.minRank ? `須為${ranks[mission.minRank]!.name}` : '領取', leaveWith({ type: 'mission', id: mission.id }), save.life.sect!.rank < mission.minRank),
      ))),
      ...(save.life.sect!.rank >= ELDER ? [h('p', { class: 'note' }, '長老不必再親自跑腿。要處理門中事務，請到宗門大殿執掌堂口。')]
        : save.life.sect!.rank === 2 ? [h('p', { class: 'note' }, '真傳弟子免除一切外門雜役。')] : []),
    ],
    library: (save) => [
      purse(save),
      ...(customOf(save.life)?.libraryDiscount ? [h('p', { class: 'note' }, `宗風所致，劍訣只收${percent(customOf(save.life)!.libraryDiscount!)}的貢獻，下列為折後的數目。`)] : []),
      offers(save, ['art', 'skill']),
    ],
    vault: vaultSection,
    pills: (save) => [purse(save), offers(save, ['pill', 'breakPill']), ...alchemyPanel(save.life, stayWith, render)],
    arena: (save) => {
      const { life, worldMonths } = save;
      const quota = quotaSchedule(worldMonths);
      const barred = whyCannotContend(save);
      const { open, months, edition } = tournamentSchedule(worldMonths);
      const compete = open && life.lastTournament !== edition;
      const { merit } = sectRules.tournament;
      const factor = customOf(life)?.boutMerit ?? 1;
      const { arena: blood } = factionRules;
      const barredArena = whyNoArena(save);
      return [h('ul', {}, sect.faction === 'demonic' ? row('血擂',
        `${open ? (barredArena ?? `${duration(months)}後收擂`) : `每十年一次，${duration(months)}後開擂`}。每勝一場，彩頭往碗裡添一份，下一個對手更強，最多${chineseNumber(blood.strengths.length)}場。隨時可以收手帶走全部；落敗則彩頭歸對手，經脈受損。勝兩場即保送宗門秘境，全勝另有大境界的破境丹藥。單屆最多曾勝 ${boutsWon(life)} 場`,
        button('登臺', leaveWith({ type: 'arena' }), barredArena !== null)) : row('宗門大比',
        `${compete ? `三場同門較技，${duration(months)}後結束` : open ? '這一屆已經比過' : `每十年一次，${duration(months)}後舉行`}。勝零至三場，貢獻依序為 ${merit.map((m) => Math.round(m * factor)).join('、')}，奪魁另有大境界的破境丹藥與靈石，勝兩場即保送宗門秘境。單屆最多曾勝 ${boutsWon(life)} 場`,
        button('登臺', leaveWith({ type: 'tournament' }), !compete)),
      row('爭奪秘境名額',
        `真傳弟子代表宗門出戰，先勝同門，再勝${addressed('敵宗弟子', save.life.stage)}。奪得名額可得大境界的破境丹藥與一件靈寶，貢獻 +${sectRules.quota.merit.at(-1)}，並保送下一次宗門秘境。每十年一次，${duration(quota.months)}後${quota.open ? '結束' : '舉行'}`,
        button(barred ?? '出戰', leaveWith({ type: 'quota' }), barred !== null))),
      ...trialSection(save, leaveWith)];
    },
    ancestral: heirloomSection,
    lecture: ({ life }) => commonSection(life, 'lecture'),
    vein: ({ life }) => [
      h('p', { class: 'balance' }, '可用貢獻 ', h('strong', {}, String(life.sect!.merit))),
      ...commonSection(life, 'vein'),
    ],
    mentor: circleSection,
    room: (save) => {
      const { life } = save;
      const full = isFull(life);
      return [
        h('p', {}, isRootless(life) ? '沒有靈根，在屋裡坐多久都不長修為。' : `此處打坐倍率 ${percent(auraOf(life))}，每月約得 ${whole(monthlyGain(life))} 修為。`),
        h('ul', {},
          !isRootless(life) && row('打坐一年', full ? '修為已滿，沉澱與突破請用下方的行動' : '在自己的屋裡，不必提防誰', button('打坐', leaveWith({ type: 'sit', months: 12 }), full)),
          row('靜養半年', `回復心境、療傷${customOf(life)?.meridianRest ? '。宗風所致，經脈受損的恢復時間減半' : ''}`, button('靜養', stayWith({ type: 'rest' })))),
      ];
    },
    facility: (save) => {
      const { life } = save;
      return [
        h('p', { class: 'balance' }, '靈石 ', h('strong', {}, String(life.stones))),
        h('ul', {}, ...facility!.options.map((option) => optionRow(life, option))),
        ...describeProgress(life).map((line) => h('p', { class: 'note' }, line)),
      ];
    },
    gate: ({ life }) => [
      h('dl', { class: 'facts' }, ...sectFacts(sect).map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
      h('p', { class: 'note' }, `敵對宗門：${rivalsOf(sect).map((s) => s.name).join('、')}。`),
      h('p', { class: 'note' }, '要下山遊歷，請關閉此頁，按地圖右側的「下山看地圖」，再選擇目的地。'),
      h('div', { class: 'row' }, button('離開宗門', () => {
        close();
        confirmLeaving(sect, life, dispatch);
      })),
    ],
  };

  const commonSection = (life: Life, place: PlaceKind) =>
    [h('ul', {}, ...commons.filter((option) => option.place === place).map((option) => optionRow(life, option)))];

  /** 師父、同期的同門與掌權長老 */
  function circleSection({ life }: LivingSave): Node[] {
    const circle = circleOf(life);
    const book = mentorBookOf(life);
    if (!circle) {
      return [h('p', {}, book
        ? '升為內門弟子時，不必拜師，而是接手前人留下的課題。往後的事，多半都繞著那本舊稿、同期的對手與掌權的長老。'
        : '升為內門弟子時，便要拜一位師父。往後的事，多半都繞著師父、同期的對手與掌權的長老。')];
    }
    const mentor = mentorOf(life);
    const isBook = (who: CircleRole) => who === 'mentor' && book !== undefined;
    const person = (who: CircleRole, title: string, about: string) => {
      // 忘了你的人，名字那一欄是空的
      if (hasForgotten(life, who)) return row(`${title}　`, '這一欄的名字空著。人還在門中，見了你卻不認得');
      const here = isAround(life, who);
      const wait = visitWait(life, who);
      const bond = circle.bond[who];
      return row(`${title}${nameOf(life, who)}`, here ? `${about}。${isBook(who) ? '領會' : '情誼'} ${bond}，${bondWord(bond)}` : '人已不在門中',
        here && button(wait ? `${duration(wait)}後${isBook(who) ? '可再研讀' : '可再訪'}` : isBook(who) ? '研讀' : '探望', stayWith({ type: 'visit', who }), wait > 0));
    };
    const { visit, mentors } = sectRules.circle;
    return [
      ...(life.sect!.rank >= ELDER ? [h('p', { class: 'balance' }, '聲望 ', h('strong', {}, String(life.sect!.renown)))] : []),
      h('ul', {},
        ...(mentor ? [person('mentor', book ? '師承' : '師父', `${sectOf(life)?.mentorAbout?.[mentor] ?? mentors[mentor].about}${mentor === 'hermit' && !book
          ? `。${isGuarded(life) ? '此大境界中，突破失敗的中重度後果或死鬥落敗，他會替你擋下一次' : '此大境界已替你擋過一次'}`
          : ''}`)] : [book ? row('師承', '還沒有接手前人的課題。在山門度過下一段日子時，執事便會來領你去') : row('師父', '還沒有師父。在山門度過下一段日子時，執事便會來請你拜師')]),
        person('rival', '同門', '與你同期入門，想要的東西也一樣'),
        person('elder', '長老', `${life.flags.includes(USURPED) ? '已被你架空' : life.flags.includes(TRUSTED) ? '視你為左右手' : '執掌門中大權'}，${stanceOf(life) === 'radical' ? '主張進取，傾向出兵' : '主張守成，傾向求和'}`)),
      h('p', { class: 'note' }, `探望${book ? '與研讀' : ''}費時${duration(visit.months)}，情誼${book ? '或領會' : ''} +${visit.bond}，每人每年一次。留在山門的日子裡，他們也會自己找上門來。`),
    ];
  }

  /** 寶庫：架上這一批、獨特寶物，與長老的用度 */
  function vaultSection(save: LivingSave): Node[] {
    const { life, worldMonths } = save;
    const { vault, rank, inherited } = life.sect!;
    const { reshuffle, demonic, signature } = vaultRules;
    const noShuffle = whyNoReshuffle(life);
    const unique = signatureOf(life);
    const noUnique = whyNoSignature(life);
    const noClaim = whyCannotReclaim(life);
    return [
      purse(save),
      ...(unique ? [h('h3', {}, '本宗獨有'), h('ul', { class: 'wares' }, wareLine(gearIcon(unique), unique.name, `${noUnique && !life.gear.owned.includes(unique.id) ? `${signature.merit} 貢獻。` : ''}${tierName(unique)}${slotName(unique.slot)}。${describePassive(unique.passive)}`, unique.lore,
        button(noUnique ?? `${signature.merit} 貢獻`, stayWith({ type: 'claimSignature' }), noUnique !== null))), h('h3', {}, '這一批')] : []),
      h('p', { class: 'note' }, `每十年換一批，${duration(vaultWait(worldMonths))}後換新貨，每件只能換一次。${sect.faction === 'demonic' ? `貨價打八折，但都是搶來的：每換一件裝備，有 ${percent(demonic.feudChance)} 機率被原主認出，多一名仇家。` : ''}`),
      h('ul', { class: 'wares' }, ...(vault?.items ?? []).map((item, index) => wareRow(life, item, index))),
      h('ul', {}, row('請執事換一批', `${reshuffle.merit} 貢獻，每批限一次。還沒換的東西會一併收走`, button(noShuffle ?? '換一批', stayWith({ type: 'reshuffle' }), noShuffle !== null))),
      ...(inherited ? [h('h3', {}, '前世所留'), h('ul', { class: 'wares' }, gearLine(byId(gearItems, inherited), button(noClaim ?? '取回', stayWith({ type: 'reclaimBequest' }), noClaim !== null)))] : []),
      ...(rank >= ELDER ? [...regaliaSection(life), ...bequestSection(save)] : [h('p', { class: 'note' }, '當上長老之後，可在此請出鎮宗之寶，並把功勞留給後世。')]),
    ];
  }

  const wareLine = (icon: Element, title: string, note: string, lore: string | false, ...controls: Node[]) =>
    h('li', {}, icon, h('div', {}, h('b', {}, title), h('span', {}, note), lore && h('span', { class: 'lore' }, lore)), h('span', {}, ...controls));
  const gearLine = (item: GearItem, ...controls: Node[]) =>
    wareLine(gearIcon(item), item.name, `${tierName(item)}${slotName(item.slot)}。${describePassive(item.passive)}`, item.lore, ...controls);

  function wareRow(life: Life, item: VaultItem, index: number): Node {
    const { name: title, merit, blocked } = vaultOffer(life, item);
    const take = button(blocked ?? `${merit} 貢獻`, stayWith({ type: 'redeem', index }), blocked !== null);
    const price = blocked && !item.sold ? `${merit} 貢獻。` : '';
    switch (item.kind) {
      case 'gear': {
        const gear = byId(gearItems, item.id);
        return wareLine(gearIcon(gear), title, `${price}${tierName(gear)}${slotName(gear.slot)}。${describePassive(gear.passive)}`, gear.lore, take);
      }
      case 'plate': {
        const plate = byId(plates, item.id);
        return wareLine(relicIcon(plate), title, `${price}陣盤，佔陣法欄位。${describePassive(plate.passive!)}`, plate.lore, take);
      }
      case 'recipe': return wareLine(pillIcon(byId<{ id: string; color: string }>([...pills, ...elixirs], item.id)), title, `${price}丹爐等級不夠時，照著它也能煉`, false, take);
      case 'ware': return wareLine(wareIcon(item.id), title, `${price}${byId(vaultRules.wares, item.id).description}`, false, take);
      case 'rare': {
        const rare = byId(vaultRules.rares, item.id);
        const forge = rare.forge && blocked === null;
        const note = `${price || (forge ? `${merit} 貢獻。` : '')}${rare.description}${rare.forge ? `，現為${gearRules.tiers[forgeTier(life)]}` : ''}`;
        return wareLine(wareIcon(item.id), `珍品．${title}`, note, false,
          ...(forge ? gearRules.slots.map(({ id, name: slot }) => button(slot, stayWith({ type: 'redeem', index, slot: id }), !canForge(life, id))) : [take]));
      }
    }
  }

  function regaliaSection(life: Life): Node[] {
    const { regalia } = vaultRules.elder;
    const held = heldRegalia(life);
    return [
      h('h3', {}, '鎮宗之寶'),
      h('p', { class: 'note' }, held ? `「${held.name}」已隨你下山，下一場大戰便會用上。`
        : `請出一件，只管一場大戰：道標強敵、隱世老祖、上古兇獸、渡劫殘魂或心魔戰。不論勝敗都會歸還，渡劫時不能用。此大境界還可請 ${regaliaLeft(life)} 次。`),
      h('ul', {}, ...regalia.items.map((item) => {
        const reason = whyNoRegalia(life, item);
        return row(item.name, `${regaliaPrice(life)} 貢獻。${item.description}`, button(held?.id === item.id ? '已請出' : reason ?? '請出', stayWith({ type: 'borrowRegalia', id: item.id }), reason !== null));
      })),
    ];
  }

  function bequestSection({ life, meta }: LivingSave): Node[] {
    const { bequest } = life.sect!;
    const step = bequestStep(life);
    const reason = whyCannotBequeath(life);
    const most = bequestWorth(vaultRules.elder.bequest.steps.at(-1)!);
    return [
      h('h3', {}, '留功後世'),
      h('p', { class: 'note' }, `把功勞刻進祖師堂，日後哪一世再拜入${sect.name}，便帶著其中兩成入門，最多 ${most} 貢獻，並可取回一件刻下的裝備。叛門或離宗則一筆勾銷。${meta.bequest && !bequest ? `石壁上還留著前世在${sectName(meta.bequest.sect)}刻下的一份，另刻新的會取代它。` : ''}`),
      h('ul', {},
        row(bequest ? `已刻下 ${bequest.merit} 貢獻` : '刻下名字', `${bequest ? `來世可得 ${bequestWorth(bequest.merit)} 貢獻` : ''}${bequest && step ? '。' : ''}${step ? `再刻 ${step}，來世可得 ${bequestWorth((bequest?.merit ?? 0) + step)} 貢獻` : ''}`,
          button(reason ?? '刻下', stayWith({ type: 'bequeath' }), reason !== null))),
      ...(bequest ? [
        h('p', { class: 'note' }, bequest.gear ? `留給來世的裝備：${byId(gearItems, bequest.gear).name}。東西仍歸你用，隨時可以改換。` : '再選一件裝備一併留下，東西仍歸你用。'),
        h('div', { class: 'row' }, ...life.gear.owned.map((id) => button(byId(gearItems, id).name, stayWith({ type: 'bequeathGear', id }), bequest.gear === id))),
      ] : []),
    ];
  }

  /** 大乘之後，請全宗立下護道大陣 */
  function guardRow(life: Life): Node {
    const { name, description, merit } = tribulation.guards.ways.find(({ id }) => id === 'sect')!;
    const blocked = whyCannotGuard(life, 'sect');
    return row(name, `${description}。耗 ${merit} 貢獻，不費時日`, button(blocked ?? '立陣', stayWith({ type: 'prepareGuard', way: 'sect' }), blocked !== null));
  }

  function stipendRow(life: Life): Node {
    const { months, stones, medicine } = stipendOf(life);
    return row('月俸', `每月固定領靈石與丹藥，最多積${duration(factionRules.stipend.capMonths)}。已積${months ? duration(months) : '不到一個月'}，約 ${stones} 靈石${medicine ? `，丹藥抵${duration(medicine)}打坐` : ''}`,
      button('領取', stayWith({ type: 'stipend' }), !stones));
  }

  /** 正派的門規與庇護 */
  function ruleSection(life: Life): Node[] {
    const offense = offenseOf(life);
    return [
      h('h3', {}, '門規與庇護'),
      h('p', { class: offense ? 'warning' : 'note' }, offense
        ? `你${offense}，犯了門規。留在山門的日子裡，執法長老遲早會來，罰你上思過崖面壁。`
        : '不得無故傷害凡人，不得私修魔道功法。違者上思過崖面壁半年到三年。'),
      h('p', { class: 'note' }, `在外遭仇家、追兵或魔修死鬥相逼時，可付 ${refugeCost(life)} 貢獻退回山門，追殺就此中斷。`),
    ];
  }

  /** 血稅：魔道的門規；當上長老則改為抽成 */
  function titheSection(life: Life): Node[] {
    const { periodMonths, captive, enforcer } = factionRules.tithe;
    if (collects(life)) {
      const { months, stones } = cutOf(life);
      return [h('h3', {}, '血稅'), h('ul', {}, row('收帳', `帳紙由你來寫。底下的人繳上來的，你留下一份，最多積${duration(periodMonths)}。已積${months ? duration(months) : '不到一個月'}，約 ${stones} 靈石`,
        button('收帳', stayWith({ type: 'collectTithe' }), !stones)))];
    }
    const due = owesTithe(life);
    const { stones, hp, bloodMerit, years, lifeMerit } = billOf(life);
    const pay = (way: TitheWay, title: string, note: string, label: string, fights = false) => {
      const barred = whyCannotPay(life, way);
      return row(title, note, button(barred ?? label, (fights ? leaveWith : stayWith)({ type: 'tithe', way }), barred !== null));
    };
    return [
      h('h3', {}, '血稅'),
      h('p', { class: due ? 'warning' : 'note' }, due
        ? `這一次的血稅還沒有繳。拖得太久，${addressed(enforcer.name, life.stage)}會自己找上門來。`
        : `魔宗沒有月俸，每十年反要向宗門上繳一次，階級愈高繳得愈多。${duration(titheWait(life))}後到期。當上長老之後，改由你向底下的人抽成。`),
      ...(due ? [h('ul', {},
        pay('stones', '繳靈石', `${stones} 靈石，平安無事。現有 ${life.stones}`, '繳納'),
        pay('blood', '繳氣血', `氣血上限永久 -${percent(hp)}，貢獻 +${bloodMerit}`, '放血'),
        pay('lifespan', '繳壽元', `壽元永久 -${years} 年，貢獻 +${lifeMerit}`, '折壽'),
        pay('captive', addressed('抓一名正派弟子抵數', life.stage), `費時${duration(captive.months)}，要打一場，勝算約 ${percent(estimateWinRate(life, captiveOf(life)))}。勝則免繳，惡名 +${captive.infamy}，可能結仇；敗則受傷，稅仍未繳`, '動身', true),
        pay('refuse', '抗稅', `一文不付，與上門的${addressed(enforcer.name, life.stage)}打一場，勝算約 ${percent(estimateWinRate(life, enforcerOf(life)))}。勝則免繳；敗則受傷，並${enforcer.penalty === 2 ? '加倍' : `加為${chineseNumber(enforcer.penalty)}倍`}收走 ${billOf(life, enforcer.penalty).stones} 靈石，不足的用血來抵`, '抗稅', true))] : []),
    ];
  }

  /** 魔道的位子要自己去奪：血鬥，或領魔令 */
  function ascentSection(life: Life): Node[] {
    const next = nextRank(life);
    const { infamy, bloodDuel, writs } = factionRules;
    const fame = [h('p', { class: 'note' }, `惡名 ${life.infamy}，${infamyName(life)}。惡名愈高，差事的貢獻與靈石愈多，正派也愈常找上門。上限 ${infamy.max}。${life.feuds.length ? `仇家：${life.feuds.map(({ sect: from, name }) => `${sectName(from)}${name}`).join('、')}。` : ''}`)];
    if (!next) return [h('h3', {}, '名號'), ...fame];
    const { writ, rank } = life.sect!;
    const open = canAscend(life);
    const wait = duelWait(life);
    const barred = whyNoWrit(life);
    const odds = (rate: number) => `勝算約 ${percent(rate)}`;
    return [
      h('h3', {}, `奪取${next.name}之位`),
      h('p', { class: 'note' }, `魔宗不論資歷。達到${stageName(next.minStage)}後，可以血鬥奪位，也可以累計貢獻 ${next.merit}（現有 ${life.sect!.totalMerit}）後領一道魔令，完成其一即可晉升。對手的境界不超過${stageName(Math.min(next.minStage + 1, 11))}，修為愈高愈有把握。`),
      h('ul', {},
        row('血鬥奪位', `直接挑戰佔著位子的人。死鬥，敗則身死；勝則接下他的位子、靈石與一件裝備，聲望 +${bloodDuel.renown}${open ? `。${odds(estimateWinRate(life, holderOf(life)))}` : ''}`,
          button(!open ? `須達到${stageName(next.minStage)}` : wait ? `${duration(wait)}後可再戰` : '登上血臺', leaveWith({ type: 'challenge' }), !open || wait > 0)),
        ...(writ ? [] : writTasks(life).map((task) => row(`魔令：${task.name}`, `${task.description}。惡名約 +${writs.infamy[rank]}`,
          button(barred ?? '領令', stayWith({ type: 'takeWrit', id: task.id }), barred !== null))))),
      ...(writ ? [
        h('p', {}, `手上的魔令：${writTask(writ.task).name}。目標是${sectName(writ.sect)}的${writ.name}。${writTask(writ.task).description}。`),
        h('ul', {},
          ...writs.approaches.map((approach) => {
            const cost = approachCost(life, approach);
            const short = cost > life.stones;
            const rate = estimateWinRate(life, preyOf(life, writ, approach));
            const chance = approach.spotted ? `得手時${odds(rate)}；${percent(approach.spotted)} 機率被察覺，那時${odds(estimateWinRate(life, preyOf(life, writ, approach, true)))}`
              : `${odds(rate)}${approach.claimed ? `，${percent(approach.claimed)} 機率有人搶功` : ''}`;
            return row(approach.name, `費時${duration(writs.months)}${cost ? `，${cost} 靈石` : ''}。${approach.description}。${chance}`,
              button(short ? '靈石不足' : '動身', leaveWith({ type: 'pursueWrit', approach: approach.id }), short));
          }),
          row('退還魔令', `貢獻 -${writs.dropMerit}，可以另領一道，換個目標`, button('退還', stayWith({ type: 'dropWrit' })))),
      ] : []),
      ...fame,
    ];
  }

  /** 魔宗長老親自動手的事：獵名榜與血洗山門 */
  function raidSection(life: Life): Node[] {
    const { list, siege } = raidRules;
    const { marks } = life.raids;
    const wait = listWait(life);
    const rest = siegeWait(life);
    const first = siege.bouts[0]!;
    const rate = estimateWinRate(life, gatekeeper(life, { sect: rivalsOf(sectOf(life)!)[0]!.id, wins: 0, health: 1 }));
    return [
      h('h3', {}, '獵名榜'),
      h('p', { class: 'note' }, `榜上三名正派高手，由弱到強，每${chineseNumber(list.refreshYears)}年換一批。下手費時${duration(list.months)}，都是死鬥，敗則身死；得手必定結仇。${marks.length && wait ? `${duration(wait)}後換榜。` : ''}`),
      h('ul', {},
        ...(wait ? marks.flatMap((mark, index) => {
          const { name, months, stones, infamy, pill } = markTier(mark);
          const gear = mark.gear && byId(gearItems, mark.gear);
          const title = `${name}．${mark.name}`;
          if (mark.gone) return [row(title, `${sectName(mark.sect)}。名字已經劃去`)];
          return [
            row(title, `${sectName(mark.sect)}，${stageName(life.stage)}。得手得約${chineseNumber(months)}個月打坐的修為、${scaleStones(life, stones)} 靈石${gear ? `、${tierName(gear)}${slotName(gear.slot)}「${gear.name}」` : ''}${pill ? '、任何大境界都能用的破境丹藥一枚' : ''}，惡名 +${infamy}`),
            ...list.ways.map((way) => {
              const cost = wayCost(life, way);
              const odds = (spotted: boolean) => `約 ${percent(estimateWinRate(life, quarryOf(life, mark, way, spotted), ODDS_TRIALS))}`;
              return row(`　${way.name}`, `${cost ? `${cost} 靈石。` : ''}${way.description}。勝算${odds(false)}${way.spotted ? `；${percent(way.spotted)} 機率失手，那時${odds(true)}` : ''}`,
                button(cost > life.stones ? '靈石不足' : '下手', leaveWith({ type: 'pursueMark', index, way: way.id }), cost > life.stones));
            }),
          ];
        }) : [row('揭榜', '看看這十年，外頭有哪些名字值得劃掉', button('揭榜', stayWith({ type: 'postList' })))])),
      h('h3', {}, '血洗山門'),
      h('ul', {}, row('攻打正派別院', `費時${duration(siege.months)}，連打${chineseNumber(siege.bouts.length)}場，傷勢帶到下一場，每場之間回復 ${percent(siege.recover)} 氣血。打贏一場後可以帶著東西撤走，落敗則空手而回。打穿之後可選搬空庫房、奪走藏書或雞犬不留，惡名 +5 到 +22。那一宗十年內會更常找你。首戰${first.name}，勝算約 ${percent(rate)}`,
        button(rest ? `${duration(rest)}後可再去` : '點齊人手', leaveWith({ type: 'siege' }), rest > 0))),
    ];
  }

  /** 長老執掌的堂口 */
  function dutySection(life: Life): Node[] {
    const { duty } = life.sect!;
    const left = termLeft(life);
    const busy = duty?.dispatch ? '弟子未歸' : left ? `${duration(left)}後可改換` : null;
    const own = duty && hallOf(duty.hall);
    const stock = duty ? stockOf(life, duty) : 0;
    const away = dispatchLeft(life);
    return [
      h('h3', {}, own ? `執掌${own.name}` : '執掌堂口'),
      ...(own ? [h('p', { class: 'balance' }, own.cap ? h('span', {}, `${own.unit} `, h('strong', {}, String(tally(stock))), ` / ${own.cap}，`) : '', `聲望 ${life.sect!.renown}，靈石 ${life.stones}`)] : []),
      ...(influence(life) > 1 ? [h('p', { class: 'note' }, `你在門中說得上話，丹堂的份例與外務堂的靈石為平常的 ${percent(influence(life))}。`)] : []),
      h('ul', {},
        ...(own ? [row('論功折獻', `執掌堂口每年得 ${vaultRules.elder.dues.perYear} 貢獻，最多積${duration(vaultRules.elder.dues.capMonths)}。已積 ${duesOf(life).merit}`, button('領取', stayWith({ type: 'collectDues' }), !duesOf(life).merit))] : []),
        ...(own?.shares ?? []).map((share) => {
          const reason = whyCannotDraw(life, share);
          return row(share.label, describeShare(life, share.id), button(reason ?? `${share.cost} 份`, stayWith({ type: 'drawShare', id: share.id }), reason !== null));
        }),
        ...(own?.id === 'justice' ? [row('升堂審案', `費時${duration(own.judgeMonths!)}。${own.description}`, button(stock < 1 ? '無案可審' : '升堂', leaveWith({ type: 'judge' }), stock < 1))] : []),
        ...(own?.dispatches && away !== null ? [row(`${dispatchOf(duty!.dispatch!.id).label}`, away ? `弟子還在路上，${duration(away)}後回來` : '弟子已回到山門', button('聽取回報', stayWith({ type: 'collect' }), away > 0))] : []),
        ...(own?.dispatches && away === null ? own.dispatches.map((task) => row(task.label,
          `${duration(task.months)}後回來。靈石約 ${scaleStones(life, task.stones * influence(life))}，${percent(task.gearChance)} 機率帶回裝備，${percent(task.lossChance)} 機率有傷亡（靈石只剩四成，另扣貢獻與聲望）`,
          button('派遣', stayWith({ type: 'dispatch', id: task.id })))) : []),
        ...sectRules.duties.halls.filter(({ id }) => id !== duty?.hall).map((hall) => row(hall.name, hall.description,
          button(own ? busy ?? '改掌此堂' : '執掌', stayWith({ type: 'takeHall', hall: hall.id }), busy !== null)))),
    ];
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
  openDialog({ title: `${sect.name}．${name}`, className: 'loadout sect', body: [body], choices: [{ label: '關閉', primary: true }] });
}

/** 設施的一項用途：花費、效果與限制 */
function describeOption(life: Life, option: FacilityOption): string {
  const { effect } = option;
  const { months, merit } = costOf(life, option);
  const cost = [months && `費時${duration(months)}`, option.stones && `${scaleStones(life, option.stones)} 靈石`, merit && `${merit} 貢獻`].filter(Boolean).join('、');
  const left = usesLeft(life, option);
  const limit = left === null ? '' : `。${option.limit!.per === 'realm' ? '此大境界' : '這一世'}還可 ${left} 次`;
  return `${cost && `${cost}。`}${describeEffect(life, option, effect)}${limit}`;
}

function describeEffect(life: Life, option: FacilityOption, effect: FacilityEffect): string {
  switch (effect.type) {
    case 'temper': {
      const item = wornItem(life, effect.slot);
      return `裝備中的${effect.slot === 'sword' ? '劍' : '衣甲'}${item ? `「${item.name}」` : ''}所有加成變為 ${percent(effect.factor)}，維持${duration(effect.months)}，重複開鋒會重新計時`;
    }
    case 'herb': return `壽元 +${effect.years[realmIndex(life.stage)]} 年，貢獻 +${effect.merit}`;
    case 'antidote': return `得到一份清毒散，貢獻 +${effect.merit}。服下可化去 ${elixirRules.toxicity.antidote} 點丹毒，收在整備的物品欄（現有 ${life.training.antidotes} 份，最多 ${effect.max} 份）`;
    case 'mastery': return `裝備中的每門技法熟練度 +${Math.round(effect.points * boonFactor(life, 'masteryFactor'))}`;
    case 'fire': return `修為約增 ${whole(monthlyGain(life) * effect.gainMonths * balance.travel.gainByRealm[realmIndex(life.stage)]!)}。有 ${percent(effect.burnChance)} 機率經脈灼傷，等同經脈受損，須靜養一年`;
    case 'burden': return `修為為平常打坐的 ${percent(effect.sitFactor)}，這一世的氣血 +${percent(effect.hp)}、防禦 +${percent(effect.defense)}`;
    case 'swordInsight': return `有 ${percent(insightChance(life, option)!)} 機率有所悟，隨悟性提高：頓悟一種劍修天賦，或御劍追擊的機率 +${percent(effect.pursuit)}`;
    case 'lecture': return `修為約增 ${whole(monthlyGain(life) * effect.gainMonths)}，抵得上${duration(effect.gainMonths)}打坐`;
    case 'comprehend': return `有 ${percent(effect.chance)} 機率悟性 +1`;
    case 'vein': return `修為為平常打坐的 ${percent(effect.sitFactor)}，不算沉澱`;
    case 'retreat': return `修為為平常打坐的 ${percent(effect.sitFactor)}，坐滿即出關；此大境界的沉澱上限另加 ${percent(effect.settle)}`;
    case 'prison': return '與一名同階的正派俘虜死鬥，敗則此世終結。勝則奪走他一門與你靈根不同的技法，須主修本宗的無相心法才能施展。見到對手後仍可收手';
    case 'sacrifice': return `${effect.hp ? `這一世氣血上限永久 -${percent(effect.hp)}` : `壽元 -${effect.years} 年`}，貢獻 +${effect.merit}`;
  }
}

/** 目前從本宗設施練出的成果 */
function describeProgress(life: Life): string[] {
  const { tempered, insights } = life.training;
  return [
    ...tempered.map(({ id, monthsLeft }) => `「${byId(gearItems, id).name}」開鋒，尚餘${duration(monthsLeft)}。`),
    ...insights.map((id) => byId(swordInsights, id)).map((talent) => `已悟「${talent.name}」：${describePassive(talent.passive)}。`),
    ...(describeTraining(life).length ? [`這一世累積：${describeTraining(life).join('，')}。`] : []),
  ];
}

/** 秘傳的效果；技法與功法各有自己的說明 */
export function describeHeirloom({ skill, art, passive }: Heirloom): string {
  if (skill) return `技法。${describeSkill(byId(skills, skill))}`;
  if (art) return `功法。${byId(arts, art).description}`;
  return describePassive(passive!);
}

function describeShare(life: Life, id: string): string {
  switch (id) {
    case 'antidote': return `化去 ${elixirRules.toxicity.antidote} 點丹毒，收在整備的物品欄（現有 ${life.training.antidotes} 份）`;
    case 'elixir': return `${byId(elixirs, 'gather').description}，收在整備的物品欄`;
    case 'barrier': return '一枚往後突破用得上的丹藥';
    default: return `約 ${scaleStones(life, sectRules.duties.halls[0]!.shares!.find((share) => share.id === id)!.effects.reduce((sum, effect) => sum + (effect.type === 'stones' ? effect.value : 0), 0))} 靈石`;
  }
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
        : '入門後可領差事、學鎮派功法、登血擂。魔宗每十年要收一次血稅，而且只進不出，日後想離開只能叛門，並會遭到追殺。'),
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
      h('p', { class: 'warning' }, `叛門後會有${huntersFor(life)}批追兵找上門，每一戰都是死鬥。`),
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
