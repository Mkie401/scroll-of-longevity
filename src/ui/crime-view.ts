import { addressed } from '../core/seniority';
import type { Crime } from '../core/data';
import { crimesAt, crimeWait, guardOf, isBeneath, whyNoCrime } from '../core/crime';
import { infamyName, isDemonic } from '../core/demonic';
import { locationOf } from '../core/map';
import { estimateWinRate } from '../core/travel';
import type { Life } from '../core/types';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h } from './dom';
import { duration, percent } from './format';

/** 魔宗弟子在有下手對象的地方，多一個「作惡」 */
export function crimeAction(context: AppContext, life: Life) {
  const crimes = isDemonic(life) && !isBeneath(life) ? crimesAt(life.location) : [];
  if (!crimes.length) return [];
  const ready = crimes.filter((crime) => whyNoCrime(life, crime) === null);
  return [{ id: 'crime', label: '作惡', note: ready.length ? ready.map(({ name }) => name).join('、') : '風聲未過', onClick: () => openCrimes(context, life, crimes) }];
}

function describe(life: Life, crime: Crime): string {
  const { months, description, gain, infamy, trouble, deadly, feudChance, cooldownYears } = crime;
  const guard = addressed('正派弟子', life.stage);
  const risk = `${trouble < 1 ? `${percent(trouble)} 機率被${guard}撞見` : `必定有${guard}攔阻`}，勝算約 ${percent(estimateWinRate(life, guardOf(life, crime)))}，${deadly ? '死鬥，敗則身死' : '敗則受傷'}，勝後 ${percent(feudChance)} 機率結仇`;
  return `${description}。費時${duration(months)}，得${gain}，惡名 +${infamy}。${risk}。同一處${duration(cooldownYears * 12)}內不能再犯`;
}

function openCrimes({ dispatch }: AppContext, life: Life, crimes: Crime[]): void {
  const body = h('div', { class: 'slip-body' },
    h('p', { class: 'balance' }, '惡名 ', h('strong', {}, String(life.infamy)), `，${infamyName(life)}`),
    h('ul', {}, ...crimes.map((crime) => {
      const wait = crimeWait(life, crime);
      return h('li', {},
        h('div', {}, h('b', {}, crime.name), h('span', {}, describe(life, crime))),
        h('span', {}, h('button', {
          type: 'button', class: 'button', disabled: wait > 0,
          onClick: () => {
            body.closest('dialog')?.close();
            dispatch({ type: 'crime', id: crime.id });
          },
        }, wait ? `${duration(wait)}後可再犯` : '動手')));
    })));
  openDialog({ title: `${locationOf(life).name}．作惡`, className: 'loadout', body: [body], choices: [{ label: '離開', primary: true }] });
}
