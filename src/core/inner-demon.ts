import { simulateBattle, type Fighter } from './battle';
import { boonFactor } from './boons';
import { balance, texts } from './data';
import { payFate, playerFighter, profileOf, type BattleResult } from './fighter';
import { practise } from './mastery';
import { Rng } from './rng';
import { customOf } from './training';
import type { CombatId, Life } from './types';

const rules = balance.innerDemon;

/** 心魔：與自己一模一樣的對手，心境愈穩愈弱 */
export function demonFighter(life: Life): Fighter {
  const self = playerFighter(life);
  const power = rules.power * boonFactor(life, 'demonFactor') * (1 - (life.attributes.mood - 5) * rules.moodPerPoint);
  const stats = Object.fromEntries(Object.entries(self.stats).map(([id, value]) => [id, Math.round(value * power)])) as Record<CombatId, number>;
  return { ...self, name: '心魔', stats, luck: 5 };
}

/** 迎戰心魔的自己；宗風只助本人，心魔學不去 */
function challenger(life: Life): Fighter {
  const self = playerFighter(life);
  const onset = customOf(life)?.demonOnset;
  return onset ? { ...self, passives: [...self.passives, { onset }] } : self;
}

/** 勝過心魔的機率。固定種子，同樣的狀態看到的數字不會跳動 */
export function demonWinRate(life: Life, trials = 200): number {
  const rng = new Rng(20261223);
  const [player, demon] = [challenger(life), demonFighter(life)];
  let wins = 0;
  for (let i = 0; i < trials; i++) if (simulateBattle(player, demon, rng).winner === 'player') wins += 1;
  return wins / trials;
}

export interface DemonBattle {
  battle: BattleResult;
  won: boolean;
  /** 戰後剩餘氣血的比例 */
  health: number;
  /** 大敗：心魔還留著大半氣血 */
  crushed: boolean;
}

export function fightDemon(life: Life, rng: Rng): DemonBattle {
  const report = simulateBattle(challenger(life), demonFighter(life), rng);
  const battle: BattleResult = {
    report, deadly: false, enemyId: null, enemyStage: life.stage, playerName: life.name, playerStage: life.stage, notes: [], ...profileOf(life),
  };
  battle.notes.push(...practise(life, report), ...payFate(life, report));
  const { hp } = report.rounds.at(-1)!.lines.at(-1)!;
  const won = report.winner === 'player';
  const crushed = !won && hp.enemy / report.maxHp.enemy >= rules.crushed;
  // 與收穫接成一句，句號由畫面補上
  battle.notes.unshift(rng.pick(won ? texts.demonWon : texts.demonLost));
  return { battle, won, health: hp.player / report.maxHp.player, crushed };
}
