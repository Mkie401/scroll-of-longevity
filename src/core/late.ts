import { boostedStats, type Fighter } from './battle';
import { balance, gearItems, locations, type GearItem } from './data';
import { settleFeud } from './demonic';
import { playerFighter } from './fighter';
import { dropGear, gainGear, wornItem } from './gear';
import { addLog, stageStats } from './life';
import type { Rng } from './rng';
import { isOpenTo } from './map';
import { realmIndex } from './stages';
import type { CombatId, Encounter, GearSlot, Life, LivingSave } from './types';

const { late } = balance;
const SLOTS: GearSlot[] = ['sword', 'robe', 'treasure'];

/** 神識是同階尋常修士的幾倍 */
export const spiritRatio = (life: Life): number => boostedStats(playerFighter(life)).spirit / stageStats(life.stage).spirit;

/** 喝得住同階的人 */
export const overawes = (life: Life): boolean => spiritRatio(life) >= 1 + late.spiritEdge;

/** 裂隙另一頭給得起的：同部位、高一階、還沒有的裝備 */
const better = (life: Life, item: GearItem): GearItem[] =>
  gearItems.filter((other) => !other.sect && !other.unique && other.slot === item.slot && other.tier === item.tier + 1 && !life.gear.owned.includes(other.id));

/** 能遞過裂隙的那一件：穿戴中品階最低的，宗門與獨有之物不算 */
export function swappable(life: Life): GearItem | null {
  const worn = SLOTS.flatMap((slot) => wornItem(life, slot) ?? []).filter((item) => !item.sect && !item.unique && better(life, item).length > 0);
  return worn.sort((a, b) => a.tier - b.tier)[0] ?? null;
}

export function swapGear(life: Life, rng: Rng): string[] {
  const given = swappable(life);
  if (!given) return [];
  const item = rng.pick(better(life, given));
  dropGear(life, given.id);
  return [`交出「${given.name}」`, gainGear(life, item)];
}

/** 跨過裂隙：人落在九州某處，外頭過了許多年，自己一日未老 */
export function crossRift(save: LivingSave, rng: Rng, years: number): string[] {
  const { life } = save;
  const landing = rng.pick(locations.filter((place) => place.region !== 'outerVoid' && ['village', 'market', 'wild'].includes(place.kind) && isOpenTo(life, place)));
  life.location = landing.id;
  life.relicState.satMonths = 0;
  save.worldMonths += years * 12;
  const notes = [`落在${landing.name}`, `世上已過 ${years} 年`];
  if (life.feuds.length) {
    const { name } = rng.pick(life.feuds);
    settleFeud(life, name);
    notes.push(`記恨你的${name}已不在人世`);
  }
  return notes;
}

/** 壓低境界的比試：屬性按對手的階段折算，只用前幾格技法，不展開領域，也不動用法印 */
export function humble(life: Life, { kind, stage }: Encounter, player: Fighter): Fighter {
  if (kind !== 'lesson') return player;
  const [own, theirs] = [stageStats(life.stage), stageStats(stage)];
  const { domain: _domain, secondDomain: _second, imprint: _imprint, ...rest } = player;
  return {
    ...rest,
    stats: Object.fromEntries(Object.entries(player.stats).map(([id, value]) => [id, value * theirs[id as CombatId] / own[id as CombatId]])) as Record<CombatId, number>,
    skills: player.skills.slice(0, late.lessonSkills),
    stage,
    realm: realmIndex(stage),
  };
}

/** 仇家與追兵先找上了冒名的那一個 */
export function misled(life: Life, { kind, name }: Encounter): void {
  addLog(life, late.texts.misled, 'good');
  if (kind === 'feud') settleFeud(life, name!);
  else if (life.pursuit) {
    life.pursuit.huntersLeft -= 1;
    if (life.pursuit.huntersLeft <= 0) life.pursuit = null;
  }
}
