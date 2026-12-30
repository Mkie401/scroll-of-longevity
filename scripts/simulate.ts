/** 以固定策略自動玩大量輪迴，檢查數值平衡：npm run simulate */
import { openChoices, whyCannotAfford } from '../src/core/adventure';
import { abodeRules, adventures, arts, assembly, balance, bosses, byId, commons, legends, elixirs, endings, expeditions, factionRules, raidRules, formations, gearItems, heirlooms, plates, locations, missions, origins, perkBranches, perks, realms, gradedPhysiques, physiqueGrades, physiques, rootGrades, routes, scenarios, sects, sectTrials, skills, townRules, treasures, ranks, vaultRules, type Location, type GearItem, type Passive } from '../src/core/data';
import { wornItem } from '../src/core/gear';
import { simulateBattle, type Fighter } from '../src/core/battle';
import { createLife } from '../src/core/birth';
import { playerFighter, readyInnate } from '../src/core/fighter';
import { Rng } from '../src/core/rng';
import { act, canSitThrough, newSave, type Action } from '../src/core/game';
import { dueSeal, isImmortal, powerChoice } from '../src/core/immortal';
import { isAtCap, isFull, remainingMonths, rootGrade, traitsOf } from '../src/core/life';
import { locationOf, threatOf, travelMonths } from '../src/core/map';
import { reachable } from '../src/core/maze';
import { isLanding, towerRoom, trialChance } from '../src/core/tower';
import { treasureOptions } from '../src/core/treasure-offer';
import { bossAt, whyCannotChallenge } from '../src/core/bosses';
import { legendEncounter, legendsAt, lendable, perceives, restedHunt, whyCannotStake } from '../src/core/legends';
import { canBurn } from '../src/core/palace';
import { canUnfold, domainOf, openDomains } from '../src/core/domains';
import { hasArrived, heading, kindleCost, lampRisk, oilPrice, returnCost } from '../src/core/voyage';
import { settlingMonthsLeft } from '../src/core/breakthrough';
import { canEnterRealm } from '../src/core/expedition';
import { choosePhysique, offerCost, redrawCost } from '../src/core/physique';
import { specialOrigins } from '../src/core/origins';
import { pillFor } from '../src/core/pills';
import { nextCost, whyLocked } from '../src/core/perks';
import { canAttain } from '../src/core/mastery';
import { LAST_STAGE, realmIndex } from '../src/core/stages';
import { priceOf } from '../src/core/rewards';
import { bountiesAt, hasFreshBoard, payableAt, stockHere, whyNoGossip } from '../src/core/town';
import { canSeeThrough, saleValue, wareOf, whyCannotSell } from '../src/core/town-trade';
import { canSettleArt, canStudy, canStudySecond, canUseSkill, resonancesOf, skillSlots } from '../src/core/arts';
import { crippledOf } from '../src/core/crippled';
import { regaliaPrice, whyNoRegalia } from '../src/core/regalia';
import { bequestStep, canForge, forgeTier, vaultOffer, whyCannotBequeath, whyCannotReclaim } from '../src/core/vault';
import { conditionsOf, heirloomOf, trialEncounter } from '../src/core/heirloom';
import { crimesAt, guardOf, whyNoCrime } from '../src/core/crime';
import { gatekeeper } from '../src/core/raid-rules';
import { canRaid, listWait, quarryOf, siegeWait, wayCost } from '../src/core/raids';
import { canPromote, sectOf, whyCannotJoin } from '../src/core/sect';
import { costOf, facilityOf, whyCannotUse } from '../src/core/facility';
import { whyCannotVisit } from '../src/core/circle-story';
import { dispatchLeft, duesOf, stockOf, whyCannotDraw } from '../src/core/duty';
import { hallOf } from '../src/core/circle';
import { offersFor, tournamentSchedule, whyCannotContend } from '../src/core/sect-hall';
import { closedMonths } from '../src/core/late-rules';
import { mustShelter, outlook, scarRest, sheltersFor, townFee } from '../src/core/storm';
import { isClear, isShrouded, storms } from '../src/core/storm-rules';
import { canIntimidate, estimateWinRate, forecast, isCornered, whyCannotBuy } from '../src/core/travel';
import { approachCost, canAscend, duelWait, holderOf, preyOf, whyNoWrit, writTask, writTasks } from '../src/core/demonic';
import { canSeekRefuge, refugeCost, stipendOf } from '../src/core/discipline';
import { arenaFoe, arenaPause, whyNoArena } from '../src/core/blood-arena';
import { captiveOf, collects, cutOf, owesTithe, whyCannotPay, type TitheWay } from '../src/core/tithe';
import { disguiseOptions, strikeChance } from '../src/core/disguise';
import { assemblyOptions, assemblySchedule, groupOf, isChampion, roundsOf, whyNoAssembly, winsOf } from '../src/core/assembly';
import { checkChance, disputeWays, isTrial, trialOf, wayOf, whyCannotTry } from '../src/core/sect-trial';
import type { Abode, Bounty, CircleRole, Delve, GearSlot, Life, LivingSave, Save, TrialDelve } from '../src/core/types';
import { heirArts } from '../src/core/wild';
import { guardsOf, inTribulation, tribulationEncounter, whyCannotBreach, whyCannotChoose, whyCannotGuard } from '../src/core/tribulation';
import { whyCannotDetox } from '../src/core/toxicity';
import { inAbode } from '../src/core/abode';
import { furnaceLevel, whyCannotBrew, whyCannotTake } from '../src/core/alchemy';

/** 固定這一種體質；空字串為沒有體質，沒寫則照常抽 */
/** 從第幾個種子開始，用 --from=8 把同一批人拆成幾個行程跑 */
const first = Number(process.argv.find((arg) => arg.startsWith('--from='))?.slice(7)) || 0;
const forced = process.argv.find((arg) => arg.startsWith('--physique='))?.slice(11);
/** 每一世都帶著這幾件飾品 */
const wearing = process.argv.find((arg) => arg.startsWith('--wear='))?.slice(7).split(',').filter(Boolean);

interface Row {
  lives: number; foundation: number; golden: number; nascent: number; soulFormation: number; voidRefining: number; bodyIntegration: number; mahayana: number; intimidated: number; cap: number; actions: number; rank: number; pieces: number; wholes: number; daoDeath: number; slain: number;
  ageAtFoundation: number; points: number; adventures: number; fights: number; wins: number; skills: number; gear: number; crippled: number; unbroken: number;
}

/** 裝上會造成傷害的技法，召喚與疊毒也算 */
const ATTACKING = ['damage', 'summon', 'poison', 'detonate', 'burst'];

/** 還合適就留在原地，否則挑走得到、敵人與自己相當的野外，路近的優先 */
function hunt(life: Life): string {
  // 能越境的體質，雲夠厚又有把握就去找高一階的對手
  if (isShrouded(life)) {
    const bold = (place: Location) => place.kind === 'wild' && threatOf(life, place) === 'hard' && travelMonths(life, place.id) !== null &&
      estimateWinRate(life, { enemyId: place.enemies[0]!, stage: life.stage + 1, strength: 1, deadly: false }, 10) >= 0.6;
    const prey = [locationOf(life), ...locations].find(bold);
    if (prey) return prey.id;
  }
  // 煉虛後期沒有同階的對手，退而求其次；合體以上只剩太弱的
  const matched = ['even', 'easy', 'trivial'].find((threat) => locations.some((place) => place.kind === 'wild' && threatOf(life, place) === threat && travelMonths(life, place.id) !== null));
  const suits = (place: Location) => place.kind === 'wild' && threatOf(life, place) === matched;
  if (suits(locationOf(life))) return life.location;
  const near = locations.filter(suits)
    .map(({ id }) => ({ id, months: travelMonths(life, id) ?? Infinity }))
    .sort((a, b) => a.months - b.months);
  // 同樣近的地點輪流去，讓每一處都有人走過
  const closest = near.filter(({ months }) => months <= near[0]!.months + 1);
  return closest[life.ageMonths % closest.length]!.id;
}

/** 有丹爐就煉缺的東西；修為丹藥只在丹毒輕時煉來服 */
function alchemy(life: Life): Action | undefined {
  if (life.toxicity >= 40 && whyCannotDetox(life) === null) return { type: 'takeAntidote' };
  const dose = elixirs.find(({ id, effects }) => effects.some(({ type }) => type === 'cultivation') && whyCannotTake(life, id) === null);
  if (dose && life.toxicity < 40) return { type: 'takeMedicine', id: dose.id };
  if (furnaceLevel(life) === null) return undefined;
  const ready = (id: string) => {
    const recipe = abodeRules.recipes.find((entry) => entry.id === id);
    return recipe !== undefined && whyCannotBrew(life, recipe) === null;
  };
  if (life.stage < LAST_STAGE) {
    const { id } = pillFor(life.stage + 1);
    if (!life.pills.includes(id) && ready(id)) return { type: 'brew', recipe: id, ingredient: life.ingredients > 0 };
  }
  const best = life.toxicity < 30 && !isFull(life) ? ['splendor', 'essence', 'gather'].find(ready) : undefined;
  return best ? { type: 'brew', recipe: best } : undefined;
}

/** 城裡的事：順手揭榜、辦事、領賞，沒聽過的消息也打聽；手上沒榜時，每隔一陣子去附近的城看看。加 --no-towns 就不碰，用來比較 */
const townTally = { 揭榜: 0, 領賞: 0, 打聽: 0, 舊貨: 0, 賣裝備: 0, 榜上靈石: 0, 賣得靈石: 0 };
function errands(save: LivingSave, go: (to: string) => Action | undefined): Action | undefined {
  const { life } = save;
  if (life.afflictions.some((a) => a.id === 'meridian')) return undefined;
  const payable = payableAt(life)[0];
  if (payable) return { type: 'claimBounty', index: payable.index };
  const here = bountiesAt(life)[0];
  // 逐一估勝算太慢，比自己修為高的就不接
  const able = (bounty: Bounty) => bounty.kind === 'search' || bounty.kind === 'escort' || bounty.stage <= life.stage;
  if (here) return { type: able(here.bounty) ? 'pursueBounty' : 'dropBounty', index: here.index };
  const stock = stockHere(life);
  if (stock) {
    const spare = life.gear.owned.map((id) => byId(gearItems, id)).find((item) => item.tier < (wornItem(life, item.slot)?.tier ?? -1) && !whyCannotSell(life, item));
    if (spare) return { type: 'sellGear', id: spare.id };
    const worthy = stock.board.findIndex((bounty) => realmIndex(bounty.stage) === realmIndex(life.stage) && able(bounty));
    if (life.town.bounties.length < townRules.board.held && worthy >= 0) return { type: 'takeBounty', index: worthy };
    if (life.stones >= 60 && !life.town.rumors.length && whyNoGossip(save) === null) return { type: 'gossip' };
    const curio = stock.stall.findIndex((item) => !item.sold && canSeeThrough(life, item) && wareOf(item).effects.length > 0);
    if (curio >= 0 && priceOf(life, townRules.stall.price) <= life.stones) return { type: 'buyCurio', index: curio };
  }
  const errand = life.town.bounties.find(({ done, stage }) => done || stage <= life.stage + 1);
  if (errand) return go(errand.done ? errand.town : errand.target);
  // 越境時聽來的消息，雲散了就去不了，先放著
  const rumor = life.town.rumors.find(({ location }) => travelMonths(life, location) !== null);
  if (rumor) return go(rumor.location) ?? { type: 'travel' };
  // 每隔幾年才特地進城一趟
  if (Math.floor(save.worldMonths / 12) % 5) return undefined;
  const town = locations.filter((place) => place.kind === 'market' && realmIndex(place.minStage) === realmIndex(life.stage) && travelMonths(life, place.id) !== null && hasFreshBoard(save, place.id))[0];
  return town && go(town.id);
}

/** 天忌劫體：雷到了頭上怎麼收場，雲厚了往哪裡走 */
const thunder = { 引到對手: 0, 戰中劈己: 0, 硬接: 0, 躲坊市: 0, 躲宗門: 0, 再拖: 0, 關中: 0, 雷下身亡: 0 };
function weather(save: LivingSave): Action | undefined {
  const { life } = save;
  const { storm } = life;
  if (!storm) return undefined;
  const { most } = storms.scars;
  if (mustShelter(life)) {
    const open = sheltersFor(life).filter(({ barred }) => !barred).map(({ way }) => way);
    const wish = storm.scars >= most ? ['town', 'sect', 'strain', 'face'] as const : storm.scars >= 2 ? ['strain', 'sect', 'town', 'face'] as const : ['strain', 'face'] as const;
    return { type: 'shelter', way: wish.find((way) => open.includes(way))! };
  }
  if (life.delve || life.adventure || life.encounter || life.treasureOffer) return undefined;
  const resting = outlook(life, Math.max(balance.rest.months, scarRest(life)));
  if (storm.scars >= 2 && resting.chance === 0) return { type: 'rest' };
  if (storm.scars && isClear(life)) return { type: 'rest' };
  // 天青的幾步：修為滿了就突破，沒滿就坐下
  if (isClear(life) && !life.afflictions.some((a) => a.id === 'meridian')) {
    if (isFull(life) && !isAtCap(life)) return advance(life);
    // 光打坐會欠缺歷練，一半的時候照常在外走動
    if (!isFull(life) && Math.floor(life.ageMonths / 48) % 2) return { type: 'sit', months: Math.min(storm.clear, 12) };
  }
  if (storm.scars >= most) {
    // 再中一道就沒命：先躲進挨得住雷的地方
    const refuge = [...(life.sect ? [byId(sects, life.sect.id).location] : []), ...locations.filter((place) => place.kind === 'market' && !closedMonths(life, place.id) && life.stones >= townFee(life)).map(({ id }) => id)];
    if (refuge.includes(life.location)) return { type: 'rest' };
    const near = refuge.flatMap((id) => { const months = travelMonths(life, id); return months === null ? [] : [{ id, months }]; }).sort((a, b) => a.months - b.months)[0];
    return near ? { type: 'move', to: near.id } : { type: 'rest' };
  }
  // 雲厚了就去野外，把雷引到對手身上
  if (storm.cloud >= 4 && !life.afflictions.some((a) => a.id === 'meridian')) {
    const ground = hunt(life);
    return life.location === ground || travelMonths(life, ground) === null ? locationOf(life).kind === 'wild' ? { type: 'travel' } : undefined : { type: 'move', to: ground };
  }
  return undefined;
}

/** 靈石夠就去坊市補給，築基中期去探秘境，平時待在境界容許的好地方 */
function roaming(save: LivingSave): Action | undefined {
  const { life } = save;
  const wanted = 'gather';
  const canBuy = (id: string) => whyCannotBuy(life, id) === null && (id !== wanted || life.toxicity < 40);
  const potion = alchemy(life);
  if (potion) return potion;
  if (locationOf(life).kind === 'market' && canBuy(wanted)) return { type: 'buy', id: wanted };
  const go = (to: string): Action | undefined => (life.location === to || travelMonths(life, to) === null ? undefined : { type: 'move', to });
  const chore = process.argv.includes('--no-towns') ? undefined : errands(save, go);
  if (chore) return chore;
  // 一世只有一次，等到大境界的中期再去，才打得過高一階的守關者
  // 倒懸古宮的守關者是同階的，到煉虛才有領域可以應付
  const unexplored = locations.find(({ id, realm, minStage }) =>
    realm && life.stage >= (realm === 'palace' ? 15 : Math.max(4, minStage + (life.storm ? 2 : 1))) && !life.storm?.scars && canEnterRealm(life, id) && travelMonths(life, id) !== null);
  if (unexplored) {
    const oil = unexplored.realm === 'voyage' ? Math.min(expeditions.voyage.oil.max, Math.floor(life.stones / oilPrice(life))) : 0;
    return go(unexplored.id) ?? { type: 'delve', oil };
  }
  // 有把握就去挑戰道標強敵，道韻留給下一次大境界；沒把握的先記著，修為長進再來
  // 逐一估勝算很花時間，走到面前或每隔五年才看一次
  const weigh = bossAt(life, life.location) !== undefined || legendsAt(life, life.location).length > 0 || Math.floor(save.worldMonths / 12) % 5 === 0;
  const target = !weigh || life.stage < 12 || life.afflictions.some((a) => a.id === 'meridian') ? undefined : bosses.find(({ id, location, minStage, stage, strength, laws, domain, enemy }) =>
    life.stage >= minStage && !life.defeatedBosses.includes(id) && travelMonths(life, location) !== null &&
    estimateWinRate(life, { enemyId: enemy.id, stage, strength, laws, domain, deadly: true, kind: 'boss' }, 12) >= 0.75);
  if (target) return go(target.location) ?? (bossAt(life, life.location) && !whyCannotChallenge(life, target) ? { type: 'challengeBoss', id: target.id } : undefined);
  if (groupOf(life.stage) >= 0 && !life.flags.includes(`asmCrown:${assembly.groups[groupOf(life.stage)]!.id}`) && assemblySchedule(save.worldMonths).open && whyNoAssembly(save) === null && !life.afflictions.some((a) => a.id === 'meridian')) {
    if (life.location === assembly.location) return { type: 'assembly' };
    if (travelMonths(life, assembly.location) !== null) return { type: 'move', to: assembly.location };
  }
  // 後期強敵：勝過一次就不再有；傷過的兇獸等自己養好了再去
  const foe = !weigh || life.stage < 18 || life.afflictions.some((a) => a.id === 'meridian') ? undefined : legends.find((legend) =>
    life.stage >= legend.minStage && !life.legends.met.includes(legend.id) && travelMonths(life, legend.location) !== null && perceives(life, legend) &&
    restedHunt(life, legend.id).health >= 0.95 && (legend.kind !== 'elder' || whyCannotStake(life, { kind: 'stones' }) === null) &&
    estimateWinRate(life, legendEncounter(life, save.meta, legend), 10) >= (legend.kind === 'elder' ? 0.5 : 0.8));
  if (foe) return go(foe.location) ?? { type: 'challengeLegend', id: foe.id, ...(foe.kind === 'elder' && { stake: { kind: 'stones' } }), ...(foe.borrows && lendable(life).length > 0 && { lent: lendable(life).at(-1)! }) };
  const own = sectOf(life);
  if (life.stage < 3 && !own) return life.stones >= 120 ? go('market') : go(hunt(life));
  if (!own) {
    // 依姓名分散到各個收留他的宗門，靈根相合的優先
    const open = sects.filter((s) => whyCannotJoin(life, s) === null).flatMap((s) => s.element ? [s, s, s] : [s]);
    const target = open[[...life.name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % (open.length || 1)];
    if (target) return go(target.location) ?? { type: 'joinSect', id: target.id };
  }
  if (own && !(isFull(life) && life.stage % 3 === 2)) {
    // 有錢就回山門上繳，平時領做得了的差事，每隔一陣子下山遊歷
    const home = go(own.location);
    const wandering = Math.floor(save.worldMonths / 60) % 3 === 0;
    if (!wandering) {
      if (home) return home;
      if (canPromote(life)) return { type: 'promote' };
      const ascent = ascend(life);
      if (ascent) return ascent;
      if (own.faction === 'righteous' && stipendOf(life).months >= 24 && stipendOf(life).stones) return { type: 'stipend' };
      const offer = offersFor(life).find((o) => !o.blocked && (o.kind === 'art' || o.kind === 'skill' || (life.stage < LAST_STAGE && o.id === pillFor(life.stage + 1).id && !life.pills.includes(o.id))));
      if (offer) return { type: 'exchange', id: offer.id };
      const trade = useVault && shop(save);
      if (trade) return trade;
      const { open, edition } = tournamentSchedule(save.worldMonths);
      if (own.faction === 'demonic' && !life.afflictions.some((a) => a.id === 'meridian')) {
        if (whyNoArena(save) === null) return { type: 'arena' };
        if (collects(life) && cutOf(life).months >= 60) return { type: 'collectTithe' };
        const way = owesTithe(life) && titheWay(life, save.worldMonths);
        if (way) return { type: 'tithe', way };
      }
      if (own.faction === 'righteous' && open && life.lastTournament !== edition) return { type: 'tournament' };
      if (whyCannotContend(save) === null) return { type: 'quota' };
      if (whyCannotTry(save) === null && !life.afflictions.some((a) => a.id === 'meridian')) return { type: 'trial' };
      const heirloom = heirloomOf(life);
      // 秘傳要獻丹時，另外多換幾枚
      if (heirloom?.cost.pills && life.sect!.rank >= 2 && !life.heirlooms.includes(heirloom.id) && life.pills.length <= heirloom.cost.pills) {
        const spare = offersFor(life).find((o) => o.kind === 'breakPill' && !o.blocked);
        if (spare) return { type: 'exchange', id: spare.id };
      }
      if (heirloom && !life.heirlooms.includes(heirloom.id) && !life.afflictions.some((a) => a.id === 'meridian') && conditionsOf(life, heirloom).every(({ met }) => met)) {
        const guardian = trialEncounter(life, heirloom);
        if (!guardian || estimateWinRate(life, guardian, 10) >= 0.6) return { type: 'seekHeirloom' };
      }
      if (canRaid(life) && !life.afflictions.some((a) => a.id === 'meridian')) {
        if (!listWait(life)) return { type: 'postList' };
        const quarry = Math.floor(save.worldMonths / 12) % 3 !== 0 ? undefined : life.raids.marks.flatMap((mark, index) => (mark.gone ? [] : raidRules.list.ways.filter((way) => wayCost(life, way) <= life.stones)
          .map((way) => ({ index, way: way.id, rate: estimateWinRate(life, quarryOf(life, mark, way, Boolean(way.spotted)), 12) })))).find(({ rate }) => rate >= 0.8);
        if (quarry) return { type: 'pursueMark', index: quarry.index, way: quarry.way };
        if (!siegeWait(life) && estimateWinRate(life, gatekeeper(life, { sect: 'taibai', wins: 0, health: 1 }), 12) >= 0.7) return { type: 'siege' };
      }
      const duty = elderDuty(life);
      if (duty) return duty;
      const company = (['mentor', 'rival', 'elder'] as CircleRole[]).find((who) => whyCannotVisit(save, who) === null);
      if (company && !isFull(life) && Math.floor(save.worldMonths / 12) % 2 === 0) return { type: 'visit', who: company };
      // 貢獻留夠換秘笈，多的才拿去靈脈閉關
      const common = commons.find((o) => o.effect.type !== 'comprehend' && whyCannotUse(life, o) === null && costOf(life, o).merit * (o.effect.type === 'retreat' ? 1.5 : 15) <= life.sect!.merit);
      if (common && !isFull(life)) return { type: 'useFacility', option: common.id };
      // 與差事輪流使用專屬設施；開鋒等效果快退了才補
      const option = facilityOf(life)?.options.find((o) => whyCannotUse(life, o) === null && o.effect.type !== 'antidote' &&
        // 奪來的技法夠用就不再冒險
        !(o.effect.type === 'prison' && life.knownSkills.filter((id) => !life.roots.includes(byId(skills, id).element as never)).length >= 3) &&
        !(o.effect.type === 'temper' && life.training.tempered.some(({ id }) => byId(gearItems, id).slot === (o.effect as { slot: string }).slot)));
      if (option && !isFull(life) && Math.floor(save.worldMonths / 6) % 2 === 0) return { type: 'useFacility', option: option.id };
      if (!isFull(life) && !life.afflictions.some((a) => a.id === 'meridian')) {
        const mission = missions.filter((m) => m.minRank <= life.sect!.rank && m.maxRank >= life.sect!.rank && !m.fight?.deadly && (!m.faction || m.faction === own.faction)).at(-1);
        return mission ? { type: 'mission', id: mission.id } : { type: 'sit', months: 12 };
      }
      return undefined;
    }
  }
  // 下山時順手作惡，有把握才動手
  const crime = life.afflictions.some((a) => a.id === 'meridian') ? undefined : crimesAt(life.location).find((c) => whyNoCrime(life, c) === null && estimateWinRate(life, guardOf(life, c), 12) >= (c.deadly ? 0.85 : 0.6));
  if (crime) return { type: 'crime', id: crime.id };
  if (life.stage >= 3 && life.stones >= 300) return go('city');
  return go(hunt(life));
}

/** 寶庫：高過身上的裝備就換，其餘用得上的在貢獻寬裕時才換；長老另外領堂口的貢獻、請鎮宗之寶、最後留功 */
function shop({ life }: LivingSave): Action | undefined {
  const { merit, rank, vault, regalia } = life.sect!;
  const better = (tier: number, slot: GearSlot) => tier > (wornItem(life, slot)?.tier ?? -1);
  if (whyCannotReclaim(life) === null) return { type: 'reclaimBequest' };
  for (const [index, item] of (vault?.items ?? []).entries()) {
    const offer = vaultOffer(life, item);
    if (offer.blocked) continue;
    if (item.kind === 'gear') {
      const { tier, slot } = byId(gearItems, item.id);
      if (better(tier, slot)) return { type: 'redeem', index };
    } else if (item.id === 'forge') {
      const slot = (['sword', 'robe', 'treasure'] as const).find((s) => better(forgeTier(life), s) && canForge(life, s));
      if (slot) return { type: 'redeem', index, slot };
    } else if (offer.merit * 3 <= merit && !(item.id === 'antidote' && !life.toxicity)) return { type: 'redeem', index };
  }
  if (rank < 3) return undefined;
  if (life.sect!.duty && duesOf(life).merit >= 300) return { type: 'collectDues' };
  // 大境界將滿、要打心魔時請出來
  if (!regalia && life.stage % 3 === 2 && whyNoRegalia(life, vaultRules.elder.regalia.items[0]!) === null && merit >= regaliaPrice(life) * 1.2) return { type: 'borrowRegalia', id: 'sword' };
  if (remainingMonths(life) < 600 && whyCannotBequeath(life) === null && bequestStep(life)) return { type: 'bequeath' };
  return undefined;
}

/** 靈石夠就繳，不夠時有把握就抓人，否則放血 */
function titheWay(life: Life, month: number): TitheWay | undefined {
  if (month % 4 === 0 && estimateWinRate(life, captiveOf(life), 20) >= 0.75) return 'captive';
  return (['stones', 'blood', 'lifespan', 'refuse'] as const).find((way) => whyCannotPay(life, way) === null);
}

/** 魔道奪位：血鬥有把握就打，否則領魔令，挑勝算最高的手法 */
function ascend(life: Life): Action | undefined {
  if (!canAscend(life) || life.afflictions.some((a) => a.id === 'meridian')) return undefined;
  const { writ } = life.sect!;
  if (writ) {
    const { deadly } = writTask(writ.task);
    const ways = factionRules.writs.approaches.filter((way) => approachCost(life, way) <= life.stones)
      .map((way) => ({ id: way.id, rate: estimateWinRate(life, preyOf(life, writ, way), 20) }));
    const best = ways.reduce((a, b) => (b.rate > a.rate ? b : a));
    return best.rate >= (deadly ? 0.8 : 0.55) ? { type: 'pursueWrit', approach: best.id } : undefined;
  }
  if (!duelWait(life) && estimateWinRate(life, holderOf(life), 20) >= 0.8) return { type: 'challenge' };
  return whyNoWrit(life) === null ? { type: 'takeWrit', id: writTasks(life)[life.ageMonths % 2]!.id } : undefined;
}

/** 長老依姓名分散到三個堂口，有事就處理 */
function elderDuty(life: Life): Action | undefined {
  const { rank, duty } = life.sect!;
  if (rank < 3) return undefined;
  if (!duty) return { type: 'takeHall', hall: (['elixir', 'justice', 'affairs'] as const)[life.name.charCodeAt(0) % 3]! };
  if (duty.hall === 'justice') return stockOf(life, duty) >= 1 ? { type: 'judge' } : undefined;
  if (duty.hall === 'elixir') {
    const share = hallOf('elixir').shares!.find((item) => item.id !== 'antidote' && whyCannotDraw(life, item) === null);
    return share && stockOf(life, duty) >= 6 ? { type: 'drawShare', id: share.id } : undefined;
  }
  const left = dispatchLeft(life);
  return left === null ? { type: 'dispatch', id: 'mine' } : left === 0 ? { type: 'collect' } : undefined;
}

/** 有合用的丹藥就服下再突破 */
function advance(life: Life): Action {
  const { id } = pillFor(life.stage + 1);
  return life.pills.includes(id) && !traitsOf(life).noPills ? { type: 'breakthrough', pill: id } : { type: 'breakthrough' };
}

/** 宗門秘境：演武與採掘看勝算挑對手，殘碑挑最有把握的；魔道每三次有一次滅口 */
function inTrial(life: Life, delve: TrialDelve): Action {
  if (delve.dispute) return { type: 'explore', index: life.ageMonths % disputeWays(life).length };
  const odds = delve.options.map((option) => {
    const { tier } = wayOf(delve, option);
    if ((tier.cost ?? 0) > delve.vigor) return -1;
    if (!tier.fight) return checkChance(life, tier) * (tier.cost ? option.loot.length / tier.cost : 1);
    const enemyId = delve.kind === 'arena' ? sectOf(life)!.disciple : locationOf(life).enemies[0]!;
    const rate = estimateWinRate(life, { enemyId, stage: Math.min(LAST_STAGE, Math.max(0, life.stage + tier.fight.offset)), strength: tier.fight.strength, deadly: false }, 10);
    return delve.kind === 'arena' ? rate * (rate > 0.6 ? 1 + option.loot.length * 0.3 : 1) : rate * 1.5 / tier.cost!;
  });
  if (delve.kind === 'arena' && delve.haul.length && Math.max(...odds) < 0.4) return { type: 'leaveRealm' };
  if (delve.kind === 'stele' && delve.vigor === 1 && Math.max(...odds) < 0.6) return { type: 'leaveRealm' };
  return { type: 'explore', index: odds.indexOf(Math.max(...odds)) };
}

/** 謹慎但不膽小的走法：挑勝算高的路，資源見底就撤 */
function inRealm(save: LivingSave, delve: Exclude<Delve, { kind: 'tribulation' }>): Action {
  const { life } = save;
  if (isTrial(delve)) return inTrial(life, delve);
  const best = (scores: number[]): Action => ({ type: 'explore', index: scores.indexOf(Math.max(...scores)) });
  switch (delve.kind) {
    case 'disguise': {
      // 只踩偷換獎品的點，其餘用來壓疑心，第三夜挑把握最大的一樁
      const wish = ['dsgVault', 'dsgOldFriend', 'dsgInk', 'dsgVeil', 'dsgAlly', 'dsgPowder', 'dsgHide', 'dsgSeat', 'dsgPalanquin'];
      return best(disguiseOptions(save, delve).map((option) =>
        option.barred ? -99 : option.type === 'strike' ? 10 + strikeChance(delve, option.job.id) : option.type === 'scene' ? (delve.day === 3 ? 0 : 9 - wish.indexOf(option.scene.id) / 10) : 1));
    }
    case 'assembly': {
      const options = assemblyOptions(save, delve);
      const wish = ['merit', 'contend', ...(delve.health < 0.6 ? ['treat'] : []), 'scout', 'treat', 'bout', 'scene', 'meditate', 'dawn'];
      return best(options.map(({ type, barred }) => (barred ? -99 : -wish.indexOf(type))));
    }
    case 'cave': return delve.cleared ? { type: 'explore', index: 0 } : { type: 'leaveRealm' };
    case 'tower': {
      if (delve.vigor <= 2 && isLanding(delve) && delve.floor) return { type: 'leaveRealm' };
      return best(delve.options.map(towerRoom).map((room) => (room.fight ? 0.75 - room.fight.offset * 0.2 + (1 - room.fight.strength) : trialChance(life, delve, room)) + room.loot.length * 0.1 + (room.climb ?? 0) * 0.1));
    }
    case 'palace': return canBurn(life) ? { type: 'explore', index: 0 } : { type: 'leaveRealm' };
    case 'maze': {
      if (delve.water <= 2) return { type: 'leaveRealm' };
      const open = [...reachable(delve)].filter(([, { steps }]) => steps < delve.water);
      if (!open.length) return { type: 'leaveRealm' };
      const worth: Record<string, number> = { palace: 4, chest: 3, stele: 3, oasis: delve.water < 9 ? 5 : 1, camp: 2, sand: 1.5 };
      const [index] = open.reduce((a, b) => {
        const score = ([cell, { steps }]: typeof a) => (delve.cells[cell]!.exposed ? 1 : worth[delve.cells[cell]!.kind]!) - steps * 0.8;
        return score(b) > score(a) ? b : a;
      });
      return { type: 'explore', index };
    }
    case 'voyage': {
      const safe = delve.options.map(heading).map((way) => ({ way, left: delve.lamp - lampRisk(way).worst }));
      if (Math.max(...safe.map(({ left }) => left), hasArrived(delve) ? delve.lamp - 1 : -9) <= 0 || (hasArrived(delve) && delve.lamp <= returnCost(delve) + 1)) {
        if (kindleCost(life, delve) !== null) return { type: 'kindle' };
        if (returnCost(delve) <= delve.lamp) return { type: 'leaveRealm' };
      }
      if (hasArrived(delve)) return { type: 'explore', index: 0 };
      return best(safe.map(({ way, left }) => way.leagues / (way.lamp + 0.5) + (left > 0 ? 1 : 0)));
    }
  }
}

/** 強敵與守關者有法則要應付時，逐一試過五座領域；差距明顯才換，免得來回改 */
function tuneDomain(life: Life, encounter = life.encounter!): Action | undefined {
  if (!canUnfold(life) || !encounter.laws?.length) return undefined;
  const rate = (domain: Life['loadout']['domain']) => estimateWinRate({ ...life, loadout: { ...life.loadout, domain } }, encounter, 60);
  const now = domainOf(life)!.id;
  const best = openDomains(life).map(({ id }) => ({ id, rate: rate(id) })).reduce((a, b) => (b.rate > a.rate ? b : a));
  return best.id !== now && best.rate > rate(now) + 0.05 ? { type: 'equip', loadout: { ...life.loadout, domain: best.id } } : undefined;
}

/** 圓滿之後先備一道護道：有宗門的回山立大陣，散修去驛站煉陣盤；籌不出來就直接引劫 */
function beforeTribulation(life: Life): Action {
  if (guardsOf(life).length) return { type: 'startTribulation' };
  const way = life.sect ? 'sect' : 'array';
  const place = way === 'sect' ? sectOf(life)!.location : 'voidPost';
  if (life.location !== place && travelMonths(life, place) !== null) return { type: 'move', to: place };
  return whyCannotGuard(life, way) === null ? { type: 'prepareGuard', way } : { type: 'startTribulation' };
}

/** 只打坐的保守玩法，與能遊歷就遊歷、看勝算決定迎戰的玩法 */
function choose(save: LivingSave, wander: boolean): Action {
  const { life } = save;
  if (life.physiqueDraw) {
    if (forced !== undefined) return { type: 'choosePhysique', id: life.physiqueDraw.options[0]! };
    // 挑品階最高的；都是靈體時用掉免費的重抽
    const gradeOf = (id: string) => physiqueGrades.findIndex((g) => g.id === byId(physiques, id).grade);
    const best = life.physiqueDraw.options.reduce((a, b) => (gradeOf(b) > gradeOf(a) ? b : a));
    return gradeOf(best) === 0 && redrawCost(life) === 0 ? { type: 'redrawPhysique' } : { type: 'choosePhysique', id: best };
  }
  const powers = powerChoice(life);
  if (powers) return { type: 'choosePower', id: powers[picks === undefined ? save.worldMonths % 2 : Number(picks[life.bodyState.powers.length] ?? 0)]!.id };
  if (life.treasureOffer) {
    // 能用的裡面輪流挑
    const usable = life.treasureOffer.flatMap((id) => {
      const options = treasureOptions(life, byId(treasures, id));
      return options ? options.map((option) => ({ id, option: option.id })) : [{ id }];
    });
    return { type: 'claimTreasure', ...usable[save.worldMonths % usable.length]! };
  }
  if (life.adventure) {
    // 在付得起的選項中輪流挑，讓每種結果都有機會出現
    const options = openChoices(save, byId(adventures, life.adventure)).flatMap(({ choice, index }) => (whyCannotAfford(save, choice) === null ? [index] : []));
    return { type: 'choose', index: options[save.worldMonths % options.length]! };
  }
  const pause = arenaPause(life);
  if (pause?.fallen) return { type: 'arenaFate', way: pause.health < 0.8 || save.worldMonths % 2 ? 'spare' : 'cripple' };
  if (pause) return { type: estimateWinRate(life, arenaFoe(life, pause), 20) >= 0.7 ? 'arenaNext' : 'arenaLeave' };
  if (life.encounter) {
    // 看過神識情報，換上勝算最高的領域再打
    const better = tuneDomain(life);
    if (better) return better;
    if (canIntimidate(life, life.encounter)) return { type: 'intimidate' };
    // 挑戰之前估過勝算；暫退不花時間，在這裡重估會來回不停
    if (life.encounter.kind === 'boss' || life.encounter.kind === 'scourge' || life.encounter.kind === 'elder' || life.encounter.kind === 'hunt' || life.encounter.kind === 'remnant') return { type: 'fight' };
    if (life.storm && life.storm.cloud >= storms.battle.from) {
      const { win, bolt } = forecast(life, life.encounter, 30);
      const risky = bolt.player > (life.storm.scars >= storms.scars.most ? 0.03 : life.storm.scars === 2 ? 0.3 : 0.6);
      if (risky && !isCornered(life)) return { type: 'avoid' };
      if (win >= (life.encounter.deadly ? 0.75 : 0.5)) return { type: 'fight' };
    }
    // 提審俘虜隨時可以重來，勝算不高就換一個
    const threshold = life.encounter.kind === 'prison' ? 0.92 : life.encounter.kind === 'assembly' ? 0 : life.encounter.deadly ? 0.75 : 0.5;
    if (estimateWinRate(life, life.encounter, 10) >= threshold || isCornered(life)) return { type: 'fight' };
    if (offerCost(life) !== null && life.encounter.deadly && estimateWinRate(life, life.encounter, 10, true) >= Math.max(threshold, 0.75)) return { type: 'fight', offer: true };
    return { type: canSeekRefuge(life) && life.sect!.merit >= refugeCost(life) ? 'refuge' : 'avoid' };
  }
  if (inTribulation(life)) {
    if (life.delve.deciding) return { type: 'chooseFinalEnding', id: whyCannotChoose(save.meta, 'breakBound') === null ? 'breakBound' : 'carveNight' };
    const way = (['miss', 'sight'] as const).find((id) => whyCannotBreach(life, id) === null);
    if (way) return { type: 'useBreach', way };
    return tuneDomain(life, tribulationEncounter(life)) ?? { type: 'advanceTribulation' };
  }
  if (life.delve) return inRealm(save, life.delve as Exclude<Delve, { kind: 'tribulation' }>);
  const omen = weather(save);
  if (omen) return omen;
  // 有把握就引下天罰；修為已滿而別無長進時，賭上這一世
  const seal = dueSeal(life);
  if (seal) {
    const { enemy, strength, laws } = seal.trial;
    const rate = estimateWinRate(life, { enemyId: enemy.id, stage: life.stage, strength, deadly: true, kind: 'scourge', ...(laws && { laws }) }, 40);
    const stuck = isFull(life) && (life.stage % 3 === 2);
    if (rate >= (stuck ? 0.6 : 0.85) || (stuck && remainingMonths(life) < life.lifespanMonths * 0.15)) return { type: 'summonScourge' };
    if (stuck) return life.afflictions.some((a) => a.id === 'meridian') ? { type: 'rest' } : locationOf(life).kind === 'sect' || locationOf(life).kind === 'secretRealm' || inAbode(life) ? roaming(save) ?? { type: 'rest' } : { type: 'travel' };
  }
  // 仙體結丹前打不過多少人，一半的年頭閉門打坐
  if (isImmortal(life) && life.stage < 6 && !isFull(life) && Math.floor(life.ageMonths / 24) % 2 === 0 && !life.afflictions.some(({ id }) => id === 'meridian')) return { type: 'sit', months: 12 };
  // 噬道之體快挨餓時，放下別的事去找對手
  const { hungerMonthsLimit } = traitsOf(life);
  if (hungerMonthsLimit && life.bodyState.hungry > hungerMonthsLimit / 2 && !life.afflictions.some((a) => a.id === 'meridian')) {
    const ground = hunt(life);
    return life.location === ground || travelMonths(life, ground) === null ? { type: 'travel' } : { type: 'move', to: ground };
  }
  if (locationOf(life).kind === 'sect' && isFull(life) && wander && life.stage % 3 !== 2) return advance(life);
  // 每個欄位都換上階級最高的一件
  for (const id of traitsOf(life).noGear ? [] : life.gear.owned) {
    const item = byId(gearItems, id);
    if (item.tier > (wornItem(life, item.slot)?.tier ?? -1)) return { type: 'wear', slot: item.slot, id };
  }
  // 練到五重就參悟化境，兩條輪流選
  const attained = life.knownSkills.find((id) => canAttain(life, id));
  if (attained) return { type: 'chooseMasteryBranch', skillId: attained, branchId: byId(skills, attained).branches![save.worldMonths % 2]!.id };
  // 道統也輪流選；元嬰後輔修能與主修共鳴的功法
  const settling = life.knownArts.map((id) => byId(arts, id)).find((art) => canSettleArt(life, art));
  if (settling) return { type: 'chooseArtBranch', artId: settling.id, branchId: settling.layers![2]!.branches![save.worldMonths % 2]!.id };
  if (canStudySecond(life) && life.loadout.art && !life.loadout.second) {
    const main = byId(arts, life.loadout.art);
    const others = life.knownArts.map((id) => byId(arts, id)).filter((art) => art.id !== main.id && canStudy(life, art));
    const partner = others.find((art) => resonancesOf(main, art).length > 0) ?? others[0];
    if (partner) return { type: 'equip', loadout: { ...life.loadout, second: partner.id } };
  }
  const spare = life.knownSkills.find(
    (id) => !life.loadout.skills.includes(id) && canUseSkill(life, byId(skills, id)) && byId(skills, id).effects.some((e) => ATTACKING.includes(e.type)),
  );
  if (spare && life.loadout.skills.length < skillSlots(life)) {
    return { type: 'equip', loadout: { ...life.loadout, skills: [...life.loadout.skills.filter((id) => canUseSkill(life, byId(skills, id))), spare] } };
  }
  // 秘傳要求某門技法的熟練度時，把它放在第一格來練
  const trained = heirloomOf(life)?.requires.find((r) => r.type === 'mastery');
  if (trained?.type === 'mastery' && life.knownSkills.includes(trained.skill) && canUseSkill(life, byId(skills, trained.skill)) && !life.loadout.skills.includes(trained.skill)) {
    return { type: 'equip', loadout: { ...life.loadout, skills: [trained.skill, ...life.loadout.skills].slice(0, skillSlots(life)) } };
  }
  const studied = life.knownArts.filter((id) => canStudy(life, byId(arts, id)));
  const sectArt = studied.find((id) => heirlooms.some((item) => item.art === id)) ?? studied.find((id) => sects.some((s) => s.art === id));
  if (sectArt && life.loadout.art !== sectArt && life.stage >= 3) {
    // 換了功法，有些技法就施展不了
    const loadout = { ...life.loadout, art: sectArt, second: null };
    return { type: 'equip', loadout: { ...loadout, skills: loadout.skills.filter((id) => canUseSkill(life, byId(skills, id), loadout)).slice(0, skillSlots(life)) } };
  }
  if (isAtCap(life)) return beforeTribulation(life);
  // 有洞府的人，衝擊大境界前先回洞府
  const retreating = life.abode !== null && isFull(life) && life.stage % 3 === 2;
  if (retreating && !inAbode(life) && travelMonths(life, abodeRules.site) !== null) return { type: 'move', to: abodeRules.site };
  if ((retreating || !wander) && inAbode(life)) {
    const potion = alchemy(life);
    if (potion) return potion;
  }
  // 回到洞府就等突破完再出門，否則會在洞府與坊市之間來回
  if (wander && !(retreating && inAbode(life))) {
    const roam = roaming(save);
    if (roam) return roam;
  }
  const hurt = life.afflictions.some((a) => a.id === 'meridian');
  const canCalm = life.attributes.mood < Math.min(10, life.birthMood + 3);
  if (hurt || (isFull(life) && canCalm)) return { type: 'rest' };
  // 結丹前先把根基打磨到底
  if (life.stage === 5 && isFull(life) && settlingMonthsLeft(life) > 0) return { type: 'sit', months: 6 };
  if (isFull(life)) return advance(life);
  return wander ? { type: 'travel' } : canSitThrough(life) ? { type: 'sitUntilFull' } : { type: 'sit', months: 12 };
}

/** 用 --without=trades,ways 拿掉幾頁，比較那幾頁的份量；--route=sword 固定走一條本命道途，沒寫就四條輪流 */
/** 加 --vault=off 不用寶庫，用來比較 */
const useVault = !process.argv.includes('--vault=off');
/** 寶庫與長老用度各用了幾次，累計與身後剩下的貢獻依最後的階級分開 */
const spent: Record<string, number> = {};
const purse = ranks.map(({ name }) => ({ 階級: name, 世數: 0, 累計: 0, 剩餘: 0 }));
const option = (name: string) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const dropped = option('without')?.split(',') ?? [];
/** 仙體每道封印選左（0）或右（1），例如 --powers=0101010，沒寫就輪流 */
const picks = option('powers');
const wayOfLife = (index: number): string => option('route') ?? routes[index % routes.length]!.id;

/** 輪迴樹升滿時的節點，不含情境與尚未開放的 */
const fullTree = Object.fromEntries(perks.flatMap((perk) => (perk.unavailable || dropped.includes(byId(perkBranches, perk.branch).page ?? '') ? [] : [[perk.id, perk.costs.length]])));
const nothing: Record<string, number> = {};

function simulate(wander: boolean, total: number, tree = nothing, active: string[] = [], abode: Abode | null = null, origin?: string): void {
  const rows = new Map<string, Row>();
  const cores = new Map<string, number>();
  const demons = { player: 0, enemy: 0 };
  const trials = Object.fromEntries(Object.keys(sectTrials.templates).map((kind) => [kind, { 進入: 0, 走完: 0, 力竭: 0 }]));
  const landmarks = Object.fromEntries(bosses.map(({ enemy }) => [enemy.name, { 交手: 0, 勝: 0 }]));
  const late = Object.fromEntries(legends.map(({ enemy }) => [enemy.name, { 交手: 0, 勝: 0, 分: 0 }]));
  const sky = { 圓滿: 0, 天痕: 0, 試雷: 0, 破綻: 0, 忘記: 0 };
  const steps = Object.fromEntries(['第一劫', '第二劫', '第三劫'].map((name) => [name, { 交手: 0, 勝: 0 }]));
  const finals = new Map<string, number>();
  let guarded = 0;
  const assemblies = Object.fromEntries(assembly.groups.map(({ name }) => [name, { 赴會: 0, 上籤表: 0, 勝場: 0, 進決賽: 0, 奪魁: 0 }]));
  const masks = { 潛入: 0, 識破: 0, 過關: 0, 殺出城: 0, 丟下: 0, 身死: 0, 得手: 0 };
  const palace = { 進入: 0, 走完: 0, 敗退: 0, 自行離開: 0 };
  const chosen = new Map<string, number>();
  const deeds = { 處置: 0, 作惡: 0, 獵名: 0, 得手: 0, 攻山: 0, 攻破: 0 };
  const paths = Object.fromEntries((['righteous', 'demonic'] as const).map((id) => [id, { 世數: 0, 圓滿: 0, 死鬥身亡: 0, 內門: 0, 真傳: 0, 長老: 0, 惡名: 0, 血鬥勝: 0, 血鬥敗: 0, 魔令勝: 0, 魔令敗: 0, 尋仇: 0, 奪位: 0, 避禍: 0 }]));
  const blood = { 登臺: 0, 勝場: 0, 收手: 0, 落敗: 0, 棄戰: 0, 全勝: 0, 繳靈石: 0, 繳氣血: 0, 繳壽元: 0, 抓人勝: 0, 抓人敗: 0, 抗稅勝: 0, 抗稅敗: 0, 收帳: 0 };
  /** 收割與餘波各遇到幾次，以及遇上時的年紀 */
  const fallout = Object.fromEntries(adventures.filter(({ during, choices = [] }) => during === 'aftermath' || choices.some(({ outcomes }) => outcomes.some(({ effects }) => effects.some(({ type }) => type === 'deed')))).map(({ id }) => [id, { 次數: 0, 年紀: 0 }]));
  const bySect = new Map<string, { lives: number; cap: number; slain: number; heirloom: number }>();
  for (let seed = first; seed < first + total; seed++) {
    const start = newSave(seed * 7919);
    start.meta.upgrades = { ...tree };
    start.meta.route = wayOfLife(seed);
    start.meta.scenariosOn = active;
    if (origin) start.meta.destined = { id: origin, paid: 0 };
    start.meta.scenarios = active;
    start.meta.abode = abode && { ...abode };
    if (wearing) Object.assign(start.meta, { relics: wearing, equipped: wearing });
    let save: Save = act(start, { type: 'reincarnate' }).save;
    if (save.phase !== 'life') throw new Error('投胎失敗');
    if (forced) save.life.physiqueDraw!.options = [forced];
    if (forced === '') save.life.physiqueDraw = null;
    const grade = rootGrade(save.life.roots).id;
    const row = rows.get(grade) ?? {
      lives: 0, foundation: 0, golden: 0, nascent: 0, soulFormation: 0, voidRefining: 0, bodyIntegration: 0, mahayana: 0, intimidated: 0, cap: 0, actions: 0, rank: 0, pieces: 0, wholes: 0, daoDeath: 0, slain: 0,
      ageAtFoundation: 0, points: 0, adventures: 0, fights: 0, wins: 0, skills: 0, gear: 0, crippled: 0, unbroken: 0,
    };
    rows.set(grade, row);
    row.lives += 1;
    let reached = 0;
    let rank = -1;
    let capped = false;
    let known = 0;
    let pieces = 0;
    let gear = 0;
    let sect = '';
    let faction = '';
    let infamy = 0;
    let core = '';
    let standing: Life['sect'] = null;
    let heirloom = false;
    let crippled = false;
    while (save.phase === 'life') {
      const { life }: LivingSave = save;
      known = life.knownSkills.length + life.knownArts.length;
      pieces = Math.max(0, ...Object.values(life.formations));
      gear = life.gear.owned.length;
      sect = sectOf(life)?.name ?? sect;
      faction = sectOf(life)?.faction ?? faction;
      infamy = life.infamy;
      crippled = crippledOf(life) !== null;
      heirloom ||= life.heirlooms.length > 0;
      row.actions += 1;
      rank = Math.max(rank, life.sect?.rank ?? -1);
      const realm = Math.floor(life.stage / 3);
      if (realm > reached) {
        reached = realm;
        row[(['foundation', 'golden', 'nascent', 'soulFormation', 'voidRefining', 'bodyIntegration', 'mahayana'] as const)[realm - 1]!] += 1;
        if (realm === 1) row.ageAtFoundation += life.ageMonths / 12;
      }
      if (!capped && isAtCap(life)) {
        capped = true;
        sky.圓滿 += 1;
        sky.天痕 += life.heaven.trace;
        sky.試雷 += life.heaven.lastThunder >= 0 ? 1 : 0;
        sky.破綻 += life.heaven.breaches;
        sky.忘記 += life.heaven.forgotten.length;
        row.cap += 1;
      }
      core = life.goldenCore ?? core;
      const action = choose(save, wander);
      const event = life.adventure && action.type === 'choose' ? fallout[life.adventure] : undefined;
      if (event) {
        event.次數 += 1;
        event.年紀 += life.ageMonths / 12;
      }
      const good = action.type === 'redeem' ? life.sect!.vault!.items[action.index]! : null;
      const deed = good ? (good.kind === 'gear' ? '裝備' : vaultOffer(life, good).name.replace(/^.*的丹方$/, '丹方')) : ({ collectDues: '堂口貢獻', borrowRegalia: '鎮宗之寶', bequeath: '留功', reclaimBequest: '取回' } as Record<string, string>)[action.type] ?? (action.type === 'useFacility' && action.option === 'ancestralRetreat' ? '祖地閉關' : null);
      if (deed) spent[deed] = (spent[deed] ?? 0) + 1;
      standing = life.sect ?? standing;
      const result = act(save, action);
      if (life.storm) {
        const { battle, outcome } = result;
        if (battle?.report.bolt) thunder[battle.report.bolt.target === 'enemy' ? '引到對手' : '戰中劈己'] += 1;
        if (outcome?.bolt) thunder.關中 += 1;
        if (action.type === 'shelter') thunder[({ face: '硬接', strain: '再拖', town: '躲坊市', sect: '躲宗門' } as const)[action.way]] += 1;
        if (result.save.phase === 'settlement' && result.save.settlement.endingId === 'cloudBound') thunder.雷下身亡 += 1;
      }
      if (action.type === 'takeBounty') townTally.揭榜 += 1;
      if (action.type === 'gossip') townTally.打聽 += 1;
      if (action.type === 'buyCurio') townTally.舊貨 += 1;
      if (action.type === 'sellGear') {
        townTally.賣裝備 += 1;
        townTally.賣得靈石 += saleValue(life, byId(gearItems, action.id));
      }
      if (action.type === 'claimBounty') {
        townTally.領賞 += 1;
        townTally.榜上靈石 += life.town.bounties[action.index]!.stones;
      }
      const met = life.encounter?.kind;
      if (faction && action.type === 'refuge') paths[faction]!.避禍 += 1;
      if (faction && action.type === 'fight') {
        const won = result.battle!.report.winner === 'player';
        if (met === 'blood') paths[faction]![won ? '血鬥勝' : '血鬥敗'] += 1;
        if (met === 'writ') paths[faction]![won ? '魔令勝' : '魔令敗'] += 1;
        if (met === 'feud') paths[faction]!.尋仇 += 1;
      }
      if (life.adventure?.startsWith('captive')) deeds.處置 += 1;
      if (life.adventure === 'siege3') deeds.攻破 += 1;
      if (action.type === 'crime') deeds.作惡 += 1;
      if (action.type === 'siege') deeds.攻山 += 1;
      if (action.type === 'pursueMark') deeds.獵名 += 1;
      if (met === 'quarry' && action.type === 'fight' && result.battle!.report.winner === 'player') deeds.得手 += 1;
      if (met === 'usurper') paths[faction]!.奪位 += 1;
      if (action.type === 'arena') blood.登臺 += 1;
      if (action.type === 'arenaLeave') blood.收手 += 1;
      if (action.type === 'arenaFate' && life.sect!.arena!.wins === factionRules.arena.strengths.length) blood.全勝 += 1;
      if (met === 'arena' && action.type === 'avoid') blood.棄戰 += 1;
      if (action.type === 'collectTithe') blood.收帳 += 1;
      if (action.type === 'tithe' && action.way !== 'captive' && action.way !== 'refuse') blood[({ stones: '繳靈石', blood: '繳氣血', lifespan: '繳壽元' } as const)[action.way]] += 1;
      if (result.battle && (met === 'arena' || met === 'tithe' || met === 'enforcer')) {
        const won = result.battle.report.winner === 'player';
        blood[met === 'arena' ? (won ? '勝場' : '落敗') : met === 'tithe' ? (won ? '抓人勝' : '抓人敗') : won ? '抗稅勝' : '抗稅敗'] += 1;
      }
      if (isTrial(life.delve) && result.save.phase === 'life' && !result.save.life.delve) {
        const record = trials[life.delve.kind]!;
        const { text } = result.save.life.chronicle.filter((entry) => entry.text.includes(trialOf(life)!.name)).at(-1)!;
        record.進入 += 1;
        if (text.startsWith('走完')) record.走完 += 1;
        if (text.includes('力竭')) record.力竭 += 1;
      }
      const after = result.save.phase === 'life' ? result.save.life : null;
      if (!life.delve && after?.delve?.kind === 'disguise') masks.潛入 += 1;
      if (life.delve?.kind === 'disguise') {
        const next = after?.delve?.kind === 'disguise' ? after.delve : null;
        if (life.delve.gate === null && next && next.gate !== null) masks.識破 += 1;
        if (life.encounter && next && next.gate! > life.delve.gate!) masks.過關 += 1;
        if (life.encounter && next?.over) masks.殺出城 += 1;
        if (life.encounter && action.type === 'avoid') masks.丟下 += 1;
        else if (life.encounter && !next) masks.身死 += 1;
        if (!life.delve.over && next?.over && next.job) masks.得手 += 1;
      }
      if (life.delve?.kind === 'assembly' && life.delve.day < 4 && result.save.phase === 'life' && result.save.life.delve?.kind === 'assembly' && result.save.life.delve.day === 4) {
        const record = assemblies[assembly.groups[life.delve.group]!.name]!;
        const wins = winsOf(life.delve);
        record.赴會 += 1;
        record.勝場 += wins;
        if (life.delve.seat === 'done') record.上籤表 += 1;
        if (wins >= roundsOf(life.delve.group).length - 1) record.進決賽 += 1;
        if (isChampion(result.save.life.delve)) record.奪魁 += 1;
      }
      if (action.type === 'startTribulation' && guardsOf(life).length) guarded += 1;
      if (action.type === 'advanceTribulation' && inTribulation(life)) {
        const record = Object.values(steps)[life.delve.step - 1]!;
        record.交手 += 1;
        if (result.battle!.report.winner === 'player') record.勝 += 1;
      }
      if (result.battle && (met === 'elder' || met === 'hunt' || met === 'remnant')) {
        const record = late[byId(legends, life.encounter!.enemyId).enemy.name]!;
        record.交手 += 1;
        if (result.battle.parted) record.分 += 1;
        else if (result.battle.report.winner === 'player') record.勝 += 1;
      }
      if (met === 'boss' && result.battle) {
        const record = landmarks[byId(bosses, life.encounter!.enemyId).enemy.name]!;
        record.交手 += 1;
        if (result.battle.report.winner === 'player') record.勝 += 1;
      }
      if (result.battle && canUnfold(life)) chosen.set(domainOf(life)!.name, (chosen.get(domainOf(life)!.name) ?? 0) + 1);
      if (life.delve?.kind === 'palace' && result.save.phase === 'life' && !result.save.life.delve) {
        palace.進入 += 1;
        palace[action.type === 'leaveRealm' ? '自行離開' : result.battle?.report.winner === 'player' ? '走完' : '敗退'] += 1;
      }
      if (result.outcome?.battle) demons[result.outcome.battle.report.winner] += 1;
      save = result.save;
      if (action.type === 'intimidate') row.intimidated += 1;
      if (result.story) row.adventures += 1;
      if (result.battle) {
        row.fights += 1;
        if (result.battle.report.winner === 'player') row.wins += 1;
      }
    }
    row.skills += known;
    if (crippled) row.crippled += 1;
    if (crippled && capped) row.unbroken += 1;
    row.gear += gear;
    row.rank += rank + 1;
    row.pieces += pieces;
    if (pieces >= 3) row.wholes += 1;
    if (faction) {
      const path = paths[faction]!;
      path.世數 += 1;
      path.惡名 += infamy;
      if (capped) path.圓滿 += 1;
      if (rank >= 1) path.內門 += 1;
      if (rank >= 2) path.真傳 += 1;
      if (rank >= 3) path.長老 += 1;
      if (save.phase === 'settlement' && save.settlement.endingId.endsWith('Slain')) path.死鬥身亡 += 1;
    }
    if (sect) {
      const entry = bySect.get(sect) ?? { lives: 0, cap: 0, slain: 0, heirloom: 0 };
      bySect.set(sect, entry);
      entry.lives += 1;
      if (capped) entry.cap += 1;
      if (heirloom) entry.heirloom += 1;
      if (save.phase === 'settlement' && save.settlement.endingId.endsWith('Slain')) entry.slain += 1;
    }
    if (standing) {
      const line = purse[(standing as NonNullable<Life['sect']>).rank]!;
      line.世數 += 1;
      line.累計 += standing.totalMerit;
      line.剩餘 += standing.merit;
    }
    if (save.phase !== 'settlement') continue;
    row.points += save.settlement.total;
    const { name: final } = byId(endings, save.settlement.endingId);
    if (capped) finals.set(final, (finals.get(final) ?? 0) + 1);
    if (core) cores.set(core, (cores.get(core) ?? 0) + 1);
    if (save.settlement.endingId === 'deviationDeath') row.daoDeath += 1;
    if (save.settlement.endingId.endsWith('Slain')) row.slain += 1;
  }

  if (forced !== undefined || wearing) {
    const all = [...rows.values()];
    const sum = (key: keyof Row) => all.reduce((acc, row) => acc + row[key], 0);
    console.log(JSON.stringify({ id: forced ?? wearing, lives: total, foundation: sum('foundation'), golden: sum('golden'), nascent: sum('nascent'), cap: sum('cap'), slain: sum('slain'), fights: sum('fights'), wins: sum('wins'), points: Math.round(sum('points') / total), demon: demons, cores: Object.fromEntries(cores), assemblies, masks }));
    return;
  }
  const percent = (n: number, d: number) => (d ? `${((n / d) * 100).toFixed(0)}%` : '-');
  console.log(`\n${wander ? '遊歷為主' : '只打坐'}${tree === nothing ? '' : '，輪迴樹升滿'}${active.map((id) => `，${byId(scenarios, id).name}`).join('')}${abode ? '，洞府滿級' : ''}${origin ? `，${byId(origins, origin).name}` : ''}`);
  console.table(rootGrades.flatMap(({ id, name }) => {
    const r = rows.get(id);
    return r ? [{
      靈根: name, 世數: r.lives, 築基: percent(r.foundation, r.lives), 金丹: percent(r.golden, r.lives), 元嬰: percent(r.nascent, r.lives), 化神: percent(r.soulFormation, r.lives), 煉虛: percent(r.voidRefining, r.lives), 合體: percent(r.bodyIntegration, r.lives), 大乘: percent(r.mahayana, r.lives), 圓滿: percent(r.cap, r.lives),
      身死道消: percent(r.daoDeath, r.lives), 死鬥身亡: percent(r.slain, r.lives), 殘軀: r.crippled, 殘軀圓滿: r.unbroken,
      築基年齡: (r.ageAtFoundation / r.foundation).toFixed(0), 平均點數: (r.points / r.lives).toFixed(0),
      每世奇遇: (r.adventures / r.lives).toFixed(0), 每世戰鬥: (r.fights / r.lives).toFixed(0), 勝率: percent(r.wins, r.fights), 每世威壓: (r.intimidated / r.lives).toFixed(1), 所學: (r.skills / r.lives).toFixed(1), 裝備: (r.gear / r.lives).toFixed(1),
      宗門階級: (r.rank / r.lives).toFixed(1), 殘陣: (r.pieces / r.lives).toFixed(1), 陣法合成: percent(r.wholes, r.lives), 每世行動: (r.actions / r.lives).toFixed(0),
    }] : [];
  }));
  console.log(`心魔戰 勝 ${demons.player} 敗 ${demons.enemy}。金丹 ${balance.goldenCore.grades.map(({ id, name }) => `${name} ${cores.get(id) ?? 0}`).join('，')}`);
  if (finals.size) {
    console.log(`渡劫：備妥護道 ${guarded}。圓滿之後的結局 ${[...finals].map(([name, count]) => `${name} ${count}`).join('，')}`);
    console.table(steps);
  }
  if (wander) {
    console.log(assembly.name);
    console.table(assemblies);
    console.log(`易容潛入 ${Object.entries(masks).map(([key, count]) => `${key} ${count}`).join('，')}`);
    console.log('道標強敵');
    console.table(landmarks);
    console.log('後期強敵');
    console.table(late);
    const each = (value: number) => (value / Math.max(1, sky.圓滿)).toFixed(1);
    console.log(`圓滿 ${sky.圓滿} 世，平均天痕 ${each(sky.天痕)}，遇過試雷 ${percent(sky.試雷, sky.圓滿)}，破綻 ${each(sky.破綻)}，被 ${each(sky.忘記)} 人忘記`);
    console.log(`倒懸古宮 ${Object.entries(palace).map(([key, count]) => `${key} ${count}`).join('，')}。煉虛後每場展開的領域 ${[...chosen].map(([name, count]) => `${name} ${count}`).join('，') || '無'}`);
  }
  if (bySect.size) {
    console.log('宗門秘境');
    console.table(trials);
    console.log('正派與魔道');
    console.log('魔宗作惡的總次數', deeds);
    console.table(Object.fromEntries(Object.entries(paths).map(([id, path]) => [id === 'righteous' ? '正派' : '魔道', { ...path, 惡名: path.世數 ? Math.round(path.惡名 / path.世數) : 0 }])));
    console.log('血擂與血稅');
    console.table([blood]);
    console.log('收割與餘波');
    console.table(Object.fromEntries(Object.entries(fallout).map(([id, { 次數, 年紀 }]) => [byId(adventures, id).name, { 次數, 平均年紀: 次數 ? Math.round(年紀 / 次數) : 0 }])));
    console.log('寶庫與貢獻');
    console.table(purse.map((line) => ({ ...line, 累計: Math.round(line.累計 / (line.世數 || 1)), 剩餘: Math.round(line.剩餘 / (line.世數 || 1)) })));
    console.log(Object.entries(spent).sort((a, b) => b[1] - a[1]).map(([name, count]) => `${name} ${count}`).join('，'));
    console.log('各宗門');
    console.table(sects.flatMap(({ name }) => {
      const entry = bySect.get(name);
      return entry ? [{ 宗門: name, 世數: entry.lives, 圓滿: percent(entry.cap, entry.lives), 死鬥身亡: percent(entry.slain, entry.lives), 得秘傳: percent(entry.heirloom, entry.lives) }] : [];
    }));
  }
}

/** 同一份存檔連續輪迴，有點數就點亮或升級最便宜的節點，檢查輪迴樹的節奏 */
function growTree(wander: boolean, players: number, lives: number): void {
  const total = Array.from({ length: lives }, () => ({ lit: 0, points: 0, foundation: 0, cap: 0, slain: 0 }));
  const finished: number[] = [];
  for (let player = 0; player < players; player++) {
    let save: Save = newSave(player * 104729 + 1);
    let done = false;
    for (const row of total) {
      for (;;) {
        const { meta }: Save = save;
        const next = perks
          .filter((perk) => whyLocked(meta, perk) === null)
          .flatMap((perk) => ({ id: perk.id, cost: nextCost(meta, perk) ?? Infinity }))
          .sort((a, b) => a.cost - b.cost)[0]!;
        if (next.cost > meta.points) break;
        save = act(save, { type: 'unlockPerk', id: next.id }).save;
      }
      const lit = Object.values(save.meta.upgrades).reduce((sum, level) => sum + level, 0);
      row.lit += lit;
      if (!done && lit === perks.reduce((sum, perk) => sum + (perk.unavailable ? 0 : perk.costs.length), 0)) {
        done = true;
        finished.push(save.meta.lives);
      }
      const heir = heirArts(save.meta).at(-1);
      if (heir) save = act(save, { type: 'chooseHeirArt', id: heir.id }).save;
      save = act(save, { type: 'reincarnate' }).save;
      let capped = false;
      while (save.phase === 'life') {
        capped ||= isAtCap(save.life);
        save = act(save, choose(save, wander)).save;
      }
      if (save.phase !== 'settlement') throw new Error('沒有結算');
      row.points += save.settlement.total;
      if (save.settlement.maxStage >= 3) row.foundation += 1;
      if (capped) row.cap += 1;
      if (save.settlement.endingId.endsWith('Slain')) row.slain += 1;
      save = act(save, { type: 'nextLife' }).save;
    }
  }
  const share = (n: number) => `${((n / players) * 100).toFixed(0)}%`;
  console.log(`\n輪迴樹，${wander ? '遊歷為主' : '只打坐'}。${finished.length}/${players} 人在 ${lives} 世內升滿${finished.length ? `，平均第 ${(finished.reduce((a, b) => a + b, 0) / finished.length).toFixed(0)} 世` : ''}`);
  console.table(Object.fromEntries(total.flatMap((row, i) => (i === 0 || (i + 1) % 5 === 0 ? [[`第 ${i + 1} 世`, {
    已點級數: (row.lit / players).toFixed(1), 該世點數: (row.points / players).toFixed(0),
    築基: share(row.foundation), 圓滿: share(row.cap), 死鬥身亡: share(row.slain),
  }]] : []))));
}

/** 只有體質不同的兩個人對打：同樣的靈根、功法、技法與裝備，看體質值多少勝率；「相當戰力」是對手全屬性要乘上多少才打成平手 */
function duelPhysiques(ids: string[]): void {
  const meta = newSave(1).meta;
  const table = gradedPhysiques.filter(({ id }) => ids.length === 0 || ids.includes(id)).map((physique) => {
    const { id, name, routes: suited } = physique;
    const fits = sects.filter((sect) => !suited.length || suited.some((route) => byId(routes, route).sects.includes(sect.id)));
    const rate = (stage: number, offset: number, offer: boolean, devoured: number, strength = 1) => {
      let wins = 0;
      const trials = Math.ceil(360 / fits.length);
      for (const sect of fits) {
        const life = createLife(new Rng(stage * 31 + 7), meta);
        const realm = Math.floor(stage / 3);
        const known = sect.skills.slice(0, 1 + realm);
        Object.assign(life, {
          originId: 'orphan', roots: sect.element ? [sect.element] : ['fire'], stage, maxStage: stage, physiqueDraw: null, attributes: { insight: 5, mood: 5, luck: 5 },
          knownArts: [sect.art], knownSkills: known, mastery: Object.fromEntries(known.map((skill) => [skill, 200])), lifespanMonths: 6000,
          loadout: { art: sect.art, second: null, formation: null, skills: known },
        });
        const worn = Object.fromEntries((['sword', 'robe', 'treasure'] as const).map((slot) => [slot, gearItems.find((item) => item.slot === slot && item.tier === Math.min(realm, 2) && !item.passive.elementDamage)?.id ?? null]));
        life.gear = { owned: Object.values(worn).filter((item) => item !== null), worn: worn as Life['gear']['worn'] };
        const rival = structuredClone(life);
        Object.assign(rival, { stage: stage + offset, name: '對手' });
        choosePhysique(Object.assign(life, { physiqueDraw: { options: [id], redraws: 0 } }), id, meta);
        life.bodyState.devoured = devoured;
        const [own, foe] = [playerFighter(life), playerFighter(rival)];
        if (offer) own.innates!.push(readyInnate(physique.vow!.innate));
        for (const key of Object.keys(foe.stats) as (keyof typeof foe.stats)[]) foe.stats[key] *= strength;
        const rng = new Rng(77);
        for (let i = 0; i < trials; i++) if (simulateBattle(own, foe, rng).winner === 'player') wins += 1;
      }
      return wins / trials / fits.length;
    };
    const share = (value: number) => `${Math.round(value * 100)}%`;
    /** 戰力相差多少才打成平手，二分逼近 */
    const worth = (offer: boolean, devoured: number) => {
      let [low, high] = [0.8, 1.8];
      for (let i = 0; i < 6; i++) {
        const middle = (low + high) / 2;
        if (rate(7, 0, offer, devoured, middle) > 0.5) low = middle;
        else high = middle;
      }
      return ((low + high) / 2).toFixed(2);
    };
    const row = (label: string, offer = false, devoured = 0) => ({
      體質: label, 品階: byId(physiqueGrades, physique.grade).name, 築基: share(rate(4, 0, offer, devoured)), 金丹: share(rate(7, 0, offer, devoured)), 元嬰: share(rate(9, 0, offer, devoured)), 金丹越一階: share(rate(7, 1, offer, devoured)), 相當戰力: worth(offer, devoured),
    });
    return [row(name), ...(physique.vow ? [row(`${name}（燃命）`, true)] : []), ...(physique.traits.deadlyWinPermanentAllStats ? [row(`${name}（噬五人）`, false, 5)] : [])];
  });
  console.table(table.flat());
}

/** 只有飾品不同的兩個人對打：各階的勝率、相當於全屬性多少，與每場發動幾次 */
function duelRelics(): void {
  const { meta } = newSave(1);
  const sets: [string, string[], string | null, string][] = [
    ['沒有飾品', [], null, '\\0'], ['斷鋒墜', ['brokenTassel'], null, '斷鋒墜'], ['星砂漏', ['starSand'], null, '星砂漏'], ['護心鱗', ['heartScale'], null, '護心鱗'], ['鎮魂小印', ['stillSeal'], null, '鎮魂小印'], ['定海砂', ['seaSand'], null, '定海砂'],
    ['玉蟬（戰死）', ['cicada'], 'beast', '\\0'], ['玉蟬（第一世）', ['cicada'], null, '\\0'], ['劍歸', ['brokenTassel', 'starSand'], null, '劍意存滿'], ['風平浪靜', ['heartScale', 'seaSand'], null, '風平浪靜'],
  ];
  const table = sets.map(([label, relics, past, mark]) => {
    let procs = 0;
    let fought = 0;
    const rate = (stage: number, strength = 1, each = 12) => {
      let wins = 0;
      for (const sect of sects) {
        const life = createLife(new Rng(stage * 31 + 7), meta);
        const realm = Math.floor(stage / 3);
        const known = sect.skills.slice(0, 1 + realm);
        Object.assign(life, {
          originId: 'orphan', roots: sect.element ? [sect.element] : ['fire'], stage, maxStage: stage, physiqueDraw: null, attributes: { insight: 5, mood: 5, luck: 5 },
          knownArts: [sect.art], knownSkills: known, mastery: Object.fromEntries(known.map((skill) => [skill, 200])), lifespanMonths: 6000,
          loadout: { ...life.loadout, art: sect.art, second: null, formation: null, skills: known },
        });
        const rival = structuredClone(life);
        Object.assign(life, { relics });
        life.relicState.past = past;
        const own = playerFighter(life);
        // 對手輪流來自各宗，才碰得到各種控制與負面狀態
        const other = sects[(sects.indexOf(sect) + 7) % sects.length]!;
        Object.assign(rival, { roots: other.element ? [other.element] : ['fire'], knownArts: [other.art], knownSkills: other.skills.slice(0, 1 + realm), mastery: Object.fromEntries(other.skills.map((skill) => [skill, 200])) });
        Object.assign(rival.loadout, { art: other.art, skills: rival.knownSkills });
        const foe = playerFighter(rival);
        for (const key of Object.keys(foe.stats) as (keyof typeof foe.stats)[]) foe.stats[key] *= strength;
        const rng = new Rng(77);
        for (let i = 0; i < each; i++) {
          const report = simulateBattle(own, foe, rng);
          if (report.winner === 'player') wins += 1;
          fought += 1;
          procs += report.rounds.flatMap(({ lines }) => lines).filter(({ text }) => text.includes(mark)).length;
        }
      }
      return wins / sects.length / each;
    };
    const worth = (stage: number) => {
      let [low, high] = [0.7, 1.5];
      for (let i = 0; i < 6; i++) {
        const middle = (low + high) / 2;
        if (rate(stage, middle, 24) > 0.5) low = middle;
        else high = middle;
      }
      return ((low + high) / 2).toFixed(2);
    };
    const share = (value: number) => `${Math.round(value * 100)}%`;
    const shares = [4, 7, 10, 16].map((stage) => share(rate(stage, 1, 24)));
    const each = (procs / fought).toFixed(2);
    return { 飾品: label, 築基: shares[0], 金丹: shares[1], 元嬰: shares[2], 煉虛: shares[3], 金丹相當: worth(7), 煉虛相當: worth(16), 每場發動: each };
  });
  console.table(table);
}

/** 宗門獨特寶物：同門帶著空位、地階、天階與本宗寶物，對上各宗同階弟子的勝率 */
function duelSignatures(): void {
  const { meta } = newSave(1);
  const each = Number(option('each') ?? 6);
  const chosen = option('signatures')?.split(',');
  const tough = Number(option('foes') ?? 1);
  const make = (sect: (typeof sects)[number], stage: number, worn?: GearItem): Life => {
    const life = createLife(new Rng(stage * 31 + 7), meta);
    const known = sect.skills.slice(0, 1 + Math.min(3, Math.floor(stage / 3)));
    Object.assign(life, {
      originId: 'orphan', roots: sect.element ? [sect.element] : ['fire'], stage, maxStage: stage, physiqueDraw: null, attributes: { insight: 5, mood: 5, luck: 5 },
      knownArts: [sect.art], knownSkills: known, mastery: Object.fromEntries(known.map((skill) => [skill, 200])), lifespanMonths: 6000,
      loadout: { ...life.loadout, art: sect.art, second: null, formation: null, skills: [...known].reverse() },
    });
    if (worn) life.gear = { owned: [worn.id], worn: { sword: null, robe: null, treasure: null, [worn.slot]: worn.id } };
    return life;
  };
  const rate = (sect: (typeof sects)[number], stage: number, worn?: GearItem) => {
    const own = playerFighter(make(sect, stage, worn));
    if (worn?.passive.signature?.type === 'myriad') own.houses = Number(option('houses') ?? 8);
    if (worn?.passive.signature?.type === 'oath') own.vow = Number(option('vow') ?? 1);
    // 甕裡裝著同階的對手
    if (worn?.passive.signature?.type === 'urn') own.soul = { name: '舊敵', stage, might: Math.max(own.stats.attack, own.stats.spirit) };
    const rng = new Rng(77);
    let wins = 0;
    for (const other of sects) {
      const foe = playerFighter(make(other, stage));
      for (const key of Object.keys(foe.stats) as (keyof typeof foe.stats)[]) foe.stats[key] *= tough;
      for (let i = 0; i < each; i++) if (simulateBattle(own, foe, rng).winner === 'player') wins += 1;
    }
    return wins / sects.length / each;
  };
  const share = (value: number) => `${Math.round(value * 100)}%`;
  // 論道會高階組的六件：各宗輪流帶上，對照同部位的地階、天階與古寶
  if (process.argv.includes('--prizes')) {
    const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
    const some = sects.filter((_, index) => index % 3 === 0);
    console.table(assembly.groups.filter(({ high }) => high).flatMap(({ prizes }) => prizes).map((id) => {
      const item = byId(gearItems, id);
      const peers = (tier: number) => gearItems.filter((other) => other.slot === item.slot && other.tier === tier && !other.sect && !other.unique);
      return { 獎品: item.name, ...Object.fromEntries([10, 13, 16].flatMap((stage) => [
        [`${stage}空`, share(mean(some.map((sect) => rate(sect, stage))))],
        ...[4, 5].map((tier): [string, string] => [`${stage}${tier === 4 ? '天階' : '古寶'}`, share(mean(some.flatMap((sect) => peers(tier).map((other) => rate(sect, stage, other)))))]),
        [`${stage}獎品`, share(mean(some.map((sect) => rate(sect, stage, item))))],
      ])) };
    }));
    return;
  }
  console.table(sects.filter(({ id }) => !chosen || chosen.includes(id)).flatMap((sect) => {
    const item = gearItems.find(({ sect: home, signature }) => signature && home === sect.id);
    if (!item) return [];
    const mean = (stage: number, tier: number) => {
      const peers = gearItems.filter((other) => other.slot === item.slot && other.tier === tier && !other.sect && !other.unique);
      return peers.reduce((sum, other) => sum + rate(sect, stage, other), 0) / peers.length;
    };
    return [{ 宗門: sect.name, 寶物: item.name, ...Object.fromEntries([7, 10, 16].flatMap((stage) => [
      [`${stage}空`, share(rate(sect, stage))], [`${stage}地階`, share(mean(stage, 3))], [`${stage}天階`, share(mean(stage, 4))], [`${stage}寶物`, share(rate(sect, stage, item))],
    ])) }];
  }));
}

// 宗門獨特寶物的對戰：npm run simulate -- --signatures，可加 =gengjin,taibai 只看幾宗、--each= 每個對手打幾場、--prizes 改看論道會高階組的六件獎品、--foes=1.15 讓對手強一些
if (process.argv.some((arg) => arg.startsWith('--signatures'))) {
  duelSignatures();
  process.exit();
}

/** 各宗專屬陣法：同階對打的勝率，與不佈陣、四種舊陣盤的平均、周天劍陣相比 */
function duelFormations(): void {
  const chosen = option('formations')?.split(',');
  const each = Number(option('each') ?? 4);
  const make = (sect: (typeof sects)[number], stage: number): Life => {
    const life = createLife(new Rng(stage * 31 + 7), newSave(1).meta);
    const known = sect.skills.slice(0, 1 + Math.min(3, Math.floor(stage / 3)));
    Object.assign(life, {
      originId: 'orphan', roots: sect.element ? [sect.element] : ['fire'], stage, maxStage: stage, physiqueDraw: null, attributes: { insight: 5, mood: 5, luck: 5 },
      knownArts: [sect.art], knownSkills: known, mastery: Object.fromEntries(known.map((skill) => [skill, 200])), lifespanMonths: 6000,
      loadout: { ...life.loadout, art: sect.art, second: null, formation: null, skills: [...known].reverse() },
    });
    return life;
  };
  const tough = Number(option('foes') ?? 1);
  const foes = (sect: (typeof sects)[number], stage: number) => {
    const foe = playerFighter(make(sect, stage));
    for (const key of Object.keys(foe.stats) as (keyof typeof foe.stats)[]) foe.stats[key] *= tough;
    return foe;
  };
  const rate = (sect: (typeof sects)[number], stage: number, passive?: Passive) => {
    const base = playerFighter(make(sect, stage));
    const own = passive ? { ...base, passives: [...base.passives, passive] } : base;
    const rng = new Rng(77);
    let wins = 0;
    for (const other of sects) for (let i = 0; i < each; i++) if (simulateBattle(own, foes(other, stage), rng).winner === 'player') wins += 1;
    return wins / sects.length / each;
  };
  const share = (value: number) => Math.round(value * 100);
  console.table(sects.filter(({ id }) => !chosen || chosen.includes(id)).map((sect) => {
    const { name, levels } = formations.find((item) => item.sect === sect.id)!;
    return { 宗門: sect.name, 陣法: name, ...Object.fromEntries([5, 7, 10, 16].flatMap((stage) => [
      [`${stage}無`, share(rate(sect, stage))],
      [`${stage}舊盤`, share(plates.filter(({ unique }) => !unique).reduce((sum, { passive }) => sum + rate(sect, stage, passive), 0) / 4)],
      ...(stage === 10 ? [[`${stage}周天`, share(rate(sect, stage, heirlooms.find(({ id }) => id === 'swordArray')!.passive))]] : []),
      ...levels.map((array, i) => [`${stage}殘${i + 1}`, share(rate(sect, stage, { array }))]).slice(0, stage < 6 ? 1 : stage < 9 ? 2 : 3),
    ])) };
  }));
}

// 各宗專屬陣法的對戰：npm run simulate -- --formations，可加 =gengjin,taibai 只看幾宗、--each= 每個對手打幾場、--foes=1.15 讓對手強一些
if (process.argv.some((arg) => arg.startsWith('--formations'))) {
  duelFormations();
  process.exit();
}

/** 兩門後期體修：同階對十八宗的勝率，與負山樁、金剛寺和各宗的平均相比 */
function duelBodies(): void {
  const tough = Number(option('foes') ?? 1);
  const each = Number(option('each') ?? 4);
  const build = (stage: number, art: string, known: string[], second: string | null = null, element = 'earth'): Life => {
    const life = createLife(new Rng(stage * 31 + 7), newSave(1).meta);
    const usable = known.filter((id) => (byId(skills, id).minStage ?? 0) <= stage).slice(0, realms[Math.floor(stage / 3)]!.skillSlots);
    Object.assign(life, {
      originId: 'orphan', roots: [element], stage, maxStage: stage, physiqueDraw: null, attributes: { insight: 5, mood: 5, luck: 5 },
      knownArts: second ? [art, second] : [art], knownSkills: usable, mastery: Object.fromEntries(usable.map((id) => [id, 200])), lifespanMonths: 6000,
      loadout: { ...life.loadout, art, second: stage >= 9 ? second : null, formation: null, skills: usable },
    });
    return life;
  };
  const ofSect = (sect: (typeof sects)[number], stage: number) => {
    const known = sect.skills.slice(0, 1 + Math.min(3, Math.floor(stage / 3)));
    return playerFighter(build(stage, sect.art, [...known].reverse(), null, sect.element ?? 'fire'));
  };
  const rate = (own: Fighter, stage: number) => {
    const rng = new Rng(77);
    let [wins, rounds, total] = [0, 0, 0];
    for (const other of sects) {
      const foe = ofSect(other, stage);
      for (const key of Object.keys(foe.stats) as (keyof typeof foe.stats)[]) foe.stats[key] *= tough;
      for (let i = 0; i < each; i++) {
        const report = simulateBattle(own, foe, rng);
        if (report.winner === 'player') wins += 1;
        rounds += report.rounds.length;
        total += 1;
      }
    }
    return `${Math.round((wins / total) * 100)}%（${Math.round(rounds / total)}回合）`;
  };
  const [old, blood, giant] = [['crushingFist', 'ironWall', 'tyrantBody'], ['lastEmber', 'recklessRam', 'crushingFist', 'ironWall'], ['titanFold', 'mountainTread', 'crushingFist', 'ironWall']];
  const builds: [string, number, string, string[], (string | null)?][] = [
    ['負山樁', 0, 'piledriving', old], ['金剛不壞功', 0, 'jingangArt', old],
    ['沸血訣', 6, 'boilingBlood', blood], ['巨靈真身', 12, 'colossusArt', giant],
    ['沸血訣（沒有大招）', 18, 'boilingBlood', blood.slice(1)],
    ['沸血訣輔巨靈', 12, 'boilingBlood', ['lastEmber', 'recklessRam', 'mountainTread', 'crushingFist'], 'colossusArt'],
    ['巨靈輔負山樁', 12, 'colossusArt', giant, 'piledriving'], ['負山樁輔金剛', 12, 'piledriving', old, 'jingangArt'],
  ];
  const stages = [7, 10, 13, 16, 19, 22];
  console.table([
    ...builds.map(([name, from, art, known, second]) => ({ 打法: name, ...Object.fromEntries(stages.map((stage) => [stage, stage < from ? '' : rate(playerFighter(build(stage, art, known, second)), stage)])) })),
    ...(process.argv.includes('--sects') ? sects.map((sect) => ({ 打法: sect.name, ...Object.fromEntries(stages.map((stage) => [stage, rate(ofSect(sect, stage), stage)])) })) : []),
  ]);
}

// 後期體修：npm run simulate -- --bodies，可加 --each= 每個對手打幾場、--foes=1.15 讓對手強一些、--sects 一併列出十八宗
if (process.argv.includes('--bodies')) {
  duelBodies();
  process.exit();
}

// 飾品：--relics 看對戰，--wear=auraRing,rivulet 固定帶著過完整世（留空為不帶），可加 --lives=
if (process.argv.includes('--relics')) {
  duelRelics();
  process.exit();
}

const quick = process.argv.includes('--quick');
// 只看特殊出身與無靈根：npm run simulate -- --origins
if (process.argv.includes('--origins')) {
  simulate(true, 160, nothing, ['scn_mortal_body']);
  for (const { id } of specialOrigins) simulate(true, 160, nothing, [], null, id);
  process.exit();
}
// 逐一比較體質：npm run simulate -- --physiques 看對戰（可加 =stoneBone,evergreen 只看幾種），--physique=stoneBone 固定體質過完整世，留空為沒有體質
const compared = process.argv.find((arg) => arg.startsWith('--physiques'));
if (compared) {
  duelPhysiques(compared.split('=')[1]?.split(',') ?? []);
  process.exit();
}
if (forced !== undefined || wearing) {
  const total = Number(process.argv.find((arg) => arg.startsWith('--lives='))?.slice(8) ?? 80);
  simulate(true, total);
  console.table([townTally]);
  if (Object.values(thunder).some(Boolean)) console.log(JSON.stringify(thunder));
  process.exit();
}
/** `--only=2` 只跑其中一項，可同時開幾個行程分頭跑 */
/** 連續輪迴很花時間，可用 --players=12 減少人數 */
const players = Number(process.argv.find((arg) => arg.startsWith('--players='))?.slice(10)) || undefined;
const only = process.argv.find((arg) => arg.startsWith('--only='))?.slice(7);
/** 想快點看到結果，可用 --only=3 --lives=12 只跑幾世 */
const few = Number(option('lives')) || undefined;
const runs = [
  () => simulate(false, few ?? (quick ? 200 : 1500)),
  () => simulate(false, few ?? (quick ? 80 : 500), fullTree),
  () => simulate(true, few ?? (quick ? 80 : 150)),
  () => simulate(true, few ?? (quick ? 40 : 80), fullTree),
  () => simulate(true, few ?? (quick ? 40 : 80), nothing, [], { array: 5, furnace: 5, chamber: 5 }),
  ...(quick ? [] : [() => growTree(false, players ?? 200, 40), () => growTree(true, players ?? 20, 30)]),
];
runs.forEach((run, index) => { if (!only || only === String(index)) run(); });
if (Object.values(townTally).some(Boolean)) console.table([townTally]);
