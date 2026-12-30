import { begin, isEligible, type Story } from './adventure';
import { byId, disguise, gearItems, sects, type DisguiseScene } from './data';
import { addFeud, addInfamy } from './demonic';
import { addChronicle, addLog } from './life';
import { applyEffects } from './rewards';
import type { Rng } from './rng';
import type { Delve, DisguiseDelve, Life, LivingSave } from './types';

const { texts, jobs, gates, chance, suspicion } = disguise;
export type Job = (typeof jobs)[number];

export const inDisguise = (delve: Delve | null): delve is DisguiseDelve => delve?.kind === 'disguise';

const clear = (life: Life) => {
  life.flags = life.flags.filter((flag) => !disguise.passing.includes(flag));
};

/** 易容進城；獎品與正賽同一件 */
export function putOnFace(life: Life, group: number, prize: string): Story {
  clear(life);
  life.delve = {
    kind: 'disguise', group, day: 1, acts: disguise.nightActs, suspicion: Math.round(suspicion.start + life.infamy * suspicion.perInfamy),
    prep: {}, seen: [], health: 1, prize, job: null, gate: null, over: false,
  };
  addLog(life, texts.enter);
  return { name: '易容進城', text: texts.enter, notes: [`本屆的獎品是${byId(gearItems, prize).name}`] };
}

/** 疑心在這以下，盤查的人不會看你第二眼 */
export const caughtChance = ({ suspicion: value }: DisguiseDelve): number => Math.max(0, value - suspicion.calm) / 100;
export const strikeChance = ({ prep, suspicion: value }: DisguiseDelve, job: string): number =>
  Math.min(chance.max, Math.max(chance.min, chance.base + (prep[job] ?? 0) - value * chance.perSuspicion));

export function addSuspicion(delve: DisguiseDelve, value: number): string {
  const before = delve.suspicion;
  delve.suspicion = Math.min(100, Math.max(0, before + value));
  const change = delve.suspicion - before;
  return `疑心 ${change < 0 ? '' : '+'}${change}`;
}

/** 沒有指定哪一樁，就三樁都有幫助 */
export function addPrep(delve: DisguiseDelve, value: number, job?: string): string {
  for (const { id } of jobs) if (!job || job === id) delve.prep[id] = (delve.prep[id] ?? 0) + value;
  return `${job ? byId(jobs, job).name : '三樁勾當'}的把握 +${Math.round(value * 100)}%`;
}

const scenesAt = (save: LivingSave, delve: DisguiseDelve, when: DisguiseScene['when'][number]): DisguiseScene[] =>
  disguise.scenes.filter((scene) => scene.when.includes(when) && isEligible(save, scene, { during: 'assembly' }) &&
    !delve.seen.includes(scene.id) && (scene.group ?? delve.group) === delve.group && (!scene.job || scene.job === delve.job));

export type DisguiseOption =
  | { type: 'scene'; scene: DisguiseScene; barred?: undefined }
  | { type: 'strike'; job: Job; barred?: string }
  | { type: 'dawn' | 'break' | 'leave'; barred?: undefined };

/** 此刻能做的事，次序就是送出選擇時的 index */
export function disguiseOptions(save: LivingSave, delve: DisguiseDelve): DisguiseOption[] {
  if (delve.over) return [{ type: 'leave' }];
  if (delve.gate !== null) return [{ type: 'break' }];
  if (!delve.acts) return [{ type: 'dawn' }];
  const vowed = save.life.flags.includes('dsgVow');
  return [
    ...(delve.day === disguise.strikeNight ? jobs.map((job): DisguiseOption => ({ type: 'strike', job, ...(vowed && job.id === 'kidnap' && { barred: '答應過她' }) })) : []),
    ...scenesAt(save, delve, 'prowl').map((scene): DisguiseOption => ({ type: 'scene', scene })),
    { type: 'dawn' },
  ];
}

export function exploreDisguise(save: LivingSave, rng: Rng, delve: DisguiseDelve, index: number): Story | undefined {
  const { life } = save;
  const option = disguiseOptions(save, delve)[index];
  if (!option) throw new Error('沒有這個選擇');
  if (option.barred) throw new Error(option.barred);
  switch (option.type) {
    case 'scene':
      delve.acts -= 1;
      delve.seen.push(option.scene.id);
      return begin(save, rng, option.scene);
    case 'strike': return strike(save, rng, delve, option.job);
    case 'break':
      faceGate(life, rng, delve);
      return undefined;
    case 'leave':
      leaveDisguise(life);
      return undefined;
    case 'dawn': return daybreak(save, rng, delve);
  }
}

function daybreak({ life }: LivingSave, rng: Rng, delve: DisguiseDelve): Story | undefined {
  if (rng.chance(caughtChance(delve))) return expose(life, rng, delve, texts.caught);
  delve.day += 1;
  if (delve.day > disguise.strikeNight) {
    delve.over = true;
    addLog(life, texts.idle);
    return { name: '頒獎', text: texts.idle, notes: [] };
  }
  delve.acts = disguise.nightActs;
  delve.seen = delve.seen.filter((id) => !byId(disguise.scenes, id).nightly);
  addLog(life, texts.safe);
  return undefined;
}

/** 動手。失手也是東西到手之後才被看見，帶不帶得走看能不能殺出城 */
function strike(save: LivingSave, rng: Rng, delve: DisguiseDelve, job: Job): Story {
  const { life } = save;
  const clean = rng.chance(strikeChance(delve, job.id));
  Object.assign(delve, { job: job.id, acts: 0 });
  if (!clean) return expose(life, rng, delve, texts.fumbled);
  delve.day = disguise.strikeNight + 1;
  addLog(life, job.clean, 'good');
  addChronicle(life, `易容潛入論道會，${job.name}，無人察覺。`, 'milestone');
  divide(save, rng, delve);
  return { name: '頒獎', text: job.clean, notes: [] };
}

/** 到了城外，處置帶出來的東西 */
function divide(save: LivingSave, rng: Rng, delve: DisguiseDelve): void {
  delve.over = true;
  const scene = scenesAt(save, delve, 'spoils')[0]!;
  delve.seen.push(scene.id);
  begin(save, rng, scene);
}

function expose(life: Life, rng: Rng, delve: DisguiseDelve, text: string): Story {
  Object.assign(delve, { gate: 0, acts: 0 });
  const { infamy, feudChance } = disguise.exposed;
  const house = rng.pick(sects.filter(({ faction }) => faction === 'righteous')).id;
  const notes = [addInfamy(life, infamy), rng.chance(feudChance) ? addFeud(life, rng, house) : undefined].filter((note) => note !== undefined);
  addLog(life, `${text}${notes.length ? `${notes.join('，')}。` : ''}`, 'bad');
  faceGate(life, rng, delve);
  return { name: '被識破了', text, notes };
}

function faceGate(life: Life, rng: Rng, delve: DisguiseDelve): void {
  const { strength, text } = gates[delve.gate!]!;
  const { disciple } = rng.pick(sects.filter(({ faction }) => faction === 'righteous'));
  addLog(life, text, 'bad');
  life.encounter = { enemyId: disciple, stage: life.stage, strength, deadly: true, kind: 'breakout' };
}

/** 打退一道關卡 */
export function passGate(save: LivingSave, rng: Rng, delve: DisguiseDelve): string[] {
  delve.gate! += 1;
  if (delve.gate! < gates.length) return [texts.gate.replace(/。$/, '')];
  addChronicle(save.life, `在論道會上被識破，從天衍城殺了出去。`, 'milestone');
  if (delve.job) divide(save, rng, delve);
  else delve.over = true;
  return [texts.escape.replace(/。$/, '')];
}

/** 丟下東西翻牆逃走 */
export function dropLoot(save: LivingSave, rng: Rng): string[] {
  const { life } = save;
  clear(life);
  life.delve = null;
  return [texts.drop.replace(/。$/, ''), ...applyEffects(save, rng, [{ type: 'loseCultivation', ratio: disguise.dropLoss }]).notes];
}

export function leaveDisguise(life: Life): void {
  const delve = life.delve as DisguiseDelve;
  if (delve.gate !== null && !delve.over) throw new Error('城門還在前面，走不了');
  clear(life);
  life.delve = null;
  addLog(life, delve.over ? texts.leave : texts.slip);
}
