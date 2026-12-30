import { balance, bodyConsequences, byId, consequences, elements, elixirRules, enemies, map, origins, pills, rootGrades, talents, texts, type Consequence, type Pill } from './data';
import { advanceTrace } from './heaven';
import { abodeSite, facilityValue } from './abode';
import { activeResonances } from './arts';
import { crippledOf } from './crippled';
import {
  PILL,
  addChronicle,
  addLog,
  clampAttribute,
  isFull,
  requirementOf,
  remainingMonths,
  rootDrawback,
  traitsOf,
  gradeOf,
  rootName,
} from './life';
import type { BattleResult } from './fighter';
import { GOLDEN_STAGE, coreGradeFor, coreParts, demonScore, nextCoreGrade, polishingLeft, sumOf, type CorePart } from './golden-core';
import { fightDemon } from './inner-demon';
import { clueFromBreakthrough, gainClue } from './clues';
import { isOpenTo, locationOf } from './map';
import { pillCount, pillsFor, superbCount, swallow } from './pills';
import { fillNames, guardWords, isGuarded, spendGuard } from './circle';
import { COMPANION, hasCompanion, spendCompanion } from './companion';
import { boonFactor, boonSum, treeOnly } from './boons';
import { dueSeal, gatherScourge } from './immortal';
import { rhymeBonus } from './bosses';
import { relicSum } from './relic-effects';
import { physiqueLifespan } from './physique';
import { gatherAfterSeclusion, strikeSeclusion } from './storm';
import { isClear, storms } from './storm-rules';
import type { Rng } from './rng';
import {
  LAST_STAGE,
  baseBreakthroughRate,
  isMajorStage,
  realmOf,
  stageName,
} from './stages';
import { advanceMonth } from './time';
import { retreatSettle } from './training';
import { efficacyOf, potencyOf, toxicDeviation, toxicMajorPenalty } from './toxicity';
import type { Life, LivingSave, Meta, Tier } from './types';
import { whole } from './numbers';

export interface RateFactor {
  label: string;
  value: number;
}

export interface BreakthroughPreview {
  targetStage: number;
  major: boolean;
  rate: number;
  factors: RateFactor[];
  severity: Record<Tier, number>;
  loss: [number, number];
  months: [number, number];
  /** 閉關期間壽元可能耗盡 */
  lifespanRisk: boolean;
}

export interface BreakthroughOutcome {
  type: 'success' | 'failure' | 'death';
  /** 這一世怎麼結束；省略時依後果判斷 */
  cause?: 'thunder';
  /** 頂著劫雲閉關時，關中落下的那一道雷 */
  bolt?: string;
  title: string;
  text: string;
  consequence?: Consequence;
  /** 突破時想通的主線線索 */
  clue?: string;
  /** 大境界前的心魔戰 */
  battle?: BattleResult;
  core?: CoreReport;
  /** 從心魔手中竊得的天賦 */
  stolen?: string;
}

/** 結丹的評分明細 */
export interface CoreReport {
  grade: string;
  score: number;
  parts: CorePart[];
  /** 勝過心魔而跳升一階 */
  uplifted: boolean;
}

const TIERS: Tier[] = ['severe', 'medium', 'light'];

export function canBreakthrough(life: Life): boolean {
  return readyToAdvance(life) && !(isMajorStage(life.stage + 1) && dueSeal(life));
}

/** 修為已滿，前面還有境界；仙體可能還差一場天罰 */
const readyToAdvance = (life: Life): boolean => life.stage < LAST_STAGE && isFull(life);

/** 沉澱累積的突破成功率 */
export function settledBonus(life: Life): number {
  return life.settledMonths * settlingRate(life);
}

/** 沉澱一個月提高的成功率 */
export const settlingRate = (life: Life): number => balance.breakthrough.settling.perMonth * (traitsOf(life).settleFactor ?? 1);

/** 最多能沉澱幾個月 */
const settlingLimit = (life: Life): number =>
  balance.breakthrough.settling.maxMonths + Math.round((boonSum(life, 'settleCap') + retreatSettle(life)) / balance.breakthrough.settling.perMonth);

/** 還能再沉澱幾個月；累積到上限，或成功率已達上限時為 0 */
export function settlingMonthsLeft(life: Life): number {
  if (!readyToAdvance(life)) return 0;
  const untilMaxRate = Math.ceil((maxRateFor(life.stage + 1) - rawRate(breakthroughFactors(life))) / settlingRate(life) - 1e-6);
  // 結丹前沉澱還關係到品級，成功率到頂了也值得繼續
  const worthwhile = life.stage + 1 === GOLDEN_STAGE ? Math.max(untilMaxRate, polishingLeft(life)) : untilMaxRate;
  return Math.max(0, Math.min(settlingLimit(life) - life.settledMonths, worthwhile));
}

/** 加成再多也留有失手的可能，大境界的上限較低 */
const maxRateFor = (targetStage: number): number => balance.breakthrough.maxRate[isMajorStage(targetStage) ? 'major' : 'minor'];

const rawRate = (factors: RateFactor[]): number => factors.reduce((sum, factor) => sum + factor.value, 0);

/** 服下丹藥提高的成功率，看品質、體質與體內的丹毒 */
export const pillBonus = (life: Life, pill: Pill): number =>
  pill.bonus * potencyOf(life) * efficacyOf(life) * (superbCount(life, pill.id) ? elixirRules.superb : 1);

/** 體質對成功率的影響 */
function breakthroughBonusOf(life: Life, major: boolean): number {
  const { breakthroughBonus = 0, majorBreakthroughBonus = 0 } = traitsOf(life);
  return breakthroughBonus + (major ? majorBreakthroughBonus : 0);
}

function breakthroughFactors(life: Life, pill?: string, burning = false): RateFactor[] {
  const rules = balance.breakthrough;
  const major = isMajorStage(life.stage + 1);
  const { breakthroughBonus, majorBonus = 0 } = gradeOf(life);
  return [
    { label: '基礎', value: baseBreakthroughRate(life.stage + 1) },
    { label: '根骨', value: breakthroughBonus },
    { label: '靈氣純粹', value: major ? majorBonus : 0 },
    { label: '靈根代價', value: major ? rootDrawback(life)?.majorBonus ?? 0 : 0 },
    { label: '心境', value: (life.attributes.mood - 5) * rules.moodPerPoint },
    { label: '悟性', value: (life.attributes.insight - 5) * rules.insightPerPoint },
    { label: '沉澱', value: settledBonus(life) },
    { label: '丹藥', value: pill ? pillBonus(life, byId(pills, pill)) : 0 },
    { label: '靜室', value: facilityValue(life, 'chamber') },
    { label: '丹毒', value: major ? toxicMajorPenalty(life) : 0 },
    { label: '體質', value: breakthroughBonusOf(life, major) },
    { label: '天青', value: isClear(life) ? storms.clear.breakthrough : 0 },
    { label: '輪迴樹', value: boonSum(treeOnly(life), 'breakthroughBonus') + (major ? boonSum(life, 'majorBonus') : 0) },
    { label: '道韻', value: major ? rhymeBonus(life) : 0 },
    { label: '燃壽', value: burning ? balance.burnLifespan.breakthroughBonus : 0 },
    { label: '燈芯', value: life.relicState.wick === 'lit' ? relicSum(life, 'wickBonus') : 0 },
    ...life.afflictions.map((affliction) => {
      const data = byId(consequences, affliction.id);
      return { label: data.name, value: data.breakthroughBonus ?? 0 };
    }),
  ].filter((factor) => factor.value !== 0);
}

export function previewBreakthrough(life: Life, pill?: string, burning = false): BreakthroughPreview {
  const targetStage = life.stage + 1;
  const major = isMajorStage(targetStage);
  const rules = balance.breakthrough;
  const kind = major ? rules.major : rules.minor;

  const factors = breakthroughFactors(life, pill, burning);

  // 某一級沒有可觸發的後果時，機率併入較輕的一級，預覽才會與實際一致
  const severity: Record<Tier, number> = { ...kind.severity };
  severity.medium += boonSum(life, 'mediumSeverity');
  severity.medium *= boonFactor(life, 'mildFactor');
  severity.light *= boonFactor(life, 'mildFactor');
  // 破釜沉舟：失敗就是重度後果，小階段也一樣
  if (boonSum(life, 'onlySevere')) Object.assign(severity, { light: 0, medium: 0, severe: 1 });
  if (eligible(life, 'severe').length === 0) {
    severity.medium += severity.severe;
    severity.severe = 0;
  }
  if (eligible(life, 'medium').length === 0) {
    severity.light += severity.medium;
    severity.medium = 0;
  }
  if (eligible(life, 'light').length === 0) severity.light = 0;

  const { breakthroughMonthsFactor: slowness = 1 } = traitsOf(life);
  const months: [number, number] = [Math.round(kind.months[0]! * slowness), Math.round(kind.months[1]! * slowness)];
  return {
    targetStage,
    major,
    rate: Math.min(maxRateFor(targetStage), Math.max(rules.minRate, rawRate(factors))),
    factors,
    severity,
    loss: [kind.loss[0]!, kind.loss[1]!],
    months,
    lifespanRisk: remainingMonths(life) <= months[1],
  };
}

function eligible(life: Life, tier: Tier): Consequence[] {
  const { immuneInnerDemon, immuneBreakthroughBodyConsequence } = traitsOf(life);
  const spared = [...(immuneInnerDemon ? ['deviation'] : []), ...(immuneBreakthroughBodyConsequence ? bodyConsequences : [])];
  return consequences.filter((consequence) => {
    if (consequence.tier !== tier || spared.includes(consequence.id)) return false;
    if (life.afflictions.some((affliction) => affliction.id === consequence.id)) return false;
    if (consequence.crippled && crippledOf(life)) return false;
    if (consequence.id === 'rootDamage') {
      const grade = gradeOf(life);
      return !grade.special && grade.count > 0 && rootGrades.some((g) => !g.special && g.count === grade.count + 1);
    }
    return true;
  });
}

function rollConsequence(life: Life, rng: Rng, severity: Record<Tier, number>): Consequence | undefined {
  let roll = rng.next();
  for (const tier of TIERS) {
    roll -= severity[tier];
    if (roll >= 0) continue;
    const deviationFactor = (byId(origins, life.originId).deviationFactor ?? 1) * boonFactor(life, 'deviationFactor') * toxicDeviation(life) * (traitsOf(life).deviationFactor ?? 1) * activeResonances(life).reduce((product, resonance) => product * (resonance.deviationFactor ?? 1), 1);
    return rng.weighted(
      eligible(life, tier),
      (c) => c.weight * (c.id === 'deviation' ? deviationFactor : 1),
    );
  }
  return undefined;
}

export function applyConsequence(life: Life, meta: Meta, rng: Rng, consequence: Consequence): void {
  if (consequence.tier === 'severe' && !meta.severeSeen.includes(consequence.id)) {
    meta.severeSeen.push(consequence.id);
  }
  switch (consequence.id) {
    case 'rootDamage': {
      const missing = elements.filter((e) => !e.special && !life.roots.includes(e.id));
      const added = rng.pick(missing).id;
      life.roots = elements
        .filter((e) => e.id === added || life.roots.includes(e.id))
        .map((e) => e.id);
      life.heavenly = false;
      addChronicle(life, `靈根受損，淪為${rootName(life)}。`, 'bad');
      return;
    }
    case 'lostCultivation':
      life.afflictions.push({ id: consequence.id, untilStage: life.stage });
      life.stage = 0;
      life.cultivation = 0;
      life.goldenCore = null;
      // 原本所在之地已容不下練氣修士，被送回故里；自家山門仍會收留
      if (!isOpenTo(life, locationOf(life))) life.location = map.start;
      break;
    case 'lostLifespan':
      life.lifespanMonths = life.ageMonths + Math.max(1, Math.floor(remainingMonths(life) / 2));
      life.afflictions.push({ id: consequence.id, monthsLeft: consequence.durationMonths });
      break;
    case 'daoDeath':
      break;
    default:
      life.afflictions.push({
        id: consequence.id,
        monthsLeft: consequence.durationMonths,
        restMonthsLeft: consequence.restMonths,
      });
  }
  if (consequence.crippled) {
    // 破局奇遇當場發生，選定新路之前什麼也不能做
    const { relief } = consequence.crippled;
    life.adventure = relief;
    life.adventures.push(relief);
    if (!meta.adventuresSeen.includes(relief)) meta.adventuresSeen.push(relief);
  }
  addChronicle(life, `${consequence.name}。${consequence.effect}。`, 'bad');
}

const NASCENT_STAGE = 9;
/** 以殘軀結嬰，活到壽終可得「殘軀問道」結局 */
export const UNBROKEN = 'unbroken';

/** 納元珠放還存下的修為 */
function releasePearl(life: Life): number {
  const { pearl } = life.relicState;
  life.relicState.pearl = 0;
  life.cultivation = Math.min(requirementOf(life), pearl);
  return whole(life.cultivation);
}

/** 結成金丹，回傳評分明細 */
function formCore(life: Life, parts: CorePart[], uplift: boolean): CoreReport {
  const score = sumOf(parts);
  const own = coreGradeFor(score);
  const grade = uplift ? nextCoreGrade(own) : own;
  life.goldenCore = grade.id;
  if (!life.flags.includes(PILL)) life.flags.push('pureCore');
  if (grade.id === 'flawless') life.flags.push('flawlessCore');
  return { grade: grade.name, score, parts, uplifted: grade !== own };
}

/** 從心魔手中竊得一項還沒有的靈根天賦 */
function stealTalent(life: Life, rng: Rng): string | null {
  const pool = talents.filter(({ root }) => !life.roots.includes(root) && !life.stolenTalents.includes(root));
  if (pool.length === 0) return null;
  const { root, name } = rng.pick(pool);
  life.stolenTalents.push(root);
  return name;
}

/** 燃燒壽元要付出的月數 */
export const burnCost = (life: Life): number => Math.floor(remainingMonths(life) * balance.burnLifespan.share);

/** 付出壽元換取一時之力 */
export function burnLifespan(life: Life): void {
  if (!boonSum(life, 'burnLifespan')) throw new Error('不懂燃壽之法');
  life.lifespanMonths -= burnCost(life);
}

export function attemptBreakthrough(save: LivingSave, rng: Rng, pill?: string, burning = false): BreakthroughOutcome {
  let struck = '';
  const outcome = seclude(save, rng, (note) => { struck = note; }, pill, burning);
  return struck ? { ...outcome, bolt: struck } : outcome;
}

function seclude(save: LivingSave, rng: Rng, noteBolt: (note: string) => void, pill?: string, burning = false): BreakthroughOutcome {
  const { life, meta } = save;
  if (!canBreakthrough(life)) throw new Error('尚未達到突破條件');
  if (pill !== undefined && (traitsOf(life).noPills || !pillCount(life, pill) || !pillsFor(life.stage + 1).some(({ id }) => id === pill))) throw new Error('這枚丹藥用不上');
  if (burning) burnLifespan(life);
  const preview = previewBreakthrough(life, pill, burning);
  const target = stageName(preview.targetStage);

  // 金丹品級看突破前的累積，先算好再清掉
  const parts = coreParts(life, pill !== undefined);
  // 沉澱、丹藥與道韻只助這一次突破，不論成敗；道韻長存的人失敗時留得住道韻
  life.settledMonths = 0;
  if (preview.major && !boonSum(life, 'rhymeKept')) life.rhymes = [];
  if (pill) swallow(life, pill);

  const months = rng.int(...preview.months);
  for (let i = 0; i < months; i++) {
    if (advanceMonth(save, rng, 'seclusion')) {
      addChronicle(life, `閉關衝擊${target}，關未破而壽已盡。`, 'bad');
      return { type: 'death', title: '壽盡', text: texts.diedInSeclusion };
    }
  }

  // 大境界的關隘前先過心魔這一關
  const { immuneInnerDemon, breakthroughOmenText, majorBreakthroughNemesis } = traitsOf(life);
  if (preview.major) {
    // 頂著雲閉關，雷必定落在關中；出關時雲又聚了三層
    const bolt = strikeSeclusion(life);
    if (bolt?.killed) return { type: 'death', cause: 'thunder', title: '雷落關中', text: bolt.note };
    if (bolt) noteBolt(bolt.note);
    gatherAfterSeclusion(life, rng);
  }
  const demon = preview.major && !immuneInnerDemon ? fightDemon(life, rng) : undefined;
  if (demon && !demon.won) {
    const text = '心魔戰中落敗，關隘隨之閉合。';
    addChronicle(life, `衝擊${target}時敗給心魔。`, 'bad');
    return { ...fail(save, rng, preview, '敗於心魔', text, demon.crushed), battle: demon.battle };
  }

  const steadier = demon?.retried ? relicSum(life, 'retryMood') : 0;
  life.attributes.mood = clampAttribute(life.attributes.mood + steadier);

  if (rng.chance(preview.rate)) {
    const previousRealm = realmOf(life.stage);
    life.stage = preview.targetStage;
    life.maxStage = Math.max(life.maxStage, life.stage);
    life.cultivation = 0;
    if (preview.major) life.rhymes = [];
    const stored = releasePearl(life);
    life.afflictions = life.afflictions.filter(
      (a) => a.untilStage === undefined || life.stage < a.untilStage,
    );
    if (preview.major) {
      // 以增加量計算，保留出身加成與壽元大損的影響
      const gained = realmOf(life.stage).lifespanYears - previousRealm.lifespanYears;
      life.lifespanMonths += Math.round(gained * 12 * physiqueLifespan(life) * boonFactor(life, 'lifespanFactor'));
      life.lifespanWarned = false;
      if (life.relicState.wick === 'lit') life.relicState.wick = 'spent';
    }
    if (life.stage === NASCENT_STAGE && crippledOf(life)) life.flags.push(UNBROKEN);
    // 心魔為師：結丹時一半機會讓品級跳升，其餘竊得天賦
    const gifted = demon && boonSum(life, 'demonGift') > 0;
    const forming = life.stage === GOLDEN_STAGE;
    const uplift = Boolean(gifted && forming && rng.chance(0.5));
    const report = forming ? formCore(life, [...parts, { label: '心魔戰', value: demon ? demonScore(demon.health) : balance.goldenCore.demon.unfought, max: balance.goldenCore.demon.best }], uplift) : undefined;
    const stolen = gifted && !uplift ? stealTalent(life, rng) : null;
    const core = report?.grade ?? '';
    const text = rng.pick(texts.breakthroughSuccess) + (preview.major && breakthroughOmenText ? breakthroughOmenText : '');
    addLog(life, `${text}你已是${target}。${core && `結成${core}，評分 ${report!.score}。`}${stolen ? `從心魔手中竊得天賦${stolen}。` : ''}${stored ? `納元珠放還修為 ${stored}。` : ''}`, 'good');
    addChronicle(life, `突破至${target}${core && `，結成${core}`}。`, preview.major ? 'milestone' : 'good');
    if (forming && !life.abode) addLog(life, `丹成之後，你想有個自己的地方。聽說${abodeSite().name}的地脈適合開闢洞府。`);
    const clue = clueFromBreakthrough(life, meta, rng);
    if (clue) addLog(life, `${gainClue(save, clue)}。`, 'good');
    advanceTrace(life);
    if (preview.major) gatherScourge(life);
    if (preview.major && majorBreakthroughNemesis) summonNemesis(life, rng);
    return { type: 'success', title: target, text: core ? `${text}丹田之中，一枚${core}緩緩成形。` : text, ...(clue && { clue }), ...(demon && { battle: demon.battle }), ...(report && { core: report }), ...(stolen && { stolen }) };
  }

  addChronicle(life, `衝擊${target}失敗。`, 'bad');
  return { ...fail(save, rng, preview, '突破失敗', rng.pick(texts.breakthroughFailure)), ...(demon && { battle: demon.battle }) };
}

/** 太初輪迴體每過一道大關，前世的債主就找上門來 */
function summonNemesis(life: Life, rng: Rng): void {
  const { enemy, strength } = balance.fate.reborn;
  life.encounter = { enemyId: enemy, stage: life.stage, strength: rng.range(strength[0]!, strength[1]!), deadly: true };
  addLog(life, byId(enemies, enemy).intro, 'bad');
}

/** 突破失敗的損失與後果；敗給心魔而且是大敗，必定走火入魔 */
function fail({ life, meta }: LivingSave, rng: Rng, preview: BreakthroughPreview, title: string, text: string, crushed = false): BreakthroughOutcome {

  life.cultivation *= 1 - rng.range(...preview.loss);
  life.attributes.mood = clampAttribute(
    life.attributes.mood - balance.breakthrough.failureMoodLoss,
  );
  addLog(life, text, 'bad');

  const madness = crushed && !boonSum(life, 'onlySevere') && eligible(life, 'medium').find(({ id }) => id === 'deviation');
  const consequence = madness || rollConsequence(life, rng, preview.severity);
  if (consequence?.id === 'deviation' && relicSum(life, 'deviationWard') && !life.relicState.warded) {
    life.relicState.warded = true;
    addLog(life, texts.cicadaWard, 'good');
    return { type: 'failure', title, text: `${text}${texts.cicadaWard}` };
  }
  if (consequence && consequence.tier !== 'light' && isGuarded(life)) {
    const mentor = spendGuard(life);
    const words = guardWords(life)?.seclusion;
    const guard = words ? fillNames(life, words).replace('{consequence}', consequence.name)
      : `${mentor}一掌按在你的背心，把逆行的靈氣盡數引到自己身上。你免去了${consequence.name}，他的頭髮白了大半。`;
    addLog(life, guard, 'good');
    addChronicle(life, `突破失敗，為師父所救，免去${consequence.name}。`, 'milestone');
    return { type: 'failure', title, text: `${text}${guard}` };
  }
  if (consequence && consequence.tier !== 'light' && hasCompanion(life)) {
    spendCompanion(life);
    const guard = `${texts.chengyun.guardSeclusion}你免去了${consequence.name}。`;
    addLog(life, guard, 'good');
    addChronicle(life, `突破失敗，為${COMPANION}所救，免去${consequence.name}。`, 'milestone');
    return { type: 'failure', title, text: `${text}${guard}` };
  }
  if (consequence) {
    applyConsequence(life, meta, rng, consequence);
    addLog(life, `${consequence.name}：${consequence.text}`, 'bad');
  }
  const died = consequence?.id === 'daoDeath';
  return {
    type: died ? 'death' : 'failure',
    title: died ? consequence.name : title,
    text: consequence?.text ?? text,
    consequence,
  };
}

