import { describe, expect, it } from 'vitest';
import { newSave } from '../src/core/game';
import { parseSave } from '../src/core/save';
import { chineseNumber, duration, worldDate } from '../src/ui/format';
import { born, run } from './helpers';

describe('存檔', () => {
  it('三個階段都能存入再讀出', () => {
    const life = run(born(1), { type: 'sit', months: 12 });
    for (const save of [newSave(1), life, run(life, { type: 'retire' })]) {
      expect(parseSave(JSON.stringify(save))).toEqual(save);
    }
  });

  it('拒絕損壞或不相容的存檔', () => {
    const life = born(1);
    const broken: unknown[] = [
      null,
      {},
      { ...newSave(1), version: 99 },
      { ...newSave(1), phase: 'unknown' },
      { ...life, life: { ...life.life, originId: 'nobody' } },
      { ...life, life: { ...life.life, roots: ['fire', 'sword'] } },
      { ...life, life: { ...life.life, stage: 99 } },
      { ...life, life: { ...life.life, log: [{}] } },
    ];
    for (const data of broken) expect(() => parseSave(JSON.stringify(data))).toThrow();
    expect(() => parseSave('不是 JSON')).toThrow('這不是有效的存檔檔案');
  });
});

describe('中文格式', () => {
  it('數字與時間', () => {
    expect([10, 16, 20, 101, 110, 200, 1005].map(chineseNumber)).toEqual(['十', '十六', '二十', '一百零一', '一百一十', '二百', '一千零五']);
    expect(duration(24)).toBe('兩年');
    expect(duration(147)).toBe('十二年三個月');
    expect(worldDate(0)).toBe('天衍元年 正月');
  });
});
