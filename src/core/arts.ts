import { arts, balance, byId, sects, type Art, type Passive, type Skill } from './data';
import { realmIndex } from './stages';
import type { Life, Loadout } from './types';

/** 鎮派功法目前修到第幾層，0 為尚未築基、還修不動。一般功法固定為 1。 */
export function artLayer(life: Life, art: Art): number {
  if (!art.layers) return 1;
  return Math.min(realmIndex(life.stage), art.layers.length, life.artLimits[art.id] ?? Infinity);
}

export function describeArt(life: Life, art: Art): string {
  if (!art.layers) return art.description ?? '';
  const layer = artLayer(life, art);
  if (layer === 0) return '築基後方可修習第一層';
  return `第${['一', '二', '三'][layer - 1]}層：${art.layers.slice(0, layer).map((l) => l.description).join('；')}`;
}

/** 等比放大或縮小功法的效果；放大時不加重副作用 */
function scale(passive: Passive, factor: number): Passive {
  const walk = (value: unknown): unknown => {
    if (typeof value === 'number') return factor > 1 && value < 0 ? value : value * factor;
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, k === 'rounds' ? v : walk(v)]));
    return value;
  };
  return walk(passive) as Passive;
}

export interface ActiveArt {
  art: Art;
  second: boolean;
  passive: Passive;
}

export const canStudySecond = (life: Life): boolean => life.stage >= balance.secondArt.minStage;

/** 正在生效的主修與輔修功法 */
export function activeArts(life: Life, loadout: Loadout = life.loadout): ActiveArt[] {
  const slots = [
    { id: loadout.art, second: false },
    { id: canStudySecond(life) ? loadout.second : null, second: true },
  ];
  return slots.flatMap(({ id, second }) => {
    if (!id) return [];
    const art = byId(arts, id);
    const base = art.layers ? art.layers[artLayer(life, art) - 1]?.passive : art.passive;
    if (!base) return [];
    // 魔氣入體：正派功法打折，魔道功法反而更順
    const tainted = art.sect && life.afflictions.some((a) => a.id === 'deviation');
    const factor = (second ? balance.secondArt.factor : 1) *
      (tainted ? balance.deviationArtFactor[byId(sects, art.sect!).faction] : 1);
    return [{ art, second, passive: factor === 1 ? base : scale(base, factor) }];
  });
}

/** 靈根相合、不拘靈根，或以無相心法駕馭 */
export function canUseSkill(life: Life, skill: Skill, loadout: Loadout = life.loadout): boolean {
  return skill.element === 'none' || life.roots.includes(skill.element) ||
    activeArts(life, loadout).some(({ passive }) => passive.anyElement);
}
