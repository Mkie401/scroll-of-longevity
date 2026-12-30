import { describe, expect, it } from 'vitest';
import { describeAdventure, openChoices } from '../src/core/adventure';
import { caughtChance, disguiseOptions, strikeChance } from '../src/core/disguise';
import { heraldAssembly } from '../src/core/assembly';
import { adventures, byId, disguise, gearItems, sects } from '../src/core/data';
import { act } from '../src/core/game';
import { parseSave } from '../src/core/save';
import { freshStanding } from '../src/core/sect';
import type { DisguiseDelve, Life, LivingSave } from '../src/core/types';
import { born, living, search } from './helpers';

const demon = sects.find(({ faction }) => faction === 'demonic')!.id;
const outside = (change: Partial<Life> = {}): LivingSave => {
  const save = born(1, { location: 'city', stage: 4, maxStage: 4, lifespanMonths: 12_000, stones: 500, sect: { id: demon, rank: 0, merit: 100, totalMerit: 100, joinedAge: 0, ...freshStanding() }, ...change });
  save.worldMonths = 360;
  return save;
};
const sneak = (change: Partial<Life> = {}) => living(act(outside(change), { type: 'assembly' }).save);
const delveOf = ({ life }: LivingSave) => life.delve as DisguiseDelve;
const index = (save: LivingSave, id: string) =>
  disguiseOptions(save, delveOf(save)).findIndex((o) => o.type === id || (o.type === 'scene' && o.scene.id === id) || (o.type === 'strike' && o.job.id === id));
const go = (save: LivingSave, id: string) => {
  if (index(save, id) < 0) throw new Error(`沒有 ${id}`);
  return living(act(save, { type: 'explore', index: index(save, id) }).save);
};
const pick = (save: LivingSave, label: string) => {
  const { index: at } = openChoices(save, byId(adventures, save.life.adventure!)).find(({ choice }) => choice.label.includes(label))!;
  return living(act(save, { type: 'choose', index: at }).save);
};
/** 直接到第三夜 */
const third = (change: Partial<Life> = {}, delve: Partial<DisguiseDelve> = {}) => {
  const save = sneak(change);
  Object.assign(delveOf(save), { day: 3, ...delve });
  return save;
};
const until = (save: LivingSave, id: string, ok: (after: LivingSave) => boolean) => search((seed) => {
  const after = go({ ...structuredClone(save), rng: seed * 7919 }, id);
  return ok(after) ? after : undefined;
}, 200);
const fight = (save: LivingSave) => search((seed) => {
  const ready = structuredClone(save);
  ready.life.encounter!.strength = 0.05;
  const { save: after, battle } = act({ ...ready, rng: seed * 7919 }, { type: 'fight' });
  return battle!.report.winner === 'player' ? living(after) : undefined;
}, 60);

describe('易容潛入論道會', () => {
  it('惡名愈響，一進城疑心愈重；開鑼的消息另有一番說法', () => {
    expect(delveOf(sneak()).suspicion).toBe(10);
    expect(delveOf(sneak({ infamy: 80 })).suspicion).toBe(30);
    const save = outside();
    expect(heraldAssembly(save)).toBe(true);
    expect(save.life.log.at(-1)!.text + save.life.log[0]!.text).toContain('城門只認臉');
  });

  it('踩點加把握也加疑心，每晚兩件事，第三夜才能動手', () => {
    let now = pick(go(sneak(), 'dsgVault'), '送茶');
    expect(delveOf(now)).toMatchObject({ prep: { steal: 0.3 }, suspicion: 25, acts: 1 });
    expect(index(now, 'steal')).toBe(-1);
    now = pick(go(now, 'dsgHide'), '熄燈');
    expect(delveOf(now).suspicion).toBe(15);
    expect(disguiseOptions(now, delveOf(now)).map(({ type }) => type)).toEqual(['dawn']);
    now = go(now, 'dawn');
    expect(delveOf(now)).toMatchObject({ day: 2, acts: 2 });
    expect([index(now, 'dsgVault'), index(now, 'dsgHide') >= 0]).toEqual([-1, true]);
    expect(strikeChance(delveOf(now), 'steal')).toBeCloseTo(0.625);
    expect(caughtChance(delveOf(now))).toBe(0);
    expect(parseSave(JSON.stringify(now))).toEqual(now);
  });

  it('得手：獎品可以留、可以獻、也可以送回去，送回去什麼也沒有', () => {
    const done = until(third(), 'steal', ({ life }) => life.adventure === 'dsgLoot' && delveOf({ life } as LivingSave).gate === null);
    const { prize } = delveOf(done);
    expect(parseSave(JSON.stringify(done))).toEqual(done);
    const kept = pick(done, '收為己用');
    expect(kept.life.gear.owned).toContain(prize);
    expect(byId(gearItems, prize).unique).toBe(true);
    const back = pick(done, '送回去');
    expect(back.life.gear.owned).not.toContain(prize);
    expect(back.life.sect!.merit).toBe(70);
    expect(go(back, 'leave').life.delve).toBeNull();
  });

  it('失手就被識破：兩關都殺得過，東西照樣帶走；丟下東西則空手逃走', () => {
    const caught = until(third({}, { suspicion: 60 }), 'kidnap', ({ life }) => life.encounter !== null);
    expect(caught.life.encounter).toMatchObject({ kind: 'breakout', deadly: true });
    expect(caught.life.infamy).toBe(disguise.exposed.infamy);
    expect(parseSave(JSON.stringify(caught))).toEqual(caught);
    let now = fight(caught);
    expect(delveOf(now)).toMatchObject({ gate: 1, over: false });
    expect(now.life.encounter).toBeNull();
    expect(() => act(now, { type: 'leaveRealm' })).toThrow();
    now = fight(go(now, 'break'));
    expect(now.life.adventure).toBe('dsgGuest');
    expect(parseSave(JSON.stringify(now))).toEqual(now);
    const freed = pick(now, '割斷繩子');
    expect(freed.life.stones).toBe(now.life.stones);
    const fled = living(act(caught, { type: 'avoid' }).save);
    expect(fled.life).toMatchObject({ delve: null, adventure: null, encounter: null });
  });

  it('敗在城門下，這一世就結束', () => {
    const caught = until(third({}, { suspicion: 60 }), 'frame', ({ life }) => life.encounter !== null);
    caught.life.encounter!.strength = 9;
    expect(act(caught, { type: 'fight' }).save.phase).toBe('settlement');
  });

  it('疑心重的人歇下也會被認出來，空手殺出去沒有東西可分', () => {
    const caught = until(third({}, { day: 1, acts: 0, suspicion: 100 }), 'dawn', ({ life }) => life.encounter !== null);
    const out = fight(go(fight(caught), 'break'));
    expect(out.life.adventure).toBeNull();
    expect(disguiseOptions(out, delveOf(out)).map(({ type }) => type)).toEqual(['leave']);
  });

  it('皇族之女與澄雲各有不同的態度', () => {
    const meets = (flags: string[], stage = 4) => {
      const save = sneak({ flags, stage, maxStage: stage });
      return ['dsgVeil', 'dsgAlly', 'dsgGrudge', 'dsgInk', 'dsgOldFriend'].filter((id) => index(save, id) >= 0);
    };
    expect(meets([])).toEqual(['dsgVeil', 'dsgInk']);
    expect(meets(['prMet', 'prSaved', 'cyMet'], 7)).toEqual(['dsgAlly', 'dsgOldFriend']);
    expect(meets(['prBetrayed'], 7)).toEqual(['dsgGrudge', 'dsgInk']);
    const mutual = pick(go(sneak(), 'dsgVeil'), '推一盒粉');
    expect(describeAdventure(mutual, byId(adventures, 'prEscort')).join('')).toContain('借來的臉');
  });

  it('答應她不碰老人，這一屆就不能綁；出城之後約定才解除', () => {
    const vowed = pick(go(third({ flags: ['prMet', 'prSaved'] }), 'dsgAlly'), '答應她');
    expect(() => go(vowed, 'kidnap')).toThrow('答應過她');
    expect(living(act(vowed, { type: 'leaveRealm' }).save).life.flags).not.toContain('dsgVow');
  });
});
