import { settleAchievements } from './achievements';
import {
  balance,
  byId,
  characters,
  clueEntries,
  elements,
  endings,
  realms,
  type Ending,
} from './data';
import { recordCollection } from './collection';
import { relicSum } from './relic-effects';
import { keepsakesOf } from './keepsake';
import { leaveRemnant } from './legends';
import { addChronicle, naturalRoots } from './life';
import { pointBonus } from './perks';
import { realmIndex } from './stages';
import { recordWild } from './wild';
import type { DeathCause, Life, Meta, PointLine, Settlement } from './types';

/** 可同時符合多個結局，取評價（點數）最高者 */
export function chooseEnding(life: Life, cause: DeathCause): Ending {
  const matched = endings.filter(
    (ending) =>
      ending.cause === cause && life.stage >= (ending.minStage ?? 0) && (!ending.flag || life.flags.includes(ending.flag)) && life.ageMonths >= life.lifespanMonths * (ending.minLifeRatio ?? 0),
  );
  const best = matched.sort((a, b) => b.points - a.points)[0];
  if (!best) throw new Error(`沒有對應的結局：${cause}`);
  return best;
}

/** 真傳與長老，下一世的門中還記得 */
const TRUE_DISCIPLE = 2;

/** 無靈根自成一類 */
const ROOTLESS = 'none';

/** 附生的靈根不算。靈根以種類分別計算，多靈根的每一種都各自領取。以投胎後曾持有的現有靈根為準。 */
function rootRewards(life: Life, meta: Meta): PointLine[] {
  const rewards: Record<string, number> = balance.points.firstRealmByRoot;
  const lines: PointLine[] = [];
  for (const realm of realms.slice(0, realmIndex(life.maxStage) + 1)) {
    const base = rewards[realm.id];
    if (base === undefined) continue;
    for (const id of life.roots.length ? naturalRoots(life) : [ROOTLESS]) {
      const key = `${id}:${realm.id}`;
      if (meta.rootRealms.includes(key)) continue;
      meta.rootRealms.push(key);
      const element = elements.find((e) => e.id === id);
      const factor = !element || element.special ? balance.points.specialRootMultiplier : 1;
      lines.push({
        label: `${element?.name ?? '無'}靈根首次${realm.name}`,
        points: Math.ceil(base * factor),
      });
    }
  }
  return lines;
}

/** 結算這一世並更新跨世資料 */
export function settle(life: Life, meta: Meta, cause: DeathCause): Settlement {
  const ending = chooseEnding(life, cause);
  addChronicle(life, `${ending.name}。`, 'milestone');

  meta.lives += 1;
  meta.highestStageReached = Math.max(meta.highestStageReached ?? 0, life.maxStage);
  recordWild(meta, life);
  meta.purse = Math.max(0, life.stones);
  meta.slip = relicSum(life, 'slipKept') ? life.relicState.copied : null;
  recordCollection(meta, life);
  if (cause === 'tribulation') meta.past = leaveRemnant(life);
  meta.echoes = characters.flatMap(({ echoes }) => echoes).filter((id) => life.flags.includes(id));
  meta.lastCause = ending.flag ?? cause;
  meta.lineage = life.sect && life.sect.rank >= TRUE_DISCIPLE ? life.sect.id : null;
  // 沒有新刻的，前世那一份還留在石壁上
  if (life.sect?.bequest) meta.bequest = { ...life.sect.bequest, sect: life.sect.id };
  meta.lastRecipes = [...life.recipes];
  meta.pastNames = [...life.metNames];
  if (cause === 'beast' || cause === 'human' || cause === 'secretRealm' || cause === 'sectWar' || cause === 'tribulation' || cause === 'thunder') meta.timesSlain += 1;
  const [skill] = Object.entries(life.mastery).sort(([, a], [, b]) => b - a);
  if (skill) [meta.lastSkill] = skill;
  meta.originCounts[life.originId] = (meta.originCounts[life.originId] ?? 0) + 1;
  if (!meta.endingsSeen.includes(ending.id)) meta.endingsSeen.push(ending.id);

  const lines: PointLine[] = [];
  const realmCount = realmIndex(life.maxStage);
  if (realmCount > 0) {
    lines.push({
      label: `境界：${realms[realmCount]?.name}`,
      points: realmCount * balance.points.perMajorRealm,
    });
  }
  if (ending.points > 0) lines.push({ label: `結局：${ending.name}`, points: ending.points });
  lines.push(...life.clues.map((id) => ({ label: `線索：${byId(clueEntries, id).name}`, points: balance.points.clue })));
  lines.push(...rootRewards(life, meta));
  settleAchievements(meta, life);

  const bonus = pointBonus(life.scenarios);
  const earned = lines.reduce((total, line) => total + line.points, 0);
  if (Math.round(earned * bonus) > 0) lines.push({ label: `情境加成 ${Math.round(bonus * 100)}%`, points: Math.round(earned * bonus) });
  const sum = lines.reduce((total, line) => total + line.points, 0);
  if (sum < balance.points.minimum) {
    lines.push({ label: '保底', points: balance.points.minimum - sum });
  }
  const total = Math.max(sum, balance.points.minimum);
  meta.points += total;

  return {
    name: life.name,
    originId: life.originId,
    roots: life.roots,
    graft: life.graft,
    heavenly: life.heavenly,
    ageMonths: life.ageMonths,
    maxStage: life.maxStage,
    endingId: ending.id,
    asides: (ending.asides ?? []).filter(({ flag }) => life.flags.includes(flag)).map(({ flag }) => flag),
    lines,
    total,
    chronicle: life.chronicle,
    keepsakes: keepsakesOf(life),
  };
}
