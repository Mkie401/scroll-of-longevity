import type { Fighter } from './battle';
import { addLog } from './life';
import { wornGear } from './gear';
import { stageName } from './stages';
import type { Life } from './types';

/** 死鬥取勝後，收魂甕收下對手的魂；甕裡已經有人時先擱著，由玩家決定換不換 */
export function catchSoul(life: Life, { stats }: Fighter, name: string, stage: number): string[] {
  if (!wornGear(life).some(({ passive }) => passive.signature?.type === 'urn')) return [];
  const soul = { name, stage, might: Math.round(Math.max(stats.attack, stats.spirit)) };
  if (life.urn.held) {
    life.urn.found = soul;
    return [`${name}的魂在甕口徘徊，可在整備裡換下${life.urn.held.name}`];
  }
  life.urn.held = soul;
  return [`${name}的魂收進了甕裡`];
}

/** 收下在甕口徘徊的魂，放走原本那一縷 */
export function swapSoul(life: Life): void {
  const { held, found } = life.urn;
  if (!found) throw new Error('甕口沒有別的魂');
  life.urn = { held: found, found: null };
  addLog(life, `${held ? `你把甕口朝下，${held.name}散在風裡。` : ''}${stageName(found.stage)}的${found.name}住了進去。`);
}
