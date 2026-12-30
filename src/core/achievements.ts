import { improveCost } from './abode';
import { collectionKinds } from './collection';
import { isComplete } from './clues';
import { abodeRules, achievements, byId, gearRules, mainClues, ranks, realms, type Achievement, type AchievementCondition } from './data';
import { wornGear } from './gear';
import { addChronicle, addLog, conqueredFlag, isRootless } from './life';
import { masteryLevel } from './mastery';
import { realmIndex } from './stages';
import type { Life, Meta } from './types';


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
      return yes(meta.abode !== null && abodeRules.facilities.every(({ id }) => improveCost({ abode: meta.abode }, id) === null));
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
  done: boolean;
  now: number;
  need: number;
}

export function progressOf({ id, condition }: Achievement, meta: Meta, life: Life | null): Progress {
  const [now, need] = measure(condition, meta, life);
  const done = meta.achievements.includes(id);
  return { done, now: done ? need : now, need };
}

/** 記下剛達成的成就，跨世只記一次，之後卸下裝備、離宗也不會失去。回傳要告訴玩家的一句話 */
function record(meta: Meta, life: Life): string | undefined {
  const fresh = achievements.filter(({ id, condition }) => {
    if (meta.achievements.includes(id)) return false;
    const [now, need] = measure(condition, meta, life);
    return now >= need;
  });
  if (!fresh.length) return undefined;
  meta.achievements.push(...fresh.map(({ id }) => id));
  return `達成成就${fresh.map(({ name }) => `「${name}」`).join('')}，成就點 +${fresh.reduce((sum, { points }) => sum + points, 0)}。`;
}

/** 每次行動後比對，寫進日誌 */
export function noteAchievements(meta: Meta, life: Life): void {
  const text = record(meta, life);
  if (!text) return;
  addLog(life, text, 'good');
  // 大殿、秘境等畫面只顯示最後一則，留給這次行動本來的那一句
  const [before, own] = life.log.slice(-2);
  if (before && own && before.age === own.age) life.log.splice(-2, 2, own, before);
}

/** 結算時才算得出的（世數、結局等）寫進大事紀，結算畫面看得到 */
export function settleAchievements(meta: Meta, life: Life): void {
  const text = record(meta, life);
  if (text) addChronicle(life, text, 'milestone');
}
