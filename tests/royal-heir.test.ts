import { describe, expect, it } from 'vitest';
import { describeAdventure, openChoices } from '../src/core/adventure';
import { beatAt, nextBeat } from '../src/core/characters';
import { adventures, byId, characters, gearItems, skills } from '../src/core/data';
import { act } from '../src/core/game';
import { canCall, shelterOf, spendCall } from '../src/core/comrade';
import { describePassive, rollGear } from '../src/core/gear';
import { applyEffects } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { canIntimidate, estimateWinRate } from '../src/core/travel';
import { hasStatusIcon } from '../src/ui/status-icon';
import type { Encounter, Life, LivingSave } from '../src/core/types';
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

describe('玄溟沉淵', () => {
  const abyss = (flags: string[], change: Partial<Life> = {}) => living(act(born(1, { location: 'sea', stage: 9, maxStage: 9, flags, adventures: [...others], stones: 5000, lifespanMonths: 12_000, ...change }), { type: 'move', to: 'lamplessSea' }).save);
  const labels = (save: LivingSave) => openChoices(save, byId(adventures, save.life.adventure!)).map(({ choice }) => choice.label);
  const finish = (save: LivingSave) => living(act(save, { type: 'choose', index: openChoices(save, byId(adventures, save.life.adventure!))[0]!.index }).save);
  const routes: Record<string, string[]> = {
    古卷: ['prMet', 'prSaved', 'prClasp', 'prBroke', 'prMethod'], 宮誓: ['prMet', 'prSpared'], 毀誓: ['prMet', 'prSpared', 'prUnsworn'], 奪珏: ['prMet', 'prSeized'],
    清帳: ['prBetrayed', 'prReconciled'], 放走: ['prBetrayed', 'prReleased'], 懷恨: ['prBetrayed'], 已死: ['prBetrayed', 'prSlain'], 錯過: ['prMet'],
  };

  it('抵達無燈海就會發生，沒見過她的人遇不到', () => {
    expect(abyss(['prMet']).life.adventure).toBe('prAbyss');
    expect(living(act(born(1, { location: 'sea', stage: 9, adventures: [...others] }), { type: 'move', to: 'lamplessSea' }).save).life.adventure).toBeNull();
    expect(nextBeat(born(1, { stage: 9, flags: ['prMet'] }), heir)!.id).toBe('prAbyss');
  });

  it.each(Object.entries(routes))('%s：三條路都走得通，每次只留一種結局', (_, flags) => {
    const save = abyss(flags);
    expect(labels(save)).toHaveLength(3);
    const told = describeAdventure(save, byId(adventures, 'prAbyss')).join('');
    expect(told.includes('她穿太長了')).toBe(!['prSeized', 'prUnsworn', 'prSlain'].some((id) => flags.includes(id)));
    expect(told.includes('蓋住腕上的鎖')).toBe(['prSeized', 'prUnsworn'].some((id) => flags.includes(id)));
    const ends = ['prJiaoSlain', 'prSealed', 'prPlundered'];
    const slay = finish(save);
    expect(slay.life.encounter).toMatchObject({ enemyId: 'abyssJiao', deadly: true });
    const alone = flags.includes('prSlain');
    expect(estimateWinRate(slay.life, slay.life.encounter!, 1)).toBeGreaterThanOrEqual(0);
    const won = finish(settle(slay, true));
    expect(won.life.flags.filter((id) => ends.includes(id))).toEqual(['prJiaoSlain']);
    expect(won.life.flags.includes('prComrade')).toBe(!alone);
    const fled = finish(living(act(slay, { type: 'avoid' }).save));
    expect(fled.life.flags).toEqual(expect.arrayContaining(['prSealed', 'prPushedOut']));
    const sealed = pick(save, '儀式做完');
    expect(sealed.life.flags.filter((id) => ends.includes(id))).toEqual(['prSealed']);
    expect(sealed.life.stones).toBeGreaterThan(save.life.stones);
    const raid = pick(save, '奪走');
    expect(raid.life.encounter!.enemyId).toBe('royalAncestor');
    const plunder = finish(settle(raid, true));
    expect(plunder.life.flags.filter((id) => ends.includes(id))).toEqual(['prPlundered']);
    expect(plunder.life.gear.owned).toContain('abyssJue');
    expect(plunder.life.deeds['ruined:harbor']).toBeDefined();
    expect(finish(living(act(raid, { type: 'avoid' }).save)).life.flags).toEqual(expect.arrayContaining(['prSealed', 'prWanted']));
  });

  it('煞氣：古卷、玉扣與她同行各擋去一些，戰報說明一次', () => {
    const jiao: Encounter = { enemyId: 'abyssJiao', stage: 9, strength: 1, deadly: true };
    const bare = born(1, { stage: 9, flags: ['prSlain'] }).life;
    expect(shelterOf(bare, jiao)).toBe(0);
    expect(shelterOf({ ...bare, flags: ['prBroke'] }, jiao)).toBeCloseTo(0.4);
    expect(shelterOf({ ...bare, flags: ['prBroke', 'prMethod'] }, jiao)).toBeCloseTo(0.55);
    expect(shelterOf({ ...bare, flags: ['prSlain'], gear: { owned: ['dragonClasp'], worn: { sword: null, robe: null, treasure: 'dragonClasp' } } }, jiao)).toBeCloseTo(0.2);
    const lines = (flags: string[]) => {
      const { battle } = act(born(1, { stage: 9, flags, lifespanMonths: 12_000, encounter: jiao }), { type: 'fight' });
      return battle!.report.rounds.flatMap(({ lines: all }) => all);
    };
    const [alone, together] = [lines(['prSlain']), lines(['prMethod', 'prBroke'])];
    expect(alone.filter(({ text }) => text.includes('蝕靈煞氣'))).toHaveLength(1);
    const drain = (all: typeof alone) => Number(/每回合流失(\d+)點靈力/.exec(all.find(({ text }) => text.includes('蝕靈煞氣'))!.text)![1]);
    expect(drain(together)).toBeLessThan(drain(alone));
    expect(alone[0]!.statuses.player.some(({ id }) => id === 'murk')).toBe(true);
    expect(hasStatusIcon('murk')).toBe(true);
    expect(together.some(({ text }) => text.includes('走在你前面半步'))).toBe(true);
    expect(alone.some(({ text }) => text.includes('同伴'))).toBe(false);
  });

  it('鎮淵龍珏把煞氣轉向對手', () => {
    expect(describePassive(byId(gearItems, 'abyssJue').passive)).toMatch(/對手每回合流失 \d+% 靈力.*歸你/);
    const save = born(1, { stage: 9, gear: { owned: ['abyssJue'], worn: { sword: null, robe: null, treasure: 'abyssJue' } }, encounter: { enemyId: 'flood', stage: 9, strength: 1, deadly: false } });
    const { battle } = act(save, { type: 'fight' });
    expect(battle!.report.rounds[0]!.lines.some(({ text }) => text.includes('覆海蛟每回合流失'))).toBe(true);
  });

  it('玉哨：道標強敵可請她助戰，每個大境界一次；尋常交手請不到，被忘記也請不到', () => {
    const boss: Encounter = { enemyId: 'flood', stage: 12, strength: 0.1, deadly: true, kind: 'boss' };
    const save = born(1, { stage: 12, flags: ['prComrade'], encounter: { ...boss, kind: undefined, deadly: false } });
    expect(canCall(save.life, save.life.encounter!)).toBe(false);
    expect(() => act(save, { type: 'fight', call: true })).toThrow();
    expect(canCall(save.life, boss)).toBe(true);
    const palace = born(1, { stage: 12, flags: ['prComrade'] }).life;
    expect(canCall(palace, { ...boss, kind: 'tribulation' })).toBe(true);
    expect(canCall(palace, { ...boss, kind: 'scourge' })).toBe(false);
    spendCall(palace);
    expect(canCall(palace, boss)).toBe(false);
    expect(canCall({ ...palace, stage: 15 }, boss)).toBe(true);
    const lost = born(1, { stage: 20, flags: ['prComrade'] }).life;
    Object.assign(lost.heaven, { trace: 999, forgotten: ['comrade'] });
    expect(canCall(lost, boss)).toBe(false);
  });

  it('日後：道友在古域請你喝水，奪寶者會被她找上，還了本源就此作罷', () => {
    expect(meet('voidPost', 12, ['prMet', 'prJiaoSlain', 'prComrade']).life.adventure).toBe('prWater');
    expect(meet('harbor', 9, ['prMet', 'prSealed']).life.adventure).toBe('prCalm');
    const save = meet('voidPost', 12, ['prMet', 'prPlundered', 'prWanted'], { cultivation: 1000 });
    expect(save.life.adventure).toBe('prReckon');
    const paid = pick(save, '還給她');
    expect(paid.life.cultivation).toBeLessThan(1000);
    expect(paid.life.flags).not.toContain('prWanted');
    const slain = finish(settle(pick(save, '拔劍'), true));
    expect(slain.life.flags).toContain('prSlain');
    expect(slain.meta.pages).toContain('prLampNames');
  });
});
