import { boonBest, type Boons } from './boons';
import { bosses, byId, type Boss } from './data';
import { addChronicle, addLog } from './life';
import { applyEffects } from './rewards';
import type { Rng } from './rng';
import { stageName } from './stages';
import type { Life, LivingSave } from './types';

/** 守在這個地點、這一世還沒擊敗的強敵 */
export const bossAt = (life: Life, location: string): Boss | undefined =>
  bosses.find((boss) => boss.location === location && !life.defeatedBosses.includes(boss.id));

/** 現在不能挑戰的原因 */
export function whyCannotChallenge(life: Life, { location, minStage }: Boss): string | null {
  if (life.location !== location) return '須親自前往';
  return life.stage < minStage ? `修為達${stageName(minStage)}才能挑戰` : null;
}

/** 登門挑戰，強敵就此站到面前；還沒動手之前隨時能退 */
export function challengeBoss({ life }: LivingSave, id: string): void {
  const boss = byId(bosses, id);
  const reason = life.defeatedBosses.includes(id) ? '這一世已經勝過他' : whyCannotChallenge(life, boss);
  if (reason) throw new Error(reason);
  const { stage, strength, domain, laws, enemy } = boss;
  life.encounter = { enemyId: enemy.id, stage, strength, deadly: true, kind: 'boss', laws, ...(domain && { domain }) };
  addLog(life, enemy.intro, 'bad');
}

/** 擊敗強敵，得到道韻與他守著的東西 */
export function defeatBoss(save: LivingSave, rng: Rng, enemyId: string): string[] {
  const { life } = save;
  const boss = bosses.find(({ enemy }) => enemy.id === enemyId)!;
  life.defeatedBosses.push(boss.id);
  life.rhymes.push(boss.id);
  addChronicle(life, `擊敗${boss.enemy.name}，得${boss.rhyme.name}。`, 'milestone');
  return [describeRhyme(boss, life), ...applyEffects(save, rng, boss.rewards).notes];
}

/** 一道道韻提高的成功率，輪迴樹能讓它更厚 */
const rhymeWorth = (boons: Boons, { rhyme }: Boss): number => rhyme.bonus + boonBest(boons, 'rhymePower');

export const describeRhyme = (boss: Boss, life: Life): string => `得到${boss.rhyme.name}，下一次大境界突破成功率 +${Math.round(rhymeWorth(life, boss) * 100)}%`;

/** 身上的道韻合計提高多少大境界突破的成功率 */
export const rhymeBonus = (life: Life): number => life.rhymes.reduce((sum, id) => sum + rhymeWorth(life, byId(bosses, id)), 0);
