import type { BattleReport } from './battle';
import { boonSum } from './boons';
import { dueSeal, powerOf, tribulationStrength } from './immortal';
import { isComplete } from './clues';
import { assembly, byId, heaven, immortal, laws as allLaws, mainClues, tribulation, type Guard, type LawId, type TribulationStep, type Ward } from './data';
import { addChronicle, addLog, isAtCap } from './life';
import { scaleStones } from './rewards';
import { addMerit, sectOf } from './sect';
import { stageName } from './stages';
import { isHome } from './training';
import type { BreachWay, Encounter, FinalChoice, GuardWay, Life, Meta, TribulationDelve } from './types';

const { guards, steps, texts, choices } = tribulation;

/** 正在渡劫，連同在斷橋前作出抉擇的那一刻 */
export const inTribulation = (life: Life): life is Life & { delve: TribulationDelve } => life.delve?.kind === 'tribulation';

const guardOf = (way: GuardWay): Guard => guards.ways.find(({ id }) => id === way)!;

/** 已經備妥、還沒用掉的護道底蘊 */
export const guardsOf = (life: Life): Guard[] => guards.ways.filter(({ flag }) => life.flags.includes(flag));

/** 煉製避雷陣盤的靈石；立護道大陣不用靈石 */
export const guardStones = (life: Life, { stones = 0 }: Guard): number => scaleStones(life, stones);

/** 這條路此刻該不該出現在眼前：大陣立在自家大殿，陣盤只有無門無派的人才去煉 */
export function offersGuard(life: Life, way: GuardWay): boolean {
  if (life.stage < guards.minStage) return false;
  return way === 'sect' ? isHome(life) : life.sect === null && life.location === guardOf(way).location;
}

/** 不能籌備護道的原因 */
export function whyCannotGuard(life: Life, way: GuardWay): string | null {
  const guard = guardOf(way);
  const { flag, minRank = 0, merit = 0 } = guard;
  if (life.flags.includes(flag)) return '已備妥';
  if (life.stage < guards.minStage) return `須達${stageName(guards.minStage)}`;
  if (!offersGuard(life, way)) return way === 'sect' ? '須在自家山門' : '只有驛站的匠人替無門無派的人煉製';
  if (way === 'sect') {
    if (life.sect!.rank < minRank) return '須為真傳以上';
    return life.sect!.merit < merit ? '貢獻不足' : null;
  }
  return life.stones < guardStones(life, guard) ? '靈石不足' : null;
}

/** 立下護道大陣，或煉一塊避雷陣盤 */
export function prepareGuard(life: Life, way: GuardWay): void {
  const reason = whyCannotGuard(life, way);
  if (reason) throw new Error(reason);
  const guard = guardOf(way);
  const stones = guardStones(life, guard);
  const paid = guard.merit ? addMerit(life, -guard.merit) : undefined;
  life.stones -= stones;
  life.flags.push(guard.flag);
  // 大殿只顯示最後一則日誌，宗主的表態與立陣寫在同一則，貢獻的花費才看得到
  const remark = way === 'sect' ? sectOf(life)?.leader?.guardLine ?? '' : '';
  addLog(life, `${guard.text}${paid ?? `靈石 -${stones}`}。${remark}`, 'good');
  addChronicle(life, guard.chronicle, 'milestone');
}

export function startTribulation(life: Life, meta: Meta): void {
  if (!isAtCap(life)) throw new Error('修行尚未圓滿');
  if (dueSeal(life)) throw new Error('天罰未過');
  const skipped = powerOf(life, 'treadHeaven') !== undefined;
  life.delve = { kind: 'tribulation', step: skipped ? 2 : 1, health: 1, qi: 1 };
  meta.tribulationSeen = true;
  const cup = life.flags.includes('asmCupDrunk') ? assembly.texts.cupDrunk : life.flags.includes('asmCupLeft') ? assembly.texts.cupLeft : '';
  addLog(life, `${texts.start}${cup}${skipped ? `${immortal.texts.tread}${steps[1]!.text}` : steps[0]!.text}`, 'bad');
  addChronicle(life, texts.startChronicle, 'milestone');
}

export const stepOf = ({ step }: TribulationDelve): TribulationStep => steps[step - 1]!;

/** 這一劫會替你出手的人或陣；護道只有第一個發動，欠你人情的另外算，但沒有東西可化去時不會出手 */
export function wardsFor(life: Life, { wards, laws }: TribulationStep): Ward[] {
  const ready = wards.filter(({ flag }) => life.flags.includes(flag));
  const guard = ready.filter(({ extra }) => !extra).slice(0, 1);
  const friends = ready.filter((ward) => ward.extra && ward.laws.some((id) => laws.includes(id) && !guard[0]?.laws.includes(id)));
  return [...guard, ...friends];
}

/** 眼前這一劫：扣掉護道化去的部分 */
export function tribulationEncounter(life: Life & { delve: TribulationDelve }, step = stepOf(life.delve)): Encounter {
  const wards = wardsFor(life, step);
  const left = step.laws.filter((id) => !wards.some(({ laws }) => laws.includes(id)));
  const breach = step === stepOf(life.delve) ? life.delve.breach : undefined;
  // 撥動輪次：從選定的那一條開始，其餘照原來的順序接下去
  const start = breach?.first ? Math.max(0, left.indexOf(breach.first)) : 0;
  return {
    enemyId: step.enemy, stage: tribulation.stage, strength: step.strength * tribulationStrength(life), deadly: true, kind: 'tribulation',
    laws: [...left.slice(start), ...left.slice(0, start)],
    ...(step.domain && !wards.some(({ domain }) => domain) && { domain: step.domain }),
    ...(step.lawCycle && { lawCycle: step.lawCycle }),
    ...(wards.length && { prologue: wards.map(({ text }) => text).join('') }),
  };
}

function requireTribulation(life: Life): asserts life is Life & { delve: TribulationDelve } {
  if (!inTribulation(life)) throw new Error('天劫未至');
}

/** 眼前這一劫還不能用這種破綻的原因 */
export function whyCannotBreach(life: Life & { delve: TribulationDelve }, way: BreachWay): string | null {
  if (life.delve.deciding) return '三劫已過';
  if (life.delve.breach) return '這一劫已用過破綻';
  if (life.heaven.breaches < 1) return '還沒有看出破綻';
  const { laws, lawCycle } = tribulationEncounter(life);
  if (way === 'order' && !(lawCycle && laws!.length > 1)) return '這一劫的法則不輪替';
  if (way === 'miss' && !laws!.includes('thunderCountdown')) return '這一劫沒有雷罰';
  if (way === 'sight' && !laws!.length) return '這一劫沒有法則';
  return null;
}

/** 用掉一處破綻，只管眼前這一劫 */
export function useBreach(life: Life, way: BreachWay, first?: LawId): void {
  requireTribulation(life);
  const reason = whyCannotBreach(life, way);
  if (reason) throw new Error(reason);
  if (way === 'order' && !(first && tribulationEncounter(life).laws!.includes(first))) throw new Error('須選定先行的法則');
  life.heaven.breaches -= 1;
  life.delve.breach = { way, ...(way === 'order' && { first }) };
  addLog(life, `${byId(heaven.ways, way).text}${way === 'order' ? `「${byId(allLaws, first!).name}」先行。` : ''}`, 'good');
}

/** 迎向眼前這一劫，用掉該用的護道 */
export function faceTribulation(life: Life): void {
  requireTribulation(life);
  if (life.delve.deciding) throw new Error('三劫已過');
  const used = wardsFor(life, stepOf(life.delve)).flatMap(({ spent, flag }) => (spent ? [flag] : []));
  life.encounter = tribulationEncounter(life);
  life.flags = life.flags.filter((flag) => !used.includes(flag));
}

const fill = (text: string, { step }: TribulationDelve): string =>
  text.replace('{step}', ['一', '二', '三'][step - 1]!).replace('{name}', steps[step - 1]!.name);

/** 劫後回復的氣血與靈力，佔上限的比例；「劫前餘裕」只加在第一劫之後 */
export const recoveryAfter = (life: Life, step: number): number => tribulation.recover + (step === 1 ? boonSum(life, 'respite') : 0);

/** 一劫過後的收場，回傳是否撐了過去 */
export function passTribulation(life: Life, { winner, rounds, maxHp, maxQi }: BattleReport): boolean {
  requireTribulation(life);
  const { delve } = life;
  if (winner !== 'player') {
    addLog(life, texts.defeat, 'bad');
    addChronicle(life, fill(texts.defeatChronicle, delve), 'bad');
    return false;
  }
  const { hp, qi } = rounds.at(-1)?.lines.at(-1) ?? { hp: maxHp, qi: maxQi };
  const recovery = recoveryAfter(life, delve.step);
  const remain = (left: number, most: number) => Math.min(1, Math.max(0, left / most) + recovery);
  addChronicle(life, fill(texts.chronicle, delve), 'milestone');
  addLog(life, texts.passed[delve.step - 1]!, 'good');
  delete delve.breach;
  if (delve.step === 3) delve.deciding = true;
  else Object.assign(delve, { step: delve.step + 1, health: remain(hp.player, maxHp.player), qi: remain(qi.player, maxQi.player) });
  return true;
}

/** 只有第三劫開戰前能回頭 */
export const canWithdraw = ({ step, deciding }: TribulationDelve): boolean => step === steps.length && !deciding;

export function withdrawTribulation(life: Life): void {
  requireTribulation(life);
  if (!canWithdraw(life.delve)) throw new Error('現在不能回頭');
  addChronicle(life, texts.withdrawChronicle, 'milestone');
}

/** 不能選這個終局的原因 */
export const whyCannotChoose = (meta: Meta, id: FinalChoice): string | null =>
  choices.find((choice) => choice.id === id)?.clues && !mainClues.every((clue) => isComplete(meta, clue)) ? texts.locked : null;

export function chooseFinal(life: Life, meta: Meta, id: FinalChoice): void {
  requireTribulation(life);
  const choice = choices.find((option) => option.id === id);
  if (!life.delve.deciding || !choice) throw new Error('還沒有走到橋前');
  const reason = whyCannotChoose(meta, id);
  if (reason) throw new Error(reason);
  addChronicle(life, choice.chronicle, 'milestone');
}
