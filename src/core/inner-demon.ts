import { simulateBattle, type BattleReport, type Fighter } from './battle';
import { boonFactor } from './boons';
import { balance, texts } from './data';
import { payFate, payStones, playerFighter, profileOf, type BattleResult } from './fighter';
import { practise } from './mastery';
import { regaliaPassive, spendRegalia } from './regalia';
import { relicSum } from './relic-effects';
import { Rng } from './rng';
import { customOf } from './training';
import type { CombatId, Life } from './types';

const rules = balance.innerDemon;

/** 心魔：與自己一模一樣的對手，心境愈穩愈弱 */
export function demonFighter(life: Life): Fighter {
  const self = playerFighter(life);
  const own = Object.entries(self.stats);
  // 輪迴樹寫的是整體強度，攤到每項屬性上，乘起來才是那個倍數
  const power = rules.power * boonFactor(life, 'demonFactor') ** (1 / own.length) * (1 - (life.attributes.mood - 5) * rules.moodPerPoint);
  const stats = Object.fromEntries(own.map(([id, value]) => [id, Math.round(value * power)])) as Record<CombatId, number>;
  // 法印只對敵人生效，心魔學不去
  return { ...self, imprint: undefined, name: '心魔', stats, luck: 5 };
}

/** 迎戰心魔的自己；宗風與請來的鎮宗之寶只助本人，心魔學不去 */
function challenger(life: Life): Fighter {
  const self = playerFighter(life);
  const onset = customOf(life)?.demonOnset;
  return { ...self, passives: [...self.passives, ...(onset ? [{ onset }] : []), ...regaliaPassive(life)] };
}

/** 打完一場心魔戰。僵持到最後不分高下，就是守住了道心 */
function duel(player: Fighter, demon: Fighter, rng: Rng): BattleReport {
  const report = simulateBattle(player, demon, rng);
  const { player: own, enemy } = remaining(report);
  return report.timeout && own === enemy ? { ...report, winner: 'player' } : report;
}

/** 戰後雙方剩餘氣血的比例 */
function remaining({ rounds, maxHp }: BattleReport): BattleReport['maxHp'] {
  const { hp } = rounds.at(-1)!.lines.at(-1)!;
  return { player: hp.player / maxHp.player, enemy: hp.enemy / maxHp.enemy };
}

/** 問心鏡還能不能讓人再戰一場 */
export const canRetry = (life: Life): boolean => relicSum(life, 'demonRetries') > 0 && !life.relicState.demonRetried;

/** 問心鏡：自己帶著一部分氣血重新站起來，心魔的傷勢照舊 */
function rematch(life: Life, player: Fighter, demon: Fighter, lost: BattleReport): [Fighter, Fighter] {
  return [
    { ...player, health: Math.min(1, relicSum(life, 'retryHealth')), prologue: texts.mirrorRetry },
    { ...demon, health: remaining(lost).enemy },
  ];
}

/** 勝過心魔的機率。固定種子，同樣的狀態看到的數字不會跳動 */
export function demonWinRate(life: Life, trials = 200): number {
  const rng = new Rng(20261223);
  const [player, demon] = [challenger(life), demonFighter(life)];
  let wins = 0;
  for (let i = 0; i < trials; i++) {
    let report = duel(player, demon, rng);
    if (report.winner !== 'player' && canRetry(life)) report = duel(...rematch(life, player, demon, report), rng);
    if (report.winner === 'player') wins += 1;
  }
  return wins / trials;
}

export interface DemonBattle {
  battle: BattleResult;
  won: boolean;
  /** 戰後剩餘氣血的比例 */
  health: number;
  /** 靠問心鏡再戰過一場 */
  retried: boolean;
  /** 大敗：心魔還留著大半氣血 */
  crushed: boolean;
}

export function fightDemon(life: Life, rng: Rng): DemonBattle {
  const [player, demon] = [challenger(life), demonFighter(life)];
  const returned = spendRegalia(life);
  const first = duel(player, demon, rng);
  const retried = first.winner !== 'player' && canRetry(life);
  if (retried) life.relicState.demonRetried = true;
  const report = retried ? duel(...rematch(life, player, demon, first), rng) : first;
  const early = retried ? [...practise(life, first), ...payFate(life, first), ...payStones(life, first)] : [];
  const battle: BattleResult = {
    report, deadly: false, enemyId: null, enemyStage: life.stage, playerName: life.name, playerStage: life.stage, notes: [], ...profileOf(life),
  };
  battle.notes.push(...returned, ...early, ...practise(life, report), ...payFate(life, report), ...payStones(life, report));
  const left = remaining(report);
  const won = report.winner === 'player';
  // 久戰不下只是略遜一籌，談不上大敗
  const crushed = !won && !report.timeout && left.enemy >= rules.crushed;
  // 與收穫接成一句，句號由畫面補上
  battle.notes.unshift(rng.pick(won ? texts.demonWon : texts.demonLost));
  return { battle, won, health: left.player, retried: retried && won, crushed };
}
