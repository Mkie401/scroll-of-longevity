import { describe, expect, it } from 'vitest';
import { describeAdventure, openChoices } from '../src/core/adventure';
import { beatAt, nextBeat } from '../src/core/characters';
import { adventures, byId, characters, texts } from '../src/core/data';
import { act } from '../src/core/game';
import { parseSave } from '../src/core/save';
import { freshStanding } from '../src/core/sect';
import { chooseEnding } from '../src/core/settlement';
import type { Life, LivingSave } from '../src/core/types';
import { born, living, search } from './helpers';

const whitetail = byId(characters, 'whitetail');
/** 其他人也在這些地方，先當作已經見過 */
const others = characters.filter(({ id }) => id !== 'whitetail').flatMap(({ beats }) => beats.map(({ id }) => id));
const meet = (location: string, stage: number, flags: string[] = [], change: Partial<Life> = {}) =>
  living(act(born(1, { originId: 'farmer', location, stage, maxStage: stage, flags, adventures: [...others], stones: 5000, lifespanMonths: 12_000, ...change }), { type: 'travel' }).save);
const options = (save: LivingSave) => openChoices(save, byId(adventures, save.life.adventure!));
const labels = (save: LivingSave) => options(save).map(({ choice }) => choice.label);
const pick = (save: LivingSave, label: string) => living(act(save, { type: 'choose', index: options(save).find(({ choice }) => choice.label.includes(label))!.index }).save);
const read = (save: LivingSave) => describeAdventure(save, byId(adventures, save.life.adventure!)).join('');
/** 打出指定的勝負；換過對手強弱再試種子 */
const settle = (save: LivingSave, won: boolean) => search((seed) => {
  const ready = structuredClone(save);
  ready.life.encounter!.strength = won ? 0.1 : 6;
  const { save: after, battle } = act({ ...ready, rng: seed * 7919 }, { type: 'fight' });
  return (battle!.report.winner === 'player') === won && after.phase === 'life' ? after : undefined;
});
const member = (id: string): Partial<Life> => ({ sect: { id, rank: 1, merit: 100, totalMerit: 100, joinedAge: 200, ...freshStanding(), renown: 50 } });
const yao = { originId: 'halfYao' };

describe('白尾', () => {
  it('練氣在山林初遇，不在落霞坊市；救了結緣，搶書或獵殺都結仇並留著殘書', () => {
    expect(whitetail.beats[0]!.locations).not.toContain('market');
    const save = meet('bamboo', 1);
    expect(save.life.adventure).toBe('wtMeet');
    expect(nextBeat(pick(save, '包紮'), whitetail)!.id).toBe('wtMarket');
    for (const label of ['搶走', '獵殺']) {
      const foe = pick(save, label);
      expect(foe.life.flags).toEqual(expect.arrayContaining(['wtHate', 'wtBook']));
      expect(foe.life.stones).toBeGreaterThan(save.life.stones);
      expect(nextBeat(foe, whitetail)!.id).toBe('wtRevenge');
    }
  });

  it('築基：作保、殺出去不論勝敗都學得狐影步；只有正派弟子折損聲望', () => {
    for (const [change, lost] of [[member('gengjin'), true], [member('wuxiang'), false]] as const) {
      const save = meet('miasma', 3, ['wtMet', 'wtBond'], change);
      const vouched = pick(save, '跟我來');
      expect(vouched.life.adventure).toBe('wtThanks');
      expect(read(vouched)).toContain('你教過我怎麼坐');
      expect(vouched.life.stones).toBeLessThan(save.life.stones);
      expect(vouched.life.sect!.renown < 50).toBe(lost);
      expect(pick(vouched, '為什麼').life.knownSkills).toContain('foxStep');
    }
    const fight = pick(meet('miasma', 3), '殺出去');
    expect(parseSave(JSON.stringify(fight))).toEqual(fight);
    expect(settle(fight, true).life.adventure).toBe('wtThanks');
    const dragged = pick(settle(fight, false), '拖著走');
    expect(dragged.life.adventure).toBe('wtThanks');
    expect(read(dragged)).toContain('我記住了');
    expect(pick(dragged, '耳朵').life.flags).toContain('wtSaved');
  });

  it('築基協助捉拿：正派得貢獻，散修得賞錢，從此結仇', () => {
    const disciple = pick(meet('miasma', 3, ['wtMet', 'wtBond'], member('gengjin')), '攔住');
    expect(disciple.life.sect!.merit).toBeGreaterThan(100);
    const save = meet('miasma', 3);
    const rogue = pick(save, '攔住');
    expect(rogue.life.stones).toBeGreaterThan(save.life.stones);
    expect(nextBeat(disciple, whitetail)!.id).toBe('wtRevenge');
  });

  it('金丹護法：成與不成她都化為人，欠你一次，死鬥落敗時替你擋下', () => {
    const rite = pick(meet('caves', 6, ['wtMet']), '護法');
    const washed = pick(settle(rite, true), '是人了');
    const late = pick(settle(rite, false), '站穩');
    for (const { life } of [washed, late]) expect(life.flags).toEqual(expect.arrayContaining(['wtHuman', 'wtGuard']));
    const duel = (life: Partial<Life>) => act({ ...washed, life: { ...washed.life, ...life, encounter: { enemyId: 'bandit', stage: 11, strength: 5, deadly: true } } }, { type: 'fight' });
    const { save, battle } = duel({});
    expect(battle).toMatchObject({ rescued: true, rescue: texts.whitetail.guardDuel });
    expect(living(save).life.flags).not.toContain('wtGuard');
    expect(duel({ stage: 18, heaven: { ...washed.life.heaven, trace: 40, forgotten: ['whitetail'] }, encounter: null }).battle!.rescued).toBeFalsy();
    const voyage = meet('whiteSand', 9, living(save).life.flags);
    expect(read(voyage)).toContain('左肩');
    const roam = pick(voyage, '就來');
    expect(chooseEnding(roam.life, 'retire').id).toBe('seaRoam');
  });

  it('金丹勸回妖道：西漠妖獸相讓，元嬰成為妖王；結盟、傳話或反目', () => {
    const demon = pick(meet('caves', 6, ['wtMet']), '別洗了');
    expect(demon.life.flags).toEqual(expect.arrayContaining(['wtDemon', 'lateTame:west']));
    const king = meet('mirage', 9, ['wtMet', 'wtDemon'], member('gengjin'));
    expect(king.life.adventure).toBe('wtKing');
    const beside = pick(king, '身邊');
    expect(beside.life.sect!.renown).toBeLessThan(50);
    for (const after of [settle(beside, true), pick(settle(beside, false), '站起來')]) {
      expect(after.life.adventure).toBe('wtStand');
      expect(labels(after)).toHaveLength(1);
      expect(pick(after, '教她寫').life.flags).toEqual(expect.arrayContaining(['wtAlly', 'lateTame:east']));
    }
    expect(pick(king, '帳本').life.flags).toContain('wtTruce');
    const against = pick(king, '法船那一邊');
    expect(against.life.encounter!.deadly).toBe(true);
    const fallen = settle(against, true);
    expect(pick(fallen, '讓她走').life.flags).toContain('wtReleased');
    expect(pick(fallen, '交給法船').life.sect!.merit).toBeGreaterThan(100);
    expect(living(act(against, { type: 'avoid' }).save).life.adventure).toBe('wtKingSpared');
  });

  it('人妖混血另有選項，能共掌群妖，壽終成為妖族之王；旁人看不到', () => {
    const scenes = [['bamboo', 1, []], ['miasma', 3, []], ['caves', 6, ['wtMet']], ['mirage', 9, ['wtDemon', 'wtKin']], ['whiteSand', 9, ['wtHuman', 'wtGuard']]] as const;
    for (const [place, stage, flags] of scenes) expect(read(meet(place, stage, [...flags], yao))).not.toBe(read(meet(place, stage, [...flags].filter((flag) => flag !== 'wtKin'))));
    const tested = pick(meet('miasma', 3, [], { ...yao, ...member('gengjin') }), '驗妖符');
    expect(tested.life).toMatchObject({ adventure: 'wtThanks', sect: { renown: 50 } });
    expect(labels(meet('miasma', 3)).join()).not.toContain('驗妖符');
    expect(pick(meet('caves', 6, ['wtMet'], yao), '各走各的').life.flags).toEqual(expect.arrayContaining(['wtDemon', 'wtKin']));
    const crowned = pick(settle(pick(meet('mirage', 9, ['wtDemon'], yao), '身邊'), true), '骨杖');
    expect(chooseEnding(crowned.life, 'lifespan').id).toBe('beastKing');
  });

  it('奪丹：得到破大境界的丹藥，元嬰再算這筆帳', () => {
    const attack = pick(meet('caves', 6, ['wtMet']), '奪她的妖丹');
    const robbed = pick(settle(attack, true), '收好');
    expect(robbed.life.pills.length).toBeGreaterThan(0);
    const missed = pick(settle(attack, false), '退出');
    for (const { life } of [robbed, missed]) {
      expect(life.flags).toContain('wtFeud');
      const debt = meet('merfolkBay', 9, life.flags);
      expect(debt.life.adventure).toBe('wtReckoning');
      const healed = pick(debt, '受她一爪').life;
      expect(healed.afflictions.length).toBeGreaterThan(0);
      expect(healed.flags).not.toContain('wtFeud');
      expect(settle(pick(debt, '拔劍'), true).life.adventure).toBe('wtReckoned');
      expect(living(act(pick(debt, '拔劍'), { type: 'avoid' }).save).life.adventure).toBe('wtUnsettled');
    }
  });

  it('結仇後在西漠設局：還書化解，或死戰；逃得掉也還要再見', () => {
    const save = meet('quicksand', 6, ['wtHate', 'wtHunted', 'wtBook'], { stones: 0 });
    expect(save.life.adventure).toBe('wtRevenge');
    expect(read(save)).toContain('刀切的');
    const { life, ...rest } = pick(save, '還給她');
    expect(life.flags).toContain('wtReconciled');
    expect(life.flags).not.toContain('wtBook');
    expect(beatAt({ ...rest, life: { ...life, location: 'whiteSand', stage: 9 } })?.id).not.toBe('wtReckoning');
    const duel = pick(save, '拔劍');
    expect(duel.life.encounter!.deadly).toBe(true);
    const won = settle(duel, true);
    expect(pick(won, '下一句').life.flags).toContain('wtReleased');
    expect(pick(won, '取丹').life.flags).toContain('wtSlain');
    expect(pick(living(act(duel, { type: 'avoid' }).save), '快走').life.flags).toContain('wtFeud');
  });
});
