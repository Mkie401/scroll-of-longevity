import { addressed } from './seniority';
import type { Story } from './adventure';
import { byId, factionRules, sects, type Crime } from './data';
import { addInfamy, isDemonic } from './demonic';
import { addLog } from './life';
import { locationOf } from './map';
import { applyEffects, spoilEffects } from './rewards';
import type { Rng } from './rng';
import { rivalsOf, sectOf } from './sect';
import { realmIndex, stageName } from './stages';
import { advanceMonth } from './time';
import type { Encounter, Life, LivingSave } from './types';

/** 天外古域往後沒有更高的地方，化神以上都還能在那裡下手 */
const OUTERMOST = 4;

export const crimesAt = (location: string): Crime[] => factionRules.crimes.filter(({ locations }) => locations.includes(location));

const keyOf = (life: Life, crime: Crime): string => `${crime.id}:${life.location}`;

/** 風聲過去之前還要等幾個月 */
export function crimeWait(life: Life, crime: Crime): number {
  const last = life.crimes[keyOf(life, crime)];
  return last === undefined ? 0 : Math.max(0, last + crime.cooldownYears * 12 - life.ageMonths);
}

/** 這個地方已經沒有值得下手的人 */
export const isBeneath = (life: Life): boolean => {
  const { foes } = locationOf(life);
  return !foes || realmIndex(foes[1]) < Math.min(OUTERMOST, realmIndex(life.stage));
};

export function whyNoCrime(life: Life, crime: Crime): string | null {
  if (!isDemonic(life)) return '不是魔宗弟子';
  if (!crime.locations.includes(life.location)) return '這裡沒有下手的對象';
  if (isBeneath(life)) return `${stageName(life.stage)}看不上這裡的東西`;
  return crimeWait(life, crime) ? '風聲未過' : null;
}

/** 趕來攔阻的正派弟子，sect 只影響是哪一宗；供事前估算勝算 */
export const guardOf = (life: Life, crime: Crime, sect = rivalsOf(sectOf(life)!)[0]!.id): Encounter => ({
  enemyId: byId(sects, sect).disciple, stage: life.stage, strength: crime.strength, deadly: crime.deadly ?? false, kind: 'crime',
  spoils: crime.spoils, infamy: crime.infamy, feudChance: crime.feudChance,
});

/** 動手：可能被正派弟子撞見，打贏才拿得到東西 */
export function commit(save: LivingSave, rng: Rng, id: string): { died: boolean; story?: Story } {
  const { life } = save;
  const crime = byId(factionRules.crimes, id);
  const reason = whyNoCrime(life, crime);
  if (reason) throw new Error(reason);
  for (let i = 0; i < crime.months; i++) {
    if (advanceMonth(save, rng, 'travel')) return { died: true };
  }
  life.crimes[keyOf(life, crime)] = life.ageMonths;
  if (rng.chance(crime.trouble)) {
    const { id: sect } = rng.pick(rivalsOf(sectOf(life)!));
    life.encounter = guardOf(life, crime, sect);
    addLog(life, addressed(crime.guard, life.stage).replace('{prey}', byId(sects, sect).name), 'bad');
    return { died: false };
  }
  const text = rng.pick(crime.texts);
  const infamy = addInfamy(life, crime.infamy);
  const notes = [...applyEffects(save, rng, spoilEffects(crime.spoils)).notes, ...(infamy ? [infamy] : [])];
  addLog(life, `${text}${notes.length ? `${notes.join('，')}。` : ''}`);
  return { died: false, story: { name: crime.name, text, notes } };
}
