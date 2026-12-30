import { improveAbode, openAbode } from './abode';
import { brew, takeMedicine } from './alchemy';
import { createLife } from './birth';
import { begin, chooseOption, meetAdventure, meetFate, type Story } from './adventure';
import { beatAt } from './characters';
import { seclusionNote } from './companion';
import { noteAchievements } from './achievements';
import { emptyCollection, recordCollection } from './collection';
import { circleOf, mentorOf } from './circle';
import { stirCircle, visit } from './circle-story';
import { boonFactor, boonSum } from './boons';
import { attemptBreakthrough, settlingMonthsLeft, type BreakthroughOutcome } from './breakthrough';
import { challengeBoss } from './bosses';
import { balance, byId, immortal, missions, texts, type LawId } from './data';
import { wear } from './gear';
import { seekHeirloom } from './heirloom';
import { chooseSecondDomain } from './domains';
import { choosePower, powerChoice, powerOf, summonScourge } from './immortal';
import { addChronicle, addLog, clampAttribute, isAtCap, isFull, isRootless } from './life';
import { keepName, meetThunder, openVein, setStance } from './heaven';
import { mark } from './keepsake';
import { challengeLegend, embedCore } from './legends';
import { swapSoul } from './urn';
import { paceOf, streakFactor } from './pace';
import { applyEffects } from './rewards';
import { chooseArtBranch } from './arts';
import { chooseMasteryBranch, recast } from './mastery';
import { destineOrigin } from './origins';
import { toggleScenario, unlockPerk, unlockScenario } from './perks';
import { choosePhysique, redrawPhysiques } from './physique';
import { copySkill, setCompass, toggleRelic } from './relics';
import { relicSum } from './relic-effects';
import { enterRealm, explore, kindleLamp, leaveRealm } from './expedition';
import { Rng } from './rng';
import { applyFacility } from './facility';
import { joinSect, promote } from './sect';
import { collectDispatch, collectDues, drawShare, judge, sendDisciples, takeHall } from './duty';
import { contendQuota, doMission, donate, enterTournament, exchange, leaveSect, type LeavingWay } from './sect-hall';
import { attendAssembly, heraldAssembly } from './assembly';
import { enterTrial } from './sect-trial';
import { challenge, dropWrit, pursueWrit, takeWrit } from './demonic';
import { drawStipend, seekRefuge } from './discipline';
import { arenaPause, continueArena, decideFallen, enterArena, leaveArena, type ArenaFate } from './blood-arena';
import { collectTithe, payTithe, type TitheWay } from './tithe';
import { commit } from './crime';
import { postList, pursueMark, startSiege } from './raids';
import { settle } from './settlement';
import { realmIndex, realmOf } from './stages';
import type { BattleResult } from './fighter';
import { avoidEncounter, buy, equip, fightEncounter, hearsBell, intimidateEncounter, learnSomething, luckFactor, moveTo, travel } from './travel';
import { claimBounty, dropBounty, hearGossip, pursueBounty, takeBounty, tendTown } from './town';
import { buyCurio, buyIntel, sellGear, tradeAway } from './town-trade';
import { claimTreasure } from './treasure-offer';
import { advanceMonth } from './time';
import { chooseFinal, faceTribulation, inTribulation, prepareGuard, startTribulation, useBreach, withdrawTribulation } from './tribulation';
import type { AbodeFacilityId, Acquaintance, BreachWay, CircleRole, DeathCause, FinalChoice, GearSlot, GuardWay, HallId, Keepsake, Life, LivingSave, Loadout, Save, Stake, Stance } from './types';
import { bequeath, bequeathGear, claimSignature, reclaimBequest, redeem, reshuffle, stockVault } from './vault';
import { borrowRegalia } from './regalia';
import { takeAntidote } from './toxicity';
import { chooseHeirArt } from './wild';
import { chooseRoute } from './perks';

export type Action =
  | { type: 'reincarnate' }
  | { type: 'choosePhysique'; id: string }
  | { type: 'redrawPhysique' }
  | { type: 'unlockPerk'; id: string }
  | { type: 'unlockScenario'; id: string }
  /** 下一世要不要開啟這個情境 */
  | { type: 'toggleScenario'; id: string }
  /** 下一世要不要帶上這件飾品 */
  | { type: 'toggleRelic'; id: string }
  /** 以輪迴點指定下一世的特殊出身，再選一次則取消 */
  | { type: 'destineOrigin'; id: string }
  /** 下一世要帶上的野外功法；空字串為不帶 */
  | { type: 'chooseHeirArt'; id: string }
  | { type: 'chooseRoute'; id: string }
  /** 結算時在一件東西上刻印記 */
  | { type: 'mark'; keepsake: Keepsake }
  | { type: 'rename'; name: string }
  | { type: 'sit'; months: number }
  | { type: 'sitUntilFull' }
  | { type: 'rest' }
  | { type: 'breakthrough'; pill?: string; burn?: boolean }
  | { type: 'travel' }
  | { type: 'move'; to: string }
  | { type: 'choose'; index: number }
  /** 進入秘境；出海前可多帶幾罐燈油 */
  | { type: 'delve'; oil?: number }
  /** 進入本宗的宗門秘境 */
  | { type: 'trial' }
  /** 赴天衍論道會 */
  | { type: 'assembly'; guest?: boolean }
  | { type: 'explore'; index: number }
  | { type: 'kindle' }
  | { type: 'leaveRealm' }
  /** 秘境最深處的異寶擇一收下；id 為 null 是都不取，option 是要洗去的靈根或刻入的法則 */
  | { type: 'claimTreasure'; id: string | null; option?: string }
  | { type: 'buy'; id: string }
  /** 茶館打聽消息；揭榜、放棄、到當地辦事與回城領賞，index 是榜文的次序 */
  | { type: 'gossip' }
  | { type: 'takeBounty'; index: number }
  | { type: 'dropBounty'; index: number }
  | { type: 'pursueBounty'; index: number }
  | { type: 'claimBounty'; index: number }
  /** 賣裝備、買舊貨攤上的東西、買秘境的情報，與以物易物 */
  | { type: 'sellGear'; id: string }
  | { type: 'buyCurio'; index: number }
  | { type: 'buyIntel'; id: string }
  | { type: 'tradeAway'; index: number; id: string }
  | { type: 'joinSect'; id: string }
  | { type: 'mission'; id: string }
  | { type: 'donate' }
  | { type: 'exchange'; id: string }
  | { type: 'promote' }
  /** 宗門寶庫：兌換架上第幾件（鑄器帖另選部位）、請執事換一批、換獨特寶物、取回前世刻下的裝備 */
  | { type: 'redeem'; index: number; slot?: GearSlot }
  | { type: 'reshuffle' }
  | { type: 'claimSignature' }
  | { type: 'reclaimBequest' }
  /** 長老：領堂口的貢獻、請出鎮宗之寶、把功勞與一件裝備刻進祖師堂 */
  | { type: 'collectDues' }
  | { type: 'borrowRegalia'; id: string }
  | { type: 'bequeath' }
  | { type: 'bequeathGear'; id: string }
  | { type: 'tournament' }
  /** 求取自家宗門的秘傳 */
  | { type: 'seekHeirloom' }
  /** 使用宗門的專屬設施，或依宗風獻祭 */
  | { type: 'useFacility'; option: string }
  /** 探望師門三人組的其中一位 */
  | { type: 'visit'; who: CircleRole }
  /** 真傳爭奪秘境名額 */
  | { type: 'quota' }
  /** 長老執掌堂口，以及各堂口的事務 */
  | { type: 'takeHall'; hall: HallId }
  | { type: 'drawShare'; id: string }
  | { type: 'judge' }
  | { type: 'dispatch'; id: string }
  | { type: 'collect' }
  /** 魔道：血鬥奪位，以及領取、執行與退還魔令 */
  | { type: 'challenge' }
  | { type: 'takeWrit'; id: string }
  | { type: 'pursueWrit'; approach: string }
  | { type: 'dropWrit' }
  /** 正派：領月俸，被追殺時退回山門 */
  | { type: 'stipend' }
  /** 魔道：登上血擂、處置倒下的人、再戰或收手 */
  | { type: 'arena' }
  | { type: 'arenaFate'; way: ArenaFate }
  | { type: 'arenaNext' }
  | { type: 'arenaLeave' }
  /** 魔道：繳血稅或抗稅；長老改為收帳 */
  | { type: 'tithe'; way: TitheWay }
  | { type: 'collectTithe' }
  /** 魔道：在所在地作惡 */
  | { type: 'crime'; id: string }
  /** 魔宗長老：揭獵名榜、下手，以及攻打山門 */
  | { type: 'postList' }
  | { type: 'pursueMark'; index: number; way: string }
  | { type: 'siege' }
  | { type: 'refuge' }
  | { type: 'openAbode' }
  | { type: 'improveAbode'; facility: AbodeFacilityId }
  /** 在丹房開一爐，可加一份靈材 */
  | { type: 'brew'; recipe: string; ingredient?: boolean }
  | { type: 'takeMedicine'; id: string }
  | { type: 'takeAntidote' }
  | { type: 'leaveSect'; way: LeavingWay }
  | { type: 'fight'; burn?: boolean; /** 獻出壽元，發動祭命道體的神通 */ offer?: boolean }
  | { type: 'avoid' }
  /** 以威壓逼退低一個大境界以上的敵人 */
  | { type: 'intimidate' }
  /** 向此地的道標強敵登門挑戰 */
  | { type: 'challengeBoss'; id: string }
  /** 找上隱世老祖、兇獸或殘魂；老祖要押注，女冠還要借走一門技法 */
  | { type: 'challengeLegend'; id: string; stake?: Stake; lent?: string }
  /** 把獸核嵌進裝備，嵌下就取不出來 */
  | { type: 'swapSoul' }
  | { type: 'embedCore'; core: string; gear: string }
  /** 斂息、張揚，或回到平常；替舊識留名；在洞府多養一道靈脈 */
  | { type: 'setStance'; stance: Stance | null }
  | { type: 'keepName'; who: Acquaintance }
  | { type: 'openVein' }
  /** 渡劫時用掉一處破綻；撥動輪次要選定先行的法則 */
  | { type: 'useBreach'; way: BreachWay; first?: LawId }
  /** 仙體引下頭頂的天罰 */
  | { type: 'summonScourge' }
  /** 解開封印後，二選一取回仙人能力 */
  | { type: 'choosePower'; id: string }
  /** 雙域的第二座領域 */
  | { type: 'chooseSecondDomain'; id: string }
  | { type: 'equip'; loadout: Loadout }
  /** 五重的技法二選一參悟化境 */
  | { type: 'chooseMasteryBranch'; skillId: string; branchId: string }
  | { type: 'chooseArtBranch'; artId: string; branchId: string }
  /** 化境重參：抹去一門技法的化境，或一門鎮派功法的道統 */
  | { type: 'recast'; target: 'skill' | 'art'; id: string }
  /** 引路羅盤要找哪一類奇遇；null 為不指定 */
  | { type: 'setCompass'; category: string | null }
  /** 把落敗對手的一門技法抄進無字玉簡 */
  | { type: 'copySkill'; id: string }
  | { type: 'wear'; slot: GearSlot; id: string | null }
  /** 大乘期籌備護道底蘊 */
  | { type: 'prepareGuard'; way: GuardWay }
  /** 大乘圓滿，引動天劫 */
  | { type: 'startTribulation' }
  /** 迎戰眼前這一劫；可燃壽，也可發動祭命道體的神通 */
  | { type: 'advanceTribulation'; burn?: boolean; offer?: boolean }
  /** 第三劫前自斬修為，退回人間 */
  | { type: 'withdrawTribulation' }
  /** 斷橋前擇定終局 */
  | { type: 'chooseFinalEnding'; id: FinalChoice }
  | { type: 'awaitEnd' }
  | { type: 'retire' }
  | { type: 'nextLife' };

export interface ActionResult {
  save: Save;
  outcome?: BreakthroughOutcome;
  battle?: BattleResult;
  story?: Story;
}

/** 遇敵、奇遇與秘境中也能做的事 */
const ANYTIME: Action['type'][] = ['equip', 'chooseMasteryBranch', 'chooseArtBranch', 'recast', 'wear', 'embedCore', 'swapSoul', 'setCompass', 'copySkill', 'rename', 'choosePhysique', 'redrawPhysique', 'choosePower', 'chooseSecondDomain'];

export const NAME_MAX = 8;

export function newSave(seed: number): Save {
  return {
    version: 42,
    rng: seed | 0,
    worldMonths: 0,
    phase: 'birth',
    meta: {
      points: 0,
      lives: 0,
      achievements: [],
      rootRealms: [],
      originCounts: {},
      endingsSeen: [],
      severeSeen: [],
      timesSlain: 0,
      upgrades: {},
      scenarios: [],
      scenariosOn: [],
      adventuresSeen: [],
      sectsJoined: [],
      relics: [],
      equipped: [],
      purse: 0,
      slip: null,
      marked: null,
      destined: null,
      lastSkill: null,
      clues: [],
      pages: [],
      echoes: [],
      lastCause: null,
      keptByPainter: null,
      abode: null,
      highestStageReached: 0,
      unlockedWildArts: [],
      unlockedWildSkills: [],
      tribulationSeen: false,
      heirArt: null,
      route: null,
      lineage: null,
      lastRecipes: [],
      pastNames: [],
      treasureMisses: 0,
      immortalMisses: 0,
      collection: emptyCollection(),
      past: null,
      bequest: null,
    },
  };
}

/** 唯一改變遊戲狀態的入口：不修改傳入的存檔，回傳新的存檔。 */
export function act(current: Save, action: Action): ActionResult {
  const save = structuredClone(current);
  const rng = new Rng(save.rng);
  const result = apply(save, rng, action);
  result.save.rng = rng.state;
  // 每次行動後都記一遍，之後用掉、賣掉或失去的也留在圖鑑裡
  if (result.save.phase === 'life') {
    heraldAssembly(result.save);
    stockVault(result.save);
    tendTown(result.save);
    recordCollection(result.save.meta, result.save.life);
    noteAchievements(result.save.meta, result.save.life);
  }
  return result;
}

function apply(save: Save, rng: Rng, action: Action): ActionResult {
  const { version, worldMonths, meta } = save;
  const base = { version, rng: save.rng, worldMonths, meta };

  // 輪迴樹跨世保留，任何階段都能調整，下次投胎時生效
  if (action.type === 'unlockPerk' || action.type === 'unlockScenario' || action.type === 'toggleScenario' || action.type === 'toggleRelic' || action.type === 'destineOrigin' || action.type === 'chooseHeirArt' || action.type === 'chooseRoute') {
    ({ unlockPerk, unlockScenario, toggleScenario, toggleRelic, destineOrigin, chooseHeirArt, chooseRoute })[action.type](meta, action.id);
    return { save };
  }
  if (action.type === 'mark') {
    if (save.phase !== 'settlement') throw new Error('結算時才能刻下印記');
    mark(meta, save.settlement, action.keepsake);
    return { save };
  }
  if (action.type === 'reincarnate') {
    if (save.phase !== 'birth') throw new Error('現在不能投胎');
    return { save: { ...base, phase: 'life', life: createLife(rng, meta) } };
  }
  if (action.type === 'nextLife') {
    if (save.phase !== 'settlement') throw new Error('這一世尚未結束');
    return { save: { ...base, phase: 'birth' } };
  }
  if (save.phase !== 'life') throw new Error('目前沒有進行中的一世');

  const { life } = save;
  if (life.encounter && !['fight', 'avoid', 'intimidate', 'refuge', ...ANYTIME].includes(action.type)) {
    throw new Error('敵人當前，須先決定迎戰或避開');
  }
  if (arenaPause(life) && !['arenaFate', 'arenaNext', 'arenaLeave', ...ANYTIME].includes(action.type)) throw new Error('人還在血臺上，須先決定再戰或收手');
  if (life.adventure && !['choose', ...ANYTIME].includes(action.type)) throw new Error('奇遇當前，須先做出選擇');
  if (powerChoice(life) && !ANYTIME.includes(action.type)) throw new Error('封印剛解，須先選定取回的能力');
  if (life.treasureOffer && !['claimTreasure', ...ANYTIME].includes(action.type)) throw new Error('異寶當前，須先取捨');
  if (inTribulation(life) && !['advanceTribulation', 'useBreach', 'withdrawTribulation', 'chooseFinalEnding', ...ANYTIME].includes(action.type)) {
    throw new Error('天劫當前，沒有別的事可做');
  }
  if (life.delve && !inTribulation(life) && !life.encounter && !life.adventure && !['explore', 'kindle', 'leaveRealm', ...ANYTIME].includes(action.type)) {
    throw new Error('身在秘境，須先決定深入或離開');
  }
  switch (action.type) {
    case 'equip':
      equip(life, action.loadout);
      return { save };
    case 'chooseArtBranch':
      chooseArtBranch(life, action.artId, action.branchId);
      return { save };
    case 'recast':
      recast(life, action.target, action.id);
      return { save };
    case 'chooseMasteryBranch':
      chooseMasteryBranch(life, action.skillId, action.branchId);
      return { save };
    case 'choosePhysique':
      choosePhysique(life, action.id, meta);
      return { save };
    case 'redrawPhysique':
      redrawPhysiques(life, meta, rng);
      return { save };
    case 'setCompass':
      setCompass(life, action.category);
      return { save };
    case 'copySkill':
      copySkill(life, action.id);
      return { save };
    case 'wear':
      wear(life, action.slot, action.id);
      return { save };
    case 'travel': {
      const wasFull = isFull(life);
      const { died, story } = travel(save, rng);
      if (died) return end(save, 'lifespan');
      if (!wasFull) announceFull(life);
      return { save, story };
    }
    case 'choose': {
      const wasFull = isFull(life);
      const { died, story } = chooseOption(save, rng, action.index);
      if (died) return { ...end(save, 'lifespan'), story };
      if (!wasFull) announceFull(life);
      greetMentor(save, rng);
      return { save, story };
    }
    case 'move': {
      const wasFull = isFull(life);
      if (moveTo(save, rng, action.to)) return end(save, 'lifespan');
      if (!wasFull) announceFull(life);
      const beat = beatAt(save);
      return { save, story: beat ? begin(save, rng, beat) : stirCircle(save, rng, 1) };
    }
    case 'challengeBoss':
      challengeBoss(save, action.id);
      return { save };
    case 'challengeLegend':
      challengeLegend(save, action.id, action);
      return { save };
    case 'swapSoul':
      swapSoul(life);
      return { save };
    case 'embedCore':
      embedCore(life, action.core, action.gear);
      return { save };
    case 'setStance':
      setStance(life, action.stance);
      return { save };
    case 'keepName':
      keepName(life, action.who);
      return { save };
    case 'openVein':
      openVein(life);
      return { save };
    case 'useBreach':
      useBreach(life, action.way, action.first);
      return { save };
    case 'choosePower':
      choosePower(life, action.id);
      return { save };
    case 'chooseSecondDomain':
      chooseSecondDomain(life, action.id);
      return { save };
    case 'summonScourge':
      summonScourge(life);
      return { save };
    case 'delve': {
      const { died, story } = enterRealm(save, rng, action.oil);
      return died ? end(save, 'lifespan') : { save, story };
    }
    case 'explore': {
      const wasFull = isFull(life);
      const { died, story } = explore(save, rng, action.index);
      if (died) return end(save, 'secretRealm');
      if (!wasFull) announceFull(life);
      return { save, story };
    }
    case 'assembly': {
      const wasFull = isFull(life);
      const { died, story } = attendAssembly(save, rng, action.guest);
      if (died) return end(save, 'lifespan');
      if (!wasFull) announceFull(life);
      return { save, story };
    }
    case 'trial':
      return enterTrial(save, rng) ? end(save, 'lifespan') : { save };
    case 'kindle':
      kindleLamp(save);
      return { save };
    case 'leaveRealm': {
      const wasFull = isFull(life);
      leaveRealm(save, rng);
      if (!wasFull) announceFull(life);
      return { save };
    }
    case 'claimTreasure':
      return { save, story: claimTreasure(save, action.id, action.option) };
    case 'buy': {
      const wasFull = isFull(life);
      const story = buy(save, rng, action.id);
      if (!wasFull) announceFull(life);
      return { save, story };
    }
    case 'gossip':
      hearGossip(save, rng);
      return { save };
    case 'takeBounty':
      takeBounty(life, action.index);
      return { save };
    case 'dropBounty':
      dropBounty(life, action.index);
      return { save };
    case 'sellGear':
      sellGear(life, action.id);
      return { save };
    case 'buyIntel':
      buyIntel(life, action.id);
      return { save };
    case 'pursueBounty':
    case 'claimBounty':
    case 'buyCurio':
    case 'tradeAway': {
      const wasFull = isFull(life);
      if (action.type === 'pursueBounty') {
        if (pursueBounty(save, rng, action.index)) return end(save, 'lifespan');
      } else if (action.type === 'claimBounty') claimBounty(save, rng, action.index);
      else if (action.type === 'buyCurio') buyCurio(save, rng, action.index);
      else tradeAway(save, rng, action.index, action.id);
      if (!wasFull) announceFull(life);
      return { save };
    }
    case 'joinSect':
      joinSect(life, meta, action.id, rng);
      return { save };
    case 'mission': {
      const wasFull = isFull(life);
      const { died, story } = doMission(save, rng, action.id);
      if (died) return end(save, 'lifespan');
      if (!wasFull) announceFull(life);
      return { save, story: story ?? stirCircle(save, rng, byId(missions, action.id).months) };
    }
    case 'donate':
      donate(life);
      return { save };
    case 'exchange': {
      const wasFull = isFull(life);
      exchange(save, rng, action.id);
      if (!wasFull) announceFull(life);
      return { save };
    }
    case 'redeem':
      redeem(save, rng, action.index, action.slot);
      return { save };
    case 'reshuffle':
      reshuffle(save, rng);
      return { save };
    case 'claimSignature':
      claimSignature(life);
      return { save };
    case 'reclaimBequest':
      reclaimBequest(life);
      return { save };
    case 'collectDues':
      collectDues(life);
      return { save };
    case 'borrowRegalia':
      borrowRegalia(life, action.id);
      return { save };
    case 'bequeath':
      bequeath(life);
      return { save };
    case 'bequeathGear':
      bequeathGear(life, action.id);
      return { save };
    case 'promote':
      promote(life, rng);
      return { save, story: stirCircle(save, rng, 0) };
    case 'tournament':
      enterTournament(save);
      return { save };
    case 'seekHeirloom': {
      const wasFull = isFull(life);
      const { died, story } = seekHeirloom(save, rng);
      if (died) return end(save, 'lifespan');
      if (!wasFull) announceFull(life);
      return { save, story };
    }
    case 'useFacility': {
      const wasFull = isFull(life);
      const before = life.ageMonths;
      if (applyFacility(save, rng, action.option)) return end(save, 'lifespan');
      if (!wasFull) announceFull(life);
      return { save, story: stirCircle(save, rng, life.ageMonths - before) };
    }
    case 'visit': {
      const wasFull = isFull(life);
      const before = life.ageMonths;
      if (visit(save, rng, action.who)) return end(save, 'lifespan');
      if (!wasFull) announceFull(life);
      return { save, story: stirCircle(save, rng, life.ageMonths - before) };
    }
    case 'quota':
      contendQuota(save);
      return { save };
    case 'takeHall':
      takeHall(life, action.hall);
      return { save };
    case 'drawShare': {
      const wasFull = isFull(life);
      drawShare(save, rng, action.id);
      if (!wasFull) announceFull(life);
      return { save };
    }
    case 'judge': {
      const { died, story } = judge(save, rng);
      return died ? end(save, 'lifespan') : { save, story };
    }
    case 'dispatch':
      sendDisciples(life, action.id);
      return { save };
    case 'collect':
      collectDispatch(save, rng);
      return { save };
    case 'challenge':
      challenge(life, rng);
      return { save };
    case 'takeWrit':
      takeWrit(life, rng, action.id);
      return { save };
    case 'pursueWrit': {
      const wasFull = isFull(life);
      if (pursueWrit(save, rng, action.approach)) return end(save, 'lifespan');
      if (!wasFull) announceFull(life);
      return { save };
    }
    case 'dropWrit':
      dropWrit(life);
      return { save };
    case 'stipend': {
      const wasFull = isFull(life);
      drawStipend(save, rng);
      if (!wasFull) announceFull(life);
      return { save };
    }
    case 'arena':
      enterArena(save, rng);
      return { save };
    case 'arenaFate':
    case 'arenaLeave': {
      const wasFull = isFull(life);
      if (action.type === 'arenaLeave') leaveArena(save, rng);
      else decideFallen(save, rng, action.way);
      if (!wasFull) announceFull(life);
      return { save };
    }
    case 'arenaNext':
      continueArena(life, rng);
      return { save };
    case 'tithe': {
      const wasFull = isFull(life);
      if (payTithe(save, rng, action.way)) return end(save, 'lifespan');
      if (!wasFull) announceFull(life);
      return { save };
    }
    case 'collectTithe':
      collectTithe(life);
      return { save };
    case 'postList':
      postList(life, rng);
      return { save };
    case 'pursueMark':
    case 'siege': {
      const wasFull = isFull(life);
      if (action.type === 'siege' ? startSiege(save, rng) : pursueMark(save, rng, action.index, action.way)) return end(save, 'lifespan');
      if (!wasFull) announceFull(life);
      return { save };
    }
    case 'crime': {
      const wasFull = isFull(life);
      const { died, story } = commit(save, rng, action.id);
      if (died) return end(save, 'lifespan');
      if (!wasFull) announceFull(life);
      return { save, story };
    }
    case 'refuge':
      seekRefuge(life);
      return { save };
    case 'openAbode':
      openAbode(save);
      return { save };
    case 'improveAbode':
      improveAbode(save, action.facility);
      return { save };
    case 'brew': {
      const wasFull = isFull(life);
      if (brew(save, rng, action.recipe, action.ingredient)) return end(save, 'lifespan');
      if (!wasFull) announceFull(life);
      return { save };
    }
    case 'takeMedicine': {
      const wasFull = isFull(life);
      takeMedicine(save, rng, action.id);
      if (!wasFull) announceFull(life);
      return { save };
    }
    case 'takeAntidote':
      takeAntidote(life);
      return { save };
    case 'leaveSect':
      leaveSect(life, action.way);
      return { save };
    case 'avoid': {
      const chased = hearsBell(life) && relicSum(life, 'chase') > 0;
      if (avoidEncounter(save, rng)) return end(save, 'secretRealm');
      return { save, story: chased ? meetAdventure(save, rng, life.relicState.compass ?? undefined) : undefined };
    }
    case 'intimidate':
      intimidateEncounter(save, rng);
      return { save };
    case 'fight': {
      const wasFull = isFull(life);
      const battle = fightEncounter(save, rng, action.burn, action.offer);
      if (battle.slainBy) return { ...end(save, battle.slainBy), battle };
      if (!wasFull) announceFull(life);
      greetMentor(save, rng);
      return { save, battle };
    }
    case 'rename': {
      const name = action.name.trim().slice(0, NAME_MAX);
      if (name) life.name = name;
      return { save };
    }
    case 'sit':
      return sit(save, rng, action.months);
    case 'sitUntilFull':
      if (!canSitThrough(life)) throw new Error('練氣期須點滿「一點靈明」才能坐至瓶頸');
      return sit(save, rng, Infinity);
    case 'rest': {
      const stories: Story[] = [];
      const wasFull = isFull(life);
      for (let i = 0; i < balance.rest.months; i++) {
        if (advanceMonth(save, rng, 'rest')) return end(save, 'lifespan');
        if (isRootless(life) && stirRest(save, rng, i + 1, stories)) break;
      }
      const cap = clampAttribute(life.birthMood + balance.rest.moodCapAboveBirth);
      life.attributes.mood = Math.max(
        life.attributes.mood,
        Math.min(cap, life.attributes.mood + balance.rest.moodGain),
      );
      addLog(life, pickFresh(life, rng, isRootless(life) ? texts.temper : texts.rest));
      // 築基後靜養也會自動增長修為，可能在此時圓滿
      if (!wasFull) announceFull(life);
      if (life.adventure || life.encounter) return { save, story: gather(stories) };
      const visit = stirCircle(save, rng, balance.rest.months);
      return { save, story: gather(visit ? [...stories, visit] : stories) };
    }
    case 'breakthrough': {
      const outcome = attemptBreakthrough(save, rng, action.pill, action.burn);
      if (outcome.type !== 'death') return { save, outcome };
      const cause = outcome.consequence ? 'daoDeath' : 'lifespan';
      return { ...end(save, cause), outcome };
    }
    case 'prepareGuard':
      prepareGuard(life, action.way);
      return { save };
    case 'startTribulation':
      startTribulation(life, save.meta);
      return { save };
    case 'advanceTribulation': {
      faceTribulation(life);
      const battle = fightEncounter(save, rng, action.burn, action.offer);
      return battle.slainBy ? { ...end(save, battle.slainBy), battle } : { save, battle };
    }
    case 'withdrawTribulation':
      withdrawTribulation(life);
      return end(save, 'retire');
    case 'chooseFinalEnding':
      chooseFinal(life, meta, action.id);
      return end(save, action.id);
    case 'awaitEnd': {
      if (!isAtCap(life)) throw new Error('修行尚未圓滿');
      while (!advanceMonth(save, rng, 'rest'));
      return end(save, 'lifespan');
    }
    case 'retire':
      return end(save, 'retire');
  }
}

/** 剛奪得內門之位的人，當場就要拜師 */
function greetMentor(save: LivingSave, rng: Rng): void {
  const { life } = save;
  if (circleOf(life) && !mentorOf(life) && !life.adventure) stirCircle(save, rng, 0);
}

/** 一口氣坐到瓶頸：築基後人人都會，練氣期要輪迴樹點滿一點靈明；沉澱不受限 */
export const canSitThrough = (life: Life): boolean => realmIndex(life.stage) > 0 || isFull(life) || life.carried !== undefined || boonSum(life, 'batchSit') > 0;

/** 無靈根不打坐，打坐途中會遇到的事改在靜養時發生；後期一次打坐很久，機會照比例放大。傳回是否該停下來 */
function stirRest(save: LivingSave, rng: Rng, elapsed: number, stories: Story[]): boolean {
  const { life } = save;
  const settling = isFull(life);
  const pace = Math.max(1, paceOf(life).sit[0]!.months / balance.rest.months);
  const { eventChance, settleChance } = balance.sitting;
  const chance = (settling ? settleChance : eventChance[realmIndex(life.stage)]! * pace) * luckFactor(life) * boonFactor(life, 'adventureFactor');
  if (heraldAssembly(save) || meetFate(save, rng, balance.fate.perMonth) || meetThunder(save, rng, 1)) return true;
  if (!rng.chance(chance)) return false;
  const story = meetAdventure(save, rng, undefined, { during: settling ? 'settle' : 'sit', satMonths: elapsed * pace });
  if (story) stories.push(story);
  return life.adventure !== null || life.encounter !== null;
}

function sit(save: LivingSave, rng: Rng, months: number): ActionResult {
  const { life } = save;
  if (isRootless(life)) throw new Error('沒有靈根，打坐無益');
  if (!(months > 0)) throw new Error('打坐時間不合法');
  // 修為圓滿後再打坐是沉澱，累積的是下一次突破的成功率
  const settling = isFull(life);
  const limit = settling ? Math.min(months, settlingMonthsLeft(life)) : months;
  if (limit === 0) throw new Error('修為已滿，打坐無益');
  const warnedBefore = life.lifespanWarned;
  const { eventChance, settleChance } = balance.sitting;
  const chance = (settling ? settleChance : eventChance[realmIndex(life.stage)]!) * luckFactor(life) * boonFactor(life, 'adventureFactor');
  const stories: Story[] = [];
  let elapsed = 0;
  const { wick } = life.relicState;
  const noted = life.sect?.titheNoted;
  while (elapsed < limit && (settling ? settlingMonthsLeft(life) > 0 : !isFull(life))) {
    elapsed += 1;
    if (advanceMonth(save, rng, 'sit', streakFactor(life))) return end(save, 'lifespan');
    // 燈芯剛燃起，剩下的日子要怎麼過，交給玩家決定
    if (life.relicState.wick !== wick) break;
    // 長時間打坐遇到壽元警示時停下，讓玩家決定最後的安排
    if (!warnedBefore && life.lifespanWarned) break;
    // 三人組的事都要抉擇，會打斷打坐
    stirCircle(save, rng, 1);
    if (life.adventure || life.encounter) break;
    // 論道會六十年才一屆，聽見消息便停下來
    if (heraldAssembly(save)) break;
    // 帳紙剛送到，繳還是不繳，交給玩家決定
    if (life.sect?.titheNoted !== noted) break;
    if (meetFate(save, rng, balance.fate.perMonth) || meetThunder(save, rng, 1)) break;
    if (!rng.chance(chance)) continue;
    const story = meetAdventure(save, rng, undefined, { during: settling ? 'settle' : 'sit', satMonths: elapsed });
    if (story) stories.push(story);
    // 需要抉擇的事會打斷打坐，感悟則不會
    if (life.adventure) break;
  }
  if (life.adventure || life.encounter) life.relicState.satMonths *= relicSum(life, 'streakKept');
  const outing = sendAvatar(save, rng, elapsed);
  if (outing) stories.push(outing);
  if (settling) {
    addLog(life, pickFresh(life, rng, texts.settle));
    return { save, story: gather(stories) };
  }
  addLog(life, pickFresh(life, rng, elapsed >= 12 ? texts.sitLong : texts.sit));
  // 一口氣坐得夠久，出關時人間已換了模樣；道侶來過的話，看見的是道侶留的字
  if (elapsed >= balance.worldlyMonths && !life.adventure && !life.encounter) {
    const note = seclusionNote(life, rng);
    if (note) addLog(life, note, 'good');
    else addLog(life, rng.pick(texts.worldlyChanges));
  }
  announceFull(life);
  return { save, story: gather(stories) };
}

/** 分身趁本尊閉關在外遊歷：帶回靈石與所學，偶爾引來一則奇遇 */
function sendAvatar(save: LivingSave, rng: Rng, elapsed: number): Story | undefined {
  const { life } = save;
  const power = powerOf(life, 'avatar');
  if (!power) return undefined;
  const trips = Math.min(power.trips!, Math.floor(elapsed / (paceOf(life).travel.months * 4)));
  if (trips < 1) return undefined;
  const { win } = balance.stones;
  const notes: string[] = [];
  let stones = 0;
  for (let i = 0; i < trips; i++) {
    stones += rng.int(win.normal[0]!, win.normal[1]!);
    const learned = rng.chance(power.loot!) && learnSomething(life, rng, balance.travel.win.normal.innerWeight);
    if (learned) notes.push(learned);
  }
  notes.unshift(...applyEffects(save, rng, [{ type: 'stones', value: stones }]).notes);
  addLog(life, `${immortal.texts.avatar}${notes.join('，')}。`, 'good');
  return life.adventure || life.encounter || !rng.chance(power.tale!) ? undefined : meetAdventure(save, rng);
}

/** 久坐途中可能有好幾次感悟，結束時合成一則 */
function gather(stories: Story[]): Story | undefined {
  if (stories.length <= 1) return stories[0];
  return { name: '坐中所歷', text: [...new Set(stories.map(({ text }) => text))].join('\n'), notes: stories.flatMap(({ notes }) => notes) };
}

/** 避免連續出現同一句敘述 */
function pickFresh(life: Life, rng: Rng, lines: string[]): string {
  const last = life.log.at(-1)?.text;
  return rng.pick(lines.filter((line) => line !== last));
}

function announceFull(life: Life): void {
  if (isAtCap(life)) {
    addLog(life, texts.cap, 'good');
    addChronicle(life, `${realmOf(life.stage).name}圓滿。`, 'milestone');
  } else if (isFull(life)) {
    addLog(life, texts.bottleneck, 'good');
  }
}

function end(save: LivingSave, cause: DeathCause): ActionResult {
  const { life, ...base } = save;
  const settlement = settle(life, save.meta, cause);
  return { save: { ...base, phase: 'settlement', settlement } };
}
