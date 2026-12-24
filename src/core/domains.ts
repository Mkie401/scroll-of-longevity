import { canStudy } from './arts';
import { arts, byId, domainRules, domains, type Domain } from './data';
import type { Life, Loadout } from './types';

/** 修為到了煉虛，才能展開領域 */
export const canUnfold = ({ stage }: Pick<Life, 'stage'>): boolean => stage >= domainRules.unlockStage;

/** 沒有自選時，依主修功法的標籤決定；對應不到的一律是無相 */
export function defaultDomain(life: Life, { art }: Loadout = life.loadout): Domain {
  const studied = art ? byId(arts, art) : undefined;
  const tags = studied && canStudy(life, studied) ? studied.tags : [];
  return domains.find((domain) => domain.tags.some((tag) => tags.includes(tag))) ?? byId(domains, domainRules.fallback);
}

/** 開戰時會展開的領域；還不到煉虛為 null */
export const domainOf = (life: Life): Domain | null =>
  canUnfold(life) ? (life.loadout.domain ? byId(domains, life.loadout.domain) : defaultDomain(life)) : null;
