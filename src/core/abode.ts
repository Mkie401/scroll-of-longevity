import { boonFactor, type Boons } from './boons';
import { abodeRules, balance, byId, locations } from './data';
import { addChronicle, addLog } from './life';
import type { AbodeFacilityId, Life, LivingSave } from './types';
import { percent } from './numbers';

const { facilities, openStage, openCost, site, name } = abodeRules;

/** 洞府所在的地點 */
export const abodeSite = () => byId(locations, site);

/** 人在自己的洞府裡；各項設施只有這時候才有作用 */
export const inAbode = (life: Life): boolean => life.abode !== null && life.location === site;

/** 設施目前的等級與總值，不在洞府裡一律為 0 */
export const facilityLevel = (life: Life, id: AbodeFacilityId): number => (inAbode(life) ? life.abode![id] : 0);
export const facilityValue = (life: Life, id: AbodeFacilityId): number => byId(facilities, id).values[facilityLevel(life, id) - 1] ?? 0;

/** 升到下一級的花費，已到頂為 null。洞府跨世保留，花費不隨境界變動 */
export function improveCost(owner: Boons & Pick<Life, 'abode'>, id: AbodeFacilityId): number | null {
  const cost = byId(facilities, id).costs[owner.abode![id]];
  return cost === undefined ? null : Math.round(cost * boonFactor(owner, 'abodeCostFactor'));
}

/** 還不能開闢的原因，可以時為 null */
export function whyCannotOpen(life: Life): string | null {
  if (life.abode) return '已有洞府';
  if (life.location !== site) return `須前往${abodeSite().name}`;
  if (life.stage < openStage) return '須結成金丹';
  return life.stones < openCost ? '靈石不足' : null;
}

export function openAbode({ life, meta }: LivingSave): void {
  const reason = whyCannotOpen(life);
  if (reason) throw new Error(reason);
  life.stones -= openCost;
  meta.abode = { array: 0, furnace: 0, chamber: 0 };
  life.abode = { ...meta.abode };
  addLog(life, `你在${abodeSite().name}鑿開一處石室，清去碎石，擺上蒲團。往後不論走了多遠，這裡都有一盞燈。`, 'good');
  addChronicle(life, `在${abodeSite().name}開闢${name}。`, 'milestone');
}

export function improveAbode({ life, meta }: LivingSave, id: AbodeFacilityId): void {
  if (!inAbode(life) || !meta.abode) throw new Error('須身在洞府');
  const facility = byId(facilities, id);
  const cost = improveCost(life, id);
  if (cost === null) throw new Error(`${facility.name}已修至極致`);
  if (cost > life.stones) throw new Error('靈石不足');
  life.stones -= cost;
  meta.abode[id] += 1;
  life.abode = { ...meta.abode };
  addLog(life, `你投入 ${cost} 靈石，${facility.name}修至 ${meta.abode[id]} 級。`, 'good');
}

/** 設施在某一級的作用，給玩家看的說明 */
export function describeFacility(id: AbodeFacilityId, level: number): string {
  if (level === 0) return '尚未修建';
  const value = byId(facilities, id).values[level - 1]!;
  switch (id) {
    case 'array': return `打坐倍率 +${percent(value)}，結丹評分 +${level * balance.goldenCore.arrayScore}`;
    case 'furnace': return `可煉 ${abodeRules.recipes.filter((recipe) => recipe.level <= level).length} 種丹藥${value ? `，成功率 +${percent(value)}` : ''}`;
    case 'chamber': return `突破成功率 +${percent(value)}`;
  }
}
