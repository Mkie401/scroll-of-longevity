import { describe, expect, it } from 'vitest';
import { activeArts, activeResonances, artBranch, canSettleArt, canUseSkill, describeArt, resonancesOf, secondFactor } from '../src/core/arts';
import { simulateBattle, type BattleReport, type Fighter } from '../src/core/battle';
import { adventures, arts, byId, expeditions, map, resonances, sects, skills, type Passive, type Skill } from '../src/core/data';
import { playerFighter } from '../src/core/fighter';
import { act } from '../src/core/game';
import { stageStats } from '../src/core/life';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import type { Life } from '../src/core/types';
import { hasStatusIcon } from '../src/ui/status-icon';
import { born, collectionOf, living, search } from './helpers';

const LONG = { hp: 1e6, qi: 1e6, attack: 100, defense: 100, speed: 20, spirit: 20 };
const fighter = (change: Partial<Fighter> = {}): Fighter => ({
  name: '甲', stats: LONG, elements: [], skills: [], passives: [], realm: 2, luck: 5, attackName: '拳', ...change,
});
const foe = (change: Partial<Fighter> = {}): Fighter => fighter({ name: '乙', stats: { ...LONG, speed: 10 }, ...change });
const skill = (id: string, change: Partial<Skill> = {}): Skill => ({ ...byId(skills, id), ...change });
const fight = (a: Fighter, b: Fighter = foe(), seed = 1): BattleReport => simulateBattle(a, b, new Rng(seed));
const wild = (id: string): Passive => byId(arts, id).passive!;
const way = (art: string, id: string): Passive => byId(byId(arts, art).layers![2]!.branches!, id).passive;
const bond = (id: string): Passive => byId(resonances, id).passive!;
const linesOf = ({ rounds }: BattleReport) => rounds.flatMap(({ lines }) => lines);
const textOf = (report: BattleReport) => linesOf(report).map(({ text }) => text).join('');
const dealt = (report: BattleReport, seedless = 'player') => linesOf(report).filter((l) => l.side === seedless && l.hit).reduce((sum, l) => sum + l.hit!.amount, 0);
/** 同樣的亂數下，前者與後者的總傷害比 */
const ratio = (a: Partial<Fighter>, b: Partial<Fighter>, target = foe()) => {
  let [one, other] = [0, 0];
  for (let seed = 0; seed < 12; seed++) {
    one += dealt(fight(fighter(a), target, seed));
    other += dealt(fight(fighter(b), target, seed));
  }
  return one / other;
};
const seen = (report: BattleReport, side: 'player' | 'enemy', id: string) => linesOf(report).flatMap((l) => l.statuses[side]).find((s) => s.id === id);

describe('雙道統', () => {
  const own = (change: Partial<Life> = {}) => born(1, { roots: ['fire'], stage: 9, knownArts: ['lieyangArt'], loadout: { art: 'lieyangArt', second: null, formation: null, domain: null, skills: [], conditions: {} }, ...change });

  it('十八宗的第三層各有兩條，其他功法沒有', () => {
    for (const { art } of sects) {
      const layers = byId(arts, art).layers!;
      expect(layers.map(({ branches }) => branches?.length)).toEqual([undefined, undefined, 2]);
      const [one, two] = layers[2]!.branches!;
      expect(new Set([one.id, two.id, one.name, two.name]).size).toBe(4);
      expect(new Set([one, two, layers[2]!].map(({ passive }) => JSON.stringify(passive))).size, art).toBe(3);
    }
    expect(arts.filter(({ layers }) => layers?.some(({ branches }) => branches))).toHaveLength(18);
  });

  it('修到第三層才能選，選定後不能更改，並取代第三層的效果', () => {
    const choose = (save: ReturnType<typeof own>, branchId = 'sunShield') => living(act(save, { type: 'chooseArtBranch', artId: 'lieyangArt', branchId }).save);
    expect(() => choose(own({ stage: 8 }))).toThrow('道統');
    expect(() => choose(own({ knownArts: [] }))).toThrow('道統');
    expect(() => choose(own(), 'nothing')).toThrow();
    expect(activeArts(own().life)[0]!.passive).toEqual(byId(arts, 'lieyangArt').layers![2]!.passive);
    const { life } = choose(own());
    expect(activeArts(life)[0]!.passive).toEqual(way('lieyangArt', 'sunShield'));
    expect(describeArt(life, byId(arts, 'lieyangArt'))).toContain('陽火護體');
    expect(() => choose({ ...own(), life }, 'scorchedEarth')).toThrow('已經選定');
  });

  it('離宗後被壓回第二層，就不能選，選過的也不生效', () => {
    const art = byId(arts, 'lieyangArt');
    const sealed = own({ artLimits: { lieyangArt: 2 } });
    expect(canSettleArt(sealed.life, art)).toBe(false);
    expect(() => act(sealed, { type: 'chooseArtBranch', artId: 'lieyangArt', branchId: 'sunShield' })).toThrow('道統');
    const chosen = own({ artLimits: { lieyangArt: 2 }, artBranches: { lieyangArt: 'sunShield' } }).life;
    expect(artBranch(chosen, art)).toBeUndefined();
    expect(activeArts(chosen)[0]!.passive).toEqual(art.layers![1]!.passive);
  });

  it('輔修時按比例折算；無相的兩條道統仍能駕馭各種屬性', () => {
    const { life } = own({ knownArts: ['canglanArt', 'lieyangArt'], artBranches: { lieyangArt: 'sunShield' }, loadout: { art: 'canglanArt', second: 'lieyangArt', formation: null, domain: null, skills: [], conditions: {} } });
    expect(activeArts(life)[1]!.passive.burnGuard).toBeCloseTo(0.03);
    for (const branch of ['thousandFaces', 'returnToOne']) {
      const formless = own({ knownArts: ['wuxiangArt'], artBranches: { wuxiangArt: branch }, loadout: { art: 'wuxiangArt', second: null, formation: null, domain: null, skills: [], conditions: {} } }).life;
      expect(canUseSkill(formless, byId(skills, 'waterArrows'))).toBe(true);
    }
  });

  it('太白：破軍單段更重、追擊必暴擊；劍雨逐段追擊', () => {
    const [breaker, rain] = [way('taibaiArt', 'armyBreaker'), way('taibaiArt', 'swordRain')];
    const one = { skills: [skill('swordQi', { cooldown: 0, qiCost: 0, effects: [{ type: 'damage', power: 1, hits: 1 }], element: 'sword' })] };
    expect(ratio({ ...one, passives: [{ singleSword: breaker.singleSword }] }, one)).toBeGreaterThan(1.1);
    const pursuits = (passive: Passive) => linesOf(fight(fighter({ skills: [skill('swordQi', { cooldown: 0, effects: [{ type: 'damage', power: 1, hits: 4 }] })], passives: [passive] }))).filter(({ text }) => text.includes('御劍追擊'));
    expect(pursuits(breaker).every(({ text }) => text.includes('正中要害'))).toBe(true);
    expect(pursuits(rain).length).toBeGreaterThan(pursuits({ pursuit: 0.3 }).length * 2);
  });

  it('長青：溢出化盾不超過三成；回血反震對方', () => {
    const shield = Math.max(...linesOf(fight(fighter({ passives: [way('changqingArt', 'endless')] }))).map((l) => l.statuses.player.find(({ id }) => id === 'shield')?.count ?? 0));
    expect(shield).toBeGreaterThan(0);
    expect(shield).toBeLessThanOrEqual(LONG.hp * 0.3);
    const report = fight(fighter({ health: 0.2, passives: [way('changqingArt', 'lifeAsDeath')] }));
    const [, blow] = textOf(report).match(/乙受到(\d+)點反震/)!;
    // 每回合 3%，攻防相等時防禦擋去一半
    expect(Number(blow)).toBe(LONG.hp * 0.03 / 2);
  });

  it('烈陽：灼燒不斷疊加並自灼；對方身上的灼燒減輕傷害', () => {
    const burning = { skills: [skill('fireball', { cooldown: 0 })] };
    const report = fight(fighter({ ...burning, passives: [way('lieyangArt', 'scorchedEarth')] }));
    expect(seen(report, 'enemy', 'burn')).toBeDefined();
    expect(Math.max(...linesOf(report).map((l) => l.statuses.enemy.find(({ id }) => id === 'burn')?.count ?? 1))).toBe(3);
    expect(textOf(report)).toContain('甲引火自焚');
    const hurt = (passives: Passive[]) => dealt(fight(fighter({ ...burning, passives })), 'enemy');
    expect(hurt([{ burnGuard: 0.06 }]) / hurt([])).toBeCloseTo(0.94, 1);
  });

  it('血煞：低血免疫控制；靈力不足以氣血代償', () => {
    const stunning = foe({ skills: [skill('petrify', { cooldown: 0, qiCost: 0 })], stats: { ...LONG, speed: 10, spirit: 100 } });
    expect(textOf(fight(fighter({ health: 0.3, passives: [{ steadyBelow: { under: 0.4 } }] }), stunning))).not.toContain('甲陷入石化');
    expect(textOf(fight(fighter({ passives: [{ steadyBelow: { under: 0.4 } }] }), stunning))).toContain('甲陷入石化');
    const poor = (passive: Passive) => linesOf(fight(fighter({ skills: [skill('swordQi', { cooldown: 0, qiCost: 0.5 })], passives: [passive] }))).filter(({ action, side }) => side === 'player' && action.type === 'skill').length;
    expect(poor({})).toBe(2);
    expect(poor(way('xueshaArt', 'bloodTithe'))).toBeGreaterThan(2);
  });

  it('千蠱：蝕骨之毒洗不掉；寄生化毒為血', () => {
    const cleansing = foe({ skills: [skill('goldenBell', { cooldown: 0, qiCost: 0, effects: [{ type: 'cleanse' }] })] });
    const after = (passive: Passive) => linesOf(fight(fighter({ passives: [{ ...passive, hitPoison: 2 }] }), cleansing)).filter((l) => l.side === 'enemy').at(-1)!.statuses.enemy.some(({ id }) => id === 'poison');
    expect(after({})).toBe(false);
    expect(after(way('qianguArt', 'boneRot'))).toBe(true);
    expect(textOf(fight(fighter({ health: 0.5, passives: [way('qianguArt', 'hostMother')] })))).toMatch(/甲因此回復\d+點氣血/);
  });

  it('每一條道統、共鳴與失傳功法都能打完，數值沒有越界，狀態都有圖示', () => {
    const stats = stageStats(9);
    const passives = [
      ...arts.flatMap(({ layers = [], passive }) => [...(passive ? [passive] : []), ...layers.flatMap(({ branches = [] }) => branches.map((b) => b.passive))]),
      ...resonances.flatMap(({ passive }) => passive ?? []),
    ];
    const kit = ['raiseCorpse', 'fireball', 'waterArrows', 'boneVenom'].map((id) => skill(id));
    for (const passive of passives) {
      for (const skills of [kit, []]) {
        const { rounds, maxHp, maxQi } = fight(fighter({ stats, skills, passives: [passive], emptySlots: 2 }), foe({ stats, skills: [skill('iceSpike'), skill('goldenBell'), skill('soulBite')], passives: [wild('mirrorHeart')] }), 5);
        for (const line of rounds.flatMap(({ lines }) => lines)) {
          expect(line.text).not.toMatch(/undefined|NaN/);
          for (const side of ['player', 'enemy'] as const) {
            expect(line.hp[side]).toBeGreaterThanOrEqual(0);
            expect(line.hp[side]).toBeLessThanOrEqual(maxHp[side]);
            expect(line.qi[side]).toBeGreaterThanOrEqual(0);
            expect(line.qi[side]).toBeLessThanOrEqual(maxQi[side]);
            for (const { id } of line.statuses[side]) expect(hasStatusIcon(id), id).toBe(true);
          }
        }
      }
    }
  });
});

describe('主輔共鳴', () => {
  const names = (one: string, other: string) => resonancesOf(byId(arts, one), byId(arts, other)).map(({ name }) => name);

  it('依標籤配對，不分主輔；每門功法都有標籤，每種共鳴都湊得出來', () => {
    for (const art of arts) expect(art.tags.length, art.id).toBeGreaterThan(0);
    expect(names('taibaiArt', 'lieyangArt')).toEqual(['熾劍']);
    expect(names('lieyangArt', 'taibaiArt')).toEqual(['熾劍']);
    expect(names('taibaiArt', 'canjianArt')).toEqual(['陰陽逆轉']);
    expect(names('taibaiArt', 'mirrorHeart')).toEqual(['散道歸元', '金鋒']);
    expect(names('taibaiArt', 'taibaiArt')).toEqual([]);
    for (const { id } of resonances) expect(arts.some((a) => arts.some((b) => resonancesOf(a, b).some((r) => r.id === id))), id).toBe(true);
  });

  it('元嬰能輔修才生效，並進入戰鬥被動', () => {
    const at = (stage: number) => born(1, { roots: ['fire'], stage, knownArts: ['taibaiArt', 'lieyangArt'], loadout: { art: 'taibaiArt', second: 'lieyangArt', formation: null, domain: null, skills: [], conditions: {} } }).life;
    expect(activeResonances(at(8))).toEqual([]);
    expect(activeResonances(at(9)).map(({ id }) => id)).toEqual(['blazingSword']);
    expect(playerFighter(at(9)).passives).toContainEqual(bond('blazingSword'));
    expect(secondFactor(at(9))).toBe(0.5);
    const loadout = { ...at(9).loadout, second: 'galeStep' };
    expect(secondFactor(at(9), loadout)).toBe(0.65);
  });

  it('熾劍、枯榮蠱、雷澤', () => {
    expect(textOf(fight(fighter({ passives: [{ pursuit: 1 }, bond('blazingSword')] })))).toMatch(/御劍追擊[^。]*。乙陷入灼燒/);
    expect(textOf(fight(fighter({ health: 0.3, passives: [{ regen: 0.01, openingPoison: 3 }, bond('witheringGu')] })))).toContain('乙身中4層毒');
    const numb = (hits: number) => textOf(fight(fighter({ skills: [skill('swordQi', { cooldown: 0, effects: [{ type: 'damage', power: 1, hits }] })], passives: [bond('thunderMarsh')] }), foe(), 3)).includes('乙陷入麻痺');
    expect(numb(3)).toBe(true);
    expect(numb(1)).toBe(false);
  });

  it('山嶽金剛、冰火相激、陰陽逆轉', () => {
    expect(ratio({ passives: [{ guard: 0.05 }, bond('diamondPeak')] }, { passives: [bond('diamondPeak')] })).toBeGreaterThan(1.2);
    const both = [skill('fireball', { cooldown: 5 }), skill('iceSpike', { cooldown: 5, effects: [{ type: 'dot', status: 'chill', power: 0.2, rounds: 5 }] })];
    const burn = (passives: Passive[]) => linesOf(fight(fighter({ skills: both, passives }))).filter((l) => l.action.type === 'ailment' && l.action.status === 'burn').map((l) => l.hit!.amount);
    const [plain, clash] = [burn([]), burn([bond('frostfire')])];
    expect(clash[0]).toBe(plain[0]);
    expect(clash[1]! / plain[1]!).toBeCloseTo(1.35, 1);
    const reversal = fight(fighter({ passives: [bond('yinYangReversal')] }));
    expect(reversal.rounds[0]!.lines[0]!.hp.player).toBe(LONG.hp * 0.94);
    expect(textOf(reversal).match(/正魔二氣/g)).toHaveLength(1);
  });

  it('攝心延長控制；血煉在召喚物倒下時回血', () => {
    const mind = { stats: { ...LONG, spirit: 1000 }, skills: [skill('petrify', { cooldown: 99, effects: [{ type: 'control', status: 'stun', chance: 1, rounds: 1 }] })] };
    const turns = (passives: Passive[]) => Array.from({ length: 30 }, (_, seed) => linesOf(fight(fighter({ ...mind, passives }), foe(), seed)).filter((l) => l.side === 'enemy' && l.action.type === 'disabled').length);
    expect(new Set(turns([]))).toEqual(new Set([1]));
    expect(new Set(turns([bond('soulCapture')]))).toEqual(new Set([1, 2]));
    expect(textOf(fight(fighter({ health: 0.4, skills: [skill('raiseCorpse')], passives: [bond('bloodForge')] })))).toContain('血氣回流，甲回復');
  });
});

describe('失傳功法', () => {
  it('六門都是秘傳，坊市與出身得不到，各有取得的地方；學過的化為修為', () => {
    const lost = arts.filter((art) => art.lost);
    expect(lost.map(({ id }) => id)).toEqual(['returnToSimplicity', 'borrowLight', 'listenToWind', 'drainThePond', 'divinationScroll', 'mirrorHeart']);
    const sources = JSON.stringify([adventures, expeditions.loot, map.secretRealm]);
    for (const { id, secret, sect, tags } of lost) {
      expect([secret, sect, tags.includes('wild')]).toEqual([true, undefined, true]);
      expect(sources).toContain(`"id":"${id}"`);
    }
    const met = (knownArts: string[]) => search((seed) => {
      const { life } = living(act(born(seed, { location: 'city', stage: 3, adventure: 'emptyStall', knownArts }), { type: 'choose', index: 0 }).save);
      return life.knownArts.length > knownArts.length || life.cultivation > 0 ? life : undefined;
    });
    expect(met([]).knownArts).toEqual(['divinationScroll']);
    expect(met(['divinationScroll'])).toMatchObject({ knownArts: ['divinationScroll'] });
  });

  it('歸樸真解：空欄位強化普攻，完全不裝時連擊兩次且封不住', () => {
    const passives = [wild('returnToSimplicity')];
    const idle = [skill('swordQi', { condition: 'enemyHpLow' })];
    expect(ratio({ passives, emptySlots: 2, skills: idle }, { skills: idle })).toBeGreaterThan(1.9);
    expect(ratio({ passives, emptySlots: 0, skills: idle }, { skills: idle })).toBeCloseTo(1);
    expect(textOf(fight(fighter({ passives, emptySlots: 3 })))).toContain('連擊兩次');
    const draining = foe({ skills: [skill('swordQi', { cooldown: 0, effects: [{ type: 'damage', power: 1, hits: 1 }, { type: 'drainQi', ratio: 0.2 }] })] });
    expect(linesOf(fight(fighter({ passives, emptySlots: 3 }), draining)).at(-1)!.qi.player).toBe(LONG.qi);
    expect(playerFighter(born(1, { stage: 9, knownSkills: [], loadout: { art: null, second: null, formation: null, domain: null, skills: [], conditions: {} } }).life).emptySlots).toBe(3);
  });

  it('借光經：四成傷害兩回合後才落下，先擊敗對手就勾銷', () => {
    const report = fight(fighter({ passives: [wild('borrowLight')] }));
    const [first] = report.rounds[0]!.lines.filter((l) => l.side === 'enemy');
    const [, owed] = first!.text.match(/(\d+)點傷害留待日後/)!;
    expect(Number(owed) / (Number(owed) + first!.hit!.amount)).toBeCloseTo(0.4, 1);
    expect(seen(report, 'player', 'debt')).toMatchObject({ good: false, count: Number(owed) });
    const due = report.rounds.map(({ lines }) => lines.find(({ text }) => text.includes('光陰到期'))?.hit!.amount);
    expect(due.slice(0, 3)).toEqual([undefined, undefined, Number(owed)]);
    const won = fight(fighter({ passives: [wild('borrowLight')], stats: { ...LONG, speed: 5 } }), foe({ health: 1e-6 }));
    expect(won).toMatchObject({ winner: 'player' });
    expect(textOf(won)).not.toContain('光陰到期');
  });

  it('聽風錄：再快也後手，受擊後還擊並回復靈力', () => {
    const report = fight(fighter({ passives: [wild('listenToWind')], stats: { ...LONG, speed: 999 } }));
    for (const { lines } of report.rounds) expect(lines.find((l) => l.side)!.side).toBe('enemy');
    const [blow, , echo] = report.rounds[0]!.lines;
    expect(echo!.hit!.amount).toBe(Math.round(blow!.hit!.amount * 0.35));
    const casting = fight(fighter({ passives: [wild('listenToWind')], skills: [skill('swordQi', { qiCost: 0.5, cooldown: 9 })] }));
    const [, cast, back] = casting.rounds[0]!.lines;
    expect(back!.qi.player - cast!.qi.player).toBe(LONG.qi * 0.08);
  });

  it('竭澤心法：靈力見底時更強，歸零後化為乾涸氣勁', () => {
    const report = fight(fighter({ passives: [wild('drainThePond')], skills: [skill('swordQi', { qiCost: 0.4, cooldown: 0 })] }));
    const casts = linesOf(report).filter((l) => l.side === 'player' && l.action.type === 'skill');
    expect(casts).toHaveLength(3);
    expect(casts.at(-1)!.qi.player).toBe(0);
    expect(textOf(report)).toContain('乾涸氣勁');
    expect(seen(report, 'player', 'drought')).toBeDefined();
    const dry = fighter({ passives: [wild('drainThePond')], stats: { ...LONG, qi: 1000 }, skills: [skill('swordQi', { qiCost: 1, cooldown: 0 })] });
    const full = fighter({ stats: { ...LONG, qi: 1000 }, skills: [skill('swordQi', { qiCost: 1, cooldown: 0 })] });
    const normal = (who: Fighter) => dealt(fight(who));
    expect(normal(dry) / normal(full)).toBeGreaterThan(2);
  });

  it('問卦殘卷：大吉免靈力，大凶之後必定暴擊', () => {
    const report = fight(fighter({ luck: 0, passives: [wild('divinationScroll')], skills: [skill('swordQi', { cooldown: 0, qiCost: 0.001 })] }), foe(), 4);
    const omens = report.rounds.map(({ lines }) => lines.find((l) => l.action.type === 'omen')?.action);
    expect(omens.some((omen) => omen?.type === 'omen' && omen.lucky)).toBe(true);
    expect(omens.some((omen) => omen?.type === 'omen' && !omen.lucky)).toBe(true);
    omens.forEach((omen, i) => {
      const { lines } = report.rounds[i]!;
      const cast = lines.find((l) => l.side === 'player')!;
      const before = (i ? report.rounds[i - 1]!.lines.at(-1)!.qi.player : LONG.qi);
      expect(cast.qi.player).toBe(omen?.type === 'omen' && omen.lucky ? before : before - LONG.qi * 0.001);
      const last = omens[i - 1];
      if (last?.type === 'omen' && !last.lucky) expect((cast.action as { critical: boolean }).critical).toBe(true);
    });
    expect(ratio({ luck: 10, passives: [{ augury: { perLuck: 0.05, lucky: 0, ill: 0, power: 0, harm: 0 } }] }, { luck: 10 })).toBeGreaterThan(1.15);
  });

  it('鑑心鏡法：照見對方最突出的一項，並把毒原樣映回', () => {
    const quick = foe({ stats: { ...LONG, speed: 200 } });
    const report = fight(fighter({ passives: [wild('mirrorHeart')] }), quick);
    expect(report.opening.statuses.player.find(({ id }) => id === 'mirror')!.detail).toContain('速度');
    const venom = foe({ skills: [skill('venomSwarm', { cooldown: 99, effects: [{ type: 'poison', stacks: 5 }] })] });
    const casts = Array.from({ length: 60 }, (_, seed) => linesOf(fight(fighter({ passives: [wild('mirrorHeart')] }), venom, seed)).find((l) => l.action.type === 'skill')!);
    const back = casts.map(({ statuses }) => statuses.enemy.find(({ id }) => id === 'poison')?.count);
    expect(new Set(back)).toEqual(new Set([undefined, 5]));
    expect(back.filter(Boolean).length).toBeGreaterThan(18);
    // 兩面鏡子相對也不會無止盡地映照
    expect(() => fight(fighter({ passives: [wild('mirrorHeart')] }), { ...venom, passives: [wild('mirrorHeart')] })).not.toThrow();
  });
});

describe('第 23 版存檔', () => {
  it('第 21 版補上道統，並驗證內容', () => {
    const save = born(1, { knownArts: ['lieyangArt'] });
    const old = JSON.parse(JSON.stringify({ ...save, version: 21 }));
    delete old.life.artBranches;
    expect(parseSave(JSON.stringify(old))).toEqual({ ...save, version: 28, meta: { ...save.meta, collection: collectionOf(save.life) } });
    const broken = (artBranches: Record<string, string>) => () => parseSave(JSON.stringify({ ...save, life: { ...save.life, artBranches } }));
    expect(broken({ lieyangArt: 'nothing' })).toThrow('artBranches');
    expect(broken({ taibaiArt: 'swordRain' })).toThrow('artBranches');
    expect(broken({ lieyangArt: 'sunShield' })).not.toThrow();
  });
});
