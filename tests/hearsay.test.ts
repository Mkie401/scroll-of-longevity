import { describe, expect, it } from 'vitest';
import { adventures, byId, hearsay } from '../src/core/data';
import { recall, recorded, recordedCategories } from '../src/core/hearsay';

describe('見聞', () => {
  it('每一則都有內容，而且不留下沒代入的人名', () => {
    for (const adventure of recorded) {
      const text = recall(adventure);
      expect(text, adventure.id).not.toBe('');
      expect(adventure.name + text, adventure.id).not.toMatch(/[{}]/);
    }
  });

  it('前面已有稱號時不重複稱呼', () => {
    expect(recall(byId(adventures, 'elderSummon'))).toMatch(/^掌權長老召你下棋。/);
    expect(recall(byId(adventures, 'warMarch'))).toContain('長老站上高臺');
    expect(recall(byId(adventures, 'rivalSeat'))).toContain('一塊寫著那位同門的。');
  });

  it('另外指定的稱呼都對得上奇遇文案', () => {
    for (const [id, words] of Object.entries(hearsay.fits)) {
      const { text = '' } = byId(adventures, id);
      for (const key of Object.keys(words)) expect(text, id).toContain(`{${key}}`);
    }
  });

  it('每一則奇遇都收在其中一冊', () => {
    const shelved = recordedCategories.flatMap(({ id }) => recorded.filter(({ category }) => category === id));
    expect(shelved).toHaveLength(recorded.length);
  });
});
