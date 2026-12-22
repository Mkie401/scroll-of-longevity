import { arts, balance, byId, elements, map, names, origins, realms, rootGrades, sectRules, sects, skills, type Origin } from './data';
import { bareHands } from './gear';
import { addChronicle, addLog, clampAttribute, rootName } from './life';
import { drawPhysiques } from './physique';
import type { Rng } from './rng';
import { enterSect } from './sect';
import { perkAttribute, perkFactor, perkSum } from './perks';
import type { AttributeId, Life, Meta } from './types';

function rollRoots(rng: Rng, origin: Origin, active: string[]): string[] {
  const quality = perkSum(active, 'rootQuality') + (origin.rootQuality ?? 0);
  const specialFactor = perkFactor(active, 'specialRootFactor') * (origin.specialRootFactor ?? 1);
  const grade = rng.weighted(
    rootGrades,
    (g) =>
      g.weight * g.qualityFactor ** quality * (g.special ? specialFactor : 1),
  );
  const pool = elements.filter((element) => element.special === grade.special);
  const chosen = new Set(rng.sample(pool, grade.count).map((element) => element.id));
  return elements.filter((element) => chosen.has(element.id)).map((element) => element.id);
}

export function startingKit(
  skillId: string,
): Pick<Life, 'knownArts' | 'knownSkills' | 'mastery' | 'loadout' | 'encounter' | 'overcameRealm'> {
  return {
    knownArts: [],
    knownSkills: [skillId],
    mastery: {},
    loadout: { art: null, second: null, skills: [skillId] },
    encounter: null,
    overcameRealm: false,
  };
}

/** 地圖、奇遇與秘境的起始狀態 */
export function wanderingStart(
  location: string,
): Pick<Life, 'location' | 'stones' | 'adventure' | 'adventures' | 'flags' | 'pills' | 'delve' | 'lastOpening'> {
  return {
    location, stones: 0, adventure: null, adventures: [], flags: [], pills: [], delve: null, lastOpening: -1,
  };
}

/** 宗門與金丹的起始狀態 */
export function sectlessStart(): Pick<
  Life, 'sect' | 'formerSects' | 'artLimits' | 'pursuit' | 'tournament' | 'lastTournament' | 'goldenCore'
> {
  return { sect: null, formerSects: [], artLimits: {}, pursuit: null, tournament: null, lastTournament: -1, goldenCore: null };
}

/** 宗門少主自幼住在宗門裡，多半與靈根相合，也可能生在不挑靈根的宗門 */
function bornInSect(life: Life, meta: Meta, rng: Rng): void {
  const { matched, other } = sectRules.heirWeights;
  const sect = rng.weighted(sects.filter((s) => !s.element || life.roots.includes(s.element)), (s) => (s.element ? matched : other));
  enterSect(life, meta, sect);
  life.knownArts.push(sect.art);
  life.loadout.art ??= sect.art;
  life.location = sect.location;
}

/** 前世留下的功法與技法 */
function grantLegacy(life: Life, rng: Rng): void {
  const origin = byId(origins, life.originId);
  life.stones = perkSum(life.perks, 'startingStones') + (origin.stones ?? 0);
  life.flags.push(...(origin.flags ?? []));
  const artCount = perkSum(life.perks, 'startingArts') + (origin.startingArts ?? 0);
  if (artCount > 0) {
    life.knownArts = rng.sample(arts.filter((art) => !art.secret && !art.sect), artCount).map((art) => art.id);
    life.loadout.art = life.knownArts[0] ?? null;
  }
  const slots = realms[0]?.skillSlots ?? 0;
  const pool = skills.filter((s) => s.rank !== 'true' && life.roots.includes(s.element) && !life.knownSkills.includes(s.id));
  for (const { id } of rng.sample(pool, Math.min(pool.length, perkSum(life.perks, 'startingSkills')))) {
    life.knownSkills.push(id);
    if (life.loadout.skills.length < slots) life.loadout.skills.push(id);
  }
}

export function createLife(rng: Rng, active: string[], meta: Meta): Life {
  const origin = rng.pick(origins);
  const roots = rollRoots(rng, origin, active);
  const { min, max } = balance.attributeRoll;
  const roll = (id: AttributeId) =>
    clampAttribute(rng.int(min, max) + (origin.attributes?.[id] ?? 0) + perkAttribute(active, id));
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
    lifespanMonths: (firstRealm.lifespanYears + (origin.lifespanYears ?? 0) + perkSum(active, 'lifespanYears')) * 12,
    stage: 0,
    maxStage: 0,
    cultivation: 0,
    settledMonths: 0,
    ...wanderingStart(map.start),
    ...sectlessStart(),
    gear: bareHands(),
    physique: null,
    physiqueDraw: null,
    afflictions: [],
    lifespanWarned: false,
    ...startingKit(rng.pick(skills.filter((s) => s.starter && roots.includes(s.element))).id),
    perks: [...active],
    chronicle: [],
    log: [],
  };
  grantLegacy(life, rng);
  addChronicle(life, `生為${byId(origins, origin.id).name}，身具${rootName(roots)}，踏入仙途。`, 'milestone');
  if (origin.bornInSect) bornInSect(life, meta, rng);
  addLog(life, origin.intro);
  life.physiqueDraw = { options: drawPhysiques(rng), redraws: 0 };
  return life;
}
