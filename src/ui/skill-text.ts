import { STATUS_NAMES } from '../core/battle-status';
import { balance, byId, elementName, minions, type Plight, type Skill, type SkillEffect } from '../core/data';
import { STAT_NAMES } from '../core/gear';
import { percent } from './format';

const PLIGHTS: Record<Plight, string> = {
  burn: '灼燒中', chill: '身中寒氣', poison: '中毒', control: '受控或剛脫身', slow: '遲緩', low: `氣血低於 ${percent(balance.battle.lowHp)} `,
};

function describeEffect(effect: SkillEffect): string {
  switch (effect.type) {
    case 'damage': {
      const kind = effect.element === 'random' ? '隨機五行屬性，' : effect.element === 'counter' ? '自動化為剋制對方的屬性，' : '';
      const pierce = effect.ignoreDefense ? `，無視 ${percent(effect.ignoreDefense)} 防禦` : '';
      const extra = [
        effect.perTier && `巨靈身形每一重再 +${percent(effect.perTier)}`,
        effect.bodyPower && `外加最大氣血 ${percent(effect.bodyPower)}`,
        effect.defensePower && `外加自身防禦 ${percent(effect.defensePower)}`,
        effect.sense && '神識高於對方時無視防禦',
        effect.lastStand && `氣血愈低傷害愈高，最多 +${percent(effect.lastStand)}`,
        effect.leech && `吸血 ${percent(effect.leech)}`,
        effect.pursueEach && '每段都可觸發御劍追擊',
        effect.critical && `暴擊機率 +${percent(effect.critical)}`,
        effect.rend && `每段使對方防禦 -${percent(effect.rend.value)}，最多 -${percent(effect.rend.max)}，持續${effect.rend.rounds}回合`,
        effect.qiPerHit && `每段回復 ${percent(effect.qiPerHit)} 靈力`,
        effect.exploit && `對${PLIGHTS[effect.exploit.against]}的對手傷害 +${percent(effect.exploit.bonus)}`,
      ].filter(Boolean).map((text) => `，${text}`).join('');
      return `${kind}${effect.hits > 1 ? `${effect.hits}段，每段 ` : ''}${percent(effect.power)} ${effect.sense ? '神識' : ''}傷害${pierce}${extra}`;
    }
    case 'burnout':
      return `把剩下的氣血一次燒到 1 點，攻擊 +${percent(effect.attack)}，燒掉的血愈多再加愈多，最多 +${percent(effect.blood)}。接下來${effect.rounds}回合誰也傷不了你，期滿還沒分出勝負便當場落敗。沒有另外設定施放條件時，等自己氣血低於 ${percent(balance.battle.burnout.own)} 或對方低於 ${percent(balance.battle.burnout.foe)} 才施展`;
    case 'collapse':
      return `用掉全部身形，每一重化為 ${percent(effect.power)} 傷害，無視 ${percent(effect.ignoreDefense)} 防禦。沒有另外設定施放條件時，等身形長滿或對方氣血低於 ${percent(balance.battle.collapseUnder)} 才施展`;
    case 'detonate':
      return `引爆毒層，每層 ${percent(effect.power)} 傷害，之後層數${effect.keep ? `保留 ${percent(effect.keep)}` : '減半'}。毒滿${balance.battle.detonateStacks}層才會施展`;
    case 'burst':
      return `犧牲一個召喚物，造成其${effect.basis === 'hp' ? '剩餘' : '最大'}氣血 ${percent(effect.ratio)} 的傷害${effect.basis === 'hp' ? '。氣血剩不到一半時不會施展' : ''}`;
    case 'summon': {
      const { name, unit, cap, inherit, rounds, ethereal, dread } = byId(minions, effect.minion);
      const life = rounds ? `，存在${rounds}回合` : '';
      const nature = ethereal
        ? `每回合造成 ${percent(inherit * (effect.potency ?? 1))} 神識傷害${dread ? `，並使對方攻擊 -${percent(dread)}` : ''}`
        : `繼承 ${percent(inherit * (effect.potency ?? 1))} 屬性，會替你擋下部分攻擊，最多同時${cap}${unit}`;
      const more = [effect.cover && `擋招機率 +${percent(effect.cover)}`, effect.deathBlast && `倒下或消散時炸開，造成其最大氣血 ${percent(effect.deathBlast)} 的傷害`].filter(Boolean).map((text) => `，${text}`).join('');
      return `召喚${effect.count}${unit}${name}${life}，${nature}${more}`;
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
      return `回復 ${percent(effect.ratio)} 氣血${effect.overflow ? `，溢出的化為護盾，最多最大氣血的 ${percent(balance.battle.overflowShield)}` : ''}`;
    case 'dot':
      return `${effect.perHit ? '每段附加' : ''}${STATUS_NAMES[effect.status]}${effect.rounds}回合，每回合 ${percent(effect.power)} 傷害${effect.stack ? `，最多疊${effect.stack}層` : ''}`;
    case 'poison':
      return `${effect.perHit ? '每段' : ''}疊加${effect.stacks}層毒${effect.potency ? `，毒性 +${percent(effect.potency - 1)}` : ''}`;
    case 'modifier':
      return `${effect.target === 'self' ? '自身' : '對方'}${STAT_NAMES[effect.stat]} ${effect.value > 0 ? '+' : '-'}${percent(Math.abs(effect.value))}，${effect.rounds > balance.battle.maxRounds ? '整場有效' : `持續${effect.rounds}回合`}`;
    case 'control':
      return `${effect.chance < 1 ? `${percent(effect.chance)} 機率` : ''}${STATUS_NAMES[effect.status]}${effect.rounds}回合${effect.contest ? '，神識高於對方時必中' : ''}${effect.perHit ? '，每段各判定一次' : ''}${effect.grip && effect.grip > 1 ? '，較不易被神識抵抗' : ''}`;
    case 'seal':
      return `封住對方一門技法${effect.rounds}回合`;
    case 'initiative':
      return '下回合必定先手';
    case 'cleanse':
      return '清除自身負面狀態';
    case 'ward':
      return `抵擋對方${effect.count ? `接下來${effect.count}次` : '下一次'}攻擊${effect.reprisal ? `，擋下時反擊 ${percent(effect.reprisal)} 傷害` : ''}`;
    case 'pursue':
      return '必定觸發御劍追擊';
    case 'shield':
      return `獲得最大${effect.basis === 'maxQi' ? '靈力' : '氣血'} ${percent(effect.ratio)} 的護盾${effect.reflect ? `，被擊破時反擊一次 ${percent(effect.reflect)} 劍氣傷害` : ''}`;
    case 'sanctity':
      return `前${effect.rounds}回合免疫一切負面狀態`;
    case 'rewind':
      return `氣血與靈力回到${effect.rounds}回合前`;
    case 'freeCast':
      return `接下來${effect.count}門技法不耗靈力`;
    case 'thriftBuff':
      return `技法靈力消耗 -${percent(effect.value)}，持續${effect.rounds}回合`;
    case 'hasteBuff':
      return `技法冷卻 -${effect.value} 回合（至少 1 回合），持續${effect.rounds}回合`;
    case 'immuneControlOnce':
      return '免疫一次控制';
    case 'cleanseOne':
      return '清除自身一個負面狀態';
    case 'rewindHp':
      return `氣血回到${effect.roundsBack}回合前，並將這段時間承受傷害的 ${percent(effect.reflectDamageTakenRatio)} 還給對方，無視防禦`;
    case 'copyEnemyStrongestSkill':
      return '不耗靈力施展一次對方最強的技法';
    case 'stealEnemyBuffAura':
      return `${percent(effect.chance)} 機率奪走對方一項功法或天賦的效果`;
    case 'flare':
      return `對方身上已有的${effect.status === 'poison' ? '毒' : STATUS_NAMES[effect.status]}立刻發作一次${effect.ratio === 1 ? '' : `，傷害為 ${percent(effect.ratio)}`}`;
    case 'thorns':
      return `受擊時反彈自身防禦 ${percent(effect.value)} 的傷害，持續${effect.rounds}回合`;
    case 'expose':
      return `對方承受的攻擊傷害 +${percent(effect.value)}，持續${effect.rounds}回合`;
    case 'renew':
      return `每回合結束回復 ${percent(effect.ratio)} 氣血，持續${effect.rounds}回合`;
    case 'drainQi':
      return `削去對方 ${percent(effect.ratio)} 靈力`;
    case 'restoreQi':
      return `回復 ${percent(effect.ratio)} 靈力`;
    case 'mendMinions':
      return `召喚物回復 ${percent(effect.ratio)} 氣血`;
    case 'forbidArts':
      return [`接下來${effect.rounds}回合，雙方都不能施展技法`, effect.boost && `期間自身普通攻擊與速度 +${percent(effect.boost)}`, effect.finale && `結束時以期間雙方普通攻擊總傷的 ${percent(effect.finale)} 衝擊對方`].filter(Boolean).join('，');
    case 'shiftAilment':
      return `把自身至多${effect.count}項負面狀態與${effect.dotRatio < 1 ? ` ${percent(effect.dotRatio)} ` : '全部'}毒、灼燒與寒氣轉嫁給對方${effect.healEach ? `，每轉嫁一項回復 ${percent(effect.healEach)} 氣血` : ''}；身上乾淨時改為驅散對方一項增益`;
    case 'gatherMomentum':
      return `下一門造成傷害的技法威力 +${percent(effect.power)}、無視 ${percent(effect.ignoreDefense)} 防禦且不耗靈力${effect.critical ? '，必定暴擊' : ''}`;
    case 'shrinkStep':
      return `自身其他技法的冷卻 -${effect.value} 回合`;
    case 'shatterWard':
      return `先擊碎對方的護盾、護身與防禦增益${effect.stunRounds ? `，成功時暈眩${effect.stunRounds}回合` : ''}`;
    case 'mirrorArt':
      return `照樣施展對方最近用過的技法${effect.boost ? `，威力 +${percent(effect.boost)}` : ''}${effect.seal ? `，並封住原技法${effect.seal}回合` : ''}；對方還沒用過時，改為 ${percent(effect.power)} 傷害`;
    case 'devour':
      return `${effect.blood ? `以 ${percent(effect.blood)} 最大氣血餵它` : '把排在最後的另一門技法餵給它，這一場不能再用'}；對方最近用過的那門技法也被它吃掉，這一場不能再用${effect.keep ? '，換你用到戰鬥結束' : ''}。對方還沒用過技法${effect.blood ? '，或自己氣血不夠' : '，或自己沒有別的技法可餵'}時不會施展`;
    case 'equalizeLife':
      return `雙方氣血比例拉向平均，對方最多失去 ${percent(effect.cap)} 最大氣血。自己的氣血比例低於對方 ${percent(balance.battle.equalizeGap)} 以上才會施展`;
    case 'diceSword':
      return `隨機${effect.least ?? 1}到${effect.max}段，每段 ${percent(effect.power)} 傷害，運氣愈高段數愈多${effect.reroll ? '，擲滿時再擲一次' : ''}${(effect.least ?? 1) === 1 ? '；只擲出一段時，退還靈力並重置冷卻' : ''}`;
    case 'scatterStones':
      return `灑出靈石 ${effect.stones} 枚，境界愈高灑得愈多，靈石不足時不會施展${effect.refund ? `，取勝後撿回 ${percent(effect.refund)}` : ''}`;
    case 'tribulationStrike': {
      const { vsHigherOrEqual: fierce, vsLower } = effect;
      return `引下劫雷，無視防禦：對手境界不低於自己時造成 ${percent(fierce.enemyPower)} 傷害，每高一個小階段再 +${percent(fierce.bonusPowerPerStageGap)}，${percent(fierce.stunChance)} 機率暈眩${fierce.stunRounds}回合；對手較弱時先自損 ${percent(vsLower.selfMaxHpRatio)} 氣血，再造成 ${percent(vsLower.enemyPower)} 傷害`;
    }
  }
}

export const describeEffects = (skill: Pick<Skill, 'effects'>): string => skill.effects.map(describeEffect).join('，');

export function describeSkill(skill: Skill): string {
  return `${describeEffects(skill)}。冷卻${skill.cooldown}回合，耗靈力 ${percent(skill.qiCost)}`;
}

/** 技法名稱附上屬性 */
export function skillLabel({ name, element }: Skill): string {
  const kind = element === 'none' ? '不拘靈根' : elementName(element);
  return `${name}（${kind}）`;
}
