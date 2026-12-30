import { fillNames } from '../core/circle';
import { assembly, byId, disguise, gearItems } from '../core/data';
import { caughtChance, disguiseOptions, strikeChance, type DisguiseOption } from '../core/disguise';
import { describePassive, slotName } from '../core/gear';
import type { DisguiseDelve, LivingSave } from '../core/types';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h } from './dom';
import { chineseNumber, duration, percent } from './format';
import { realmEmblem } from './realm-art';
import { wayCard, type RealmButton, type Run, type Way } from './realm-parts';

const { jobs, gates, strikeNight } = disguise;

export const gateName = ({ gate }: DisguiseDelve): string => gates[gate ?? 0]?.name ?? '';

function cardOf({ life }: LivingSave, delve: DisguiseDelve, option: DisguiseOption): Way {
  switch (option.type) {
    case 'strike': return {
      name: option.job.name, text: option.job.gain, tag: '動手', tone: 'deadly',
      facts: [['考驗', option.barred ?? `得手約 ${percent(strikeChance(delve, option.job.id))}`]],
      ...(option.barred && { disabled: true }),
    };
    case 'scene': return { name: option.scene.name, text: `${fillNames(life, option.scene.teaser)}。`, tag: option.scene.nightly ? '避風頭' : '走動', tone: option.scene.nightly ? 'easy' : 'even', facts: [] };
    case 'break': return { name: gateName(delve), text: gates[delve.gate!]!.text, tag: '死鬥', tone: 'deadly', facts: [['考驗', `帶著 ${percent(delve.health)} 氣血交手`], ['代價', '敗則此世終結']] };
    default: return { name: '', text: '', tag: '', tone: 'easy', facts: [] };
  }
}

function noteOf(delve: DisguiseDelve): string {
  if (delve.over) return '城裡的事已經了結。';
  if (delve.gate !== null) return '身分已經敗露，只能往外殺。';
  const rest = delve.acts ? `今晚還能做${delve.acts > 1 ? '兩' : '一'}件事。` : '夜深了，該歇下了。';
  return delve.day === strikeNight ? `明天頒獎，要動手只剩今晚，失手就得殺出城。${rest}` : `動手要等第${chineseNumber(strikeNight)}夜，先把路摸清楚。${rest}`;
}

export function disguiseScene(save: LivingSave, delve: DisguiseDelve, run: Run): Node[] {
  const cards = disguiseOptions(save, delve).map((option, index) => ({ option, index })).filter(({ option }) => option.type !== 'dawn' && option.type !== 'leave');
  return [h('div', { class: 'choices' },
    h('h2', {}, delve.over || delve.gate !== null ? '易容進城' : `易容進城，第${chineseNumber(delve.day)}夜`),
    h('ol', { class: 'trial-track' }, ...assembly.days.map((name, i) =>
      h('li', { class: i + 1 < delve.day ? 'done' : i + 1 === delve.day ? 'now' : undefined, 'aria-current': i + 1 === delve.day ? 'step' : undefined }, name))),
    h('p', { class: 'note' }, noteOf(delve)),
    h('div', { class: cards.length > 4 ? 'ways many' : 'ways' }, ...cards.map(({ option, index }) =>
      wayCard(cardOf(save, delve, option), run({ type: 'explore', index }), index))))];
}

export function disguiseSupply(delve: DisguiseDelve): HTMLElement[] {
  const bar = h('i', {});
  bar.style.width = `${delve.suspicion}%`;
  const prize = byId(gearItems, delve.prize);
  const chance = caughtChance(delve);
  return [
    h('div', { class: `supply arena${chance >= 0.2 ? ' low' : ''}` },
      h('p', {}, h('b', {}, `疑心 ${delve.suspicion}`), h('span', {}, chance ? `今晚被認出 ${percent(chance)}` : '還沒有人起疑')), h('div', { class: 'wound', 'aria-hidden': 'true' }, bar)),
    h('div', { class: 'supply' }, h('p', {}, h('b', {}, '把握')), ...jobs.map(({ id, name }) => h('span', {}, `${name} ${percent(strikeChance(delve, id))}　`))),
    h('div', { class: 'supply' }, h('p', {}, h('b', {}, `獎品．${prize.name}`)), h('span', {}, `${slotName(prize.slot)}，${describePassive(prize.passive)}`)),
  ];
}

export function disguiseButtons(save: LivingSave, delve: DisguiseDelve, run: Run): RealmButton[] {
  const options = disguiseOptions(save, delve);
  const dawn = options.findIndex(({ type }) => type === 'dawn');
  if (delve.gate !== null && !delve.over) return [];
  return [
    ...(dawn < 0 ? [] : [{ id: 'dawn', label: '歇下，等天亮', note: caughtChance(delve) ? `被認出 ${percent(caughtChance(delve))}` : `明天${assembly.days[delve.day]}`, primary: delve.acts === 0, onClick: run({ type: 'explore', index: dawn }) }]),
    { id: 'leaveRealm', label: '出城', note: delve.over ? '把臉洗乾淨' : '就此罷手，沒有損失', primary: delve.over, onClick: run({ type: 'leaveRealm' }) },
  ];
}

export function openDisguise({ life }: LivingSave, { dispatch }: AppContext): void {
  openDialog({
    title: '易容進城',
    className: 'realm-entry arena',
    body: [
      h('div', { class: 'entry-head' }, realmEmblem('assembly'), h('p', {}, '正派的論道會不收魔修，可是城門只認臉。換一張臉混進去，在頒獎前的那一夜動手。')),
      h('ol', { class: 'entry-rules' },
        h('li', {}, `前後${chineseNumber(strikeNight)}夜，每晚能做兩件事：踩點、補臉，或去見認得你的人。`),
        h('li', {}, `第${chineseNumber(strikeNight)}夜挑一樁動手：${jobs.map(({ name }) => name).join('、')}。`),
        h('li', {}, `疑心愈高，愈容易被認出來。你的惡名是 ${life.infamy}，名聲愈響，一進城就愈惹眼。`),
        h('li', {}, `被認出來就得殺出城去，連過${gates.length === 2 ? '兩' : chineseNumber(gates.length)}關，都是死鬥。也可以丟下東西逃走。`)),
      h('p', { class: 'note' }, `耗時${duration(assembly.months)}，每屆只能去一次。`),
    ],
    choices: [{ label: '戴上那張臉', primary: true, onChoose: () => dispatch({ type: 'assembly' }) }, { label: '再想想' }],
  });
}
