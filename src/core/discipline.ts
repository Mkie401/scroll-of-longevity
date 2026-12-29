import { begin } from './adventure';
import { adventures, arts, byId, enemies, factionRules, sects, skills } from './data';
import { boonFactor } from './boons';
import { addLog, clampAttribute, traitsOf } from './life';
import { applyEffects, scaleStones } from './rewards';
import type { Rng } from './rng';
import { addMerit, sectOf } from './sect';
import { requireHall } from './sect-hall';
import { isHome } from './training';
import type { Encounter, Life, LivingSave } from './types';

const { stipend, refuge, cliff } = factionRules;
/** 屠戮凡人，與入門之後沾上的魔氣 */
const SLAUGHTER = 'slaughter';
const TAINTED = 'demon';
/** 魔氣已經問過罪 */
const PURGED = 'demon:purged';

const isRighteous = (life: Life): boolean => sectOf(life)?.faction === 'righteous';

export interface Stipend {
  months: number;
  stones: number;
  /** 折算成打坐月數的丹藥 */
  medicine: number;
}

/** 積到現在的月俸，太久沒回山門的部分不補發 */
export function stipendOf(life: Life): Stipend {
  const { rank, joinedAge, lastStipend } = life.sect!;
  const months = Math.min(stipend.capMonths, life.ageMonths - Math.max(joinedAge, lastStipend));
  return {
    months, stones: scaleStones(life, stipend.perMonth[rank]! * months), medicine: Math.floor(months / stipend.medicineEvery) * stipend.medicineMonths,
  };
}

export function drawStipend(save: LivingSave, rng: Rng): void {
  const { life } = save;
  requireHall(life);
  if (!isRighteous(life)) throw new Error('魔宗不發月俸');
  const { stones, medicine } = stipendOf(life);
  if (!stones) throw new Error('月俸還沒到發放的時候');
  life.sect!.lastStipend = life.ageMonths;
  life.stones += stones;
  const { notes } = applyEffects(save, rng, medicine ? [{ type: 'cultivation', months: medicine }] : []);
  addLog(life, `${stipend.text}${[`靈石 +${stones}`, ...notes].join('，')}。`, 'good');
}

export const refugeCost = (life: Life): number => refuge.merit[life.sect!.rank]!;

/** 被仇家或魔修追殺時，正派弟子可以退回山門；不適用時為 null */
export function canSeekRefuge(life: Life): boolean {
  const { encounter } = life;
  if (!encounter?.deadly || traitsOf(life).cannotFlee || life.delve || !isRighteous(life) || isHome(life)) return false;
  return encounter.kind === 'pursuit' || encounter.kind === 'feud' || (encounter.kind === undefined && fromDemons(encounter));
}

const fromDemons = ({ enemyId }: Encounter): boolean => {
  const { sect } = byId(enemies, enemyId);
  return sect !== undefined && byId(sects, sect).faction === 'demonic';
};

/** 退回山門避禍：付出貢獻，追殺就此中斷 */
export function seekRefuge(life: Life): void {
  if (!canSeekRefuge(life)) throw new Error('現在不能退回山門');
  const cost = refugeCost(life);
  if (life.sect!.merit < cost) throw new Error('貢獻不足');
  const { kind, name } = life.encounter!;
  if (kind === 'pursuit') life.pursuit = null;
  if (kind === 'feud') life.feuds = life.feuds.filter((feud) => feud.name !== name);
  life.encounter = null;
  life.location = sectOf(life)!.location;
  addLog(life, `${refuge.text}${addMerit(life, -cost)}${kind === 'pursuit' ? '，追殺令就此作罷' : ''}。`, 'good');
}

/** 裝著的功法與技法中屬於魔宗的；正魔雙修暗中習得的那一門另有代價，不算在內 */
function forbidden(life: Life): string[] {
  if (traitsOf(life).ignoreAlignmentSkillLimit) return [];
  const { art, second, skills: equipped } = life.loadout;
  const taught = sects.filter(({ faction }) => faction === 'demonic').flatMap((sect) => [sect.art, ...sect.skills]);
  return [art, second, ...equipped].filter((id): id is string => id !== null && taught.includes(id) && id !== life.crossSkill && id !== life.bodyState.inherited);
}

/** 犯了哪一條門規，沒有為 null */
export function offenseOf(life: Life): string | null {
  if (!isRighteous(life)) return null;
  if (life.flags.includes(SLAUGHTER)) return '無故傷害凡人';
  const [id] = forbidden(life);
  if (id) return `私修魔道的「${[...arts, ...skills].find((item) => item.id === id)!.name}」`;
  return life.flags.includes(TAINTED) && !life.flags.includes(PURGED) ? '身帶魔氣' : null;
}

/** 犯了門規又留在山門，遲早會被執法長老找上 */
export function stirCliff(save: LivingSave, rng: Rng, months: number): boolean {
  const { life } = save;
  if (!months || !isHome(life) || life.encounter || life.adventure || life.delve || !offenseOf(life)) return false;
  if (!rng.chance(1 - (1 - cliff.monthlyChance * boonFactor(life, 'exposureFactor')) ** months)) return false;
  addLog(life, `執法長老查明你${offenseOf(life)}。`, 'bad');
  begin(save, rng, byId(adventures, 'cliff'));
  return true;
}

/** 受過罰，帳就清了：魔道的功法與技法一併卸下 */
export function atone(life: Life, rng: Rng): string[] {
  const banned = forbidden(life);
  const { loadout } = life;
  if (loadout.art && banned.includes(loadout.art)) loadout.art = null;
  if (loadout.second && banned.includes(loadout.second)) loadout.second = null;
  loadout.skills = loadout.skills.filter((id) => !banned.includes(id));
  life.flags = life.flags.filter((flag) => flag !== SLAUGHTER);
  if (life.flags.includes(TAINTED) && !life.flags.includes(PURGED)) life.flags.push(PURGED);
  const notes = ['門規之罰已了'];
  if (banned.length) notes.push('魔道的功法與技法已卸下');
  const mood = clampAttribute(life.attributes.mood + 1);
  if (mood > life.attributes.mood && rng.chance(cliff.moodChance)) {
    life.attributes.mood = mood;
    notes.push('心境 +1');
  }
  return notes;
}
