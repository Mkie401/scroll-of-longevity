import { addressed } from './seniority';
import { simulateBattle, type Fighter } from './battle';
import { begin, meetAdventure, meetAftermath, meetFate, meetReturn, type Story } from './adventure';
import { beatAt } from './characters';
import { canStudy, canStudySecond, canUseSkill, skillSlots } from './arts';
import { adventures, arts, assembly, balance, byId, domains, enemies, factionRules, gearRules, goods, heaven, immortal, legendRules, raidRules, sects, skillConditions, skills, talents, texts, type Art, type Good, type Passive, type Skill } from './data';
import { payFate, payStones, playerFighter, profileOf, readyInnate, spareFate, type BattleResult } from './fighter';
import { addTrace, meetThunder } from './heaven';
import { ALLY, allied } from './heaven-rules';
import { bringStorm, cheatDeath, moveOn, settleBolt } from './storm';
import { humble, misled } from './late';
import { closedMonths, hasBeast, isTame, ruinedMonths, spendBeast, spendDecoy } from './late-rules';
import { armLegend, closeLegend, isParted, loseStake, partHunt, winLegend, winsHunt } from './legends';
import { addChronicle, addLog, remainingMonths, stageStats, traitsOf } from './life';
import { carryBout } from './assembly';
import { underRule } from './assembly-rules';
import { carryWounds } from './sect-trial';
import { canLay, passTrial } from './heirloom';
import { retreatInRealm, winInRealm } from './expedition';
import { lamplight } from './voyage';
import { meetEnemy } from './foes';
import { offerCost, offerLifespan, physiqueOf } from './physique';
import { whyRefusesElixir } from './toxicity';
import { journeyMonths, locationOf } from './map';
import { enemyMastery, masteryLevel, practise, refineSkill } from './mastery';
import { escapeMentor, fillNames, foeName, guardWords, isGuarded, spendGuard } from './circle';
import { COMPANION, hasCompanion, spendCompanion, spendScroll, unfoldScroll } from './companion';
import { takeElixir } from './alchemy';
import { boonFactor, boonSum } from './boons';
import { hasDoll, pawnedFate, spendDoll } from './pawn';
import { applyEffects, gainCultivation, inflict, learnArt, learnSkill, learnableArts, learnableSkills, priceOf, spoilEffects, whyUseless } from './rewards';
import { Rng } from './rng';
import { burnLifespan } from './breakthrough';
import { newcomer } from './names';
import { breachGate, claimMark, loseMark } from './raids';
import { addFeud, addInfamy, isDemonic, failWrit, feudText, holdSeat, infamyReward, decideFate, loseSeat, settleFeud, winDuel, winWrit, yieldSeat } from './demonic';
import { BASE_PACE, paceOf } from './pace';
import { chargesLeft, spendCharge } from './relic-effects';
import { studyFoe } from './relics';
import { KEEPSAKE, keepsakeStage } from './keepsake';
import { addMerit, departSect, expose } from './sect';
import { finishBout, finishQuota, rollSectEnemy } from './sect-hall';
import { arenaLoss, loseArena, winArena } from './blood-arena';
import { seizeTithe, settleTithe } from './tithe';
import { realmIndex, stageName } from './stages';
import { meetRumor, requireStock, robBounty, stockHere, winBounty } from './town';
import { lifesaverOf, spendTreasure } from './treasure';
import { advanceMonth } from './time';
import { customOf } from './training';
import { defeatBoss } from './bosses';
import { passTribulation } from './tribulation';
import { canUnfold, openDomains } from './domains';
import { seizeSkill } from './facility';
import { canShed, fallToScourge, powerOf, reapYears, unseal } from './immortal';
import type { Encounter, Life, LivingSave, Loadout } from './types';
import { catchSoul } from './urn';
import { allowsRegalia, regaliaPassive, spendRegalia } from './regalia';
import { whole } from './numbers';

export function enemyFighter({ enemyId, kind, name, stage, strength, foeHealth, domain, laws, lawCycle, prologue, rule }: Encounter): Fighter {
  const enemy = byId(enemies, enemyId);
  const passives = talents.filter((t) => t.root === enemy.element).map((t) => t.passive);
  let known = enemy.skills;
  let mainArt: Fighter['mainArt'];
  if (enemy.sect) {
    // 宗門弟子每高一個大境界，多會一門技法，功法也多一層
    const sect = byId(sects, enemy.sect);
    const realm = realmIndex(stage);
    known = sect.skills.slice(0, Math.max(1, realm)).reverse();
    const layer = byId(arts, sect.art).layers?.[Math.min(realm, 3) - 1];
    if (layer) passives.push(layer.passive);
    if (layer) mainArt = { name: byId(arts, sect.art).name, passive: layer.passive };
  }
  return underRule({
    ...(mainArt && { mainArt }),
    name: (kind === 'assembly' && name) || addressed(enemy.name, stage),
    stats: stageStats(stage, enemy.stats, strength * balance.travel.strengthByRealm[realmIndex(stage)]!),
    elements: [enemy.element],
    skills: known.map((id) => refineSkill(byId(skills, id), enemyMastery(realmIndex(stage)))),
    passives,
    realm: realmIndex(stage),
    stage,
    luck: 5,
    attackName: enemy.attackName,
    ...(foeHealth && { health: foeHealth }),
    ...(domain && { domain }),
    ...(laws && { laws }),
    ...(lawCycle && { lawCycle }),
    ...(prologue && { prologue }),
    ...(enemy.asking && { asking: enemy.asking }),
    ...(enemy.warden && { warden: enemy.warden }),
  }, rule);
}

/** 敵人就位；帶著《定界殘圖》時，他的領域或一條法則開場就被抹去，記在玩家的開場戰報。預估勝算也走這裡，所以不動存檔 */
function faceEnemy(life: Life, encounter: Encounter, player: Fighter): { enemy: Fighter; unfolded: boolean } {
  const enemy = armLegend(life, encounter, enemyFighter(encounter));
  if (enemy.warden?.snuff) player.light = lamplight(life);
  // 交出去的那門技法，這一場不能用
  if (encounter.lent) player.skills = player.skills.filter(({ id }) => id !== encounter.lent);
  if (powerOf(life, 'borrowedForm')) {
    // 借形：抄下最耗靈力的一門，已經會的就借下一門
    const borrowed = enemy.skills.filter(({ id }) => id !== encounter.lent && !player.skills.some((own) => own.id === id)).sort((a, b) => b.qiCost - a.qiCost)[0];
    if (borrowed) {
      player.skills.push({ ...borrowed, condition: undefined });
      player.prologue = `${player.name}照著${enemy.name}的樣子，借來了${borrowed.name}。`;
    }
  }
  const scroll = unfoldScroll(life, enemy);
  if (!scroll) return { enemy, unfolded: false };
  player.prologue = `${player.prologue ?? ''}${scroll.text}`;
  return { enemy: { ...enemy, domain: undefined, ...scroll.field }, unfolded: true };
}

/** 帶著先前的傷上場 */
function carryOver(player: Fighter, { ownHealth, ownQi }: Encounter): void {
  if (ownHealth) player.health = ownHealth;
  if (ownQi !== undefined) player.energy = ownQi;
}

/** 試打的結果：勝算，以及頭上的雷劈中誰的機會 */
export interface Forecast { win: number; bolt: { enemy: number; player: number } }

export const estimateWinRate = (life: Life, encounter: Encounter, trials = 200, offer = false): number => forecast(life, encounter, trials, offer).win;

/** 以固定種子試打多場估算勝算，不動用存檔的亂數，因此不會洩漏這一戰的結果。 */
export function forecast(life: Life, encounter: Encounter, trials = 200, offer = false): Forecast {
  const rng = new Rng(20261222);
  const player = humble(life, encounter, encounter.deadly ? playerFighter(life) : spareFate(playerFighter(life)));
  const vow = physiqueOf(life)?.vow;
  if (offer && vow) player.innates!.push(readyInnate(vow.innate));
  if (allowsRegalia(encounter)) player.passives.push(...regaliaPassive(life));
  const { enemy } = faceEnemy(life, encounter, player);
  carryOver(player, encounter);
  const calm = { ...player };
  bringStorm(player, life, encounter);
  let wins = 0;
  const bolt = { enemy: 0, player: 0 };
  // 兇獸要連著打到分出勝負才算
  const foeAt = (bout: number, foeHealth: number) => armLegend(life, { ...encounter, bout }, enemyFighter({ ...encounter, foeHealth }));
  for (let i = 0; i < trials; i++) {
    const hunting = encounter.kind === 'hunt';
    const report = hunting && !player.storm ? null : simulateBattle(player, enemy, rng);
    if (report?.bolt) bolt[report.bolt.target] += 1;
    // 兇獸要連打幾場，雷只落在頭一場，勝算照沒有雷的算
    if (hunting ? winsHunt(calm, foeAt, encounter, rng) : report!.winner === 'player') wins += 1;
  }
  return { win: wins / trials, bolt: { enemy: bolt.enemy / trials, player: bolt.player / trials } };
}

export function luckFactor(life: Life): number {
  return 1 + (life.attributes.luck - 5) * balance.travel.luckPerPoint;
}

/** 盯上異寶的劫修 */
const ROBBER = 'bandit';

export interface TravelResult {
  /** 壽元在途中耗盡 */
  died: boolean;
  story?: Story;
}

/** 在目前地點遊歷一趟：可能觸發奇遇、遇敵，或平靜度過 */
export function travel(save: LivingSave, rng: Rng): TravelResult {
  const { life, meta } = save;
  const rules = balance.travel;
  const { find } = gearRules.rules;
  const { months } = paceOf(life).travel;
  const location = locationOf(life);
  if (location.kind === 'secretRealm') throw new Error('秘境須由洞口進入');
  if (location.kind === 'sect') throw new Error('山門之內不能遊歷');
  for (let i = 0; i < months; i++) {
    if (advanceMonth(save, rng, 'travel')) return { died: true };
  }
  const beat = beatAt(save);
  if (beat) return { died: false, story: begin(save, rng, beat) };
  const rumor = meetRumor(save, rng);
  if (rumor) return { died: false, ...rumor };
  if (meta.marked && life.stage >= keepsakeStage(meta.marked)) return { died: false, story: begin(save, rng, byId(adventures, KEEPSAKE)) };
  if (meetFate(save, rng, balance.fate.perTravel) || meetAftermath(save, rng) || meetReturn(save, rng) || meetThunder(save, rng, months)) return { died: false };
  expose(life, rng);
  const foe = rollSectEnemy(life, rng);
  if (foe && ['pursuit', 'feud'].includes(foe.kind!) && spendDecoy(life)) misled(life, foe);
  else if (foe) {
    life.encounter = { ...foe, gearChance: find.win[foe.deadly ? 'deadly' : 'normal'] };
    addLog(life, foe.kind === 'pursuit' ? texts.pursuers : foe.kind === 'feud' ? feudText(foe) : byId(enemies, foe.enemyId).intro, foe.deadly ? 'bad' : 'normal');
    return { died: false };
  }
  // 運氣越高，機緣越多，也越兇險
  const custom = customOf(life);
  const waters = custom?.waters?.includes(life.location) ? custom.waterFactor ?? 1 : 1;
  if (rng.chance(rules.adventureChance * waters * luckFactor(life) * boonFactor(life, 'adventureFactor') * pawnedFate(life))) {
    return { died: false, story: meetAdventure(save, rng) };
  }
  if (location.kind !== 'village' && rng.chance(boonSum(life, 'robberChance'))) {
    meetEnemy(life, rng, rng.pick(rules.stageOffsets.deadly), rng.range(...rules.enemyStrength.deadly as [number, number]), true, ROBBER);
    life.encounter!.gearChance = find.win.deadly;
    addLog(life, texts.robbers, 'bad');
    return { died: false };
  }
  if (!rng.chance(location.enemyChance)) {
    const gained = gainCultivation(life, rules.calmGainMonths * (months / BASE_PACE.travel.months));
    addLog(life, rng.pick(life.stage >= balance.late.minStage ? texts.travelCalmLate : texts.travelCalm) + (whole(gained) ? `修為增加 ${whole(gained)}。` : ''));
    if (rng.chance(find.calm * luckFactor(life) * boonFactor(life, 'gearFactor'))) addLog(life, `${rng.pick(texts.gearFound)}${applyEffects(save, rng, [{ type: 'gear' }]).notes.join('，')}。`, 'good');
    return { died: false };
  }
  const deadly = rng.chance(
    rules.deadlyChance * luckFactor(life) * location.dangerFactor * boonFactor(life, 'deadlyFactor') * (traitsOf(life).deadlyFactor ?? 1),
  );
  const offset = rng.pick(rules.stageOffsets[deadly ? 'deadly' : 'normal']);
  const [weakest, strongest] = rules.enemyStrength[deadly ? 'deadly' : 'normal'];
  const enemy = meetEnemy(life, rng, offset, rng.range(weakest!, strongest!), deadly);
  if (enemy.kind === 'beast' && rng.chance(boonSum(life, 'beastKin'))) {
    // 血脈相認：妖獸不動手，有時還另有一段際遇
    life.encounter = null;
    const story = meetAdventure(save, rng, undefined, { during: 'kin' });
    if (!story && !life.adventure) addLog(life, texts.beastKin.replace('{}', enemy.name), 'good');
    return { died: false, story };
  }
  if (enemy.kind === 'beast' && isTame(life)) {
    life.encounter = null;
    addLog(life, balance.late.texts.tame.replace('{}', enemy.name), 'good');
    return { died: false };
  }
  life.encounter!.gearChance = find.win[deadly ? 'deadly' : 'normal'];
  addLog(life, enemy.intro, deadly ? 'bad' : 'normal');
  return { died: false };
}

/** 沿路前往另一個地點，每段路一個月，回傳壽元是否在途中耗盡 */
export function moveTo(save: LivingSave, rng: Rng, to: string): boolean {
  const { life } = save;
  const months = to === life.location ? null : journeyMonths(life, to);
  if (months === null) throw new Error('無法前往這個地點');
  moveOn(life);
  for (let i = 0; i < months; i++) {
    if (advanceMonth(save, rng, 'travel')) return true;
  }
  life.location = to;
  moveOn(life);
  life.relicState.satMonths = 0;
  addLog(life, `你來到${locationOf(life).name}。${locationOf(life).description}`);
  return false;
}

/** 買下一件商品；滄瀾宗弟子偶爾會因此另遇機緣 */
export function buy(save: LivingSave, rng: Rng, id: string): Story | undefined {
  const { life } = save;
  const good = byId(goods, id);
  if (locationOf(life).kind !== 'market') throw new Error('這裡沒有坊市');
  if (!isSoldHere(life, good)) throw new Error('這座城不賣這樣東西');
  const reason = whyCannotBuy(life, id);
  if (reason) throw new Error(reason);
  life.stones -= priceOf(life, good.price);
  if (good.once) life.flags.push(boughtFlag(id));
  if (good.perEdition) requireStock(life).bought.push(id);
  const notes = good.elixir ? takeElixir(save, rng, good.elixir) : applyEffects(save, rng, good.effects).notes;
  addLog(life, `你買下${good.name}。${notes.length ? `${notes.join('，')}。` : ''}`, 'good');
  return rng.chance(customOf(life)?.tradeChance ?? 0) ? meetAdventure(save, rng) : undefined;
}

/** 有些東西只在一座城賣 */
export const isSoldHere = (life: Life, { town }: Good): boolean => !town || town === life.location;

const boughtFlag = (id: string) => `bought:${id}`;

/** 不能購買的原因，可以購買時為 null。避免玩家花錢買到沒有作用的東西。 */
export function whyCannotBuy(life: Life, id: string): string | null {
  const good = byId(goods, id);
  if (closedMonths(life, life.location)) return ruinedMonths(life, life.location) ? '坊市還沒重開' : '城裡不讓你進';
  if (life.flags.includes(boughtFlag(id))) return '已經用過';
  if (good.perEdition && stockHere(life)?.bought.includes(id)) return '等下一批貨';
  const useless = (good.elixir && whyRefusesElixir(life, good.elixir.effects)) || whyUseless(life, good.effects);
  if (useless) return useless;
  return priceOf(life, good.price) > life.stones ? '靈石不足' : null;
}

/** 對手比自己弱太多時所得漸少，越階取勝則更多 */
export function gapReward(life: Life, enemyStage: number): number {
  const { weaker, strongerPerStage, strongest } = balance.travel.gapReward;
  const gap = enemyStage - life.stage;
  if (gap <= 0) return weaker[Math.min(-gap, weaker.length - 1)]!;
  return Math.min(strongest, 1 + (gap - 1) * strongerPerStage);
}

/** 高出一個大境界以上，尋常對手只看一眼就能逼退。牽涉恩怨、任務、戰利品或秘境的對手嚇不走 */
export function canIntimidate(life: Life, { stage, deadly, kind, spoils, sequel, merit, who, name }: Encounter): boolean {
  const realm = realmIndex(life.stage);
  return realm >= balance.intimidate.realm && realmIndex(stage) < realm && !deadly && !kind && !spoils && !sequel && !merit && !who && !name && !life.delve;
}

/** 以威壓逼退眼前的敵人，不花時間也不受傷；對方有時會丟下靈石 */
export function intimidateEncounter({ life }: LivingSave, rng: Rng): void {
  const encounter = requireEncounter(life);
  if (!canIntimidate(life, encounter)) throw new Error('威壓嚇不退眼前的敵人');
  const { stoneChance, stones } = balance.intimidate;
  const [fewest, most] = stones;
  const dropped = rng.chance(stoneChance) ? Math.round(rng.int(fewest!, most!) * balance.stones.realmScale[realmIndex(encounter.stage)]!) : 0;
  life.stones += dropped;
  life.encounter = null;
  const fled = rng.pick(texts.intimidate).replace('{}', addressed(byId(enemies, encounter.enemyId).name, encounter.stage));
  addLog(life, `${fled}${dropped ? `地上留下 ${dropped} 靈石。` : ''}`, dropped ? 'good' : 'normal');
}

function requireEncounter(life: Life): Encounter {
  if (!life.encounter) throw new Error('眼前沒有敵人');
  return life.encounter;
}

/** 從死鬥中逃離損失的修為比例 */
export const escapeLoss = (life: Life): number => (boonSum(life, 'safeEscape') ? 0 : customOf(life)?.escapeLoss ?? balance.travel.escapeDeadly.cultivationLoss);

/** 逃離死鬥後是否心神不寧 */
export const escapeUnsettles = (life: Life): boolean => customOf(life)?.escapeLoss === undefined;

/** 被師父當成軀殼奪去，可得「軀殼」結局 */
const VESSEL = 'vessel';

function leaveMentor(life: Life, encounter: Encounter): string[] {
  const note = escapeMentor(life, encounter);
  return note ? [note] : [];
}

/** 收手或讓出就能了結的場合，不必真的跑得掉；道標強敵動手前也隨時能退；同門比試不算，不能逃的體質得打完 */
const CONCEDABLE: Encounter['kind'][] = ['prison', 'siege', 'usurper', 'writClaim', 'boss', 'enforcer', 'scourge', 'assembly', 'breakout', 'elder', 'hunt', 'remnant'];
/** 守在原處、動手前隨時能退的強敵 */
const WAITING: Encounter['kind'][] = ['boss', 'elder', 'hunt', 'remnant'];
export const isWaiting = ({ kind }: Encounter): boolean => WAITING.includes(kind);

/** 體質太重，眼前這個敵人避不開 */
export const isCornered = (life: Life): boolean =>
  Boolean(traitsOf(life).cannotFlee && life.encounter && !CONCEDABLE.includes(life.encounter.kind));

/** 逐風鈴先響，這一場死鬥能不付代價離開 */
export const hearsBell = (life: Life): boolean =>
  Boolean(life.encounter?.deadly && !life.delve && !isCornered(life) && ![...CONCEDABLE, 'tribulation'].includes(life.encounter.kind) && chargesLeft(life, 'bells'));

/** 劇情戰鬥分出勝負，接著發生後面那一段 */
function followUp(save: LivingSave, rng: Rng, sequel: Encounter['sequel'], won: boolean): void {
  const next = won ? sequel?.won : sequel?.lost;
  if (next) begin(save, rng, byId(adventures, next));
}

/** 避開眼前的敵人；回傳是否因此喪命（海上燈火耗盡） */
export function avoidEncounter(save: LivingSave, rng: Rng): boolean {
  const sequel = save.life.encounter?.sequel;
  const died = withdraw(save, rng);
  if (!died) followUp(save, rng, sequel, false);
  return died;
}

function withdraw(save: LivingSave, rng: Rng): boolean {
  const { life } = save;
  const encounter = requireEncounter(life);
  const { deadly, kind } = encounter;
  if (kind === 'tribulation') throw new Error('天劫當前，退無可退');
  if (isCornered(life)) throw new Error('躲不開眼前的敵人');
  const chimed = hearsBell(life);
  life.encounter = null;
  if (kind === 'quarry') addLog(life, `${loseMark(life)}。`);
  const cost = life.delve && retreatInRealm(save, rng, true);
  if (cost) {
    addLog(life, `${kind === 'assembly' ? assembly.texts.yielded : texts.travelAvoid}${cost.notes.join('，')}。`);
    return cost.died;
  }
  if (isWaiting(encounter)) {
    // 強敵守在原處，不追來人
    addLog(life, texts.bossRetreat);
    return false;
  }
  if (kind === 'scourge') {
    addLog(life, immortal.texts.retreat);
    return false;
  }
  if (kind === 'bounty') {
    const robbed = robBounty(life, encounter);
    addLog(life, robbed ?? texts.travelAvoid, robbed ? 'bad' : 'normal');
    return false;
  }
  if (kind === 'tournament') {
    addLog(life, `你向對手抱拳認輸。${finishBout(save, rng, false).join('，')}。`);
    return false;
  }
  if (kind === 'arena') {
    addLog(life, `你走下血臺，沒有回頭。${loseArena(save, rng, false).join('，')}。`, 'bad');
    return false;
  }
  if (kind === 'enforcer') {
    addLog(life, `你認了這筆帳。${seizeTithe(life).join('，')}。`, 'bad');
    return false;
  }
  if (kind === 'quota') {
    addLog(life, `你把名額讓了出去。${finishQuota(save, rng, false).join('，')}。`);
    return false;
  }
  if (kind === 'siege') {
    life.raids.siege = null;
    addLog(life, raidRules.siege.retreatText);
    return false;
  }
  if (kind === 'prison') {
    addLog(life, texts.prisonLeave);
    return false;
  }
  if (kind === 'usurper') {
    yieldSeat(life);
    return false;
  }
  if (kind === 'writClaim') {
    addLog(life, `你把令牌拋給了他。${failWrit(life, rng, kind).join('，')}。`);
    return false;
  }
  if (!deadly) {
    addLog(life, texts.travelAvoid);
    return false;
  }
  if (chimed) {
    spendCharge(life, 'bells');
    addLog(life, `${texts.bellEscape}${leaveMentor(life, encounter).map((note) => `${note}。`).join('')}`);
    return false;
  }
  life.cultivation *= 1 - escapeLoss(life);
  const seized = leaveMentor(life, encounter).map((note) => `${note}。`).join('');
  addLog(life, `${boonSum(life, 'safeEscape') ? texts.foreseenEscape : texts.travelEscape}${seized}`, 'bad');
  if (!escapeUnsettles(life)) return false;
  const injury = inflict(save, rng, 'unsettled');
  if (injury) addLog(life, `${injury}。`, 'bad');
  return false;
}

export function learnSomething(life: Life, rng: Rng, innerWeight: number): string | undefined {
  const { outerWeight, artWeight } = balance.travel;
  type Loot = { kind: 'skill'; item: Skill } | { kind: 'art'; item: Art };
  const pool: Loot[] = [
    ...learnableSkills(life).map((item): Loot => ({ kind: 'skill', item })),
    ...learnableArts(life).map((item): Loot => ({ kind: 'art', item })),
  ];
  if (pool.length === 0) return undefined;
  const loot = rng.weighted(pool, (l) =>
    l.kind === 'art' ? artWeight : l.item.rank === 'inner' ? innerWeight : outerWeight);
  return loot.kind === 'skill' ? learnSkill(life, loot.item) : learnArt(life, loot.item);
}

/** 燃壽時全屬性暴漲 */
const burst = (): Passive => ({ stats: Object.fromEntries(Object.keys(balance.combatBase).map((id) => [id, balance.burnLifespan.stats])) });

/** 取勝之後體質得到的好處 */
function feed(life: Life, rng: Rng, encounter: Encounter): string[] {
  const { hungerMonthsLimit, deadlyWinPermanentAllStats: growth, deadlyWinMaxStats: most = Infinity, winStealSkillChance = 0 } = traitsOf(life);
  const { bodyState } = life;
  const notes: string[] = [];
  if (hungerMonthsLimit) bodyState.hungry = 0;
  if (growth && encounter.deadly && growth * bodyState.devoured < most) {
    bodyState.devoured += 1;
    notes.push(`噬盡對手道行，全屬性 +${Math.round(Math.min(most, growth * bodyState.devoured) * 100)}%`);
  }
  if (rng.chance(winStealSkillChance)) {
    const stolen = enemyFighter(encounter).skills.filter(({ id }) => !life.knownSkills.includes(id) && canUseSkill(life, byId(skills, id)));
    if (stolen.length) notes.push(learnSkill(life, byId(skills, rng.pick(stolen).id)));
  }
  return notes;
}

/** 遊歷時遇上、尋常交手落敗的正派弟子，任憑魔宗弟子處置；差事、恩怨與劇情各有自己的了結 */
const isAtMercy = (life: Life, { kind, deadly, infamy, spoils, sequel, merit, who, name }: Encounter, sect: string): boolean =>
  isDemonic(life) && byId(sects, sect).faction === 'righteous' && !deadly && !kind && !infamy && !spoils && !sequel && !merit && !who && !name && !life.delve;

const canRewind = (life: Life): boolean => (traitsOf(life).fatalRewindPerLife ?? 0) > life.bodyState.rewound;

/** 死劫倒懸：折去壽元，所有技法各退幾重 */
function rewindDeath(life: Life): string[] {
  const { fatalRewindLifespanCost: share = 0, fatalRewindMasteryLoss: loss = 0 } = traitsOf(life);
  const paid = Math.floor(remainingMonths(life) * share);
  life.bodyState.rewound += 1;
  life.lifespanMonths -= paid;
  for (const id of Object.keys(life.mastery)) life.mastery[id] = balance.mastery.levels[Math.max(0, masteryLevel(life, id) - 1 - loss)]!.need;
  return [`耗去壽元 ${Math.round(paid / 12)} 年`, '所有技法退了一重'];
}

/** 衝著你來的人 */
const GRUDGES: Encounter['kind'][] = ['feud', 'pursuit', 'usurper'];

export function fightEncounter(save: LivingSave, rng: Rng, burning = false, offering = false): BattleResult {
  const sequel = save.life.encounter?.sequel;
  const result = resolveFight(save, rng, burning, offering);
  if (!result.slainBy && !result.rewound) followUp(save, rng, sequel, result.report.winner === 'player');
  return result;
}

function resolveFight(save: LivingSave, rng: Rng, burning: boolean, offering: boolean): BattleResult {
  const { life } = save;
  const encounter = requireEncounter(life);
  const enemy = byId(enemies, encounter.enemyId);
  let { deadly } = encounter;
  const player = humble(life, encounter, encounter.deadly ? playerFighter(life) : spareFate(playerFighter(life)));
  if (burning) {
    if (!deadly) throw new Error('只有死鬥才能燃壽');
    burnLifespan(life);
    player.passives.push(burst());
  }
  const offered = offering ? offerCost(life) : null;
  if (offering) player.innates!.push(readyInnate(offerLifespan(life)));
  carryOver(player, encounter);
  const { enemy: foeUnit, unfolded } = faceEnemy(life, encounter, player);
  if (unfolded) spendScroll(life);
  if (allowsRegalia(encounter)) player.passives.push(...regaliaPassive(life));
  bringStorm(player, life, encounter);
  const report = simulateBattle(player, foeUnit, rng);
  const result: BattleResult = {
    report, deadly, enemyId: enemy.id, enemyStage: encounter.stage,
    playerName: life.name, playerStage: life.stage, notes: [],
    ...profileOf(life),
  };
  const { notes } = result;
  const enemyName = foeName(life, encounter, enemy.name);
  if (enemyName !== enemy.name) result.enemyName = enemyName;
  const foe = `${stageName(encounter.stage)}的${enemyName}`;
  life.encounter = null;
  const remaining = (report.rounds.at(-1)?.lines.at(-1)?.hp.player ?? report.maxHp.player) / report.maxHp.player;
  carryWounds(life.delve, remaining);
  carryBout(life.delve, remaining);
  if (burning) notes.push('燃去兩成餘壽');
  if (offered) notes.push(`獻去壽元 ${Math.round(offered / 12)} 年`);
  notes.push(...practise(life, report), ...settleBolt(life, report));
  if (allowsRegalia(encounter)) notes.push(...spendRegalia(life));
  notes.push(...payFate(life, report), ...payStones(life, report));
  if (encounter.kind === 'tribulation') {
    // 劫雷之下沒有戰利品，也沒有人攔得住
    if (!passTribulation(life, report)) result.slainBy = 'tribulation';
    return result;
  }

  if (player.domain) addTrace(life, heaven.deepen.domain);
  if (isParted(encounter, report)) {
    result.parted = true;
    notes.push(...partHunt(life, encounter, report));
    addLog(life, `${legendRules.texts.part}${notes.join('，')}。`);
    return result;
  }
  if (report.winner === 'player') {
    const prison = encounter.kind === 'prison';
    // 牢裡的俘虜只給得出一門技法，其餘所得與尋常切磋相同
    const tier = deadly && !prison ? 'deadly' : 'normal';
    const reward = balance.travel.win[tier];
    const arena = encounter.kind === 'arena';
    // 血擂的所得都在碗裡，收手時才到手
    const worth = arena ? 0 : gapReward(life, encounter.stage);
    const { winExtraCultivationFactor = 0 } = traitsOf(life);
    const gained = gainCultivation(life, reward.gainMonths * worth * boonFactor(life, 'winGainFactor') * (GRUDGES.includes(encounter.kind) ? boonFactor(life, 'feudFactor') : 1) * (1 + winExtraCultivationFactor));
    if (whole(gained)) notes.push(`修為增加 ${whole(gained)}`);
    const [fewest, most] = balance.stones.win[tier];
    notes.push(...applyEffects(save, rng, [{ type: 'stones', value: rng.int(fewest!, most!) * worth * infamyReward(life) }]).notes);
    if (prison) notes.push(...seizeSkill(life, rng, encounter));
    else if (rng.chance(reward.lootChance * worth * luckFactor(life) * boonFactor(life, 'lootFactor'))) {
      const learned = learnSomething(life, rng, reward.innerWeight);
      if (learned) {
        notes.push(learned);
        addChronicle(life, `擊敗${enemyName}，有所領悟。`, 'good');
      }
    }
    notes.push(...feed(life, rng, encounter), ...studyFoe(life, foeUnit.skills.map(({ id }) => id)));
    if (realmIndex(encounter.stage) > realmIndex(life.stage)) {
      life.overcameRealm = true;
      notes.push('越一個大境界取勝');
      addChronicle(life, `越級擊敗${foe}。`, 'milestone');
    } else if (deadly) {
      addChronicle(life, `死鬥中擊敗${foe}。`, 'milestone');
    }
    if (encounter.gearChance && rng.chance(encounter.gearChance * worth * luckFactor(life) * boonFactor(life, 'gearFactor'))) notes.push(...applyEffects(save, rng, [{ type: 'gear' }]).notes);
    if (encounter.spoils) notes.push(...applyEffects(save, rng, spoilEffects(encounter.spoils)).notes);
    const earned = encounter.merit && addMerit(life, encounter.merit);
    if (earned) notes.push(earned);
    if (encounter.kind === 'elder' || encounter.kind === 'hunt' || encounter.kind === 'remnant') notes.push(...winLegend(save, rng, encounter));
    if (encounter.kind === 'boss') notes.push(...defeatBoss(save, rng, encounter.enemyId));
    if (deadly) notes.push(...reapYears(life, encounter.stage), ...catchSoul(life, foeUnit, enemyName, encounter.stage));
    if (encounter.kind === 'scourge') notes.push(...unseal(save));
    if (enemy.sect && !life.beatenSects?.includes(enemy.sect)) life.beatenSects = [...life.beatenSects ?? [], enemy.sect];
    if (encounter.kind === 'leaving') departSect(life, false);
    if (encounter.kind === 'pursuit' && life.pursuit) {
      life.pursuit.huntersLeft -= 1;
      if (life.pursuit.huntersLeft === 0) {
        life.pursuit = null;
        notes.push('追殺令就此作罷');
        addChronicle(life, '擊退最後一批追兵，追殺令就此作罷。', 'milestone');
      }
    }
    // 死在魔宗弟子手上的人，也會算進他的名聲
    const kill = encounter.kind && isDemonic(life) ? factionRules.infamy.kills[encounter.kind] : undefined;
    if (kill) notes.push(...[addInfamy(life, kill)].filter((note) => note !== undefined));
    if (encounter.infamy) notes.push(...[addInfamy(life, encounter.infamy)].filter((note) => note !== undefined));
    if (encounter.feudChance && rng.chance(encounter.feudChance)) notes.push(...[addFeud(life, rng, enemy.sect!)].filter((note) => note !== undefined));
    if (encounter.kind === 'feud') notes.push(settleFeud(life, encounter.name!));
    if (encounter.kind === 'blood') notes.push(...winDuel(life, rng));
    if (encounter.kind === 'usurper') notes.push(...holdSeat(life));
    if (encounter.kind === 'writ') notes.push(...winWrit(save, rng));
    if (encounter.kind === 'writClaim') decideFate(save, rng);
    if (encounter.kind === 'quarry') notes.push(...claimMark(save, rng));
    if (encounter.kind === 'siege') notes.push(...breachGate(save, rng, remaining));
    if (encounter.kind === 'bounty') notes.push(...winBounty(save, rng, encounter));
    if (encounter.kind === 'heirloom') notes.push(...passTrial(save));
    if (encounter.kind === 'tournament') notes.push(...finishBout(save, rng, true));
    if (encounter.kind === 'quota') notes.push(...finishQuota(save, rng, true));
    if (arena) notes.push(...winArena(life, encounter.name!, remaining));
    if (encounter.kind === 'tithe' || encounter.kind === 'enforcer') notes.push(settleTithe(life));
    notes.push(...winInRealm(save, rng));
    if (enemy.sect && isAtMercy(life, encounter, enemy.sect)) {
      life.captive = { sect: enemy.sect, name: newcomer(life, rng) };
      meetAdventure(save, rng, undefined, { during: 'captive' });
    }
    addLog(life, `${arena ? '你贏下了這一場。' : rng.pick(texts.travelWin)}${notes.length ? `${notes.join('，')}。` : ''}`, 'good');
    return result;
  }

  const fatal = report.bolt?.fatal;
  if (fatal && !deadly) {
    // 點到為止的場合，雷不認這個規矩；有人替你受下，這一場仍照落敗了結
    const saved = cheatDeath(life);
    if (saved) notes.push(saved.replace(/。$/, ''));
    else deadly = true;
  }
  if (encounter.kind === 'scourge') {
    // 衝著這副身子來的，誰也替不了
    fallToScourge(life, enemy.name);
    result.slainBy = enemy.kind;
    return result;
  }
  const inRealm = life.delve !== null;
  const lifesaver = lifesaverOf(life);
  const helped = lifesaver || hasDoll(life) || (!inRealm && (allied(life) || isGuarded(life) || hasCompanion(life) || hasBeast(life)));
  if (deadly && !helped && canRewind(life)) {
    notes.push(...rewindDeath(life));
    life.encounter = encounter;
    result.rewound = true;
    addLog(life, `${texts.fatalRewind}${notes.join('，')}。`, 'bad');
    addChronicle(life, `死鬥中敗於${foe}，因果倒懸，重回戰前。`, 'milestone');
    return result;
  }
  closeLegend(life, encounter.enemyId);
  if (encounter.kind === 'elder' && !deadly) {
    // 點到為止，輸的只有押上的東西
    notes.push(...loseStake(life, encounter));
    addLog(life, `${legendRules.texts.lost}${notes.join('，')}。`, 'bad');
    return result;
  }
  if (inRealm && !deadly) {
    const cost = retreatInRealm(save, rng, false);
    if (cost) {
      notes.push(...cost.notes);
      addLog(life, `${encounter.kind === 'assembly' ? assembly.texts.beaten : rng.pick(texts.travelLose)}${notes.length ? `${notes.join('，')}。` : ''}`, 'bad');
      if (cost.died) result.slainBy = 'secretRealm';
      return result;
    }
  }
  life.delve = null;
  // 被人救下也好，僥倖走脫也好，位子與魔令都保不住
  const robbed = encounter.kind === 'bounty' && robBounty(life, encounter);
  if (robbed) notes.push(robbed.replace(/。$/, ''));
  if (encounter.kind === 'usurper') notes.push(loseSeat(life));
  if (encounter.kind === 'writ' || encounter.kind === 'writClaim') notes.push(...failWrit(life, rng, encounter.kind));
  if (encounter.kind === 'quarry') notes.push(loseMark(life));
  if (encounter.kind === 'siege') life.raids.siege = null;
  if (deadly && canShed(life)) {
    // 每個大境界都能再用，排在只能用一次的前面
    life.bodyState.shedRealm = realmIndex(life.stage);
    notes.push(...applyEffects(save, rng, [{ type: 'loseCultivation', ratio: balance.adventure.rescueCultivationLoss }]).notes);
    Object.assign(result, { rescued: true, rescue: immortal.texts.shed });
    addLog(life, `${immortal.texts.shed}${notes.length ? `${notes.join('，')}。` : ''}`, 'bad');
    addChronicle(life, `${inRealm ? `在${locationOf(life).name}中` : '死鬥中'}敗於${foe}，蛻殼脫身。`, 'milestone');
    notes.push(...leaveMentor(life, encounter));
    return result;
  }
  if (deadly && hasDoll(life)) {
    // 買來的命先用，也不欠誰人情；在秘境裡也有用
    spendDoll(life);
    Object.assign(result, { rescued: true, rescue: texts.pawn.dollDies });
    addLog(life, `${texts.pawn.dollDies}${notes.length ? `${notes.join('，')}。` : ''}`, 'bad');
    addChronicle(life, `${inRealm ? `在${locationOf(life).name}中` : '死鬥中'}敗於${foe}，替死木偶代你死了一次。`, 'milestone');
    notes.push(...leaveMentor(life, encounter));
    return result;
  }
  if (deadly && !inRealm && allied(life)) {
    // 救過的道友趕來相助，人情只能用一次
    const { rescueCultivationLoss: ratio } = balance.adventure;
    notes.push(...applyEffects(save, rng, [
      { type: 'clearFlag', id: ALLY }, { type: 'loseCultivation', ratio }, { type: 'affliction', id: 'meridian' },
    ]).notes);
    result.rescued = true;
    addLog(life, texts.rescued, 'bad');
    addChronicle(life, `死鬥中敗於${foe}，為柳青禾所救。`, 'milestone');
    notes.push(...leaveMentor(life, encounter));
    return result;
  }
  if (deadly && !inRealm && isGuarded(life)) {
    const rescuer = spendGuard(life);
    notes.push(...applyEffects(save, rng, [{ type: 'loseCultivation', ratio: balance.adventure.rescueCultivationLoss }]).notes);
    const words = guardWords(life);
    Object.assign(result, { rescued: true, rescuer, ...(words && { rescue: fillNames(life, words.ending) }) });
    addLog(life, `${words ? fillNames(life, words.duel) : `${rescuer}不知何時擋在了你的身前。他沒有回頭，只說：回去吃飯。`}${notes.join('，')}。`, 'bad');
    addChronicle(life, `死鬥中敗於${foe}，為師父所救。`, 'milestone');
    return result;
  }
  if (deadly && !inRealm && hasCompanion(life)) {
    spendCompanion(life);
    notes.push(...applyEffects(save, rng, [{ type: 'loseCultivation', ratio: balance.adventure.rescueCultivationLoss }]).notes);
    Object.assign(result, { rescued: true, rescuer: COMPANION });
    addLog(life, `${texts.chengyun.guardDuel}${notes.length ? `${notes.join('，')}。` : ''}`, 'bad');
    addChronicle(life, `死鬥中敗於${foe}，為${COMPANION}所救。`, 'milestone');
    notes.push(...leaveMentor(life, encounter));
    return result;
  }
  if (deadly && !inRealm && hasBeast(life)) {
    spendBeast(life);
    const { beastDies } = balance.late.texts;
    Object.assign(result, { rescued: true, rescue: beastDies });
    addLog(life, `${beastDies}${notes.length ? `${notes.join('，')}。` : ''}`, 'bad');
    addChronicle(life, `死鬥中敗於${foe}，獸王替你擋下了那一擊。`, 'milestone');
    notes.push(...leaveMentor(life, encounter));
    return result;
  }
  if (deadly && lifesaver) {
    // 沒有別人能救的時候，才輪到黃粱枕；在秘境裡也有用
    spendTreasure(life, lifesaver);
    Object.assign(result, { rescued: true, rescue: texts.milletWake });
    addLog(life, `${texts.milletWake}${notes.length ? `${notes.join('，')}。` : ''}`, 'bad');
    addChronicle(life, `${inRealm ? `在${locationOf(life).name}中` : '死鬥中'}敗於${foe}，醒來才知是黃粱一夢。`, 'milestone');
    notes.push(...leaveMentor(life, encounter));
    return result;
  }
  if (deadly) {
    if (encounter.who === 'mentor') life.flags.push(VESSEL);
    addChronicle(life, `${inRealm ? `在${locationOf(life).name}中` : '死鬥中'}敗於${foe}${fatal ? '，雷落三痕之身' : ''}。`, 'bad');
    result.slainBy = fatal ? 'thunder' : inRealm ? 'secretRealm' : encounter.kind === 'war' ? 'sectWar' : enemy.kind;
    return result;
  }

  if (encounter.kind === 'lesson') {
    addLog(life, '你收了勢，把這一劍認了下來。');
    return result;
  }
  if (encounter.kind === 'quota') {
    notes.push(...finishQuota(save, rng, false));
    addLog(life, `你收起兵刃，向對方拱了拱手。${notes.join('，')}。`);
    return result;
  }
  if (encounter.kind === 'tournament') {
    // 同門較技點到為止，落敗不受傷
    notes.push(...finishBout(save, rng, false));
    addLog(life, `你抱拳認輸，走下石臺。${notes.join('，')}。`);
    return result;
  }

  if (encounter.kind === 'arena') {
    notes.push(...loseArena(save, rng, true));
    addLog(life, `${arenaLoss}${notes.join('，')}。`, 'bad');
    return result;
  }
  if (encounter.kind === 'enforcer') notes.push(...seizeTithe(life));

  const { cultivationLoss, injuryChance } = balance.travel.defeat;
  const lost = life.cultivation * cultivationLoss;
  life.cultivation -= lost;
  if (whole(lost)) notes.push(`修為損失 ${whole(lost)}`);
  if (rng.chance(injuryChance)) {
    const injury = inflict(save, rng, 'meridian');
    if (injury) notes.push(injury);
  }
  addLog(life, `${rng.pick(texts.travelLose)}${notes.length ? `${notes.join('，')}。` : ''}`, 'bad');
  return result;
}

export function equip(life: Life, loadout: Loadout): void {
  const unique = new Set(loadout.skills);
  // 境界跌落後多出來的技法不生效，同樣不擋住其他調整
  if (unique.size !== loadout.skills.length || unique.size > Math.max(skillSlots(life), life.loadout.skills.length)) {
    throw new Error('技能欄位配置不合法');
  }
  if (loadout.skills.some((id) => !life.knownSkills.includes(id))) throw new Error('尚未習得這門技法');
  if (loadout.art !== null && !life.knownArts.includes(loadout.art)) throw new Error('尚未習得這門功法');
  if (loadout.second !== null) {
    // 修為盡廢後，原本的輔修留在欄位裡不生效，不能因此擋住其他調整
    if (!canStudySecond(life) && loadout.second !== life.loadout.second) throw new Error('元嬰後才能輔修');
    if (!life.knownArts.includes(loadout.second) || loadout.second === loadout.art) throw new Error('不能輔修這門功法');
  }
  if ([loadout.art, loadout.second].some((id) => id !== null && !canStudy(life, byId(arts, id)))) throw new Error('殘軀修不了這門功法');
  if (loadout.skills.some((id) => !canUseSkill(life, byId(skills, id), loadout))) throw new Error('靈根不合，無法施展這門技法');
  if (loadout.vow !== undefined && ![0, 1, 2].includes(loadout.vow)) throw new Error('沒有這種誓言');
  if (loadout.formation !== null && !canLay(life, loadout.formation)) throw new Error('不能佈下這個陣法');
  if (loadout.domain !== life.loadout.domain && !canUnfold(life)) throw new Error('煉虛之後才能展開領域');
  if (loadout.domain !== null) byId(domains, loadout.domain);
  if (loadout.domain !== null && loadout.domain !== life.loadout.domain && !openDomains(life, loadout).some(({ id }) => id === loadout.domain)) throw new Error('主修功法撐不起這種領域');
  if (loadout.holds?.some((id) => !life.knownSkills.includes(id))) throw new Error('尚未習得這門技法');
  const conditions = Object.entries(loadout.conditions);
  if (conditions.some(([id, condition]) => !life.knownSkills.includes(id) || !skillConditions.some((c) => c.id === condition))) throw new Error('施放條件不合法');
  life.loadout = {
    art: loadout.art, second: loadout.second, formation: loadout.formation, domain: loadout.domain, skills: [...loadout.skills], ...(loadout.vow !== undefined && { vow: loadout.vow }), ...(loadout.holds?.length && { holds: [...new Set(loadout.holds)] }),
    conditions: Object.fromEntries(conditions.filter(([, condition]) => condition !== 'always')),
  };
}
