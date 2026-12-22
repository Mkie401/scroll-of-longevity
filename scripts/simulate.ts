/** 以固定策略自動玩大量輪迴，檢查數值平衡：npm run simulate */
import { rootGrades } from '../src/core/data';
import { act, newSave } from '../src/core/game';
import { isAtCap, isFull, rootGrade } from '../src/core/life';
import type { Life, Save } from '../src/core/types';

const LIVES = 4000;

interface Row { lives: number; foundation: number; cap: number; daoDeath: number; ageAtFoundation: number; points: number; clicks: number }
const rows = new Map<string, Row>();

for (let seed = 0; seed < LIVES; seed++) {
  let save: Save = act(newSave(seed * 7919), { type: 'reincarnate', levels: {} }).save;
  if (save.phase !== 'life') throw new Error('投胎失敗');
  const grade = rootGrade(save.life.roots).id;
  const row = rows.get(grade) ?? { lives: 0, foundation: 0, cap: 0, daoDeath: 0, ageAtFoundation: 0, points: 0, clicks: 0 };
  rows.set(grade, row);
  row.lives += 1;
  let reached = false;
  let capped = false;
  while (save.phase === 'life') {
    const life: Life = save.life;
    if (!reached && life.stage >= 3) {
      reached = true;
      row.foundation += 1;
      row.ageAtFoundation += life.ageMonths / 12;
    }
    if (!capped && isAtCap(life)) { capped = true; row.cap += 1; }
    const hurt = life.afflictions.some((a) => a.id === 'meridian');
    save = act(save, isAtCap(life) ? { type: 'awaitEnd' }
      : hurt || (isFull(life) && life.attributes.mood < Math.min(10, life.birthMood + 3)) ? { type: 'rest' }
      : isFull(life) ? { type: 'breakthrough' }
      : { type: 'sitUntilFull' }).save;
    row.clicks += 1;
  }
  if (save.phase === 'settlement') {
    row.points += save.settlement.total;
    if (save.settlement.endingId === 'deviationDeath') row.daoDeath += 1;
  }
}

const percent = (n: number, d: number) => `${((n / d) * 100).toFixed(0)}%`;
console.table(rootGrades.flatMap(({ id, name }) => {
  const r = rows.get(id);
  return r ? [{
    靈根: name, 世數: r.lives, 築基: percent(r.foundation, r.lives), 圓滿: percent(r.cap, r.lives),
    身死道消: percent(r.daoDeath, r.lives), 築基年齡: (r.ageAtFoundation / r.foundation).toFixed(0),
    平均點數: (r.points / r.lives).toFixed(0), 平均操作: (r.clicks / r.lives).toFixed(0),
  }] : [];
}));
