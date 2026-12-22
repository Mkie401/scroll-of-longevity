import { STATUS_NAMES } from '../core/battle';
import { byId, elements, type Skill, type SkillEffect } from '../core/data';
import { STAT_NAMES } from '../core/gear';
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
      return `疊加${effect.stacks}層毒${effect.potency ? `，毒性 +${percent(effect.potency - 1)}` : ''}`;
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

export const describeEffects = (skill: Skill): string => skill.effects.map(describeEffect).join('，');

export function describeSkill(skill: Skill): string {
  return `${describeEffects(skill)}。冷卻${skill.cooldown}回合，耗靈力 ${percent(skill.qiCost)}`;
}

/** 技法名稱附上屬性 */
export function skillLabel({ name, element }: Skill): string {
  const kind = element === 'none' ? '不拘靈根' : element === 'formless' ? '無相' : byId(elements, element).name;
  return `${name}（${kind}）`;
}
