import { canStudy, skillSlots, canUseSkill } from './arts';
import { boonSum } from './boons';
import { arts, byId, heirlooms, skills, type Art, type Skill } from './data';
import { bodyAllowsSkill } from './crippled';
import { perkLevel } from './perks';
import type { Rng } from './rng';
import type { Life, Meta } from './types';

/** 不出自宗門、流落在外的功法 */
export const isWildArt = ({ id, sect, basic }: Art): boolean => !sect && !basic && !heirlooms.some(({ art }) => art === id);
/** 只有奇遇與秘境才學得到的技法 */
export const isWildSkill = ({ rank }: Skill): boolean => rank === 'wander';

const merge = (known: string[] = [], found: string[]): string[] => [...new Set([...known, ...found])];

/** 結算時記下這一世得過的野外功法與技法 */
export function recordWild(meta: Meta, { knownArts, knownSkills }: Life): void {
  meta.unlockedWildArts = merge(meta.unlockedWildArts, knownArts.filter((id) => isWildArt(byId(arts, id))));
  meta.unlockedWildSkills = merge(meta.unlockedWildSkills, knownSkills.filter((id) => isWildSkill(byId(skills, id))));
}

/** 點亮偏門承緒之後，投胎前可以挑的功法 */
export const heirArts = ({ upgrades, unlockedWildArts = [] }: Meta): Art[] =>
  (perkLevel(upgrades, 'wildArtHeir') ? arts.filter(({ id }) => unlockedWildArts.includes(id)) : []);

/** 選定下一世帶上的功法；空字串為不帶 */
export function chooseHeirArt(meta: Meta, id: string): void {
  if (id && !heirArts(meta).some((art) => art.id === id)) throw new Error('不能帶上這門功法');
  meta.heirArt = id || null;
}

/** 投胎時帶來的野外功法與技法 */
export function inheritWild(life: Life, { heirArt, unlockedWildSkills = [] }: Meta, rng: Rng): void {
  if (heirArt && boonSum(life, 'heirArt') && !life.knownArts.includes(heirArt) && canStudy(life, byId(arts, heirArt))) life.knownArts.push(heirArt);
  if (!boonSum(life, 'heirSkill')) return;
  const pool = unlockedWildSkills.filter((id) => !life.knownSkills.includes(id) && (byId(skills, id).minStage ?? 0) <= life.stage && bodyAllowsSkill(life, byId(skills, id)));
  if (pool.length === 0) return;
  const id = rng.pick(pool);
  life.knownSkills.push(id);
  if (life.loadout.skills.length < skillSlots(life) && canUseSkill(life, byId(skills, id))) life.loadout.skills.push(id);
}
