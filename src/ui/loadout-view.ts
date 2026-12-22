import { STATUS_NAMES, STAT_NAMES } from '../core/battle';
import { arts, byId, elements, skills, type Skill, type SkillEffect } from '../core/data';
import { skillSlots } from '../core/travel';
import type { Life, Loadout } from '../core/types';
import type { AppContext } from './app';
import { openDialog } from './dialog';
import { h } from './dom';
import { percent } from './format';

function describeEffect(effect: SkillEffect): string {
  switch (effect.type) {
    case 'damage':
      return effect.hits > 1 ? `${effect.hits}段，每段 ${percent(effect.power)} 傷害` : `${percent(effect.power)} 傷害`;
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
  }
}

export function describeSkill(skill: Skill): string {
  return `${skill.effects.map(describeEffect).join('，')}。冷卻${skill.cooldown}回合，耗靈力 ${percent(skill.qiCost)}`;
}

/** 五行相剋一覽，例如「金剋木」 */
const relations = elements
  .flatMap((e) => (e.overcomes ? [`${e.name}剋${byId(elements, e.overcomes).name}`] : []))
  .join('，');

export function openLoadout({ currentSave, dispatch }: AppContext): void {
  const body = h('div', { class: 'slip-body' });

  function change(life: Life, next: Partial<Loadout>): void {
    dispatch({ type: 'equip', loadout: { ...life.loadout, ...next } });
    render();
    // 重繪後焦點會遺失，移回對話框內供鍵盤操作
    body.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus();
  }

  function render(): void {
    const save = currentSave();
    if (save.phase !== 'life') return;
    const { life } = save;
    const equipped = life.loadout.skills;
    const slots = skillSlots(life);
    const button = (label: string, onClick: () => void, disabled = false) =>
      h('button', { type: 'button', class: 'button', disabled, onClick }, label);
    const ordered = [...equipped, ...life.knownSkills.filter((id) => !equipped.includes(id))];

    body.replaceChildren(
      h('p', { class: 'note' }, `輪到你出手時，由上而下施放第一門冷卻完成且靈力足夠的技法，否則以拳掌攻擊。${relations}，相剋時傷害提高。`),
      h('h3', {}, `技法（${equipped.length} / ${slots} 格）`),
      h('ul', {}, ...ordered.map((id) => {
        const skill = byId(skills, id);
        const position = equipped.indexOf(id);
        return h(
          'li',
          { class: position >= 0 && 'equipped' },
          h('div', {}, h('b', {}, `${position >= 0 ? `${position + 1}. ` : ''}${skill.name}（${byId(elements, skill.element).name}）`), h('span', {}, describeSkill(skill))),
          h('span', {},
            position > 0 && button('優先', () => change(life, { skills: [id, ...equipped.filter((s) => s !== id)] })),
            position >= 0
              ? button('卸下', () => change(life, { skills: equipped.filter((s) => s !== id) }))
              : button('裝上', () => change(life, { skills: [...equipped, id] }), equipped.length >= slots)),
        );
      })),
      h('h3', {}, '功法（主修一門）'),
      life.knownArts.length === 0
        ? h('p', {}, '尚未習得功法。遊歷得勝時有機會獲得。')
        : h('ul', {}, ...life.knownArts.map((id) => {
          const art = byId(arts, id);
          const active = life.loadout.art === id;
          return h(
            'li',
            { class: active && 'equipped' },
            h('div', {}, h('b', {}, art.name), h('span', {}, art.description)),
            button(active ? '停修' : '主修', () => change(life, { art: active ? null : id })),
          );
        })),
    );
  }

  render();
  openDialog({ title: '整備', className: 'loadout', body: [body], choices: [{ label: '完成', primary: true }] });
}
