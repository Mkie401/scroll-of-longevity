import { addFeud, addInfamy, isDemonic } from './demonic';
import { factionRules, sectTrials } from './data';
import { addChronicle, addLog } from './life';
import { newcomer } from './names';
import { applyEffects, inflict } from './rewards';
import type { Rng } from './rng';
import { addMerit, expose, sectOf } from './sect';
import { PASSED, requireHall, tournamentSchedule } from './sect-hall';
import type { ArenaRun, Encounter, Life, LivingSave } from './types';

const { arena: rules } = factionRules;
export type ArenaFate = 'spare' | 'cripple';

const join = (notes: (string | undefined)[]): string => {
  const list = notes.filter(Boolean);
  return list.length ? `${list.join('，')}。` : '';
};

/** 不能登臺的原因；與正派的大比同一段時間 */
export function whyNoArena({ life, worldMonths }: LivingSave): string | null {
  const { open, edition } = tournamentSchedule(worldMonths);
  if (!isDemonic(life)) return '正派不開血擂';
  if (!open) return '尚未開擂';
  return life.lastTournament === edition ? '這一屆已經打過' : null;
}

/** 勝過一場、還沒決定下一步 */
export const arenaPause = (life: Life): ArenaRun | null => (life.encounter ? null : life.sect?.arena ?? null);

function requirePause(life: Life): ArenaRun {
  const run = arenaPause(life);
  if (!run) throw new Error('你不在血擂上');
  return run;
}

/** 下一個上臺的人，還沒有名字；供事前估算勝算 */
export function arenaFoe(life: Life, { wins, health } = life.sect!.arena!): Encounter {
  return {
    enemyId: sectOf(life)!.disciple, stage: life.stage, strength: rules.strengths[wins]!, deadly: false, kind: 'arena', ...(health < 1 && { ownHealth: health }),
  };
}

export function enterArena(save: LivingSave, rng: Rng): void {
  const { life } = save;
  requireHall(life);
  const reason = whyNoArena(save);
  if (reason) throw new Error(reason);
  life.lastTournament = tournamentSchedule(save.worldMonths).edition;
  life.sect!.arena = { wins: 0, merit: 0, stones: 0, months: 0, health: 1, fallen: null };
  addLog(life, rules.openText);
  life.encounter = { ...arenaFoe(life), name: newcomer(life, rng) };
}

function addToPot(run: ArenaRun, share: number): void {
  const { merit, stones, months } = rules.pot[run.wins - 1]!;
  run.merit += Math.round(merit * share);
  run.stones += stones * share;
  run.months += months * share;
}

/** 勝了一場：彩頭入碗，傷勢帶著走，對手等你處置 */
export function winArena(life: Life, name: string, health: number): string[] {
  const run = life.sect!.arena!;
  run.wins += 1;
  addToPot(run, 1);
  run.health = Math.min(1, health + rules.recover);
  run.fallen = name;
  const { bouts } = life.training;
  bouts[life.sect!.id] = Math.max(bouts[life.sect!.id] ?? 0, run.wins);
  const passed = run.wins === sectTrials.passBouts && !life.sect!.pass;
  if (passed) life.sect!.pass = true;
  return [`血擂連勝 ${run.wins} 場`, ...(passed ? [PASSED] : [])];
}

/** 處置倒下的人；最後一場之後沒有人再上臺，直接收手 */
export function decideFallen(save: LivingSave, rng: Rng, way: ArenaFate): void {
  const { life } = save;
  const run = requirePause(life);
  if (run.fallen === null) throw new Error('臺上沒有等你處置的人');
  const name = run.fallen;
  run.fallen = null;
  if (way === 'spare') {
    run.health = Math.min(1, run.health + rules.spare.recover);
    addLog(life, rules.spare.text);
  } else {
    const { share, infamy, feudChance, text } = rules.cripple;
    addToPot(run, share);
    addLog(life, `${text}${join([addInfamy(life, infamy), rng.chance(feudChance) ? addFeud(life, rng, life.sect!.id, name) : undefined])}`, 'bad');
  }
  if (run.wins === rules.strengths.length) leaveArena(save, rng);
}

export function continueArena(life: Life, rng: Rng): void {
  const run = requirePause(life);
  if (run.fallen !== null) throw new Error('先處置倒下的人');
  life.encounter = { ...arenaFoe(life, run), name: newcomer(life, rng) };
}

/** 端碗走人，彩頭這時才到手 */
export function leaveArena(save: LivingSave, rng: Rng): void {
  const { life } = save;
  const { fallen, wins, merit, stones, months } = requirePause(life);
  if (fallen !== null) throw new Error('先處置倒下的人');
  life.sect!.arena = null;
  const champion = wins === rules.strengths.length;
  const { notes } = applyEffects(save, rng, [{ type: 'stones', value: stones }, { type: 'cultivation', months }, ...(champion ? rules.championEffects : [])], true);
  addLog(life, `${rules.leaveText}${join([addMerit(life, merit), ...notes, ...expose(life, rng)])}`, 'good');
  if (champion) addChronicle(life, `${sectOf(life)!.name}血擂連勝 ${wins} 場，全勝下臺。`, 'milestone');
}

/** 落敗或棄戰：碗歸對手；被打下臺的人經脈受損 */
export function loseArena(save: LivingSave, rng: Rng, beaten: boolean): string[] {
  const { life } = save;
  life.sect!.arena = null;
  return ['彩頭歸了對手', beaten ? inflict(save, rng, 'meridian') : undefined, ...expose(life, rng)].filter((note): note is string => Boolean(note));
}

export const arenaLoss = rules.loseText;
