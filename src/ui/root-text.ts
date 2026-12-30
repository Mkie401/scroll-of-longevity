import { attunedRoot, isAttuned } from '../core/arts';
import { balance, byId, elements, sects } from '../core/data';
import { STAT_NAMES } from '../core/gear';
import { GRAFT_MULTIPLIER, gradeOf, isRootless, rootDrawback, rootMultiplier, traitsOf } from '../core/life';
import type { CombatId, Life } from '../core/types';
import { percent, signedPercent as signed } from '../core/numbers';

/** 修練倍率；特殊靈根另寫主修相合功法時的倍率 */
export function rootSpeed(life: Life): string {
  if (isRootless(life)) return `修為只能從對戰得來，所得倍率 ${percent(rootMultiplier(life))}${traitsOf(life).lockRootMultiplier ? '' : `（${balance.rootless.winGain.map(percent).join('、')}，隨大境界降低）`}`;
  const { multiplier, matchedMultiplier } = gradeOf(life);
  if (!matchedMultiplier) {
    const speed = `修練倍率 ${percent(rootMultiplier(life))}`;
    return life.graft && attunedRoot(life) !== life.graft && multiplier < GRAFT_MULTIPLIER ? `${speed}，主修${byId(elements, life.graft).name}屬性的功法時為 ${percent(GRAFT_MULTIPLIER)}` : speed;
  }
  return isAttuned(life) ? `修練倍率 ${percent(rootMultiplier(life))}，功法相合` : `修練倍率 ${percent(rootMultiplier(life))}，主修相合的功法時為 ${percent(matchedMultiplier)}`;
}

/** 單靈根的純度優勢，或特殊靈根的長處與代價；其他靈根沒有 */
export function rootTraits(life: Life): string {
  if (isRootless(life)) return `打坐、丹藥、奇遇與聽講都不增長修為；修為滿後每勝一場，抵沉澱 ${balance.rootless.settlePerWin} 個月；不受五行相剋所制，突破失敗不會靈根受損；只能學不拘靈根的技法，也只能拜入不挑靈根的宗門`;
  const { purity, majorBonus, special, ownDamage } = gradeOf(life);
  const parts: string[] = [];
  if (purity) parts.push(`相剋時傷害 ${signed(purity.advantage)}（尋常 ${signed(balance.battle.advantage)}），受制時 ${signed(purity.disadvantage)}（尋常 ${signed(balance.battle.disadvantage)}）`);
  if (majorBonus) parts.push(`突破大境界成功率 ${signed(majorBonus)}`);
  if (ownDamage) parts.push(`本屬性技法傷害 ${signed(ownDamage)}`);
  if (special) parts.push('不受五行相剋影響');
  const { majorBonus: tribulation, combat = {}, meritFactor, exceptSect } = rootDrawback(life) ?? {};
  if (tribulation) parts.push(`雷劫易動，突破大境界成功率 ${signed(tribulation)}`);
  for (const [id, factor] of Object.entries(combat)) parts.push(`${STAT_NAMES[id as CombatId]} ${signed(factor - 1)}`);
  if (meritFactor) parts.push(`正派有所忌憚，貢獻所得 ${signed(meritFactor - 1)}${exceptSect ? `，${byId(sects, exceptSect).name}除外` : ''}`);
  return parts.join('，');
}
