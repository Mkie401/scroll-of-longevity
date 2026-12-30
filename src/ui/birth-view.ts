import { abodeRules, byId, origins } from '../core/data';
import { shopLevel } from '../core/achievement-shop';
import { rerollsLeft, whyNoReroll } from '../core/birth';
import { NAME_MAX } from '../core/game';
import { rootName } from '../core/life';
import type { Life, Meta, RerollKind, Save } from '../core/types';
import { openRoutes } from '../core/perks';
import { heirArts } from '../core/wild';
import { abodeSummary } from './abode-view';
import type { AppContext } from './app';
import { openCodex } from './codex-view';
import { h } from './dom';
import { chineseNumber, duration } from './format';
import { originFacts, originSummary } from './origin-view';
import { perkSummary } from './perk-tree-view';
import { physiquePicker } from './physique-view';
import { rootSpeed, rootTraits } from './root-text';
import { relicSummary } from './relic-view';
import { themeButton } from './theme';

export function birthView(save: Save, context: AppContext): HTMLElement {
  const { dispatch, openSaveMenu } = context;
  const { meta } = save;
  const firstLife = meta.lives === 0;
  return h(
    'main',
    { class: 'hanging birth' },
    h('h1', { class: 'game-title' }, '長生卷'),
    h('p', { class: 'lead' }, firstLife
      ? '傳說時代之後，再無一人渡過仙劫。你在混沌中聽見一聲鐘響，該去人間走一遭了。'
      : `鐘聲又響。這將是你的第${chineseNumber(meta.lives + 1)}世，出身與靈根多由天定，體質則由你從緣分裡挑一種。`),
    (!firstLife || meta.points > 0) && perkSummary(meta, context),
    (!firstLife || meta.points > 0) && originSummary(meta, context),
    relicSummary(meta, context),
    routePicker(meta, context),
    heirPicker(meta, context),
    meta.abode && h('p', { class: 'note' }, `${abodeRules.name}還留著一盞燈：${abodeSummary(meta.abode)}。`),
    h(
      'div',
      { class: 'row' },
      h('button', { type: 'button', class: 'button primary large', onClick: () => dispatch({ type: 'reincarnate' }) }, '投胎'),
      h('button', { type: 'button', class: 'button', onClick: openSaveMenu }, '存檔'),
      h('button', { type: 'button', class: 'button', onClick: () => openCodex(context) }, '圖鑑'),
      themeButton(),
    ),
  );
}

/** 本命道途：每一世走一條，點亮過的才能選 */
function routePicker(meta: Meta, { dispatch }: AppContext): HTMLElement | null {
  const options = openRoutes(meta);
  if (options.length === 0) return null;
  const picker = h('select', { id: 'route', class: 'plain-select', 'data-focus': 'route', onChange: () => dispatch({ type: 'chooseRoute', id: picker.value }) },
    ...options.map(({ id, name }) => h('option', { value: id, selected: id === meta.route }, name)));
  return h('section', { class: 'perk-summary' },
    h('h2', {}, '本命道途'),
    h('p', { class: 'row' }, h('label', { for: 'route' }, '下一世走的道途'), picker),
    h('p', { class: 'summary' }, '只有選定的這一條，點亮的節點才會生效。'));
}

/** 偏門承緒：從歷世得過的野外功法裡挑一門帶上 */
function heirPicker(meta: Meta, { dispatch }: AppContext): HTMLElement | null {
  const options = heirArts(meta);
  if (options.length === 0) return null;
  const chosen = options.find(({ id }) => id === meta.heirArt);
  const picker = h('select', { id: 'heir-art', class: 'plain-select', 'data-focus': 'heir-art', onChange: () => dispatch({ type: 'chooseHeirArt', id: picker.value }) },
    h('option', { value: '', selected: !chosen }, '不帶'),
    ...options.map(({ id, name }) => h('option', { value: id, selected: id === meta.heirArt }, name)));
  return h('section', { class: 'perk-summary' },
    h('h2', {}, '偏門承緒'),
    h('p', { class: 'row' }, h('label', { for: 'heir-art' }, '帶入下一世的野外功法'), picker),
    h('p', { class: 'summary' }, chosen ? `${chosen.description}。` : '不選也能投胎。'));
}

const REROLLS: [kind: RerollKind, name: string][] = [['origin', '出身'], ['roots', '靈根'], ['attributes', '悟性、心境與運氣']];

/** 成就商店買到的重骰，沒買的不列 */
function rerolls(life: Life, { dispatch, currentSave }: AppContext): HTMLElement | null {
  const { meta } = currentSave();
  const owned = REROLLS.filter(([kind]) => shopLevel(meta, kind) > 0);
  if (!owned.length || !life.birth) return null;
  return h('div', { class: 'row rerolls' }, ...owned.map(([kind, name]) => {
    const reason = whyNoReroll(life, meta, kind);
    return h('button', { type: 'button', class: 'button', 'data-focus': `reroll-${kind}`, disabled: reason !== null, onClick: () => dispatch({ type: 'reroll', kind }) },
      `重骰${name}（${reason ?? `剩 ${rerollsLeft(life, meta, kind)} 次`}）`);
  }));
}

export function destinyView(life: Life, context: AppContext, onStart: () => void): HTMLElement {
  const origin = byId(origins, life.originId);
  const input = h('input', { id: 'name', value: life.name, maxlength: NAME_MAX, autocomplete: 'off', spellcheck: 'false' });
  // 已經覺醒過的存檔不必再選
  let physique: string | null = life.physique;
  const start = h('button', { class: 'button primary large', disabled: life.physiqueDraw !== null }, life.physiqueDraw ? '請先選擇體質' : '踏入仙途');
  // 重抽會重建畫面，先記下輸入到一半的姓名
  const keepName = () => context.dispatch({ type: 'rename', name: input.value });
  const picker = life.physiqueDraw && physiquePicker({ ...context, dispatch: (action) => { keepName(); context.dispatch(action); } }, (id) => {
    physique = id;
    start.disabled = id === null;
    start.textContent = id ? '踏入仙途' : '請先選擇體質';
  });
  const fact = (label: string, value: string) => h('div', {}, h('dt', {}, label), h('dd', {}, value));
  return h(
    'main',
    { class: 'hanging destiny' },
    h('h1', {}, origin.name),
    h('p', { class: 'lead' }, origin.intro),
    h(
      'dl',
      { class: 'facts' },
      ...originFacts(life).map(([label, value]) => fact(label, value)),
      fact('靈根', [rootName(life), rootSpeed(life), rootTraits(life)].filter(Boolean).join('，')),
      fact('悟性', String(life.attributes.insight)),
      fact('心境', String(life.attributes.mood)),
      fact('運氣', String(life.attributes.luck)),
      fact('壽元', duration(life.lifespanMonths)),
    ),
    rerolls(life, { ...context, dispatch: (action) => { keepName(); context.dispatch(action); } }),
    picker,
    h(
      'form',
      {
        class: 'row',
        onSubmit: (event) => {
          event.preventDefault();
          if (life.physiqueDraw && physique) context.dispatch({ type: 'choosePhysique', id: physique });
          keepName();
          onStart();
        },
      },
      h('label', { for: 'name' }, '姓名'),
      input,
      start,
      themeButton(),
    ),
  );
}
