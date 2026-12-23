import { STATUS_NAMES } from '../core/battle-status';
import { balance, byId, elementName, minions, type Skill, type SkillEffect } from '../core/data';
import { STAT_NAMES } from '../core/gear';
import { percent } from './format';

function describeEffect(effect: SkillEffect): string {
  switch (effect.type) {
    case 'damage': {
      const kind = effect.element === 'random' ? '隨機五行屬性，' : effect.element === 'counter' ? '自動化為剋制對方的屬性，' : '';
      const pierce = effect.ignoreDefense ? `，無視 ${percent(effect.ignoreDefense)} 防禦` : '';
      const extra = [
        effect.bodyPower && `外加最大氣血 ${percent(effect.bodyPower)}`,
        effect.defensePower && `外加自身防禦 ${percent(effect.defensePower)}`,
        effect.sense && '神識高於對方時無視防禦',
        effect.lastStand && `氣血愈低傷害愈高，最多 +${percent(effect.lastStand)}`,
        effect.leech && `吸血 ${percent(effect.leech)}`,
        effect.pursueEach && '每段都可觸發御劍追擊',
      ].filter(Boolean).map((text) => `，${text}`).join('');
      return `${kind}${effect.hits > 1 ? `${effect.hits}段，每段 ` : ''}${percent(effect.power)} ${effect.sense ? '神識' : ''}傷害${pierce}${extra}`;
    }
    case 'detonate':
      return `引爆毒層，每層 ${percent(effect.power)} 傷害，之後層數減半。毒滿${balance.battle.detonateStacks}層才會施展`;
    case 'burst':
      return `犧牲一個召喚物，造成其${effect.basis === 'hp' ? '剩餘' : '最大'}氣血 ${percent(effect.ratio)} 的傷害${effect.basis === 'hp' ? '。氣血剩不到一半時不會施展' : ''}`;
    case 'summon': {
      const { name, unit, cap, inherit, rounds, ethereal, dread } = byId(minions, effect.minion);
      const life = rounds ? `，存在${rounds}回合` : '';
      const nature = ethereal
        ? `每回合造成 ${percent(inherit * (effect.potency ?? 1))} 神識傷害${dread ? `，並使對方攻擊 -${percent(dread)}` : ''}`
        : `繼承 ${percent(inherit * (effect.potency ?? 1))} 屬性，會替你擋下部分攻擊，最多同時${cap}${unit}`;
      return `召喚${effect.count}${unit}${name}${life}，${nature}`;
    }
    case 'empower':
      return `召喚物攻擊 +${percent(effect.value)}，持續${effect.rounds}回合`;
    case 'bloodCost':
      return `消耗 ${percent(effect.ratio)} 氣血`;
    case 'guard':
      return `受到的攻擊傷害 -${percent(effect.value)}，持續${effect.rounds}回合`;
    case 'immune':
      return `免疫控制${effect.rounds}回合`;
    case 'weaken':
      return `對方攻擊、防禦、速度與神識 -${percent(effect.value)}，持續${effect.rounds}回合`;
    case 'confuse':
      return `對方下一次攻擊有 ${percent(effect.chance)} 機率打向自己`;
    case 'heal':
      return `回復 ${percent(effect.ratio)} 氣血`;
    case 'dot':
      return `${STATUS_NAMES[effect.status]}${effect.rounds}回合，每回合 ${percent(effect.power)} 傷害`;
    case 'poison':
      return `疊加${effect.stacks}層毒${effect.potency ? `，毒性 +${percent(effect.potency - 1)}` : ''}`;
    case 'modifier':
      return `${effect.target === 'self' ? '自身' : '對方'}${STAT_NAMES[effect.stat]} ${effect.value > 0 ? '+' : '-'}${percent(Math.abs(effect.value))}，持續${effect.rounds}回合`;
    case 'control':
      return `${effect.chance < 1 ? `${percent(effect.chance)} 機率` : ''}${STATUS_NAMES[effect.status]}${effect.rounds}回合${effect.contest ? '，神識高於對方時必中' : ''}`;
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
    case 'shield':
      return `獲得最大氣血 ${percent(effect.ratio)} 的護盾，被擊破時反擊一次 ${percent(effect.reflect)} 劍氣傷害`;
    case 'sanctity':
      return `前${effect.rounds}回合免疫一切負面狀態`;
    case 'rewind':
      return `氣血與靈力回到${effect.rounds}回合前`;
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
  const kind = element === 'none' ? '不拘靈根' : elementName(element);
  return `${name}（${kind}）`;
}
