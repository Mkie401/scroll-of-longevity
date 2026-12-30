import { burnCost, canBreakthrough, pillBonus, previewBreakthrough, settledBonus, settlingMonthsLeft, settlingRate } from '../core/breakthrough';
import { boostedStats, clashDomains, clashSpirit } from '../core/battle';
import { domainOf } from '../core/domains';
import { activePairs, describeRelic } from '../core/relic-effects';
import { boonSum } from '../core/boons';
import { infamyName } from '../core/demonic';
import { canSeekRefuge, refugeCost } from '../core/discipline';
import { fillNames, foeName, isGuarded, nameOf } from '../core/circle';
import { spiritRatio } from '../core/late';
import { closedMonths, ruinedMonths } from '../core/late-rules';
import { choiceCost, describeAdventure, openChoices, whyCannotAfford } from '../core/adventure';
import { disguise, abodeRules, adventures, balance, byId, consequences, domains, elements, elixirs, endings, enemies, factionRules, laws, map, pills, ranks, relics, sects, texts, treasureRules, treasures, type Asking, type Domain, type Power, type Treasure } from '../core/data';
import { inAbode, whyCannotOpen } from '../core/abode';
import { COMPANION, hasCompanion, isDaoMate, hasScroll, unfoldScroll } from '../core/companion';
import { describePassive, slotName, STAT_NAMES, wornGear } from '../core/gear';
import { superbNote } from '../core/alchemy';
import { describePill, pillCount, pillFor, pillsFor, superbCount } from '../core/pills';
import { arenaFoe, arenaPause } from '../core/blood-arena';
import { canSitThrough, type Action } from '../core/game';
import { GOLDEN_STAGE, coreGradeFor, coreParts, sumOf } from '../core/golden-core';
import { demonWinRate } from '../core/inner-demon';
import { coreTable } from './outcome';
import { canEnterRealm } from '../core/expedition';
import {
  goldenCoreOf, isAtCap, isFull, naturalRoots, remainingMonths, requirementOf, rootName, sittingGain,
  traitsOf,
} from '../core/life';
import { canShed, dueSeal, powerChoice } from '../core/immortal';
import { offerCost } from '../core/physique';
import { MEDICINE, scaleStones } from '../core/rewards';
import { locationOf } from '../core/map';
import { describePrice, hasDoll } from '../core/pawn';
import { heldTreasures, lifesaverOf } from '../core/treasure';
import { canGraft, canRefine, treasureNote, treasureOptions } from '../core/treasure-offer';
import { paceOf, streakFactor } from '../core/pace';
import { realmIndex, stageName } from '../core/stages';
import type { Affliction, ArenaRun, Encounter, Life, LivingSave } from '../core/types';
import { activeTalents, playerFighter } from '../core/fighter';
import { probe } from '../core/divine-sense';
import { allied } from '../core/heaven-rules';
import { enemyFighter, escapeLoss, escapeUnsettles, estimateWinRate, forecast, canIntimidate, hearsBell, isCornered, isWaiting } from '../core/travel';
import { rankOf, sectAt, sectOf } from '../core/sect';
import { bountiesAt, bountyRule, payableAt } from '../core/town';
import { guardsOf, inTribulation, offersGuard, whyCannotGuard } from '../core/tribulation';
import { describeToxicity, efficacyOf, isTurbid, toxicityFrom } from '../core/toxicity';
import { abodeSummary, createAbode, openAbodeGate, openFacility } from './abode-view';
import { openGround, openSect, sectNote } from './sect-view';
import { facilityOf } from '../core/facility';
import { describeTraining, isHome, swordInsights } from '../core/training';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h } from './dom';
import { ageYears, chineseNumber, duration, percent, tally, whole, worldDate } from './format';
import { relicIcon } from './item-icon';
import { describeTreasure, treasureFact } from './treasure-text';
import { traceSeal } from './heaven-view';
import { legendFacts, legendName, legendNotice, legendsHere } from './legend-view';
import { openLoadout } from './loadout-view';
import { createGround } from './ground-view';
import { createSky, omen, restNote, shelterButtons, shelterCard, stormNotice, stormSeal } from './storm-view';
import { isClear, isDoomed } from '../core/storm-rules';
import { mustShelter, scarRest } from '../core/storm';
import { createMap } from './map-view';
import { originFacts } from './origin-view';
import { treeFacts, openPerkTree } from './perk-tree-view';
import { openCodex } from './codex-view';
import { openPlace, realmStatus } from './place-view';
import { openTown } from './town-view';
import { openPhysique, physiqueFacts } from './physique-view';
import { rootSpeed, rootTraits } from './root-text';
import type { Exploring } from './realm-parts';
import { defeatNote, fleeNote, isFatal, openRealmEntry, realmButtons, realmDanger, realmScene } from './realm-view';
import { describeEffects, skillLabel } from './skill-text';
import { lamplight } from '../core/voyage';
import { dimness, type Warden } from '../core/warden-rules';
import { signedPercent } from '../core/numbers';
import { disguiseButtons, gateName } from './disguise-view';
import { isDark, isHigh } from '../core/assembly';
import { assemblyAction, assemblyButtons, boutTitle, isScouted } from './assembly-view';
import { openTribulation, retreatName, tribulationButtons } from './tribulation-view';
import { crimeAction } from './crime-view';
import { themeButton } from './theme';

interface ActionButton {
  id: string;
  label: string;
  note: string;
  disabled?: boolean;
  primary?: boolean;
  onClick: () => void;
}

const facts = (rows: [string, string][]) =>
  h('dl', { class: 'facts' }, ...rows.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))));

/** 打坐與沉澱的兩個按鈕，時間隨境界而變，位置不變 */
const SITTING = ['sit1', 'sit12'];

/** 主畫面：中央是地圖，下方是對話與行動。骨架只建立一次，更新時替換各區內容。 */
export class LifeView {
  readonly element: HTMLElement;
  private readonly map = createMap((location) => {
    const save = this.context.currentSave();
    if (save.phase === 'life') openPlace(location, save, this.context);
  });
  private readonly ground = createGround((place) => openGround(this.context, place));
  private readonly abode = createAbode((id) => openFacility(this.context, id));
  private readonly sky = createSky();
  private readonly passage = h('button', { type: 'button', class: 'quick passage', onClick: () => this.pass() });
  /** 身在自家山門或洞府時，看的是內部還是各州地圖；換了地方或宗門就重設 */
  private inside = false;
  private home = '';
  private readonly character = h('section', { class: 'character', 'aria-label': '角色' });
  private readonly calendar = h('section', { class: 'calendar', 'aria-label': '時間與地點' });
  private readonly colophon = h('section', { class: 'colophon', 'aria-label': '修為' });
  private readonly scene = h('section', { class: 'realm', 'aria-label': '秘境與天劫' });
  private readonly encounter = h('section', { class: 'encounter', 'aria-live': 'polite', 'aria-label': '遇敵' });
  private readonly log = h('ol', { class: 'log', 'aria-live': 'polite' });
  private readonly dialogue = h('section', { class: 'dialogue', 'aria-live': 'polite', 'aria-label': '奇遇' });
  private readonly speaker = h('div', { class: 'speaker' });
  private readonly actions = h('div', { class: 'actions' });

  constructor(private readonly context: AppContext) {
    this.element = h(
      'main',
      { class: 'handscroll' },
      h('div', { class: 'painting' }, this.map.element, this.ground.element, this.abode.element, this.sky.element, this.passage, this.scene, this.character, this.calendar, this.colophon, this.encounter),
      h('div', { class: 'desk' }, this.speaker, this.log, this.dialogue, this.actions),
    );
  }

  update(save: LivingSave): void {
    const { life } = save;
    const focused = document.activeElement?.getAttribute('data-action');
    const required = requirementOf(life);
    const home = isHome(life) ? life.sect!.id : inAbode(life) ? ABODE : '';
    if (home !== this.home) this.inside = Boolean(home);
    this.home = home;
    this.map.update(save);
    if (home === ABODE) this.abode.update(life);
    else if (home) this.ground.update(save);
    this.renderScene(save);
    this.sky.update(life.delve ? null : life.storm);
    this.renderCharacter(save);
    this.renderCalendar(save);

    this.colophon.replaceChildren(
      h('h1', {}, stageName(life.stage)),
      h('p', {}, isAtCap(life) ? '大乘圓滿，劫雲已聚' : isFull(life) ? `修為已滿，沉澱 +${percent(settledBonus(life))}` : `每月約得 ${whole(sittingGain(life) * streakFactor(life))}`),
      h('div', { class: 'cultivation' }, h('b', {}, String(tally(life.cultivation))), h('span', {}, `/ ${tally(required)}`)),
    );

    const adventure = life.adventure ? byId(adventures, life.adventure) : null;
    const [speaker, role] = adventure ? [fillNames(life, adventure.speaker ?? adventure.name), (adventure.during === 'story' || adventure.during === 'sequel') && adventure.category === 'story' ? '故人' : adventure.during === 'crisis' ? '破局' : adventure.during === 'writ' ? '魔令目標' : adventure.during === 'captive' ? '敗在你手下' : adventure.during === 'siege' ? '血洗山門' : '奇遇'] : [life.name, standing(life)];
    this.speaker.replaceChildren(h('div', { class: 'portrait', 'aria-hidden': 'true' }, speaker.slice(0, 1)), h('b', {}, speaker), h('span', {}, role));
    const offer = life.treasureOffer?.map((id) => byId(treasures, id));
    const powers = powerChoice(life);
    const falling = mustShelter(life);
    this.dialogue.hidden = !adventure && !offer && !powers && !falling;
    this.log.hidden = !this.dialogue.hidden;
    this.dialogue.replaceChildren(...(adventure ? [h('h2', {}, adventure.name), ...describeAdventure(save, adventure).map((text) => h('p', {}, text))] : offer ? offerCards(life, offer) : powers ? powerCards(powers) : falling ? shelterCard(life) : []));
    this.log.replaceChildren(
      ...life.log.map((entry) => h('li', { class: entry.kind }, h('span', {}, ageYears(entry.age)), h('p', {}, entry.text))),
    );
    this.log.scrollTop = this.log.scrollHeight;

    const pause = arenaPause(life);
    this.encounter.hidden = !life.encounter && !pause;
    this.encounter.replaceChildren(...(life.encounter ? encounterCard(life, life.encounter) : pause ? arenaCard(life, pause) : []));

    this.actions.classList.toggle('facing', Boolean(life.encounter || life.adventure || life.delve || life.treasureOffer || powerChoice(life) || arenaPause(life) || falling));
    const buttons = this.actionButtons(save);
    this.actions.classList.toggle('crowded', buttons.length > 8);
    this.actions.replaceChildren(...buttons.map((button) =>
      h(
        'button',
        {
          type: 'button', 'data-action': button.id, disabled: button.disabled,
          class: button.primary ? 'action primary' : 'action', onClick: button.onClick,
        },
        h('b', {}, button.label),
        h('span', {}, button.note),
      )));
    if (focused) this.actions.querySelector<HTMLButtonElement>(`[data-action="${focused}"]`)?.focus();
  }

  private showMap(delving: boolean): void {
    this.map.element.hidden = delving || this.inside;
    this.ground.element.hidden = delving || !this.inside || this.home === ABODE;
    this.abode.element.hidden = delving || !this.inside || this.home !== ABODE;
    this.passage.hidden = delving || !this.home;
    this.passage.textContent = this.home === ABODE ? (this.inside ? '出洞看地圖' : '回洞府') : this.inside ? '下山看地圖' : '回宗門內';
  }

  private pass(): void {
    this.inside = !this.inside;
    this.showMap(false);
  }

  /** 秘境的畫面蓋過地圖；選擇後焦點移到新的選項，方便鍵盤操作 */
  private renderScene(save: LivingSave): void {
    const { life } = save;
    const { delve } = life;
    const focused = this.scene.contains(document.activeElement);
    this.scene.hidden = !delve;
    this.colophon.hidden = Boolean(delve);
    this.showMap(Boolean(delve));
    this.scene.dataset.realm = delve?.kind === 'disguise' ? 'assembly' : delve?.kind ?? '';
    this.scene.dataset.hour = delve?.kind === 'assembly' && isHigh(delve.group) && isDark(delve) ? 'night' : 'day';
    this.scene.dataset.danger = realmDanger(delve);
    const [art, ...rest] = delve ? realmScene(save, delve, (action) => () => this.context.dispatch(action)) : [];
    // 遠景留在原處，只換掉前面的內容，環境動效才不會每次行動都重來
    if (art && this.scene.firstChild === art) while (art.nextSibling) art.nextSibling.remove();
    else this.scene.replaceChildren(...(art ? [art] : []));
    this.scene.append(...rest);
    if (focused) this.scene.querySelector<HTMLButtonElement>('.realm-main button:not(:disabled)')?.focus();
  }

  private renderCharacter(save: LivingSave): void {
    const { life } = save;
    const stats = boostedStats(playerFighter(life));
    const { health = 1 } = playerFighter(life);
    const bar = (label: string, value: number, kind: string, ratio = 1) => {
      const fill = h('i', {});
      if (ratio < 1) fill.style.setProperty('--ratio', String(ratio));
      return h('div', { class: `bar ${kind}` }, h('span', {}, label), fill, h('span', {}, `${Math.round(value * ratio)} / ${value}`));
    };
    const quick = (label: string, onClick: () => void) =>
      h('button', { type: 'button', class: 'quick', onClick }, label);
    this.character.replaceChildren(
      h('div', { class: 'identity' }, h('b', {}, life.name), h('span', {}, rootName(life))),
      bar('氣血', stats.hp, 'hp', health),
      bar('靈力', stats.qi, 'qi'),
      h('p', { class: 'stones' }, h('span', {}, '靈石'), h('b', {}, String(life.stones))),
      h(
        'div',
        { class: 'quick-row' },
        quick('命格', () => this.showAttributes(life)),
        quick('年譜', () => this.showChronicle(life)),
        quick('圖鑑', () => openCodex(save)),
        quick('輪迴樹', () => openPerkTree(this.context)),
        quick('存檔', this.context.openSaveMenu),
        themeButton('quick'),
      ),
      ...(life.physiqueDraw ? [h('button', { type: 'button', class: 'quick awaken', onClick: () => openPhysique(this.context) }, '體質待覺醒')] : []),
      ...stormSeal(life),
      ...traceSeal(this.context, life),
      h('div', { class: 'afflictions' }, life.toxicity > 0 && h('span', { title: '服丹會累積丹毒，滿 40 藥效七折，滿 80 不能再服修為丹藥。打坐與靜養會慢慢化去' }, `丹毒 ${describeToxicity(life).split('：')[0]}`), ...life.afflictions.map((affliction) =>
        h('span', { title: byId(consequences, affliction.id).effect }, describeAffliction(affliction)))),
    );
  }

  private renderCalendar({ life, worldMonths }: LivingSave): void {
    this.calendar.replaceChildren(
      h('span', {}, worldDate(worldMonths)),
      h('span', {}, locationOf(life).name),
      h(
        'span',
        { class: life.lifespanWarned ? 'lifespan short' : 'lifespan' },
        `${ageYears(life.ageMonths)}，壽元尚餘${duration(remainingMonths(life))}`,
      ),
    );
  }

  private actionButtons(save: LivingSave): ActionButton[] {
    const { life } = save;
    const run = (action: Action) => () => this.context.dispatch(action);
    const prepare: ActionButton = {
      id: 'loadout', label: '整備', note: '裝備與技法', onClick: () => openLoadout(this.context),
    };
    const powers = powerChoice(life);
    if (powers) return [...powers.map(({ id, name }) => ({ id, label: name, note: '選定後這一世不能更改', onClick: run({ type: 'choosePower', id }) })), prepare];
    if (life.treasureOffer) {
      return [
        ...life.treasureOffer.map((id) => byId(treasures, id)).flatMap((item): ActionButton[] => {
          const options = treasureOptions(life, item);
          const label = options && !item.imprint && naturalRoots(life).length === 1 ? '淬成天靈根' : null;
          if (!options) return [{ id: item.id, label: `取${item.name}`, note: canRefine(life, item) ? '淬成天靈根' : item.graft && !canGraft(life, item) ? `化作${item.body!.name}` : item.graft ? '附生靈根' : '收下', onClick: run({ type: 'claimTreasure', id: item.id }) }];
          if (!options.length) return [{ id: item.id, label: `取${item.name}`, note: '現在用不上', disabled: true, onClick: () => undefined }];
          return options.map((option) => ({ id: `${item.id}-${option.id}`, label: item.name, note: label ?? (item.imprint ? `刻入${option.name}` : `洗去${option.name}靈根`), onClick: run({ type: 'claimTreasure', id: item.id, option: option.id }) }));
        }),
        prepare,
        { id: 'leaveTreasure', label: '都不取', note: '空手離開', onClick: run({ type: 'claimTreasure', id: null }) },
      ];
    }
    if (life.adventure) {
      return openChoices(save, byId(adventures, life.adventure)).map(({ choice, index }) => {
        const cost = choiceCost(save, choice);
        const obstacle = whyCannotAfford(save, choice);
        const price = [cost && `${cost} 靈石`, describePrice(choice.price ?? {}), obstacle === '靈石不足' ? '不足' : obstacle].filter(Boolean).join('，');
        return {
          id: `choice${index}`, label: fillNames(life, choice.label), disabled: obstacle !== null,
          note: [price, choice.hint, choice.outcomes.some(({ spirit }) => spirit) && `如今是同階的 ${percent(spiritRatio(life))}`].filter(Boolean).join('，'), onClick: run({ type: 'choose', index }),
        };
      });
    }
    const pause = arenaPause(life);
    if (pause) return [...arenaButtons(pause, run), prepare];
    if (life.encounter) {
      const { deadly, kind } = life.encounter;
      const bout = kind === 'tournament' || kind === 'quota' || kind === 'assembly';
      const loss = escapeLoss(life);
      const flee = hearsBell(life) ? '鈴聲先響，不付代價' : [loss ? `損失修為 ${percent(loss)}` : '不損修為', escapeUnsettles(life) && '心神不寧'].filter(Boolean).join('，');
      const delve = expeditionOf(life);
      const cowed = canIntimidate(life, life.encounter);
      return [
        ...(cowed ? [{ id: 'intimidate', label: '釋放威壓', note: '不戰而退敵，不費時日', primary: true, onClick: run({ type: 'intimidate' }) }] : []),
        { id: 'fight', label: '迎戰', note: deadly ? '敗則此世終結' : delve ? defeatNote(life, delve) : bout || kind === 'lesson' ? '點到為止，敗亦無傷' : kind === 'arena' ? '敗則失去彩頭，經脈受損' : kind === 'enforcer' ? '敗則受傷，血稅加倍' : kind === 'siege' ? '敗則受傷，空手而回' : kind === 'elder' ? '點到為止，敗則失去押注' : '敗則受傷損修為', primary: !cowed, onClick: run({ type: 'fight' }) },
        ...(deadly && boonSum(life, 'burnLifespan') ? [{ id: 'burn', label: '燃壽迎戰', note: `耗壽元${duration(burnCost(life))}，全屬性 +${percent(balance.burnLifespan.stats)}`, onClick: run({ type: 'fight', burn: true }) }] : []),
        ...(offerCost(life) === null ? [] : [{ id: 'offer', label: '燃命決戰', note: `獻壽元${duration(offerCost(life)!)}，勝算約 ${percent(estimateWinRate(life, life.encounter, undefined, true))}`, onClick: run({ type: 'fight', offer: true }) }]),
        prepare,
        ...(canSeekRefuge(life) ? [{ id: 'refuge', label: '退回山門', note: refugeCost(life) > life.sect!.merit ? `須 ${refugeCost(life)} 貢獻，不足` : `耗 ${refugeCost(life)} 貢獻，追殺就此中斷`, disabled: refugeCost(life) > life.sect!.merit, onClick: run({ type: 'refuge' }) }] : []),
        isCornered(life) ? { id: 'avoid', label: bout ? '認輸' : '逃離', note: bout ? '身子太重，退不下臺' : '身子太重，躲不開', disabled: true, onClick: () => undefined }
        : kind === 'usurper' ? { id: 'avoid', label: '讓位', note: '性命無虞，降一階', onClick: run({ type: 'avoid' }) }
        : kind === 'writClaim' ? { id: 'avoid', label: '讓給他', note: '魔令作廢，得少許貢獻', onClick: run({ type: 'avoid' }) }
        : kind === 'enforcer' ? { id: 'avoid', label: '低頭', note: '血稅加倍收走，不動手', onClick: run({ type: 'avoid' }) }
        : kind === 'arena' ? { id: 'avoid', label: '棄戰', note: life.sect!.arena!.wins ? '彩頭歸對手，人無傷' : '這一屆不再登臺', onClick: run({ type: 'avoid' }) }
        : kind === 'siege' ? { id: 'avoid', label: '撤走', note: '空手退走，人無傷', onClick: run({ type: 'avoid' }) }
        : kind === 'breakout' ? { id: 'avoid', label: '翻牆逃走', note: `${life.delve?.kind === 'disguise' && life.delve.job ? '丟下贓物，' : ''}折損修為 ${percent(disguise.dropLoss)}`, onClick: run({ type: 'avoid' }) }
        : isWaiting(life.encounter) || kind === 'scourge' ? { id: 'avoid', label: '暫退', note: '尚未動手，沒有損失', onClick: run({ type: 'avoid' }) }
        : life.encounter.sequel && !deadly ? { id: 'avoid', label: '認輸', note: '過幾招便罷手，算是敗了', onClick: run({ type: 'avoid' }) }
        : { id: 'avoid', label: kind === 'prison' ? '收手' : deadly ? '逃離' : bout ? '認輸' : '避開', note: delve ? fleeNote(life, delve) : kind === 'prison' ? '沒有損失' : deadly ? flee : kind === 'assembly' ? '就此止步' : bout ? '以目前名次結算' : '沒有損失', onClick: run({ type: 'avoid' }) },
      ];
    }
    if (mustShelter(life)) return [...shelterButtons(life, run), prepare];
    const exploring = expeditionOf(life);
    if (exploring) return [...realmButtons(life, exploring, run), prepare];
    if (life.delve?.kind === 'assembly') return [...assemblyButtons(save, life.delve, run), prepare];
    if (life.delve?.kind === 'disguise') return [...disguiseButtons(save, life.delve, run), prepare];
    if (inTribulation(life)) return life.delve.deciding ? [] : [...tribulationButtons(this.context, life, run), prepare];
    if (life.delve?.kind === 'cave') {
      const next = map.secretRealm.floors[life.delve.floor + 1];
      return [
        ...(next ? [{ id: 'delve', label: `深入${next.name}`, note: next.deadly ? '守關者強橫，敗則葬身' : '敗則受傷退出', primary: true, onClick: run({ type: 'explore', index: 0 }) }] : []),
        prepare,
        { id: 'leaveRealm', label: '離開秘境', note: '帶著所得離去', onClick: run({ type: 'leaveRealm' }) },
      ];
    }
    const location = locationOf(life);
    const sect = sectAt(location.id);
    const pace = paceOf(life);
    const facility = isHome(life) ? facilityOf(life) : null;
    const explore: ActionButton = sect
      ? { id: 'sect', label: isHome(life) ? '宗門大殿' : sect.name, note: sectNote(save, sect), onClick: () => openSect(this.context) }
      : location.kind === 'secretRealm'
      ? {
        id: 'delve', label: '入秘境', note: realmStatus(life, location),
        disabled: !canEnterRealm(life, location.id), onClick: () => openRealmEntry(save, this.context),
      }
      : { id: 'travel', label: pace.travel.label, note: `${pace.realm ? `${pace.travel.months} 個月` : duration(pace.travel.months)}${omen(life, pace.travel.months)}`, onClick: run({ type: 'travel' }) };
    const full = isFull(life);
    const settling = settlingMonthsLeft(life);
    const monthsToFull = Math.ceil((requirementOf(life) - life.cultivation) / (sittingGain(life) * streakFactor(life)));
    const settleNote = (months: number) =>
      `成功率 +${percent(Math.min(months, settling) * settlingRate(life))}`;
    const sitting: ActionButton[] = full && settling > 0
      ? [
        ...pace.settle.map((months, i) => ({ id: SITTING[i]!, label: `沉澱${months === 1 ? '一月' : months < 12 ? `${chineseNumber(months)}月` : duration(months)}`, note: `${settleNote(months)}${omen(life, months)}`, onClick: run({ type: 'sit', months }) })),
        { id: 'sitFull', label: '沉澱至極', note: `${duration(settling)}，+${percent(settling * settlingRate(life))}${omen(life, settling)}`, onClick: run({ type: 'sitUntilFull' }) },
      ]
      : [
        ...pace.sit.map(({ months, label }, i) => ({ id: SITTING[i]!, label, note: `${pace.realm ? `${months} 個月` : duration(months)}${full ? '' : omen(life, months)}`, disabled: full, onClick: run({ type: 'sit', months }) })),
        { id: 'sitFull', label: '坐至瓶頸', note: full ? (isAtCap(life) ? '修為已滿' : '沉澱已極') : canSitThrough(life) ? `${roughly(monthsToFull)}${omen(life, monthsToFull)}` : '一點靈明點滿解鎖', disabled: full || !canSitThrough(life), onClick: run({ type: 'sitUntilFull' }) },
      ];
    const done = isAtCap(life);
    const seal = dueSeal(life);
    const buttons: ActionButton[] = [
      ...(done ? [] : sitting),
      { id: 'rest', label: '靜養', note: restNote(life, Math.max(balance.rest.months, scarRest(life))), onClick: run({ type: 'rest' }) },
      explore,
      ...(facility ? [{ id: 'facility', label: facility.name, note: life.sect!.rank < facility.minRank ? `${ranks[facility.minRank]!.name}可用` : '本宗獨有', onClick: () => openGround(this.context, 'facility') }] : []),
      ...(inAbode(life) ? [{ id: 'furnace', label: '丹房', note: life.abode!.furnace ? '煉丹' : '尚未修建', onClick: () => openFacility(this.context, 'furnace') }]
        : location.id === abodeRules.site && life.stage >= abodeRules.openStage ? [{ id: 'abode', label: '開闢洞府', note: whyCannotOpen(life) ?? '跨世保留', onClick: () => openAbodeGate(this.context) }] : []),
      ...assemblyAction(save, this.context),
      ...(location.kind === 'market' ? [{ id: 'shop', label: '坊市', note: closedMonths(life, location.id) ? `${duration(closedMonths(life, location.id))}後${ruinedMonths(life, location.id) ? '重開' : '才讓你進'}` : payableAt(life).length ? '有賞可領' : '消息與懸賞', disabled: closedMonths(life, location.id) > 0, onClick: () => openTown(this.context) }] : []),
      ...bountiesAt(life).slice(0, 1).map(({ bounty, index }): ActionButton => ({
        id: 'bounty', label: bountyRule(bounty.kind).act, primary: true, onClick: run({ type: 'pursueBounty', index }),
        note: bounty.kind === 'escort' ? '把箱子交給收貨的人' : bounty.enemyId ? `${byId(enemies, bounty.enemyId).name}，${stageName(bounty.stage)}` : `打聽${bounty.name}的下落`,
      })),
      ...(offersGuard(life, 'array') ? [{ id: 'guard', label: '避雷陣盤', note: whyCannotGuard(life, 'array') ?? '籌備護道', onClick: () => openPlace(location, save, this.context) }] : []),
      ...(legendsHere(life).length ? [{ id: 'legend', label: '強敵', note: legendsHere(life).map((legend) => legendName(legend, save.meta)).join('、'), onClick: () => openPlace(location, save, this.context) }] : []),
      ...(seal ? [{ id: 'scourge', label: '引下天罰', note: `勝則解開${seal.name}`, primary: isFull(life), onClick: run({ type: 'summonScourge' }) }] : []),
      ...crimeAction(this.context, life),
      prepare,
    ];
    if (done) {
      buttons.push(
        { id: 'tribulation', label: '引動天劫', note: seal ? '須先勝過天罰' : guardsOf(life).length ? '護道已備' : '尚無護道', primary: !seal, disabled: Boolean(seal), onClick: () => openTribulation(save, this.context) },
        { id: 'retire', label: '封山不渡', note: `以《${retreatName(life)}》作結`, onClick: () => this.confirmRetire(life) },
        { id: 'end', label: '閉門終老', note: '靜候壽元耗盡', onClick: run({ type: 'awaitEnd' }) },
      );
      return buttons;
    }
    const ready = canBreakthrough(life);
    buttons.push({
      id: 'breakthrough', label: '突破', primary: ready, disabled: !ready,
      note: ready ? `${pillsFor(life.stage + 1).some(({ id }) => pillCount(life, id)) && !traitsOf(life).noPills ? '有丹可服' : '成功率'} ${percent(previewBreakthrough(life).rate)}` : isFull(life) ? '須先勝過天罰' : '修為未滿',
      onClick: () => this.confirmBreakthrough(life),
    });
    buttons.push({ id: 'retire', label: '歸隱', note: '結束這一世', onClick: () => this.confirmRetire(life) });
    return buttons;
  }

  private confirmBreakthrough(life: Life): void {
    const held = pillsFor(life.stage + 1).filter(({ id }) => pillCount(life, id) > 0 && !traitsOf(life).noPills);
    const body = h('div', { class: 'slip-body' });
    let taking: string | undefined;
    let burning = false;
    const again = (selector: string) => {
      render();
      body.querySelector<HTMLButtonElement>(selector)?.focus();
    };
    const render = () => body.replaceChildren(...this.breakthroughDetails(life, taking, burning), ...(held.length === 0
        ? [h('p', { class: 'note' }, traitsOf(life).noPills ? '這副體質服什麼丹藥都沒有用。' : `身上沒有${pillFor(life.stage + 1).name}。秘境、奇遇與宗門都有機會得到，洞府的丹房也能煉。`)]
        : held.map((pill) => h('div', { class: 'dose' },
          h('button', { type: 'button', class: 'button', 'data-pill': pill.id, 'aria-pressed': String(taking === pill.id), onClick: () => {
            taking = taking === pill.id ? undefined : pill.id;
            again(`[data-pill="${pill.id}"]`);
          } }, taking === pill.id ? `已備妥${pill.name}` : `服用${pill.name}`),
          h('span', { class: 'note' }, `成功率 +${percent(pillBonus(life, pill))}，${superbCount(life, pill.id) ? '極品，不留丹毒' : `丹毒 +${Math.ceil(toxicityFrom(life, pill.toxicity))}`}${pill.lifespanCost ? `，折去剩餘壽元的 ${percent(pill.lifespanCost)}` : ''}，現有 ${pillCount(life, pill.id)} 枚，不論成敗都會用掉`)))), ...(boonSum(life, 'burnLifespan') ? [h('div', { class: 'dose burn' },
      h('button', { type: 'button', class: 'button', 'aria-pressed': String(burning), onClick: () => {
        burning = !burning;
        again('.burn button');
      } }, burning ? '已決意燃壽' : '燃壽搏命'),
      h('span', { class: 'note' }, `耗去壽元${duration(burnCost(life))}，成功率 +${percent(balance.burnLifespan.breakthroughBonus)}`))] : []));
    render();
    openDialog({
      title: `衝擊${stageName(life.stage + 1)}`,
      className: 'breakthrough',
      body: [body],
      choices: [
        { label: '閉關突破', primary: true, onChoose: () => this.context.dispatch({ type: 'breakthrough', ...(taking && { pill: taking }), ...(burning && { burn: true }) }) },
        { label: '再等等' },
      ],
    });
  }

  /** 結丹評分的預估，心魔戰要打完才知道 */
  private corePreview(life: Life, pill?: string): Node[] {
    const parts = coreParts(life, pill !== undefined);
    const { least, best } = balance.goldenCore.demon;
    const [low, high] = [least, best].map((demon) => coreGradeFor(sumOf(parts) + demon).name.slice(0, 2));
    return [
      h('p', { class: 'effect' }, `結丹評分 ${sumOf(parts)}，心魔戰再加 ${least} 至 ${best}，可結成${low === high ? low : `${low}至${high}`}金丹`),
      coreTable(parts),
      h('p', { class: 'note' }, `品級在元嬰後影響全屬性與修為，每沉澱 ${balance.goldenCore.settling.months} 個月算一次。`),
    ];
  }
  private breakthroughDetails(life: Life, pill?: string, burning = false): Node[] {
    const preview = previewBreakthrough(life, pill, burning);
    const { light, medium, severe } = preview.severity;
    const [minMonths, maxMonths] = preview.months;
    return [
      h('p', { class: 'rate' }, h('span', {}, '成功率'), h('b', {}, percent(preview.rate))),
      facts([
        ['構成', preview.factors.map((f, i) => `${f.label} ${i && f.value >= 0 ? '+' : ''}${percent(f.value)}`).join('，')],
        ...(preview.major ? [['心魔戰', `勝算約 ${percent(demonWinRate(life))}，心境愈高愈有把握，落敗即突破失敗`] as [string, string]] : []),
        ['閉關', `${duration(minMonths)}至${duration(maxMonths)}`],
        ['失敗', `損失修為 ${percent(preview.loss[0])} 至 ${percent(preview.loss[1])}，心境減一`],
        ['後果', `輕度 ${percent(light)}，中度 ${percent(medium)}，重度 ${percent(severe)}`],
      ]),
      ...(preview.targetStage === GOLDEN_STAGE ? this.corePreview(life, pill) : []),
      h('p', { class: 'note' }, `圓滿後繼續打坐可沉澱根基，提高這一次的成功率，最高 ${percent(balance.breakthrough.maxRate[preview.major ? 'major' : 'minor'])}。`),
      ...(life.abode && !inAbode(life) ? [h('p', { class: 'note' }, '洞府的靜室與聚靈陣，要人在洞府裡突破才有作用。')] : []),
      ...(isTurbid(life) ? [h('p', { class: 'warning' }, `體內丹毒 ${Math.ceil(life.toxicity)}，丹藥只剩 ${percent(efficacyOf(life))} 藥效，失敗時也更容易走火入魔。`)] : []),
      ...(severe > 0 ? [h('p', { class: 'warning' }, '重度後果不可逆，最壞會身死道消。')] : []),
      ...(life.storm && preview.major ? [isClear(life) ? h('p', { class: 'note' }, '現在是天青，閉關途中不會落雷。出關時，雲已經聚了三層。')
        : life.storm.cloud > 0 ? h('p', { class: 'warning' }, isDoomed(life) ? '頂著雲閉關，雷必定落在關中。身上已有三道焦痕，再中一道必死。' : '頂著雲閉關，雷必定落在關中，身上會多一道焦痕。落過雷、天青的時候再閉關就沒有這一道。')
          : h('p', { class: 'note' }, '頭上暫時無雲。出關時，雲已經聚了三層。')] : []),
      ...(preview.lifespanRisk ? [h('p', { class: 'warning' }, '壽元所剩無幾，可能在閉關途中耗盡。')] : []),
    ];
  }

  private confirmRetire(life: Life): void {
    const sealing = life.stage >= byId(endings, 'sealMountain').minStage!;
    openDialog({
      title: sealing ? '封山不渡' : '歸隱',
      body: [h('p', {}, sealing ? `從此不問天劫，這一世就此結束，以《${retreatName(life)}》結算。` : '放下修行，這一世就此結束並結算。晚年歸隱與半途而廢，結局並不相同。')],
      choices: [
        { label: '繼續修行', primary: true },
        { label: sealing ? '封山' : '就此歸隱', onChoose: () => this.context.dispatch({ type: 'retire' }) },
      ],
    });
  }

  private showAttributes(life: Life): void {
    const stats = boostedStats(playerFighter(life));
    openDialog({
      title: '命格',
      body: [
        facts([
          ...originFacts(life),
          ['靈根', [rootName(life), rootSpeed(life), rootTraits(life)].filter(Boolean).join('，')],
          ...(life.physique ? physiqueFacts(life) : []),
          ['悟性', `${life.attributes.insight}，影響修練速度與突破`],
          ['心境', `${life.attributes.mood}，影響突破，靜養最多回復到 ${Math.min(balance.attributeMax, life.birthMood + balance.rest.moodCapAboveBirth)}`],
          ['運氣', `${life.attributes.luck}，影響修為起伏、戰鬥發揮與遊歷際遇`],
          ['戰鬥', `攻擊 ${stats.attack}，防禦 ${stats.defense}，速度 ${stats.speed}，神識 ${stats.spirit}`],
          ['身份', standing(life)],
          ...(isDaoMate(life) ? [['道侶', `${COMPANION}，${hasCompanion(life) ? '還能替你擋下一次突破失敗的中重度後果或死鬥落敗' : '已經替你擋過一次劫難'}`] as [string, string]] : []),
          ...(hasScroll(life) ? [['定界殘圖', texts.chengyun.scrollHeld] as [string, string]] : []),
          ...(life.infamy ? [['惡名', `${life.infamy}，${infamyName(life)}`] as [string, string]] : []),
          ...(life.feuds.length ? [['仇家', life.feuds.map(({ sect, name }) => `${byId(sects, sect).name}${name}`).join('、')] as [string, string]] : []),
          ...(goldenCoreOf(life) ? [['金丹', `${goldenCoreOf(life)!.name}，元嬰後修為為 ${percent(goldenCoreOf(life)!.cultivation)}，全屬性為 ${percent(goldenCoreOf(life)!.combat)}`] as [string, string]] : []),
          ...activeTalents(life).map((t): [string, string] => ['天賦', `${t.name}，${describePassive(t.passive)}`]),
          ...wornGear(life).map((item): [string, string] => {
            const edge = life.training.tempered.find(({ id }) => id === item.id);
            return [slotName(item.slot), `${item.name}${edge ? `（開鋒，尚餘${duration(edge.monthsLeft)}）` : ''}，${describePassive(item.passive)}`];
          }),
          ...life.training.insights.map((id) => byId(swordInsights, id)).map((t): [string, string] => ['頓悟', `${t.name}，${describePassive(t.passive)}`]),
          ...(describeTraining(life).length ? [['修練', describeTraining(life).join('，')] as [string, string]] : []),
          ...pills.filter((pill) => pillCount(life, pill.id)).map((pill): [string, string] => ['丹藥', `${pill.name} ${pillCount(life, pill.id)} 枚${superbNote(life, pill.id)}，${describePill(pill)}`]),
          ...elixirs.filter(({ id }) => life.medicines.includes(id)).map(({ id, name, description }): [string, string] => ['丹藥', `${name} ${life.medicines.filter((held) => held === id).length} 枚${superbNote(life, id)}，${description}`]),
          ...(life.recipes.length ? [['丹方', life.recipes.map((id) => byId<{ id: string; name: string }>([...pills, ...elixirs], id).name).join('、')] as [string, string]] : []),
          ...(life.ingredients ? [['靈材', `${life.ingredients} 份，開爐煉丹時可以加入`] as [string, string]] : []),
          ...(life.toxicity > 0 ? [['丹毒', describeToxicity(life)] as [string, string]] : []),
          ...(life.abode ? [['洞府', abodeSummary(life.abode)] as [string, string]] : []),
          ...(life.flags.includes(MEDICINE) ? [['丹藥', '醫者的療傷丹，下次在戰鬥或奇遇中受傷時自動服下，免去傷勢'] as [string, string]] : []),
          ...heldTreasures(life).map((item): [string, string] => ['異寶', `${item.name}，${treasureFact(life, item)}`]),
          ...life.relics.map((id) => byId(relics, id)).map((relic): [string, string] => ['飾品', `${relic.name}，${describeRelic(relic, life.relicState.past)}`]),
          ...activePairs(life).map((pair): [string, string] => ['成對', `${pair.name}，${pair.description}`]),
          ...treeFacts(life),
          ...legendFacts(life),
          ...life.afflictions.map((a): [string, string] => {
            const data = byId(consequences, a.id);
            return [data.name, `${data.effect}${data.crippled ? `。${data.crippled.boon.name}：${describePassive(data.crippled.boon.passive)}` : ''}`];
          }),
        ]),
      ],
      choices: [{ label: '關閉', primary: true }],
    });
  }

  private showChronicle(life: Life): void {
    openDialog({
      title: '年譜',
      body: [h('ol', { class: 'chronicle' }, ...life.chronicle.map((entry) =>
        h('li', { class: entry.kind }, h('span', {}, ageYears(entry.age)), h('p', {}, entry.text))))],
      choices: [{ label: '關閉', primary: true }],
    });
  }
}

/** 洞府內部以這個名字與各宗門區分 */
const ABODE = 'abode';

/** 秘境最深處的異寶，擇一收下 */
const offerCards = (life: Life, offer: Treasure[]): Node[] => [
  h('h2', {}, offer.length > 1 ? '秘境異寶，只能取走一件' : '秘境異寶'),
  // 先看得到每件的用處，來歷放在後面
  h('div', { class: 'offer' }, ...offer.map((item) => {
    const note = treasureNote(life, item);
    return h('section', {}, relicIcon(item), h('p', {}, h('b', {}, item.name), item.graft && !canGraft(life, item) ? ' ' : ` ${describeTreasure(item)}。`, ...(note ? [h('span', { class: 'note' }, `${note}。`)] : [])));
  }), ...(offer.some(({ imprint }) => imprint) ? laws.map(({ id, name }) => h('p', { class: 'note' }, `${name}：${treasureRules.imprints[id]}。`)) : [])),
  ...offer.map(({ lore }) => h('p', { class: 'note' }, lore)),
];

/** 解開封印後，二選一的仙人能力 */
const powerCards = (powers: Power[]): Node[] => [
  h('h2', {}, '封印已解，取回一種仙人之能'),
  h('div', { class: 'offer' }, ...powers.map(({ name, description }) => h('section', {}, h('p', {}, h('b', {}, name), ` ${description}。`)))),
];

/** 十年以上只說整年，按鈕才放得下 */
const roughly = (months: number): string => `約${duration(months >= 120 ? Math.round(months / 12) * 12 : months)}`;

/** 有資源與行囊的秘境；雲夢古洞的行動與遇敵另外處理 */
const expeditionOf = ({ delve }: Life): Exploring | null => (delve && delve.kind !== 'cave' && delve.kind !== 'tribulation' && delve.kind !== 'assembly' && delve.kind !== 'disguise' ? delve : null);

/** 散修，或宗門與階級 */
function standing(life: Life): string {
  if (life.sect) return `${sectOf(life)!.name} ${rankOf(life)!.name}`;
  return life.pursuit ? '叛門之人' : '散修';
}

const ENCOUNTER_TITLES = { war: '宗門戰爭', tournament: '宗門大比', leaving: '離宗比試', pursuit: '宗門追兵', heirloom: '秘傳試煉', prison: '萬法牢獄', quota: '秘境名額', blood: '血鬥奪位', usurper: '有人奪位', writ: '魔令', writClaim: '同門搶功', feud: '仇家尋仇', boss: '道標強敵', tribulation: '天劫', arena: '血擂', tithe: '抓人抵稅', enforcer: '抗稅', scourge: '天罰', assembly: '天衍論道會', breakout: '殺出城去', elder: '隱世老祖', hunt: '上古兇獸', remnant: '渡劫殘魂', crime: '作惡', quarry: '獵名榜', siege: '血洗山門', bounty: '懸賞', lesson: '壓低境界比試' } as const;

/** 血擂上勝了一場：碗裡有什麼，再打下去有幾分把握 */
function arenaCard(life: Life, pause: ArenaRun): Node[] {
  const rate = estimateWinRate(life, arenaFoe(life, pause));
  const { wins, fallen, merit, months } = pause;
  return [
    h('p', { class: 'note' }, `血擂，已勝${chineseNumber(wins)}場`),
    h('h2', {}, fallen ? `${fallen}倒在臺上` : '臺角的碗'),
    h('p', {}, `碗裡的彩頭：貢獻 ${merit}，靈石 ${scaleStones(life, pause.stones)}，抵${chineseNumber(Math.round(months))}個月打坐的修為。`),
    h('p', { class: 'note' }, `你還剩 ${percent(pause.health)} 氣血。`),
    ...(wins < factionRules.arena.strengths.length
      ? [h('p', { class: 'odds' }, h('span', {}, '下一場'), h('b', {}, oddsWord(rate)), h('span', {}, `約 ${percent(rate)}`))] : []),
  ];
}

function arenaButtons({ wins, fallen }: ArenaRun, run: (action: Action) => () => void): ActionButton[] {
  const { spare, cripple, strengths } = factionRules.arena;
  const last = wins === strengths.length;
  if (fallen) {
    return [
      { id: 'spare', label: '饒他', note: last ? '不添惡名，端碗下臺' : `下一場前多回復 ${percent(spare.recover)} 氣血`, primary: true, onClick: run({ type: 'arenaFate', way: 'spare' }) },
      { id: 'cripple', label: '廢他', note: `奪他的彩頭，惡名 +${cripple.infamy}，可能結仇`, onClick: run({ type: 'arenaFate', way: 'cripple' }) },
    ];
  }
  return [
    { id: 'arenaLeave', label: '收手', note: '帶走碗裡的全部彩頭', primary: true, onClick: run({ type: 'arenaLeave' }) },
    { id: 'arenaNext', label: '再戰', note: '下一個對手更強，敗則全失', onClick: run({ type: 'arenaNext' }) },
  ];
}

function encounterCard(life: Life, encounter: Encounter): Node[] {
  const enemy = byId(enemies, encounter.enemyId);
  const odds = forecast(life, encounter);
  const rate = odds.win;
  const delve = expeditionOf(life);
  return [
    ...(life.delve?.kind === 'cave' ? [h('p', { class: 'note' }, `秘境第${['一', '二', '三'][life.delve.floor]}層，${map.secretRealm.floors[life.delve.floor]?.name}`)] : []),
    ...(encounter.kind ? [h('p', { class: 'note' }, `${ENCOUNTER_TITLES[encounter.kind]}${life.tournament === null ? '' : `，第${['一', '二', '三'][life.tournament]}場`}${encounter.kind === 'arena' ? `，第${chineseNumber(life.sect!.arena!.wins + 1)}場` : ''}${life.delve?.kind === 'assembly' ? `，${boutTitle(life.delve)}` : ''}${life.delve?.kind === 'disguise' ? `，${gateName(life.delve)}` : ''}`)] : []),
    h('h2', {}, foeName(life, encounter, enemy.name)),
    h('p', {}, `${stageName(encounter.stage)}，${byId(elements, enemy.element).name}屬性`),
    h('p', { class: 'odds' }, h('span', {}, '勝算'), h('b', {}, oddsWord(rate)), h('span', {}, `約 ${percent(rate)}`)),
    ...(encounter.deadly
      ? [h('p', { class: 'warning' }, '這是一場死鬥，戰敗這一世會直接結束。')]
      : []),
    ...stormNotice(life, encounter, odds),
    ...legendNotice(life, encounter),
    ...fieldNotice(life, encounter),
    ...(enemy.asking ? [askingNotice(enemy.asking)] : []),
    ...(enemy.warden ? [wardenNotice(life, enemy.warden)] : []),
    ...(boonSum(life, 'foresight') ? [foresight(life, encounter)] : isScouted(life.delve) ? [foresight(life, encounter, '摸底')] : []),
    ...(realmIndex(life.stage) >= balance.divineSense.realm ? [divineSense(life, encounter)] : []),
    ...(delve && !encounter.deadly && isFatal(delve) ? [h('p', { class: 'warning' }, '燈火所剩無幾，戰敗會使燈火耗盡，這一世會直接結束。')] : []),
    ...(encounter.foeHealth && encounter.foeHealth < 1 ? [h('p', { class: 'note' }, `${encounter.kind === 'assembly' ? '你摸清了他的路數，開場便佔先' : encounter.kind === 'hunt' ? '上次的傷還在' : '偷襲得手'}，對手只剩 ${percent(encounter.foeHealth)} 氣血。`)] : []),
    ...(encounter.ownHealth && encounter.ownHealth < 1 ? [h('p', { class: 'warning' }, `${encounter.kind === 'arena' || encounter.kind === 'hunt' || encounter.kind === 'siege' ? '帶著上一場的傷' : '行蹤被察覺'}，你以 ${percent(encounter.ownHealth)} 氣血應戰。`)] : []),
    ...(encounter.kind === 'scourge' ? [h('p', { class: 'note' }, '它衝著這副身子而來。落敗時，誰也替不了你。')]
      : encounter.deadly && encounter.kind !== 'tribulation' && canShed(life) ? [h('p', { class: 'note' }, '落敗時，你會留下一副軀殼脫身，這個大境界只有一次。')]
      : encounter.deadly && encounter.kind !== 'tribulation' && hasDoll(life) ? [h('p', { class: 'note' }, '懷中的替死木偶微微發燙。落敗時，它會替你死一次。')]
      : encounter.deadly && !life.delve && allied(life)
      ? [h('p', { class: 'note' }, '柳青禾的信符還在懷中，落敗時可保住性命一次。')]
      : encounter.deadly && !life.delve && isGuarded(life) ? [h('p', { class: 'note' }, `落敗時，師父${nameOf(life, 'mentor')}會出手保住你的性命。`)]
      : encounter.deadly && !life.delve && hasCompanion(life) ? [h('p', { class: 'note' }, `落敗時，${COMPANION}會展開素絹保住你的性命一次。`)]
      : encounter.deadly && encounter.kind !== 'tribulation' && lifesaverOf(life) ? [h('p', { class: 'note' }, '黃粱枕還在懷中，落敗時可保住性命一次。')] : []),
  ];
}

/** 敵方所持的領域與殘界法則。這些擺在明處，神識不如人也看得見，才來得及回整備頁換招 */
function fieldNotice(life: Life, encounter: Encounter): Node[] {
  const [own, foe] = [domainOf(life), encounter.domain && byId(domains, encounter.domain)];
  const rules = [...(foe ? [{ ...foe, kind: '領域' }] : []), ...(encounter.laws ?? []).map((id) => ({ ...byId(laws, id), kind: '法則' }))];
  if (!rules.length && !own) return [];
  const scroll = unfoldScroll(life, encounter);
  return [h('div', { class: 'foresight field-notice' },
    h('b', {}, rules.length ? '此地規則' : '領域'),
    ...(rules.length ? [h('ul', {}, ...rules.map(({ name, kind, description }) => h('li', {}, h('b', {}, `${kind}．${name}`), description)))] : []),
    ...(scroll ? [h('p', { class: 'note' }, texts.chengyun.scrollReady.replace('{}', `「${scroll.erased}」`))] : []),
    ...(own ? [h('p', { class: 'note' }, clashNote(life, scroll ? { ...encounter, domain: scroll.field.domain } : encounter, own))] : []))];
}

/** 問天人的打法同樣擺在明處，才來得及整備 */
const askingNotice = ({ every, below, haste, answer }: Asking): HTMLElement => h('div', { class: 'foresight field-notice' },
  h('b', {}, '他的路數'),
  h('ul', {},
    h('li', {}, h('b', {}, '問天'), `每${chineseNumber(every)}回合停手一次，下一次出手便是「${answer.name}」：${describeEffects(answer)}`),
    h('li', {}, h('b', {}, '死心'), `氣血低於 ${percent(below)} 後不再問天，技法冷卻與速度一回合快過一回合，至多${chineseNumber(haste.max)}層`)),
  h('p', { class: 'note' }, '施放條件「敵方起勢」會把問天那一刻算在內。'));

/** 秘境最深處三位守關者的打法，與可以怎麼應付 */
function wardenNotice(life: Life, { phantom, slumber, snuff }: Warden): HTMLElement {
  const rules: [name: string, text: string][] = [];
  const tips: string[] = [];
  if (phantom) {
    rules.push(['幻影', `打在幻影上的攻擊有 ${percent(phantom.elude)} 會落空`], ['真身', `每${phantom.every === 2 ? '兩' : chineseNumber(phantom.every)}回合現形一次，這時受到的攻擊傷害 ${signedPercent(phantom.bare)}`]);
    tips.push('把最重的技法設成「敵方起勢」，就會留到真身現形才出手。已經落在他身上的燃燒與中毒不分虛實，照樣見效。');
  }
  if (slumber) {
    rules.push(['沉睡', `前${chineseNumber(slumber.rounds)}回合不會出手，受到的攻擊傷害 -${percent(slumber.guard)}`], ['驚醒', `睡著時失去 ${percent(slumber.stir)} 氣血就會提早醒來`], ['夢醒', `醒來先出一招「${slumber.blow.name}」：${describeEffects(slumber.blow)}`]);
    tips.push(`趁他沒醒先佈好護身、召喚物與增益，把「${slumber.blow.name}」擋下來。燃燒與中毒不受減傷影響，但也會驚醒他。`);
  }
  if (snuff) {
    rules.push(['滅燈', `每${chineseNumber(snuff.every)}回合吹滅你的燈，那一回合你的攻擊有 ${percent(dimness(snuff, lamplight(life)))} 會落空`]);
    tips.push(`剩下的燈火愈多，落空的機會愈小，滿燈時只有 ${percent(dimness(snuff, 1))}。以神識施展的攻擊不靠眼睛，不受影響。`);
  }
  return h('div', { class: 'foresight field-notice' },
    h('b', {}, '他的路數'),
    h('ul', {}, ...rules.map(([name, text]) => h('li', {}, h('b', {}, name), text))),
    ...tips.map((tip) => h('p', { class: 'note' }, tip)));
}

/** 自己的領域開場時會怎樣 */
function clashNote(life: Life, encounter: Encounter, own: Domain): string {
  const { domain } = encounter;
  if (!domain) return `你將展開${own.name}：${own.description}。`;
  if (domain === own.id) return `你與對方同持${own.name}，開場只算一座。`;
  const spiritOf = (fighter: Parameters<typeof boostedStats>[0]) => clashSpirit(boostedStats(fighter).spirit, fighter.passives);
  const { crushedBy } = clashDomains({ domain: own.id, spirit: spiritOf(playerFighter(life)) }, { domain, spirit: spiritOf(enemyFighter(encounter)) });
  return crushedBy === 'player' ? `你的神識足以壓碎對方領域，只會展開${own.name}：${own.description}。`
    : crushedBy === 'enemy' ? `對方神識遠勝於你，你的${own.name}會被壓碎。`
      : `雙方神識相近，你的${own.name}將與之並立：${own.description}。`;
}

/** 化神後的神識探查：神識夠強，才看得清他的底細 */
function divineSense(life: Life, encounter: Encounter): HTMLElement {
  const { clear, skills, passives, element, strongest } = probe(life, encounter);
  if (!clear) {
    return h('div', { class: 'foresight sensed' }, h('b', {}, '神識探查'), h('p', { class: 'note' }, '對方神識晦暗，未能窺盡底細。'),
      h('p', {}, `只辨得出${byId(elements, element).name}屬性的氣息${strongest ? `，與一門「${strongest.name}」` : ''}。`));
  }
  return h('div', { class: 'foresight sensed' }, h('b', {}, '神識探查'),
    h('p', { class: 'note' }, '由上而下，便是他出手時的先後。可先整備，再決定迎戰。'),
    h('ol', {}, ...skills.map(({ skill, level, condition }) =>
      h('li', {}, h('b', {}, `${skill.name}．${level}`), h('span', { class: 'when' }, condition), describeEffects(skill)))),
    h('p', {}, h('b', {}, '根基'), passives.length ? passives.map(describePassive).join('，') : '沒有特別的倚仗'));
}

/** 天機之子看得見的底細：雙方屬性，與對手會使的技法 */
function foresight(life: Life, encounter: Encounter, title = '天機'): HTMLElement {
  const foe = enemyFighter(encounter);
  const [own, other] = [boostedStats(playerFighter(life)), boostedStats(foe)];
  return h('div', { class: 'foresight' },
    h('table', {},
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, title), ...FORESEEN.map((id) => h('th', { scope: 'col' }, STAT_NAMES[id])))),
      h('tbody', {}, ...([['你', own], ['對手', other]] as const).map(([name, stats]) =>
        h('tr', {}, h('th', { scope: 'row' }, name), ...FORESEEN.map((id) => h('td', {}, String(stats[id]))))))),
    h('ul', {}, ...foe.skills.map((skill) => h('li', {}, h('b', {}, skillLabel(skill)), describeEffects(skill)))));
}
const FORESEEN = ['hp', 'attack', 'defense', 'speed', 'spirit'] as const;

function oddsWord(rate: number): string {
  if (rate >= 0.9) return '勝券在握';
  if (rate >= 0.65) return '略占上風';
  if (rate >= 0.4) return '難分高下';
  if (rate >= 0.15) return '凶多吉少';
  return '九死一生';
}

function describeAffliction(affliction: Affliction): string {
  const { name } = byId(consequences, affliction.id);
  if (affliction.restMonthsLeft !== undefined) return `${name}，需靜養${duration(affliction.restMonthsLeft)}`;
  if (affliction.monthsLeft !== undefined) return `${name}，尚餘${duration(affliction.monthsLeft)}`;
  return name;
}
