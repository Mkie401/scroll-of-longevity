import {
  assemblyOptions, assemblySchedule, attendance, boutEncounter, championOf, isCompeting, opponentOf, roundOf, seatEncounter, whyNoAssembly, winsOf, type AssemblyOption,
} from '../core/assembly';
import { fillNames } from '../core/circle';
import { assembly, byId, enemies, gearItems, sects } from '../core/data';
import { describePassive, slotName } from '../core/gear';
import { stageName } from '../core/stages';
import { enemyFighter, estimateWinRate } from '../core/travel';
import type { AssemblyDelve, Entrant, Life, LivingSave } from '../core/types';
import { openDisguise } from './disguise-view';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h } from './dom';
import { chineseNumber, duration, percent } from './format';
import { realmEmblem } from './realm-art';
import { wayCard, type RealmButton, type Run, type Way } from './realm-parts';

const { groups, rounds: roundNames } = assembly;
const sectName = (id: string | null): string => (id ? byId(sects, id).name : '散修');
const from = ({ sect, name, heir }: Entrant): string => (heir && heir !== 'foe' ? name : `${sectName(sect)}　${name}`);

/** 一件事寫成一張牌 */
function cardOf(save: LivingSave, delve: AssemblyDelve, option: AssemblyOption): Way {
  const { life } = save;
  const rate = (foe: Parameters<typeof estimateWinRate>[1]) => `約 ${percent(estimateWinRate(life, foe))} 勝算`;
  const barred = option.barred ? { disabled: true } : {};
  switch (option.type) {
    case 'merit': return { name: '以貢獻換名額', text: '本宗的一席，憑功勞也拿得到。', tag: '無險', tone: 'easy', facts: [['代價', `貢獻 ${assembly.seatPrice}${option.barred ? `，${option.barred}` : ''}`], ['收穫', '直接上籤表']], ...barred };
    case 'contend': return life.sect
      ? { name: '與同門爭一席', text: '大比沒有奪魁的人，再比一場。', tag: '交戰', tone: 'hard', facts: [['對手', rate(seatEncounter(life, delve))], ['代價', '敗則在臺下觀禮，不受傷'], ['收穫', '上籤表']] }
      : { name: '打資格賽', text: '散修席只有四個，贏一場才有位子。', tag: '交戰', tone: 'hard', facts: [['對手', rate(seatEncounter(life, delve))], ['代價', '敗則在臺下觀禮，不受傷'], ['收穫', '佔一個散修席']] };
    case 'watch': return { name: '不下場', text: '五天照樣看得到，夜裡的人也照樣遇得到。', tag: '觀禮', tone: 'easy', facts: [['代價', '沒有名次與獎品']] };
    case 'bout': {
      const index = opponentOf(delve);
      const foe = delve.entrants[index]!;
      const encounter = boutEncounter(life, delve);
      const known = delve.scouted.includes(index);
      return {
        name: from(foe), text: known ? `你看過他練招：${enemyFighter(encounter).skills.map(({ name }) => name).join('、') || '沒有特別的技法'}。` : byId(enemies, foe.enemyId).intro,
        tag: roundNames[roundOf(delve)]!, tone: roundOf(delve) === roundNames.length - 1 ? 'deadly' : 'hard',
        facts: [['對手', `${stageName(foe.stage)}，${rate(encounter)}`], ['代價', '點到為止，敗則止步於此'], ['收穫', roundOf(delve) === roundNames.length - 1 ? '魁首' : `晉級${roundNames[roundOf(delve) + 1]!}`]],
      };
    }
    case 'treat': return { name: '到臺後療傷', text: '上藥，換一口氣。', tag: '養傷', tone: 'easy', facts: [['收穫', `氣血回復 ${percent(assembly.treat)}`]] };
    case 'scout': return { name: '看對手練招', text: `${from(delve.entrants[opponentOf(delve)]!)}正在後院練招。`, tag: '摸底', tone: 'even', facts: [['收穫', `看清他的技法，開場佔先，他只剩 ${percent(assembly.opening.scouted)} 氣血`]] };
    case 'meditate': return { name: '閉目靜坐', text: '哪裡也不去。', tag: '清靜', tone: 'easy', facts: [['收穫', `抵${chineseNumber(assembly.meditation)}個月打坐的修為`]] };
    case 'scene': return { name: option.scene.name, text: `${fillNames(life, option.scene.teaser)}。`, tag: '見人', tone: 'even', facts: [] };
    case 'dawn': return { name: '歇下', text: '', tag: '', tone: 'easy', facts: [] };
  }
}

function noteOf(delve: AssemblyDelve): string {
  const { name, day } = groups[delve.group]!;
  if (delve.seat === 'open') return '先爭到名額，才上得了籤表。';
  if (delve.night) {
    const next = isCompeting(delve) ? `第${chineseNumber(day)}天比${name}，首輪對上${from(delve.entrants[opponentOf(delve)]!)}。` : winsOf(delve) === roundNames.length ? '你是這一屆的魁首。' : '你的比試已經結束。';
    return `${next}${delve.acts ? `今晚還能做${delve.acts > 1 ? '兩' : '一'}件事。` : '夜深了，該歇下了。'}`;
  }
  return delve.breather ? '下一場之前，還來得及做一件事。每場之間自然回復一些氣血。' : '鑼已經敲了。';
}

/** 五天的賽程與眼前能做的事 */
export function assemblyScene(save: LivingSave, delve: AssemblyDelve, run: Run): Node[] {
  const cards = assemblyOptions(save, delve).map((option, index) => ({ option, index })).filter(({ option }) => option.type !== 'dawn');
  return [h('div', { class: 'choices' },
    h('h2', {}, `${assembly.name}，第${chineseNumber(delve.day)}${delve.night ? '夜' : '日'}`),
    h('ol', { class: 'trial-track' }, ...assembly.days.map((name, i) =>
      h('li', { class: i + 1 < delve.day ? 'done' : i + 1 === delve.day ? 'now' : undefined, 'aria-current': i + 1 === delve.day ? 'step' : undefined }, name))),
    h('p', { class: 'note' }, noteOf(delve)),
    h('div', { class: cards.length > 4 ? 'ways many' : 'ways' }, ...cards.map(({ option, index }) =>
      wayCard(cardOf(save, delve, option), run({ type: 'explore', index }), index))))];
}

export function assemblySupply(delve: AssemblyDelve): HTMLElement[] {
  const rule = byId(assembly.rules, delve.rule);
  const prize = byId(gearItems, delve.prize);
  const bar = h('i', {});
  bar.style.width = percent(delve.health);
  return [
    ...(delve.night ? [] : [h('div', { class: `supply arena${delve.health <= 0.4 ? ' low' : ''}` },
      h('p', {}, h('b', {}, `氣血 ${percent(delve.health)}`), h('span', {}, '帶著傷打下一場')), h('div', { class: 'wound', 'aria-hidden': 'true' }, bar))]),
    h('div', { class: 'supply' }, h('p', {}, h('b', {}, `規矩．${rule.name}`)), h('span', {}, rule.text)),
    h('div', { class: 'supply' }, h('p', {}, h('b', {}, `獎品．${prize.name}`)), h('span', {}, `${slotName(prize.slot)}，${describePassive(prize.passive)}`)),
  ];
}

/** 籤表：每一輪還在臺上的人 */
function openBracket(delve: AssemblyDelve): void {
  const seat = (index: number, round: number) => {
    const entrant = delve.entrants[index]!;
    const beaten = delve.rounds[round + 1] && !delve.rounds[round + 1]!.includes(index);
    return h('li', { class: [index === delve.self && delve.seat !== 'out' && 'self', beaten && 'beaten'].filter(Boolean).join(' ') || undefined }, h('b', {}, entrant.name), h('span', {}, sectName(entrant.sect)));
  };
  openDialog({
    title: `${groups[delve.group]!.name}籤表`,
    className: 'bracket-card',
    body: [
      h('div', { class: 'bracket' }, ...[...roundNames, '魁首'].map((name, round) => h('section', {}, h('h3', {}, name),
        h('ol', {}, ...Array.from({ length: 16 / 2 ** round }, (_, i) => {
          const index = delve.rounds[round]?.[i];
          return index === undefined ? h('li', { class: 'empty' }, '未定') : seat(index, round);
        })))))],
    choices: [{ label: '關閉', primary: true }],
  });
}

export function assemblyButtons(save: LivingSave, delve: AssemblyDelve, run: Run): RealmButton[] {
  const index = assemblyOptions(save, delve).findIndex(({ type }) => type === 'dawn');
  return [
    ...(index < 0 ? [] : [{ id: 'dawn', label: '歇下，等天亮', note: `明天${assembly.days[delve.day]}`, primary: delve.acts === 0, onClick: run({ type: 'explore', index }) }]),
    { id: 'bracket', label: '看籤表', note: delve.rounds.length > roundNames.length ? `魁首 ${championOf(delve).name}` : `${groups[delve.group]!.name}十六席`, onClick: () => openBracket(delve) },
    { id: 'leaveRealm', label: '提前離席', note: delve.day < 4 ? '沒有名次與獎品' : '不等閉幕', onClick: () => confirmLeave(delve, run) },
  ];
}

function confirmLeave(delve: AssemblyDelve, run: Run): void {
  openDialog({
    title: '提前離席',
    body: [h('p', {}, delve.day < 4 ? '獎品在第四天才頒。現在走，這一屆便沒有名次，也不能再回來。' : '獎已經領了，現在走只會錯過閉幕。')],
    choices: [{ label: '再坐一會兒', primary: true }, { label: '離席', onChoose: run({ type: 'leaveRealm' }) }],
  });
}

const ROLES = {
  contest: { label: '赴論道會', note: '五天，兩組比試' },
  guest: { label: '赴論道會', note: '坐貴賓席' },
  escort: { label: '隨隊觀禮', note: '隨飛舟去天衍城' },
  disguise: { label: '易容進城', note: '潛入論道會' },
} as const;

/** 開鑼期間，天衍城與自家山門多出來的一個行動 */
export function assemblyAction(save: LivingSave, context: AppContext): RealmButton[] {
  const role = attendance(save.life);
  if (!role || !assemblySchedule(save.worldMonths).open) return [];
  const barred = whyNoAssembly(save);
  return [{ id: 'assembly', label: ROLES[role].label, note: barred ?? ROLES[role].note, disabled: barred !== null, onClick: () => (role === 'contest' ? openEntry(save, context) : role === 'disguise' ? openDisguise(save, context) : context.dispatch({ type: 'assembly' })) }];
}

export function assemblyNews({ life, worldMonths }: LivingSave): string {
  const { open, months, edition } = assemblySchedule(worldMonths);
  return open ? life.lastAssembly === edition ? '這一屆已經去過' : `正在舉行，尚餘${duration(months)}` : `${duration(months)}後開鑼，六十年一屆`;
}

function openEntry(save: LivingSave, { dispatch }: AppContext): void {
  const { life } = save;
  const group = groups.find(({ stages: [low, high] }) => life.stage >= low && life.stage <= high)!;
  openDialog({
    title: assembly.name,
    className: 'realm-entry arena',
    body: [
      h('div', { class: 'entry-head' }, realmEmblem('assembly'), h('p', {}, '正派十二宗六十年會盟一次，在論道臺上比五天。你在' + group.name + '，' + `第${chineseNumber(group.day)}天上臺。`)),
      h('ol', { class: 'entry-rules' },
        h('li', {}, `每組十六人：十二宗各一席，散修四席。${life.sect ? '本宗大比的魁首直接入選，其餘的人以貢獻換取，或再比一場。' : '散修要先贏一場資格賽。'}`),
        h('li', {}, `連贏四場便是魁首。傷勢帶進下一場，兩場之間能做一件事：療傷、看對手練招，或見來找你的人。`),
        h('li', {}, `每晚可以做兩件事。每一屆另有一條規矩，雙方都要守。`),
        h('li', {}, '點到為止，落敗不受傷，也不會被請出場。')),
      h('p', { class: 'note' }, `五天的會連同來回，耗時${duration(assembly.months)}。每屆只能去一次，中途離席也算。`),
    ],
    choices: [{ label: '進場', primary: true, onChoose: () => dispatch({ type: 'assembly' }) }, { label: '再準備準備' }],
  });
}

/** 遇敵卡上的一行：第幾輪、摸底的成果 */
export const boutTitle = ({ seat, rounds }: AssemblyDelve): string => (seat === 'open' ? '爭名額' : roundNames[rounds.length - 1]!);
export const isScouted = (delve: Life['delve']): boolean => delve?.kind === 'assembly' && delve.seat === 'held' && delve.scouted.includes(opponentOf(delve));
