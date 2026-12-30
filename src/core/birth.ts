import { freshRaids } from './raid-rules';
import { adventures, arts, balance, byId, consequences, elements, endings, map, origins, realms, rootGrades, sectRules, sects, skills, type Origin } from './data';
import { freshHeaven, freshLegends } from './heaven-rules';
import { IMMORTAL, rollImmortal } from './immortal';
import { gainClue } from './clues';
import { bareHands, gainGear, rollGear } from './gear';
import { addChronicle, addLog, clampAttribute, isRootless, rootName } from './life';
import { pickName, rememberNames } from './names';
import { rollOrigin } from './origins';
import { drawPhysiques, freshBody } from './physique';
import type { Rng } from './rng';
import { lockedUpgrades } from './perks';
import { recipeName } from './pills';
import { enterSect } from './sect';
import { untrained } from './training';
import { canUseSkill, skillSlots } from './arts';
import { boonAttribute, boonBest, boonFactor, boonRootPool, boonSum, type Boons } from './boons';
import { isWorldly } from './keepsake';
import { freshRelicState, relicSum } from './relic-effects';
import { relicSlots } from './relics';
import { relearn } from './rewards';
import type { AttributeId, Life, Meta, TownState } from './types';
import { inheritWild } from './wild';

function rollRoots(rng: Rng, origin: Origin, boons: Boons): string[] {
  const quality = origin.rootQuality ?? 0;
  const favor = boonSum(boons, 'highRoot');
  const locked = boonRootPool(boons);
  const lean = (id: string) => (['single', 'double'].includes(id) ? 1 + favor : ['quad', 'penta'].includes(id) ? 1 - favor : 1);
  const grade = rng.weighted(
    rootGrades.filter(({ id }) => !locked || id === locked),
    (g) => g.weight * g.qualityFactor ** quality * lean(g.id) * (g.special ? origin.specialRootFactor ?? 1 : 1),
  );
  const pool = elements.filter((element) => element.special === grade.special);
  const chosen = new Set(rng.sample(pool, grade.count).map((element) => element.id));
  return elements.filter((element) => chosen.has(element.id)).map((element) => element.id);
}

/** 體修的基礎功法與技法，無靈根的人從這裡起步 */
const BODY = { art: 'piledriving', skill: 'crushingFist' };

/** 還沒去過任何城鎮 */
export const freshTown = (): TownState => ({ stocks: {}, bounties: [], rumors: [], intel: [] });

export function startingKit(
  skillId: string,
): Pick<Life, 'knownArts' | 'knownSkills' | 'mastery' | 'masteryBranches' | 'artBranches' | 'artMonths' | 'stolenTalents' | 'loadout' | 'encounter' | 'overcameRealm'> {
  return {
    knownArts: [],
    knownSkills: [skillId],
    mastery: {},
    masteryBranches: {},
    artBranches: {},
    artMonths: {},
    stolenTalents: [],
    loadout: { art: null, second: null, formation: null, domain: null, skills: [skillId], conditions: {} },
    encounter: null,
    overcameRealm: false,
  };
}

/** 地圖、奇遇與秘境的起始狀態 */
export function wanderingStart(
  location: string,
): Pick<Life, 'location' | 'stones' | 'town' | 'adventure' | 'adventures' | 'flags' | 'pills' | 'medicines' | 'toxicity' | 'antidoteAge' | 'superb' | 'recipes' | 'ingredients' | 'abode' | 'delve' | 'realmsVisited' | 'defeatedBosses' | 'rhymes' | 'legends' | 'heaven' | 'storm'> {
  return {
    location, stones: 0, town: freshTown(), adventure: null, adventures: [], flags: [], pills: [], medicines: [], toxicity: 0, antidoteAge: 0, superb: [], recipes: [], ingredients: 0, abode: null, delve: null, realmsVisited: [], defeatedBosses: [], rhymes: [],
    legends: freshLegends(), heaven: freshHeaven(), storm: null,
  };
}

/** 宗門與金丹的起始狀態 */
export function sectlessStart(): Pick<
  Life, 'sect' | 'formerSects' | 'artLimits' | 'pursuit' | 'tournament' | 'lastTournament' | 'goldenCore' | 'heirlooms' | 'plates' | 'formations' | 'fragments' | 'clues' | 'training' | 'infamy' | 'feuds' | 'captive' | 'crimes' | 'raids' | 'deeds'
> {
  return { sect: null, formerSects: [], artLimits: {}, pursuit: null, tournament: null, lastTournament: -1, goldenCore: null, heirlooms: [], plates: [], formations: {}, fragments: 0, clues: [], training: untrained(), infamy: 0, feuds: [], captive: null, crimes: {}, raids: freshRaids(), deeds: {} };
}

/** 宗門少主自幼住在宗門裡，多半與靈根相合，也可能生在不挑靈根的宗門 */
function bornInSect(life: Life, meta: Meta, rng: Rng): void {
  const { matched, other } = sectRules.heirWeights;
  const sect = rng.weighted(sects.filter((s) => !s.element || life.roots.includes(s.element)), (s) => (s.element ? matched : other));
  enterSect(life, meta, sect, rng);
  life.knownArts.push(sect.art);
  life.loadout.art ??= sect.art;
  life.location = sect.location;
}

/** 前世留下的功法與技法 */
function grantLegacy(life: Life, meta: Meta, rng: Rng): void {
  const origin = byId(origins, life.originId);
  life.stones = boonSum(life, 'startingStones') + (origin.stones ?? 0) + Math.round(Math.min(relicSum(life, 'purseCap'), meta.purse * relicSum(life, 'purseShare')));
  life.flags.push(...(origin.flags ?? []));
  if (origin.startingArts) {
    life.knownArts.push(...rng.sample(arts.filter((art) => !art.secret && !art.sect && !art.basic), origin.startingArts).map((art) => art.id));
  }
  if (origin.startingSecret) life.knownArts.push(rng.pick(arts.filter(({ secret, lost }) => secret && !lost)).id);
  inheritWild(life, meta, rng);
  // 淬體的功法排在最前面，無靈根的人預設主修它
  if (isRootless(life) || boonSum(life, 'bodyManual')) life.knownArts.unshift(BODY.art);
  life.loadout.art = life.knownArts[0] ?? null;
  const { remembered } = life;
  if (!remembered || life.knownSkills.includes(remembered)) return;
  const skill = byId(skills, remembered);
  if (!isWorldly(skill) || !canUseSkill(life, skill)) return;
  life.knownSkills.push(remembered);
  if (life.loadout.skills.length < skillSlots(life)) life.loadout.skills.push(remembered);
}

/** 殘軀問道：一出生就是癱瘓或筋脈俱損，立即換上破局奇遇裡的第一條路 */
function startCrippled(life: Life, rng: Rng): void {
  const { id, name, effect, crippled } = rng.pick(consequences.filter((consequence) => consequence.crippled));
  life.afflictions.push({ id });
  life.adventures.push(crippled!.relief);
  addChronicle(life, `生來${name}。${effect}。`, 'bad');
  const [path] = byId(adventures, crippled!.relief).choices!;
  for (const gift of path!.outcomes[0]!.effects) {
    if (gift.type === 'relearn') addLog(life, `${relearn(life, byId(arts, gift.art), byId(skills, gift.skill), gift.text).join('，')}。`, 'good');
  }
}

/** 出身帶來的信物與主線線索 */
function grantHeritage(life: Life, meta: Meta, rng: Rng): void {
  const { startingGear, clue } = byId(origins, life.originId);
  const token = startingGear && rollGear(life, rng, startingGear);
  if (token) addLog(life, `家傳的信物：${gainGear(life, token)}。`, 'good');
  const tier = boonBest(life, 'startingGearTier');
  const old = tier ? rollGear(life, rng, undefined, false, tier) : null;
  if (old) addLog(life, `襁褓裡壓著一件舊物，摸上去竟有些熟悉。${gainGear(life, old)}。`, 'good');
  if (boonSum(life, 'heirRecipe') && meta.lastRecipes.length) {
    const recipe = rng.pick(meta.lastRecipes);
    life.recipes.push(recipe);
    addLog(life, `你還沒學會寫字，就先背得出「${recipeName(recipe)}」的方子。`, 'good');
  }
  const note = clue && gainClue({ life, meta }, clue);
  if (note) addLog(life, `${note}。全文收在圖鑑裡。`, 'good');
}

/** 上一世的死因；帶著特殊結局的也算在同一類 */
export const pastCause = ({ lastCause }: Pick<Meta, 'lastCause'>): string | null =>
  endings.find(({ flag, cause }) => (flag ?? cause) === lastCause)?.cause ?? null;

/** 前塵再讀：玉簡上還留著前一世抄下的技法 */
function rereadSlip(life: Life, { slip }: Meta): void {
  if (!slip || !relicSum(life, 'slip')) return;
  life.relicState.copied = slip;
  if (life.knownSkills.includes(slip)) life.relicState.copied = null;
  else life.knownSkills.push(slip);
}

export function createLife(rng: Rng, meta: Meta): Life {
  const worn = meta.equipped.slice(0, relicSlots(meta));
  const legacy = { upgrades: lockedUpgrades(meta), scenarios: [...meta.scenariosOn] };
  const origin = rollOrigin(rng, meta, legacy);
  const boons = { ...legacy, originId: origin.id };
  const roots = rollRoots(rng, origin, boons);
  const { min, max } = balance.attributeRoll;
  const roll = (id: AttributeId) =>
    clampAttribute(rng.int(min, max) + (origin.attributes?.[id] ?? 0) + boonAttribute(boons, id));
  const attributes = { insight: roll('insight'), mood: roll('mood'), luck: roll('luck') };
  const firstRealm = realms[0];
  if (!firstRealm) throw new Error('缺少境界資料');

  const name = pickName(rng, meta.pastNames, origin.surnames);
  const life: Life = {
    name,
    metNames: rememberNames(meta.pastNames, name),
    roots,
    graft: null,
    heavenly: false,
    treasures: [],
    embodied: [],
    treasureOffer: null,
    imprint: null,
    attributes,
    birthMood: attributes.mood,
    ageMonths: balance.startAgeYears * 12,
    lifespanMonths: Math.round((firstRealm.lifespanYears * boonFactor(boons, 'lifespanFactor') + (origin.lifespanRange ? rng.int(...origin.lifespanRange) : origin.lifespanYears ?? 0) + boonSum(boons, 'lifespanYears')) * 12),
    stage: 0,
    maxStage: 0,
    cultivation: 0,
    settledMonths: 0,
    ...wanderingStart(map.start),
    ...sectlessStart(),
    abode: meta.abode && { ...meta.abode },
    gear: bareHands(),
    urn: { held: null, found: null },
    physique: null,
    physiqueDraw: null,
    bodyState: freshBody(),
    afflictions: [],
    lifespanWarned: false,
    ...startingKit(roots.length ? rng.pick(skills.filter((s) => s.starter && roots.includes(s.element))).id : BODY.skill),
    ...boons,
    relics: worn,
    relicState: freshRelicState(pastCause(meta)),
    remembered: boonSum(boons, 'inheritSkill') ? meta.lastSkill : null,
    crossSkill: null,
    chronicle: [],
    log: [],
  };
  grantLegacy(life, meta, rng);
  rereadSlip(life, meta);
  addChronicle(life, `生為${byId(origins, origin.id).name}，${isRootless(life) ? '身無靈根，仍' : `身具${rootName(life)}，`}踏入仙途。`, 'milestone');
  if (origin.bornInSect) bornInSect(life, meta, rng);
  if (boonSum(life, 'startCrippled')) startCrippled(life, rng);
  addLog(life, origin.intro);
  grantHeritage(life, meta, rng);
  life.physiqueDraw = { options: [...drawPhysiques(rng, life), ...(rollImmortal(life, meta, rng) ? [IMMORTAL] : [])], redraws: 0 };
  return life;
}
