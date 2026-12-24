import { canStudy } from './arts';
import { boonSum } from './boons';
import { arts, byId, domainRules, domains, type Domain } from './data';
import type { Life, Loadout } from './types';

/** 修為到了煉虛，才能展開領域 */
export const canUnfold = ({ stage }: Pick<Life, 'stage'>): boolean => stage >= domainRules.unlockStage;

/** 能選用的領域：與主修功法的標籤相合的，對應不到的一律是無相；輪迴樹能解開限制 */
export function openDomains(life: Life, loadout: Loadout = life.loadout): Domain[] {
  return boonSum(life, 'anyDomain') ? domains : suited(life, loadout);
}

function suited(life: Life, { art }: Loadout): Domain[] {
  const studied = art ? byId(arts, art) : undefined;
  const tags = studied && canStudy(life, studied) ? studied.tags : [];
  const matched = domains.filter((domain) => domain.tags.some((tag) => tags.includes(tag)));
  return matched.length ? matched : [byId(domains, domainRules.fallback)];
}

/** 沒有自選時，依主修功法決定 */
export const defaultDomain = (life: Life, loadout: Loadout = life.loadout): Domain => suited(life, loadout)[0]!;

/** 開戰時會展開的領域；還不到煉虛為 null。自選的領域已不合用時，跟著主修走 */
export const domainOf = (life: Life): Domain | null =>
  canUnfold(life) ? openDomains(life).find(({ id }) => id === life.loadout.domain) ?? defaultDomain(life) : null;
