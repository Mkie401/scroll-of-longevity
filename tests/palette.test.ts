import { describe, expect, it } from 'vitest';
import { elements, minions, schools } from '../src/core/data';
import { ailmentStyle, minionStyle, styleOf } from '../src/ui/battle/palette';

describe('戰鬥特效的對應', () => {
  it('每種靈根與流派都有專屬特效，無相用通用的水墨氣勁', () => {
    const generic = [...elements, ...schools].map(({ id }) => id).filter((id) => styleOf(id) === 'spark');
    expect(generic).toEqual(['formless']);
  });

  it('每種召喚物都有專屬特效', () => {
    expect(minions.filter(({ id }) => minionStyle(id) === 'spark')).toEqual([]);
  });

  it('不認得的屬性、召喚物與狀態用後備特效，不會出錯', () => {
    expect([styleOf('未知'), minionStyle('未知'), ailmentStyle('未知')]).toEqual(['spark', 'spark', 'spark']);
  });
});
