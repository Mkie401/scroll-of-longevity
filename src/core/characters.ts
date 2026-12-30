import { isEligible } from './adventure';
import { adventures, characters, type Adventure, type Beat, type Character } from './data';
import type { LivingSave } from './types';

const STORIES = adventures.filter(({ during }) => during === 'story');

/** 在某地現在就會發生的劇情，預設為所在地；多半是人物，也有主線的定點事件 */
export function beatAt(save: LivingSave, location = save.life.location): Adventure | undefined {
  const there = { ...save, life: { ...save.life, location } };
  return STORIES.find((beat) => isEligible(there, beat, { during: 'story' }));
}

/** 這一世見過這個人 */
export const hasMet = ({ life }: LivingSave, { beats }: Character): boolean => beats.some(({ id }) => life.adventures.includes(id));

/** 接下來還等著發生的一段，不論現在的境界夠不夠 */
export function nextBeat({ life }: LivingSave, { beats }: Character): Beat | undefined {
  return beats.find(({ id, maxStage = Infinity, flags = [], anyFlags, without = [] }) =>
    !life.adventures.includes(id) && life.stage <= maxStage &&
    flags.every((flag) => life.flags.includes(flag)) && !without.some((flag) => life.flags.includes(flag)) &&
    (!anyFlags || anyFlags.some((flag) => life.flags.includes(flag))));
}

/** 相識的人在這裡等著；沒見過的不先透露 */
export const isAwaited = (save: LivingSave, location: string): boolean => {
  const beat = beatAt(save, location);
  return Boolean(beat && characters.some((person) => person.beats.some(({ id }) => id === beat.id) && hasMet(save, person)));
};
