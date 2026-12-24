import { arts, balance, byId, elements, schools, sects, skills, type Art, type Passive, type Skill } from './data';
import { boonSum } from './boons';
import { bodyAllowsArt, bodyAllowsSkill } from './crippled';
import { embracesAll, isRootless, traitsOf } from './life';
import { scalePassive } from './passive';
import { realmIndex, realmOf } from './stages';
import type { Life, Loadout } from './types';

/** 功法的屬性：流派功法自己寫明，鎮派功法看宗門的靈根，沒有的看宗門技法 */
export function artElement(art: Art): string | null {
  if (art.school) return art.school;
  if (!art.sect) return null;
  const sect = byId(sects, art.sect);
  return sect.element ?? byId(skills, sect.skills[0]!).element;
}

/** 殘軀還修不修得了這門功法 */
export const canStudy = (life: Life, art: Art): boolean => bodyAllowsArt(life, artElement(art));

/** 鎮派功法目前修到第幾層，0 為尚未築基、還修不動。一般功法固定為 1。 */
export function artLayer(life: Life, art: Art): number {
  if (!art.layers) return 1;
  return Math.min(realmIndex(life.stage) + (art.basic ? 1 : 0), art.layers.length, life.artLimits[art.id] ?? Infinity);
}

export function describeArt(life: Life, art: Art): string {
  if (!art.layers) return art.description ?? '';
  const layer = artLayer(life, art);
  if (layer === 0) return '築基後方可修習第一層';
  return `第${['一', '二', '三', '四'][layer - 1]}層：${art.layers.slice(0, layer).map((l) => l.description).join('；')}`;
}

export interface ActiveArt {
  art: Art;
  second: boolean;
  passive: Passive;
}

/** 從哪個階段起可以輔修；輪迴樹能提前 */
export function canStudySecond(life: Life): boolean {
  const realm = boonSum(life, 'secondRealm');
  return life.stage >= balance.secondArt.minStage || (realm > 0 && realmIndex(life.stage) >= realm - 1);
}

/** 輔修功法的效果 */
export const secondFactor = (life: Life): number =>
  (life.stage >= balance.secondArt.minStage && boonSum(life, 'secondRatio')) || balance.secondArt.factor;

export const skillSlots = (life: Life): number => (boonSum(life, 'skillSlots') || realmOf(life.stage).skillSlots) + (traitsOf(life).extraSkillSlots ?? 0);

/** 正在生效的主修與輔修功法 */
export function activeArts(life: Life, loadout: Loadout = life.loadout): ActiveArt[] {
  const slots = [
    { id: loadout.art, second: false },
    { id: canStudySecond(life) ? loadout.second : null, second: true },
  ];
  return slots.flatMap(({ id, second }) => {
    if (!id) return [];
    const art = byId(arts, id);
    if (!canStudy(life, art)) return [];
    const base = art.layers ? art.layers[artLayer(life, art) - 1]?.passive : art.passive;
    if (!base) return [];
    // 魔氣入體：正派功法打折，魔道功法反而更順
    const tainted = art.sect && life.afflictions.some((a) => a.id === 'deviation');
    const factor = (second ? secondFactor(life) : 1) *
      (tainted ? balance.deviationArtFactor[byId(sects, art.sect!).faction] : 1);
    return [{ art, second, passive: factor === 1 ? base : scalePassive(base, factor) }];
  });
}

/** 主修功法已經入門，且與靈根相合 */
export function isAttuned(life: Life): boolean {
  const main = activeArts(life).find(({ second }) => !second);
  const element = main && artElement(main.art);
  return Boolean(element && life.roots.includes(element));
}

/** 沒有靈根就碰不得的技法；無相心法也幫不了無靈根的人 */
export const needsRoot = ({ element, anyRoot }: Skill): boolean => !anyRoot && elements.some(({ id }) => id === element);

/** 靈根相合、不拘靈根、出自體修或神識等流派，或以無相心法駕馭 */
export function canUseSkill(life: Life, skill: Skill, loadout: Loadout = life.loadout): boolean {
  if (!bodyAllowsSkill(life, skill)) return false;
  if (embracesAll(life) || life.bodyState.inherited === skill.id) return true;
  if (isRootless(life) && needsRoot(skill)) return false;
  return skill.element === 'none' || skill.anyRoot || (skill.element !== 'formless' && schools.some(({ id }) => id === skill.element)) || life.roots.includes(skill.element) ||
    activeArts(life, loadout).some(({ passive }) => passive.anyElement);
}
