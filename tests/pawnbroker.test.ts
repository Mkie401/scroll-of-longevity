import { describe, expect, it } from 'vitest';
import { describeAdventure, openChoices, whyCannotAfford } from '../src/core/adventure';
import { beatAt } from '../src/core/characters';
import { adventures, balance, byId, characters, gearItems, plates } from '../src/core/data';
import { canEnterRealm } from '../src/core/expedition';
import { act } from '../src/core/game';
import { rollGear } from '../src/core/gear';
import { hasDoll, mappedRealms, pawnedFate } from '../src/core/pawn';
import { applyEffects } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { freshStanding } from '../src/core/sect';
import type { Life, LivingSave } from '../src/core/types';
import { born, living, run, search } from './helpers';

/** 醫者與澄雲也在這些地方，先當作已經見過 */
const others = characters.filter(({ id }) => id !== 'pawnbroker').flatMap(({ beats }) => beats.map(({ id }) => id));
const meet = (location: string, stage: number, flags: string[] = [], change: Partial<Life> = {}, echoes: string[] = []) => {
  const save = born(1, { location, stage, maxStage: stage, flags, adventures: [...others], stones: 1000, lifespanMonths: 12_000, ...change });
  save.meta.echoes = echoes;
  return living(act(save, { type: 'travel' }).save);
};
const options = (save: LivingSave) => openChoices(save, byId(adventures, save.life.adventure!));
const labels = (save: LivingSave) => options(save).map(({ choice }) => choice.label);
const option = (save: LivingSave, label: string) => options(save).find(({ choice }) => choice.label.includes(label))!;
const pick = (save: LivingSave, label: string) => living(act(save, { type: 'choose', index: option(save, label).index }).save);
const read = (save: LivingSave) => describeAdventure(save, byId(adventures, save.life.adventure!)).join('');

describe('無名當主', () => {
  it('初遇：典當十年換得借光經，拒絕也會再見；壽元不夠的人當不了', () => {
    const before = meet('city', 3);
    expect(before.life.adventure).toBe('pawnMeet');
    const pawned = pick(before, '典當十年');
    expect(pawned.life.lifespanMonths).toBe(before.life.lifespanMonths - 120);
    expect(pawned.life.knownArts).toContain('borrowLight');
    expect(pawned.meta.pages).toContain('pawnTicketYears');
    expect(parseSave(JSON.stringify(pawned))).toEqual(pawned);

    const refused = pick(before, '拒絕');
    expect(refused.life.lifespanMonths).toBe(before.life.lifespanMonths);
    for (const { life, ...rest } of [pawned, refused]) expect(beatAt({ ...rest, life: { ...life, location: 'miasma', stage: 3 } })?.id).toBe('pawnDollDeal');

    before.life.lifespanMonths = before.life.ageMonths + 120;
    const { choice, index } = option(before, '典當十年');
    expect(whyCannotAfford(before, choice)).toBe('壽元不足');
    expect(() => act(before, { type: 'choose', index })).toThrow('壽元不足');
  });

  it('初遇只在築基的天衍城；先前在練氣見過他的存檔不再重來，直接接瘴市', () => {
    const at = (location: string, stage: number, change: Partial<Life> = {}) =>
      beatAt(born(1, { location, stage, adventures: [...others], ...change }))?.id;
    expect(at('market', 1)).toBeUndefined();
    expect(at('city', 3)).toBe('pawnMeet');
    expect(at('city', 6)).toBeUndefined();
    expect(at('miasma', 3)).toBeUndefined();
    const old = { flags: ['pawnMet'], adventures: [...others, 'pawnMeet'] };
    expect(at('city', 3, old)).toBeUndefined();
    expect(at('miasma', 3, old)).toBe('pawnDollDeal');
  });

  it('築基：一點運氣或一半靈石換木偶，此後奇遇變少；身無分文與氣數鎖死的人換不到', () => {
    const before = meet('miasma', 3, ['pawnMet'], { attributes: { insight: 5, mood: 5, luck: 5 } });
    const byLuck = pick(before, '當掉一點運氣');
    expect(byLuck.life.attributes.luck).toBe(4);
    const byStones = pick(before, '一半靈石');
    expect(byStones.life.stones).toBe(Math.floor(before.life.stones / 2));
    for (const { life } of [byLuck, byStones]) {
      expect(hasDoll(life)).toBe(true);
      expect(pawnedFate(life)).toBe(balance.pawn.adventureFactor);
    }
    expect(pawnedFate(before.life)).toBe(1);
    before.life.stones = 10;
    before.life.attributes.luck = 1;
    expect(whyCannotAfford(before, option(before, '一半靈石').choice)).toBe('靈石不足');
    expect(whyCannotAfford(before, option(before, '運氣').choice)).toBe('運氣不足');
  });

  it('替死木偶只替死一次，不損修為，也比別人的人情先用', () => {
    const fight = (save: LivingSave) => act({ ...save, life: { ...save.life, encounter: { enemyId: 'bandit', stage: 11, strength: 5, deadly: true } } }, { type: 'fight' });
    const { save, battle } = fight(born(1, { stage: 3, cultivation: 50, flags: ['pawnDoll', 'ally'] }));
    expect(battle!.rescued).toBe(true);
    expect(living(save).life).toMatchObject({ flags: ['ally'], cultivation: 50 });
    expect(fight(born(1, { stage: 3 })).save.phase).toBe('settlement');
  });

  it('試探來歷：上一世問過的人，他記得', () => {
    const ask = (echoes: string[]) => {
      const save = meet('miasma', 3, ['pawnMet'], {}, echoes);
      return act(save, { type: 'choose', index: option(save, '試探').index }).story!.text;
    };
    expect(ask([])).toContain('你上一世也是這麼問的嗎');
    expect(ask(['pawnAsked'])).toContain('上上一世也是');
  });

  it('金丹：只能贖回當過的東西，勝了才到手', () => {
    expect(labels(meet('sandCity', 6, ['pawnMet']))).toHaveLength(3);
    const save = meet('sandCity', 6, ['pawnMet', 'pawnYears', 'pawnLuck', 'pawnFaded'], { attributes: { insight: 5, mood: 5, luck: 5 } });
    expect(labels(save)).toHaveLength(5);
    const win = (label: string) => search((seed) => {
      const after = pick(save, label);
      after.life.encounter!.strength = 0.2;
      const { save: done, battle } = act({ ...after, rng: seed * 7919 }, { type: 'fight' });
      return battle!.report.winner === 'player' ? living(done).life : undefined;
    });
    const years = win('典當的十年');
    expect(years.lifespanMonths).toBe(save.life.lifespanMonths + 120);
    expect(years.flags).not.toContain('pawnYears');
    const luck = win('典當的運氣');
    expect(luck.attributes.luck).toBe(6);
    expect(pawnedFate(luck)).toBe(1);
    expect(win('極品裝備').gear.owned.some((id) => byId(gearItems, id).tier === 3)).toBe(true);
  });

  it('替失心修士出頭：從此決裂，換得能再入一座秘境的地圖', () => {
    const { life, ...rest } = pick(meet('sandCity', 6, ['pawnMet']), '討個公道');
    expect(mappedRealms(life)).toBe(1);
    expect(beatAt({ ...rest, life: { ...life, location: 'harbor', stage: 9 } })).toBeUndefined();
    const visited = { ...life, realmsVisited: ['tower', 'mazeSands'] };
    expect(canEnterRealm(visited, 'tower')).toBe(true);
    expect(canEnterRealm({ ...visited, realmsVisited: ['tower', 'mazeSands', 'tower'] }, 'mazeSands')).toBe(false);
    expect(canEnterRealm({ ...visited, flags: [] }, 'tower')).toBe(false);
  });

  it('元嬰：三十年或宗門名聲，換殘卷或大陣；有過殘卷就只剩大陣', () => {
    const save = meet('harbor', 9, ['pawnMet']);
    expect(labels(save).filter((label) => label.includes('名聲'))).toEqual([]);
    const scroll = pick(save, '換獸皮殘卷');
    expect(scroll.meta.clues).toContain('demonic');
    expect(scroll.life.lifespanMonths).toBe(save.life.lifespanMonths - 360);
    const array = pick(save, '換無主大陣');
    expect(array.life).toMatchObject({ plates: ['pawnPlate'], loadout: { formation: 'pawnPlate' } });
    save.meta.clues.push('demonic');
    expect(labels(save).some((label) => label.includes('殘卷'))).toBe(false);
  });

  it('當掉名聲：聲望、貢獻與情誼歸零，階級還在；聲望太低他看不上', () => {
    const circle = { names: { hermit: '甲', magnate: '乙', rival: '丙', elder: '丁' }, bond: { mentor: 40, rival: -20, elder: 10 }, lastMet: 0, visited: {}, guarded: [] };
    const sect = (renown: number) => ({ sect: { id: 'gengjin', rank: 2, merit: 300, totalMerit: 900, joinedAge: 0, ...freshStanding(), circle, renown } });
    const save = meet('harbor', 9, ['pawnMet'], sect(80));
    const { life } = pick(save, '名聲與人脈，換獸皮殘卷');
    expect(life.sect).toMatchObject({ rank: 2, merit: 0, totalMerit: 900, renown: 0, circle: { bond: { rival: -20, elder: 0 } } });
    const minor = meet('harbor', 9, ['pawnMet'], sect(10));
    expect(whyCannotAfford(minor, option(minor, '名聲與人脈，換獸皮殘卷').choice)).toBe('聲望須滿 30');
  });

  it('掀桌是死鬥，勝了奪得死當印與殘卷；死當印與大陣不會在別處出現', () => {
    const save = pick(meet('harbor', 9, ['pawnMet']), '掀桌');
    expect(save.life.encounter).toMatchObject({ enemyId: 'pawnbroker', deadly: true, stage: 9 });
    expect(parseSave(JSON.stringify(save))).toEqual(save);
    save.life.encounter!.strength = 0.1;
    const after = living(act(save, { type: 'fight' }).save);
    expect(after.life.gear.owned).toContain('pawnSeal');
    expect(after.meta.clues).toContain('demonic');

    const rich = born(1, { stage: 12, plates: plates.filter(({ unique }) => !unique).map(({ id }) => id) });
    applyEffects(rich, new Rng(1), [{ type: 'plate' }]);
    expect(rich.life.plates).not.toContain('pawnPlate');
    for (let seed = 0; seed < 300; seed++) expect(rollGear(rich.life, new Rng(seed), 'treasure', true)?.id).not.toBe('pawnSeal');
  });

  it('跨世帳本：點亮塵緣未盡才翻得開，只能贖上一世當過的；掀過桌就沒得贖', () => {
    const karma = { upgrades: { upg_unfinished_karma: 1 } };
    const redeemable = (change: Partial<Life>, echoes: string[]) => labels(meet('city', 3, [], change, echoes)).filter((label) => label.includes('前世的帳'));
    expect(redeemable({}, ['pawnYears'])).toEqual([]);
    expect(redeemable(karma, [])).toEqual([]);
    expect(redeemable(karma, ['pawnYears', 'pawnLuck', 'pawnFame'])).toHaveLength(3);
    expect(redeemable(karma, ['pawnYears', 'pawnWar'])).toEqual([]);
    expect(redeemable(karma, ['pawnYears', 'pawnBroken'])).toEqual([]);

    const save = meet('city', 3, [], karma, ['pawnYears']);
    expect(pick(save, '贖回十年').life.lifespanMonths).toBe(save.life.lifespanMonths + 120);
    expect(pick(save, '贖回十年').life.flags).not.toContain('pawnYears');
  });

  it('他察覺得到前世：上一世的買賣會寫進下一世的開場', () => {
    const next = run(pick(meet('city', 3), '典當十年'), { type: 'retire' }, { type: 'nextLife' }, { type: 'reincarnate' });
    expect(next.meta.echoes).toEqual(['pawnYears']);
    expect(read(meet('city', 3, [], {}, next.meta.echoes))).toContain('從前是答應過的');
    expect(read(meet('city', 3))).toContain('重複的味道');
  });
});
