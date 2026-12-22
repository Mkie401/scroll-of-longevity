import { upgradeCost, type UpgradeLevels } from '../core/birth';
import { byId, origins, upgrades } from '../core/data';
import { NAME_MAX } from '../core/game';
import { rootGrade, rootName } from '../core/life';
import type { Life, Save } from '../core/types';
import type { AppContext } from './app';
import { h } from './dom';
import { chineseNumber, duration } from './format';
import { themeButton } from './theme';

export function birthView(save: Save, { dispatch, openSaveMenu }: AppContext): HTMLElement {
  const { meta } = save;
  const levels: UpgradeLevels = {};
  const list = h('ul', { class: 'upgrades' });
  const balanceText = h('strong', {});

  function change(id: keyof UpgradeLevels, delta: number): void {
    levels[id] = (levels[id] ?? 0) + delta;
    renderUpgrades();
    // 重繪後把焦點放回原按鈕，若已停用則移到同列的另一顆
    const buttons = [...list.querySelectorAll<HTMLButtonElement>(`[data-upgrade="${id}"]`)];
    const same = buttons[delta > 0 ? 1 : 0];
    (same?.disabled ? buttons.find((b) => !b.disabled) : same)?.focus();
  }

  function renderUpgrades(): void {
    const left = meta.points - upgradeCost(levels);
    balanceText.textContent = String(left);
    list.replaceChildren(
      ...upgrades.map((upgrade) => {
        const level = levels[upgrade.id] ?? 0;
        const step = (delta: number, label: string, disabled: boolean) =>
          h('button', {
            type: 'button', class: 'step', disabled, 'data-upgrade': upgrade.id,
            'aria-label': `${upgrade.name}${delta > 0 ? '增加' : '減少'}`,
            onClick: () => change(upgrade.id, delta),
          }, label);
        return h(
          'li',
          {},
          h('div', {}, h('b', {}, upgrade.name), h('span', {}, `${upgrade.description}，每級 ${upgrade.cost} 點`)),
          h(
            'div',
            { class: 'stepper' },
            step(-1, '減', level === 0),
            h('output', {}, `${level} / ${upgrade.max}`),
            step(1, '增', level >= upgrade.max || upgrade.cost > left),
          ),
        );
      }),
    );
  }
  renderUpgrades();

  const firstLife = meta.lives === 0;
  return h(
    'main',
    { class: 'hanging birth' },
    h('h1', { class: 'game-title' }, '長生卷'),
    h('p', { class: 'lead' }, firstLife
      ? '傳說時代之後，再無一人渡過仙劫。你在混沌中聽見一聲鐘響，該去人間走一遭了。'
      : `鐘聲又響。這將是你的第${chineseNumber(meta.lives + 1)}世，出身與靈根皆由天定。`),
    !firstLife && h(
      'section',
      {},
      h('h2', {}, '以輪迴點數強化下一世'),
      h('p', { class: 'balance' }, '剩餘 ', balanceText, ' 點，只對下一世有效，沒用完會保留。'),
      list,
    ),
    h(
      'div',
      { class: 'row' },
      h('button', { type: 'button', class: 'button primary large', onClick: () => dispatch({ type: 'reincarnate', levels }) }, '投胎'),
      h('button', { type: 'button', class: 'button', onClick: openSaveMenu }, '存檔'),
      themeButton(),
    ),
  );
}

export function destinyView(life: Life, onStart: (name: string) => void): HTMLElement {
  const origin = byId(origins, life.originId);
  const input = h('input', { id: 'name', value: life.name, maxlength: NAME_MAX, autocomplete: 'off', spellcheck: 'false' });
  const fact = (label: string, value: string) => h('div', {}, h('dt', {}, label), h('dd', {}, value));
  return h(
    'main',
    { class: 'hanging destiny' },
    h('h1', {}, origin.name),
    h('p', { class: 'lead' }, origin.intro),
    h(
      'dl',
      { class: 'facts' },
      fact('出身', origin.trait),
      fact('靈根', `${rootName(life.roots)}，修練倍率 ${rootGrade(life.roots).multiplier}`),
      fact('悟性', String(life.attributes.insight)),
      fact('心境', String(life.attributes.mood)),
      fact('運氣', String(life.attributes.luck)),
      fact('壽元', duration(life.lifespanMonths)),
    ),
    h(
      'form',
      {
        class: 'row',
        onSubmit: (event) => {
          event.preventDefault();
          onStart(input.value);
        },
      },
      h('label', { for: 'name' }, '姓名'),
      input,
      h('button', { class: 'button primary large' }, '踏入仙途'),
      themeButton(),
    ),
  );
}
