import { adventures, arts, balance, byId, consequences, elements, map, names, origins, realms, rootGrades, sectRules, sects, skills, type Origin } from './data';
import { bareHands } from './gear';
import { addChronicle, addLog, clampAttribute, rootName } from './life';
import { drawPhysiques } from './physique';
import type { Rng } from './rng';
import { enterSect } from './sect';
import { untrained } from './training';
import { canUseSkill, skillSlots } from './arts';
import { boonAttribute, boonFactor, boonRootPool, boonSum, type Boons } from './boons';
import { isWorldly } from './keepsake';
import { relicSlots } from './relics';
import { relearn } from './rewards';
import type { AttributeId, Life, Meta } from './types';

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

export function startingKit(
  skillId: string,
): Pick<Life, 'knownArts' | 'knownSkills' | 'mastery' | 'artMonths' | 'stolenTalents' | 'loadout' | 'encounter' | 'overcameRealm'> {
  return {
    knownArts: [],
    knownSkills: [skillId],
    mastery: {},
    artMonths: {},
    stolenTalents: [],
    loadout: { art: null, second: null, formation: null, skills: [skillId] },
    encounter: null,
    overcameRealm: false,
  };
}

/** 地圖、奇遇與秘境的起始狀態 */
export function wanderingStart(
  location: string,
): Pick<Life, 'location' | 'stones' | 'adventure' | 'adventures' | 'flags' | 'pills' | 'medicines' | 'toxicity' | 'antidoteAge' | 'superb' | 'recipes' | 'ingredients' | 'abode' | 'delve' | 'realmsVisited'> {
  return {
    location, stones: 0, adventure: null, adventures: [], flags: [], pills: [], medicines: [], toxicity: 0, antidoteAge: 0, superb: [], recipes: [], ingredients: 0, abode: null, delve: null, realmsVisited: [],
  };
}

/** 宗門與金丹的起始狀態 */
export function sectlessStart(): Pick<
  Life, 'sect' | 'formerSects' | 'artLimits' | 'pursuit' | 'tournament' | 'lastTournament' | 'goldenCore' | 'heirlooms' | 'plates' | 'fragments' | 'clues' | 'training' | 'infamy' | 'feuds'
> {
  return { sect: null, formerSects: [], artLimits: {}, pursuit: null, tournament: null, lastTournament: -1, goldenCore: null, heirlooms: [], plates: [], fragments: 0, clues: [], training: untrained(), infamy: 0, feuds: [] };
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
function grantLegacy(life: Life, rng: Rng): void {
  const origin = byId(origins, life.originId);
  life.stones = boonSum(life, 'startingStones') + (origin.stones ?? 0);
  life.flags.push(...(origin.flags ?? []));
  if (origin.startingArts) {
    life.knownArts = rng.sample(arts.filter((art) => !art.secret && !art.sect && !art.basic), origin.startingArts).map((art) => art.id);
    life.loadout.art = life.knownArts[0] ?? null;
  }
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

export function createLife(rng: Rng, meta: Meta): Life {
  const worn = meta.equipped.slice(0, relicSlots(meta));
  const boons = { upgrades: { ...meta.upgrades }, scenarios: [...meta.scenariosOn], relics: worn };
  const recluse = boonSum(boons, 'hermit') > 0;
  const origin = rng.pick(origins.filter(({ bornInSect: inside }) => !(recluse && inside)));
  const roots = rollRoots(rng, origin, boons);
  const { min, max } = balance.attributeRoll;
  const roll = (id: AttributeId) =>
    clampAttribute(rng.int(min, max) + (origin.attributes?.[id] ?? 0) + boonAttribute(boons, id));
  const attributes = { insight: roll('insight'), mood: roll('mood'), luck: roll('luck') };
  const firstRealm = realms[0];
  if (!firstRealm) throw new Error('缺少境界資料');

  const life: Life = {
    name: rng.pick(names.surnames) + rng.pick(names.given),
    originId: origin.id,
    roots,
    attributes,
    birthMood: attributes.mood,
    ageMonths: balance.startAgeYears * 12,
    lifespanMonths: Math.round((firstRealm.lifespanYears * boonFactor(boons, 'lifespanFactor') + (origin.lifespanYears ?? 0) + boonSum(boons, 'lifespanYears')) * 12),
    stage: 0,
    maxStage: 0,
    cultivation: 0,
    settledMonths: 0,
    ...wanderingStart(map.start),
    ...sectlessStart(),
    abode: meta.abode && { ...meta.abode },
    gear: bareHands(),
    physique: null,
    physiqueDraw: null,
    afflictions: [],
    lifespanWarned: false,
    ...startingKit(rng.pick(skills.filter((s) => s.starter && roots.includes(s.element))).id),
    ...boons,
    remembered: boonSum(boons, 'inheritSkill') ? meta.lastSkill : null,
    crossSkill: null,
    chronicle: [],
    log: [],
  };
  grantLegacy(life, rng);
  addChronicle(life, `生為${byId(origins, origin.id).name}，身具${rootName(roots)}，踏入仙途。`, 'milestone');
  if (origin.bornInSect) bornInSect(life, meta, rng);
  if (boonSum(life, 'startCrippled')) startCrippled(life, rng);
  addLog(life, origin.intro);
  life.physiqueDraw = { options: drawPhysiques(rng, life), redraws: 0 };
  return life;
}
