import { describe, expect, it } from 'vitest';
import { describeAdventure, openChoices } from '../src/core/adventure';
import { beatAt, nextBeat } from '../src/core/characters';
import { adventures, byId, characters, gearItems, skills } from '../src/core/data';
import { act } from '../src/core/game';
import { rollGear } from '../src/core/gear';
import { applyEffects } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { canIntimidate } from '../src/core/travel';
import type { Life, LivingSave } from '../src/core/types';
import { born, living, search } from './helpers';

const heir = byId(characters, 'royalHeir');
/** 其他人也在這些地方，先當作已經見過 */
const others = characters.filter(({ id }) => id !== 'royalHeir').flatMap(({ beats }) => beats.map(({ id }) => id));
const meet = (location: string, stage: number, flags: string[] = [], change: Partial<Life> = {}) =>
  living(act(born(1, { location, stage, maxStage: stage, flags, adventures: [...others], stones: 5000, lifespanMonths: 12_000, ...change }), { type: 'travel' }).save);
const pick = (save: LivingSave, label: string) => {
  const { index } = openChoices(save, byId(adventures, save.life.adventure!)).find(({ choice }) => choice.label.includes(label))!;
  return living(act(save, { type: 'choose', index }).save);
};
/** 打出指定的勝負；換過對手強弱再試種子 */
const settle = (save: LivingSave, won: boolean) => search((seed) => {
  const ready = structuredClone(save);
  ready.life.encounter!.strength = won ? 0.1 : 6;
  const { save: after, battle } = act({ ...ready, rng: seed * 7919 }, { type: 'fight' });
  return (battle!.report.winner === 'player') === won && after.phase === 'life' ? after : undefined;
});

describe('皇族之女', () => {
  it('練氣只留下皇榜的伏筆，沒看過也不影響之後相遇', () => {
    const save = meet('market', 1);
    expect(save.life.adventure).toBe('prPoster');
    expect(pick(save, '讀完').meta.pages).toContain('prEdict');
    expect(meet('city', 3).life.adventure).toBe('prEscort');
    expect(beatAt(born(1, { location: 'city', stage: 6, adventures: [...others] }))).toBeUndefined();
  });

  it('築基：逼問學得鎖淵印並結盟；交給暗衛得重賞，結下仇恨', () => {
    const save = meet('city', 3);
    const allied = pick(save, '逼問');
    expect(allied.life.knownSkills).toContain('abyssSeal');
    expect(allied.life.flags).toEqual(['prMet', 'prAllied']);
    const sold = pick(save, '交給暗衛');
    expect(sold.life.stones).toBeGreaterThan(save.life.stones);
    expect(sold.life.gear.owned.some((id) => byId(gearItems, id).tier === 2)).toBe(true);
    expect(nextBeat(allied, heir)!.id).toBe('prDesert');
    expect(nextBeat(sold, heir)!.id).toBe('prAmbush');
  });

  it('殺出重圍：勝敗各接一段後續，避戰算敗，兩邊都能得到信物', () => {
    const save = pick(meet('city', 3), '殺出去');
    expect(save.life.encounter).toMatchObject({ enemyId: 'royalGuard', deadly: false, sequel: { won: 'prEscortWon', lost: 'prEscortLost' } });
    expect(parseSave(JSON.stringify(save))).toEqual(save);
    expect(canIntimidate({ ...save.life, stage: 12 }, save.life.encounter!)).toBe(false);
    const won = settle(save, true);
    expect(won.life).toMatchObject({ adventure: 'prEscortWon', encounter: null });
    expect(parseSave(JSON.stringify(won))).toEqual(won);
    const lost = settle(save, false);
    expect(lost.life.adventure).toBe('prEscortLost');
    expect(living(act(save, { type: 'avoid' }).save).life.adventure).toBe('prEscortLost');
    for (const after of [pick(won, '往後'), pick(lost, '為什麼')]) {
      expect(after.life.gear.owned).toContain('dragonClasp');
      expect(after.life.flags).toEqual(expect.arrayContaining(['prMet', 'prSaved']));
    }
  });

  it('金丹：三條路的勝敗各有後續，敘述記得築基的選擇', () => {
    const save = meet('sunkenCity', 6, ['prMet', 'prSaved']);
    expect(save.life.adventure).toBe('prDesert');
    expect(describeAdventure(save, byId(adventures, 'prDesert')).join('')).toContain('她沒有推你');
    const ends = (label: string, won: boolean) => {
      const after = settle(pick(save, label), won);
      const { index } = openChoices(after, byId(adventures, after.life.adventure!))[0]!;
      return living(act(after, { type: 'choose', index }).save).life.flags;
    };
    expect(ends('再信她一次', true)).toEqual(expect.arrayContaining(['prMethod', 'prBroke', 'prWanted']));
    const half = ends('再信她一次', false);
    expect(half).toEqual(expect.arrayContaining(['prBroke', 'prWanted']));
    expect(half).not.toContain('prMethod');
    expect(ends('先交回古玉', true)).not.toContain('prUnsworn');
    expect(ends('先交回古玉', false)).toEqual(expect.arrayContaining(['prSpared', 'prUnsworn']));
    for (const won of [true, false]) expect(ends('奪下', won)).toContain('prSeized');
  });

  it('交出過她：西漠伏擊，可死戰、賠償或受一掌；身無分文也和解得了', () => {
    const save = meet('quicksand', 6, ['prBetrayed'], { stones: 0 });
    expect(save.life.adventure).toBe('prAmbush');
    const paid = pick(save, '受她一掌');
    expect(paid.life.flags).toContain('prReconciled');
    expect(paid.life.afflictions.length).toBeGreaterThan(0);
    const duel = pick(save, '拔劍');
    expect(duel.life.encounter!.deadly).toBe(true);
    const won = settle(duel, true);
    expect(pick(won, '讓她走').life.flags).toContain('prReleased');
    expect(pick(won, '了結').life.flags).toContain('prSlain');
    duel.life.encounter!.strength = 50;
    expect(act(duel, { type: 'fight' }).save.phase).toBe('settlement');
    expect(living(act(duel, { type: 'avoid' }).save).life.adventure).toBe('prAmbushLost');
    // 替死木偶救回一命，後續照樣發生
    duel.life.flags.push('pawnDoll');
    expect(living(act(duel, { type: 'fight' }).save).life.adventure).toBe('prAmbushLost');
  });

  it('鎖淵印與龍紋玉扣不會在別處隨機得到', () => {
    const wild = skills.filter(({ rank, id }) => rank === 'wander' && id !== 'abyssSeal').map(({ id }) => id);
    const save = born(1, { stage: 6, knownSkills: wild });
    for (let seed = 0; seed < 200; seed++) {
      const { life } = structuredClone(save);
      applyEffects({ ...save, life }, new Rng(seed), [{ type: 'skill', rank: 'inner' }]);
      expect(life.knownSkills).not.toContain('abyssSeal');
      expect(rollGear(life, new Rng(seed), 'treasure', true)?.id).not.toBe('dragonClasp');
    }
  });
});
