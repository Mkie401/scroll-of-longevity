import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { arts, gearItems, physiques, skills } from '../src/core/data';
import { describePassive } from '../src/core/gear';
import { MASTERY_MAX, refineSkill } from '../src/core/mastery';
import { scalePassive } from '../src/core/passive';
import { percent, tally, whole } from '../src/core/numbers';
import { describeSkill } from '../src/ui/skill-text';

const DECIMAL = /\d\.\d/;

it('數字與比例取整數，乘法的微小誤差不影響進位', () => {
  expect(whole(1.28)).toBe(1);
  expect(percent(0.145)).toBe('15%');
  expect(percent(1.25)).toBe('125%');
});

it('累積量未滿不進位，誤差造成的 379.19999999999993 顯示為 379', () => {
  expect(tally(379.19999999999993)).toBe(379);
  expect(tally(499.9)).toBe(499);
  expect(tally(499.99999999999994)).toBe(500);
});

it('資料檔的文案不寫小數', () => {
  const found: string[] = [];
  const walk = (value: unknown, key = ''): void => {
    if (typeof value === 'string') { if (key !== 'schemaVersion' && DECIMAL.test(value)) found.push(value); }
    else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, k);
  };
  for (const file of readdirSync('src/data').filter((name) => name.endsWith('.json'))) walk(JSON.parse(readFileSync(`src/data/${file}`, 'utf8')));
  expect(found).toEqual([]);
});

it('裝備、體質、功法與技法的說明沒有小數，也不會捨去成 0%', () => {
  const passives = [...gearItems.map(({ passive }) => passive), ...physiques.map(({ passive }) => passive), ...arts.flatMap(({ passive }) => passive ?? [])];
  const texts = [
    ...passives.flatMap((passive) => [1, 0.5, 1.3].map((factor) => describePassive(scalePassive(passive, factor)))),
    ...skills.flatMap((skill) => Array.from({ length: MASTERY_MAX }, (_, i) => describeSkill(refineSkill(skill, i + 1)))),
  ];
  expect(texts.filter((text) => DECIMAL.test(text) || /(^|\D)(?<!耗靈力 )0%/.test(text))).toEqual([]);
});
