import { boonSum } from './boons';
import { adventureCategories, byId, relicRules, relics, skills, type Relic } from './data';
import { addChronicle } from './life';
import { relicSum } from './relic-effects';
import type { Rng } from './rng';
import type { Life, LivingSave, Meta } from './types';

/** 還沒得到過的飾品；每一件只會出現一次，下一世也不會重複 */
export const unclaimed = (meta: Meta): Relic[] => relics.filter(({ id }) => !meta.relics.includes(id));

/** 能帶幾件飾品 */
export const relicSlots = (levels: Pick<Life, 'upgrades'>): number => relicRules.slots + boonSum({ upgrades: levels.upgrades }, 'relicSlots');

/** 選擇下一世要不要帶上這件飾品 */
export function toggleRelic(meta: Meta, id: string): void {
  if (!meta.relics.includes(id)) throw new Error(`還沒有${byId(relics, id).name}`);
  if (meta.equipped.includes(id)) {
    meta.equipped = meta.equipped.filter((other) => other !== id);
    return;
  }
  if (meta.equipped.length >= relicSlots(meta)) throw new Error('飾品欄位已滿');
  meta.equipped.push(id);
}

/**
 * 從還沒得到過的飾品中隨機得到一件；全都有了則回傳 null。
 * 這一世還有空位就當場戴上，否則先收著，下一世再選。
 */
export function claimRelic({ life, meta }: LivingSave, rng: Rng): Relic | null {
  const pool = unclaimed(meta);
  if (pool.length === 0) return null;
  const relic = rng.pick(pool);
  meta.relics.push(relic.id);
  if (meta.equipped.length < relicSlots(meta)) meta.equipped.push(relic.id);
  if (life.relics.length < relicSlots(life)) life.relics.push(relic.id);
  addChronicle(life, `得到${relic.name}，此後歸你所有。`, 'milestone');
  return relic;
}

/** 玉簡只抄得下外門技法 */
const isCopyable = (life: Life, id: string): boolean => byId(skills, id).rank === 'outer' && !life.knownSkills.includes(id);

/** 看清落敗的對手用過哪些技法，之後可以抄進玉簡 */
export function studyFoe(life: Life, known: string[]): string[] {
  if (!relicSum(life, 'slip')) return [];
  const seen = known.filter((id) => isCopyable(life, id));
  if (seen.length === 0) return [];
  life.relicState.seen = seen;
  return ['無字玉簡映出對手的技法，可在整備中抄下'];
}

/** 抄下一門技法，舊的從玉簡上消去，連同它的配置 */
export function copySkill(life: Life, id: string): void {
  const { relicState: state } = life;
  if (!relicSum(life, 'slip') || !state.seen.includes(id) || !isCopyable(life, id)) throw new Error('玉簡抄不下這門技法');
  const old = state.copied;
  if (old) {
    life.knownSkills = life.knownSkills.filter((known) => known !== old);
    life.loadout.skills = life.loadout.skills.map((known) => (known === old ? id : known));
    delete life.loadout.conditions[old];
    if (life.loadout.holds) life.loadout.holds = life.loadout.holds.filter((held) => held !== old);
  }
  life.knownSkills.push(id);
  state.copied = id;
  state.seen = state.seen.filter((other) => other !== id);
  addChronicle(life, `無字玉簡抄下「${byId(skills, id).name}」。`, 'good');
}

/** 羅盤指得出的奇遇類別：遊歷時遇得到的那幾類 */
export const COMPASS = adventureCategories.filter(({ id }) => relicRules.compass.includes(id));

export function setCompass(life: Life, category: string | null): void {
  if (!relicSum(life, 'compassWeight')) throw new Error('沒有帶著引路羅盤');
  if (category !== null && !COMPASS.some(({ id }) => id === category)) throw new Error('羅盤指不出這種奇遇');
  life.relicState.compass = category;
}
