import { balance, byId, elements, names, origins, realms, rootGrades, skills, upgrades, type Origin } from './data';
import { addChronicle, addLog, clampAttribute, rootName } from './life';
import type { Rng } from './rng';
import type { AttributeId, Life, UpgradeId } from './types';

export type UpgradeLevels = Partial<Record<UpgradeId, number>>;

export function upgradeCost(levels: UpgradeLevels): number {
  return upgrades.reduce((sum, upgrade) => sum + upgrade.cost * (levels[upgrade.id] ?? 0), 0);
}

export function assertValidLevels(levels: UpgradeLevels): void {
  for (const upgrade of upgrades) {
    const level = levels[upgrade.id] ?? 0;
    if (!Number.isInteger(level) || level < 0 || level > upgrade.max) {
      throw new Error(`強化等級不合法：${upgrade.name}`);
    }
  }
}

function rollRoots(rng: Rng, origin: Origin, qualityUpgrade: number): string[] {
  const quality = qualityUpgrade + (origin.rootQuality ?? 0);
  const grade = rng.weighted(
    rootGrades,
    (g) =>
      g.weight * g.qualityFactor ** quality * (g.special ? (origin.specialRootFactor ?? 1) : 1),
  );
  const pool = elements.filter((element) => element.special === grade.special);
  const chosen = new Set(rng.sample(pool, grade.count).map((element) => element.id));
  return elements.filter((element) => chosen.has(element.id)).map((element) => element.id);
}

export function startingKit(
  skillId: string,
): Pick<Life, 'knownArts' | 'knownSkills' | 'loadout' | 'encounter' | 'overcameRealm'> {
  return {
    knownArts: [],
    knownSkills: [skillId],
    loadout: { art: null, skills: [skillId] },
    encounter: null,
    overcameRealm: false,
  };
}

export function createLife(rng: Rng, levels: UpgradeLevels): Life {
  const origin = rng.pick(origins);
  const roots = rollRoots(rng, origin, levels.rootQuality ?? 0);
  const { min, max } = balance.attributeRoll;
  const roll = (id: AttributeId) =>
    clampAttribute(rng.int(min, max) + (origin.attributes?.[id] ?? 0) + (levels[id] ?? 0));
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
    lifespanMonths: (firstRealm.lifespanYears + (origin.lifespanYears ?? 0)) * 12,
    stage: 0,
    maxStage: 0,
    cultivation: 0,
    afflictions: [],
    lifespanWarned: false,
    ...startingKit(rng.pick(skills.filter((s) => s.starter && roots.includes(s.element))).id),
    chronicle: [],
    log: [],
  };
  addChronicle(life, `生為${byId(origins, origin.id).name}，身具${rootName(roots)}，踏入仙途。`, 'milestone');
  addLog(life, origin.intro);
  return life;
}
