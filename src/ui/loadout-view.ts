import { STATUS_NAMES } from '../core/battle';
import { STAT_NAMES, describePassive, tierName } from '../core/gear';
import { canStudySecond, canUseSkill, describeArt } from '../core/arts';
import { arts, balance, byId, elements, gearItems, gearRules, skills, type Skill, type SkillEffect } from '../core/data';
import { skillSlots } from '../core/travel';
import type { Life, Loadout } from '../core/types';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h } from './dom';
import { percent } from './format';

function describeEffect(effect: SkillEffect): string {
  switch (effect.type) {
    case 'damage': {
      const kind = effect.element === 'random' ? '隨機五行屬性，' : effect.element === 'counter' ? '自動化為剋制對方的屬性，' : '';
      const pierce = effect.ignoreDefense ? `，無視 ${percent(effect.ignoreDefense)} 防禦` : '';
      return `${kind}${effect.hits > 1 ? `${effect.hits}段，每段 ` : ''}${percent(effect.power)} 傷害${pierce}`;
    }
    case 'heal':
      return `回復 ${percent(effect.ratio)} 氣血`;
    case 'dot':
      return `${STATUS_NAMES[effect.status]}${effect.rounds}回合，每回合 ${percent(effect.power)} 傷害`;
    case 'poison':
      return `疊加${effect.stacks}層毒`;
    case 'modifier':
      return `${effect.target === 'self' ? '自身' : '對方'}${STAT_NAMES[effect.stat]} ${effect.value > 0 ? '+' : '-'}${percent(Math.abs(effect.value))}，持續${effect.rounds}回合`;
    case 'control':
      return `${effect.chance < 1 ? `${percent(effect.chance)} 機率` : ''}${STATUS_NAMES[effect.status]}${effect.rounds}回合`;
    case 'seal':
      return `封住對方一門技法${effect.rounds}回合`;
    case 'initiative':
      return '下回合必定先手';
    case 'cleanse':
      return '清除自身負面狀態';
    case 'ward':
      return '抵擋對方下一次攻擊';
    case 'pursue':
      return '必定觸發御劍追擊';
    case 'freeCast':
      return `接下來${effect.count}門技法不耗靈力`;
  }
}

export function describeSkill(skill: Skill): string {
  return `${skill.effects.map(describeEffect).join('，')}。冷卻${skill.cooldown}回合，耗靈力 ${percent(skill.qiCost)}`;
}

/** 技法名稱附上屬性 */
export function skillLabel({ name, element }: Skill): string {
  const kind = element === 'none' ? '不拘靈根' : element === 'formless' ? '無相' : byId(elements, element).name;
  return `${name}（${kind}）`;
}

/** 五行相剋一覽，例如「金剋木」 */
const relations = elements
  .flatMap((e) => (e.overcomes ? [`${e.name}剋${byId(elements, e.overcomes).name}`] : []))
  .join('，');

type Tab = 'skills' | 'gear';
const TABS: { id: Tab; name: string }[] = [{ id: 'skills', name: '技法與功法' }, { id: 'gear', name: '裝備' }];
/** 記住上次看的分頁，遇敵時反覆調整比較順手 */
let tab: Tab = 'skills';

export function openLoadout({ currentSave, dispatch }: AppContext): void {
  const body = h('div', { class: 'slip-body' });

  function change(life: Life, next: Partial<Loadout>): void {
    const loadout = { ...life.loadout, ...next };
    if (loadout.second === loadout.art) loadout.second = null;
    // 停修無相心法後，靈根不合的技法一併卸下
    loadout.skills = loadout.skills.filter((id) => canUseSkill(life, byId(skills, id), loadout));
    dispatch({ type: 'equip', loadout });
    refresh();
  }

  function refresh(): void {
    render();
    // 重繪後焦點會遺失，移回對話框內供鍵盤操作
    body.querySelector<HTMLButtonElement>('.tabs [aria-pressed="true"]')?.focus();
  }

  const button = (label: string, onClick: () => void, disabled = false) =>
    h('button', { type: 'button', class: 'button', disabled, onClick }, label);

  function render(): void {
    const save = currentSave();
    if (save.phase !== 'life') return;
    const { life } = save;
    body.replaceChildren(
      h('div', { class: 'tabs', role: 'group', 'aria-label': '整備項目' }, ...TABS.map(({ id, name }) => h('button', {
        type: 'button', class: 'button', 'aria-pressed': String(id === tab), onClick: () => {
          tab = id;
          refresh();
        },
      }, name))),
      ...(tab === 'gear' ? gearPage(life) : skillPage(life)),
    );
  }

  function gearPage(life: Life): Node[] {
    return [
      h('p', { class: 'note' }, '劍、衣服、靈寶各能帶一件，只在戰鬥中生效。遊歷、奇遇與宗門差事都可能得到，這一世結束後不會留下。'),
      ...gearRules.slots.flatMap(({ id: slot, name }) => {
        const worn = life.gear.worn[slot];
        const items = gearItems
          .filter((item) => item.slot === slot && life.gear.owned.includes(item.id))
          .sort((a, b) => Number(b.id === worn) - Number(a.id === worn) || b.tier - a.tier);
        return [
          h('h3', {}, name),
          items.length === 0
            ? h('p', {}, slot === 'sword' ? '兩手空空，以拳掌對敵。' : '尚未得到。')
            : h('ul', {}, ...items.map((item) => h(
              'li',
              { class: item.id === worn && 'equipped' },
              h('div', {}, h('b', {}, `${item.name}（${tierName(item)}）`), h('span', {}, describePassive(item.passive)), h('span', { class: 'lore' }, item.lore)),
              h('span', {}, button(item.id === worn ? '卸下' : '裝備', () => {
                dispatch({ type: 'wear', slot, id: item.id === worn ? null : item.id });
                refresh();
              })),
            ))),
        ];
      }),
    ];
  }

  function skillPage(life: Life): Node[] {
    const equipped = life.loadout.skills;
    const slots = skillSlots(life);
    const ordered = [...equipped, ...life.knownSkills.filter((id) => !equipped.includes(id))];

    return [
      h('p', { class: 'note' }, `輪到你出手時，由上而下施放第一門冷卻完成且靈力足夠的技法，否則以拳掌攻擊。${relations}，相剋時傷害提高。`),
      h('h3', {}, `技法（${equipped.length} / ${slots} 格）`),
      h('ul', {}, ...ordered.map((id) => {
        const skill = byId(skills, id);
        const position = equipped.indexOf(id);
        return h(
          'li',
          { class: position >= 0 && 'equipped' },
          h('div', {}, h('b', {}, `${position >= 0 ? `${position + 1}. ` : ''}${skillLabel(skill)}`), h('span', {}, describeSkill(skill))),
          h('span', {},
            position > 0 && button('優先', () => change(life, { skills: [id, ...equipped.filter((s) => s !== id)] })),
            position >= 0
              ? button('卸下', () => change(life, { skills: equipped.filter((s) => s !== id) }))
              : button('裝上', () => change(life, { skills: [...equipped, id] }), equipped.length >= slots || !canUseSkill(life, skill))),
        );
      })),
      h('h3', {}, canStudySecond(life) ? `功法（主修一門，輔修一門，輔修效果為 ${percent(balance.secondArt.factor)}）` : '功法（主修一門）'),
      life.knownArts.length === 0
        ? h('p', {}, '尚未習得功法。遊歷得勝、坊市與宗門都有機會獲得。')
        : h('ul', {}, ...life.knownArts.map((id) => {
          const art = byId(arts, id);
          const active = life.loadout.art === id;
          const second = life.loadout.second === id;
          return h(
            'li',
            { class: (active || second) && 'equipped' },
            h('div', {}, h('b', {}, `${art.name}${second ? '（輔修）' : ''}`), h('span', {}, describeArt(life, art))),
            h('span', {},
              canStudySecond(life) && !active && button(second ? '停止輔修' : '輔修', () => change(life, { second: second ? null : id })),
              button(active ? '停修' : '主修', () => change(life, { art: active ? null : id }))),
          );
        })),
    ];
  }

  render();
  openDialog({ title: '整備', className: 'loadout', body: [body], choices: [{ label: '完成', primary: true }] });
}
