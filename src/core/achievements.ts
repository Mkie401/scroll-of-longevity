import { improveCost } from './abode';
import { collectionKinds } from './collection';
import { isComplete } from './clues';
import { abodeRules, achievements, byId, gearRules, mainClues, ranks, realms, type Achievement, type AchievementCondition } from './data';
import { wornGear } from './gear';
import { addLog, conqueredFlag, isRootless } from './life';
import { masteryLevel } from './mastery';
import { realmIndex } from './stages';
import type { Life, Meta } from './types';

/** 這一世已達成、等著結算的成就 */
const feat = (id: string): string => `feat:${id}`;

const yes = (value: boolean): [number, number] => [Number(value), 1];
const realmAt = (id: string): number => realms.findIndex((realm) => realm.id === id);

/** 目前的進度與所需；不在世時 life 為 null，只看跨世的紀錄 */
function measure(condition: AchievementCondition, meta: Meta, life: Life | null): [now: number, need: number] {
  switch (condition.type) {
    case 'realm':
      return yes(realmIndex(Math.max(life?.maxStage ?? 0, meta.highestStageReached ?? 0)) >= realmAt(condition.realm));
    case 'rootless':
      return yes(life !== null && isRootless(life) && realmIndex(life.maxStage) >= realmAt(condition.realm));
    case 'tribulation':
      return yes(meta.tribulationSeen === true);
    case 'flag':
      return yes(life?.flags.includes(condition.flag) ?? false);
    case 'conquered':
      return yes(life?.flags.includes(conqueredFlag(condition.place)) ?? false);
    case 'ending':
      return yes(meta.endingsSeen.includes(condition.ending));
    case 'overcomeRealm':
      return yes(life?.overcameRealm ?? false);
    case 'geared':
      return [life ? wornGear(life).length : 0, gearRules.slots.length];
    case 'rank':
      return yes((life?.sect?.rank ?? -1) >= ranks.indexOf(byId(ranks, condition.rank)));
    case 'abode':
      return yes(meta.abode !== null);
    case 'abodeFull':
      return yes(meta.abode !== null && abodeRules.facilities.every(({ id }) => improveCost(meta.abode!, id) === null));
    case 'superb':
      return yes((life?.superb.length ?? 0) > 0);
    case 'mastery':
      return [life ? Math.max(0, ...life.knownSkills.map((id) => masteryLevel(life, id))) : 0, condition.level];
    case 'lives':
      return [meta.lives, condition.count];
    case 'sameOrigin':
      return [Math.max(0, ...Object.values(meta.originCounts)), condition.count];
    case 'origins':
      return [Object.keys(meta.originCounts).length, condition.count];
    case 'slain':
      return [meta.timesSlain, condition.count];
    case 'severe':
      return [meta.severeSeen.length, condition.count];
    case 'bosses':
      return [life?.defeatedBosses.length ?? 0, condition.count];
    case 'sects':
      return [meta.sectsJoined.length, condition.count];
    case 'heirlooms':
      return [meta.collection.heirlooms.length, condition.count];
    case 'infamy':
      return [life?.infamy ?? 0, condition.count];
    case 'relics':
      return [meta.relics.length, condition.count];
    case 'clues':
      return [mainClues.filter((clue) => isComplete(meta, clue)).length, condition.count];
    case 'adventures':
      return [meta.adventuresSeen.length, condition.count];
    case 'collection':
      return [collectionKinds.reduce((sum, kind) => sum + meta.collection[kind].length, meta.relics.length), condition.count];
    case 'endings':
      return [meta.endingsSeen.length, condition.count];
  }
}

export interface Progress {
  /** done 已領點數，ready 已達成、這一世結算時記下 */
  state: 'done' | 'ready' | 'open';
  now: number;
  need: number;
}

export function progressOf({ id, condition }: Achievement, meta: Meta, life: Life | null): Progress {
  const [now, need] = measure(condition, meta, life);
  const state = meta.achievements.includes(id) ? 'done' : now >= need || life?.flags.includes(feat(id)) ? 'ready' : 'open';
  return { state, now: state === 'open' ? now : need, need };
}

const ready = (meta: Meta, life: Life): Achievement[] =>
  achievements.filter((achievement) => progressOf(achievement, meta, life).state === 'ready');

/** 每次行動後記下剛達成的成就，之後卸下裝備、離宗也不會失去 */
export function noteAchievements(meta: Meta, life: Life): void {
  const fresh = ready(meta, life).filter(({ id }) => !life.flags.includes(feat(id)));
  if (!fresh.length) return;
  life.flags.push(...fresh.map(({ id }) => feat(id)));
  const points = fresh.reduce((sum, achievement) => sum + achievement.points, 0);
  addLog(life, `達成成就${fresh.map(({ name }) => `「${name}」`).join('')}，此世結算 +${points} 點。`, 'good');
  // 大殿、秘境等畫面只顯示最後一則，留給這次行動本來的那一句
  const [before, own] = life.log.slice(-2);
  if (before && own && before.age === own.age) life.log.splice(-2, 2, own, before);
}

/** 結算時領取，每個成就跨世只給一次 */
export function claimAchievements(meta: Meta, life: Life): Achievement[] {
  const claimed = ready(meta, life);
  meta.achievements.push(...claimed.map(({ id }) => id));
  return claimed;
}
