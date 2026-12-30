import { describe, expect, it } from 'vitest';
import { freshStanding } from '../src/core/sect';
import { describeAdventure, isEligible, readClue } from '../src/core/adventure';
import { beatAt, isAwaited, nextBeat } from '../src/core/characters';
import { isComplete } from '../src/core/clues';
import { assembly, disguise, adventures, balance, byId, characters, clueEntries, clues, locations, mainClues, pages } from '../src/core/data';
import { act } from '../src/core/game';
import { inflict } from '../src/core/rewards';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { requiredCultivation } from '../src/core/stages';
import type { Life, LivingSave } from '../src/core/types';
import { born, living, outdated, run, search } from './helpers';

const at = (location: string, change: Partial<Life> = {}, seed = 1) => born(seed, { location, lifespanMonths: 12000, stones: 5000, ...change });
/** 換個地方與境界，回來時觸發下一段 */
const arrive = (save: LivingSave, location: string, stage: number) => {
  const next = structuredClone(save);
  Object.assign(next.life, { stage, location, adventure: null, encounter: null, stones: 5000, lifespanMonths: next.life.ageMonths + 9000 });
  return act(next, { type: 'travel' });
};
const pick = (save: LivingSave, index: number) => {
  const { save: after, story } = act(save, { type: 'choose', index });
  return { save: living(after), story: story! };
};
const healer = byId(characters, 'healer');

/** 依序走完四段，每段選一個選項；省略代表那一段沒去 */
function live(meet: number, farewell: number | null, disciple: number | null) {
  let save = pick(living(arrive(at('ridge'), 'market', 1).save), meet).save;
  if (farewell !== null) save = pick(living(arrive(save, 'market', 3).save), farewell).save;
  if (disciple !== null) save = pick(living(arrive(save, 'sandCity', 6).save), disciple).save;
  return save;
}

describe('人物劇情的架構', () => {
  it('資料齊全，每一頁手稿與每個回響都有出處', () => {
    // 人物之間會提起彼此，補句子用的旗標不限自己這條線
    const everyone = characters.flatMap(({ beats, sequels = [] }) => [...beats, ...sequels]).flatMap((b) => [...(b.outcomes ?? []), ...(b.choices ?? []).flatMap((c) => c.outcomes)]).flatMap((o) => o.effects).flatMap((e) => (e.type === 'flag' ? [e.id] : []));
    for (const { beats, sequels = [], echoes, pages: written } of characters) {
      const effects = [...beats, ...sequels].flatMap((b) => [...(b.outcomes ?? []), ...(b.choices ?? []).flatMap((c) => c.outcomes)]).flatMap((o) => o.effects);
      const flags = effects.flatMap((e) => (e.type === 'flag' ? [e.id] : []));
      for (const { id } of written) expect(effects, id).toContainEqual({ type: 'page', id });
      for (const id of echoes) expect(flags).toContain(id);
      // 論道會上的來往也會留到人物的劇情裡
      const assemblyFlags = ['asmVeil', ...[...assembly.scenes, ...disguise.scenes].flatMap(({ choices = [] }) => choices).flatMap(({ outcomes }) => outcomes).flatMap(({ effects: gained }) => gained).flatMap((e) => (e.type === 'flag' ? [e.id] : []))];
      for (const beat of beats) {
        beat.locations.forEach((id) => byId(locations, id));
        for (const aside of beat.asides ?? []) {
          for (const id of [...(aside.flags ?? []), ...(aside.without ?? [])]) expect([...everyone, ...assemblyFlags]).toContain(id);
          for (const id of aside.echoes ?? []) expect(echoes).toContain(id);
        }
      }
    }
  });

  it('到了地方就必定發生，不靠機率；不會混進隨機奇遇', () => {
    for (let seed = 0; seed < 10; seed++) {
      expect(living(act(at('market', {}, seed), { type: 'travel' }).save).life.adventure).toBe('healerMeet');
    }
    expect(living(run(at('village'), { type: 'move', to: 'market' })).life.adventure).toBe('healerMeet');
    for (const { id, beats } of characters) for (const beat of beats) expect(isEligible(at(beat.locations[0]!, { stage: beat.minStage ?? 0 }), byId(adventures, beat.id)), id).toBe(false);
  });

  it('錯過境界就不再發生；相識的人才在地圖上標出來', () => {
    expect(beatAt(at('market', { stage: 3 }))).toBeUndefined();
    expect(isAwaited(at('village'), 'market')).toBe(false);
    const met = live(0, null, null);
    met.life.stage = 3;
    expect(isAwaited(met, 'market')).toBe(true);
    expect(nextBeat(met, healer)!.id).toBe('healerFarewell');
    met.life.stage = 6;
    expect(nextBeat(met, healer)!.id).toBe('healerDisciple');
  });

  it('上一世的重大選擇只改變台詞，再下一世就淡去', () => {
    const save = at('market');
    expect(describeAdventure(save, healer.beats[0]!)).toHaveLength(1);
    save.life.flags = ['healerBond'];
    const next = run(save, { type: 'retire' }, { type: 'nextLife' }, { type: 'reincarnate' });
    expect(next.meta.echoes).toEqual(['healerBond']);
    expect(describeAdventure(living(next), healer.beats[0]!)[1]).toContain('替你把過脈');
    expect(run(next, { type: 'retire' }).meta.echoes).toEqual([]);
  });
});

describe('醫者一脈', () => {
  it('種過藥草或聊過醫理，老醫者才肯服下延壽丹；兩種反應後來各有回報', () => {
    for (const meet of [0, 1]) {
      const kept = live(meet, 1, 0);
      expect(kept.life.flags).toContain('healerExtended');
      expect(kept.meta.pages).toContain('healerExtra');
    }
    const refused = live(2, 1, 0);
    expect(refused.life.flags).toContain('healerPowder');
    expect(refused.meta.pages).not.toContain('healerExtra');
    expect(refused.meta.pages).not.toContain('healerFirst');
    expect(live(0, 0, 0).life.flags).toContain('healerFarewell');
  });

  it('築基時沒有回去，手稿改用另一段', () => {
    const { meta } = live(0, null, 1);
    expect(meta.pages).toEqual(['healerFirst', 'healerUnseen', 'healerSecondUnseen']);
  });

  it('元嬰時讀完三代手稿，得到問壽錄終頁', () => {
    const { save, story } = pick(living(arrive(live(1, 0, 0), 'harbor', 9).save), 0);
    expect(save.meta.clues).toEqual(['healer']);
    expect(save.life.clues).toEqual(['healer']);
    expect(story.readings!.map(({ title }) => title)).toEqual(['第三代．年輕徒孫', '手稿最後一頁', '問壽錄終頁']);
    const grave = living(arrive(save, 'market', 9).save);
    expect(describeAdventure(grave, byId(adventures, grave.life.adventure!)).join()).toContain('把碑文遮得');
  });

  it('拒絕過徒弟或錯過金丹那一段，只剩一封信；從未相識則只見舊址', () => {
    for (const disciple of [2, null]) {
      const { save, story } = arrive(live(0, 0, disciple), 'harbor', 9);
      expect(story!.name).toBe('一封遲來的信');
      expect(living(save).meta.clues).toEqual([]);
    }
    const stranger = living(arrive(at('ridge'), 'market', 9).save);
    expect(stranger.life.adventure).toBe('healerGrave');
    expect(describeAdventure(stranger, byId(adventures, 'healerGrave')).join()).toContain('不認得墓裡的人');
  });

  it('療傷丹抵去一次傷勢', () => {
    const save = live(0, 0, 0);
    save.life.afflictions = [];
    save.life.flags = ['healerMedicine'];
    expect(inflict(save, new Rng(1), 'meridian')).toContain('療傷丹');
    expect(save.life).toMatchObject({ afflictions: [], flags: [] });
    inflict(save, new Rng(1), 'meridian');
    expect(save.life.afflictions).toHaveLength(1);
  });
});

describe('主線線索', () => {
  it('八條主線與三條旁證，碎片湊齊才顯示全文', () => {
    expect(clues.map(({ name }) => name)).toEqual(['斷代史籍', '殘缺碑文', '正派秘辛', '魔道殘卷', '問壽錄終頁', '凡軀之證', '高空餘響', '墜落者遺骨', '斷橋之證', '魁首碑', '九聲鐘']);
    expect(mainClues).toHaveLength(8);
    expect(clues.filter(({ side }) => side).map(({ id }) => id)).toEqual(['mortal', 'championStele', 'nineBells']);
    const letter = byId(clues, 'righteous');
    expect(letter.text).toContain(letter.fragments!.map(({ text }) => text).join(''));
    const { meta } = at('village');
    meta.clues = letter.fragments!.slice(0, 4).map(({ id }) => id);
    expect(isComplete(meta, letter)).toBe(false);
    expect(readClue(meta, 'taibai')).toEqual({ title: '正派秘辛．其一', text: '「前日借觀星鏡窺見天雷起勢，」' });
    meta.clues.push('danding');
    expect(isComplete(meta, letter)).toBe(true);
    expect(readClue(meta, 'taibai')).toEqual({ title: '正派秘辛', text: letter.text });
  });

  it('每一條都有取得的地方，得到過就不再出現', () => {
    for (const { id, clue, minStage, sect, minRank, origins: born, locations: places, during } of adventures.filter((a) => a.clue && a.during !== 'story')) {
      const save = at(places?.[0] ?? 'wuxiang', { stage: minStage ?? 0, ...(born && { originId: born[0]! }), ...(sect && { sect: { id: 'wuxiang', rank: minRank!, merit: 0, totalMerit: 0, joinedAge: 200, ...freshStanding() } }) });
      expect(isEligible(save, byId(adventures, id), { during }), id).toBe(true);
      const { save: after, story } = pick({ ...save, life: { ...save.life, adventure: id } }, 0);
      expect(after.meta.clues).toEqual([clue]);
      expect(story.readings![0]!.text).toBe(byId(clues, clue!).text);
      after.life.adventures = [];
      expect(isEligible(after, byId(adventures, id), { during }), id).toBe(false);
    }
  });

  it('突破築基可能想起斷代史籍，結嬰的魔修可能看見魔道殘卷', () => {
    const breaking = (stage: number, sect: string | null, seed: number) => act(at('village', {
      stage, cultivation: requiredCultivation(stage), attributes: { insight: 9, mood: 9, luck: 5 },
      ...(sect && { sect: { id: sect, rank: 1, merit: 0, totalMerit: 0, joinedAge: 200, ...freshStanding() } }),
    }, seed), { type: 'breakthrough' });
    const clue = (stage: number, sect: string | null) => new Set(Array.from({ length: 80 }, (_, seed) => breaking(stage, sect, seed).outcome!.clue));
    expect(clue(2, null)).toEqual(new Set([undefined, 'annals']));
    expect(clue(8, 'wuxiang')).toEqual(new Set([undefined, 'demonic']));
    expect(clue(8, 'lieyang')).toEqual(new Set([undefined]));
    const { save } = search((seed) => { const result = breaking(2, null, seed); return result.outcome!.clue ? result : undefined; });
    expect(living(save).life.clues).toEqual(['annals']);
    expect(balance.clues.breakthroughChance).toBeLessThan(1);
  });

  it('第 11 版存檔取得的五宗線索直接對應到碎片', () => {
    const old = outdated(at('market'), 11);
    old.meta.clues = ['taibai', 'danding'];
    old.life.clues = ['danding'];
    delete old.meta.pages;
    delete old.meta.echoes;
    const save = living(parseSave(JSON.stringify(old)));
    expect(save).toMatchObject({ version: 42, meta: { clues: ['taibai', 'danding'], pages: [], echoes: [] }, life: { clues: ['danding'] } });
    expect(save.meta.clues.map((id) => byId(clueEntries, id).name)).toEqual(['正派秘辛．其一', '正派秘辛．其五']);
    expect(pages.length).toBeGreaterThan(0);
  });
});
