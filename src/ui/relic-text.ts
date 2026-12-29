import { byId, skills, type Relic } from '../core/data';
import { requirementOf } from '../core/life';
import { percent, signedPercent, whole } from '../core/numbers';
import { streakFactor } from '../core/pace';
import { chargesLeft } from '../core/relic-effects';
import { COMPASS } from '../core/relics';
import type { Life } from '../core/types';

/** 一件飾品這一世的進展：存了多少、用掉沒有 */
export function relicProgress(life: Life, { rules = {}, past }: Relic): string[] {
  const { pearl, wick, demonRetried, warded, compass, copied, seen } = life.relicState;
  const lines: (string | false | undefined)[] = [
    rules.streakBonus && `連坐加成 ${signedPercent(streakFactor(life) - 1)}`,
    rules.pearlShare && `已存修為 ${whole(pearl)} / ${whole(requirementOf(life) * (rules.pearlCap ?? 0))}`,
    rules.wickYears && { unlit: '燈芯完好', lit: `燈芯正燃，突破成功率 +${percent(rules.wickBonus ?? 0)}`, spent: '燈芯已燃盡' }[wick],
    rules.demonRetries && (demonRetried ? '這一世已用過' : '這一世還沒用過'),
    rules.bells && `這個大境界還能響 ${chargesLeft(life, 'bells')} 次`,
    rules.coins && `這個大境界還能翻 ${chargesLeft(life, 'coins')} 次`,
    rules.compassWeight && `目前所指：${compass ? byId(COMPASS, compass).name : '未定'}`,
    rules.slip && (copied ? `已抄下${byId(skills, copied).name}，再抄會蓋過它` : '玉簡還是空的'),
    rules.slip && seen.length === 0 && '勝過會外門技法的對手後，可以抄下一門',
    past && warded && '已免去過一次走火入魔',
  ].map((line) => line || false);
  return lines.filter((line): line is string => Boolean(line));
}
