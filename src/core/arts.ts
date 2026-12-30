import { arts, balance, byId, elements, realms, resonances, schools, sects, skills, type Art, type ArtBranch, type Passive, type Resonance, type Skill } from './data';
import { boonBest, boonSum } from './boons';
import { bodyAllowsArt, bodyAllowsSkill } from './crippled';
import { heldTreasures } from './treasure';
import { addChronicle, embracesAll, isRootless, traitsOf } from './life';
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

/** 從第幾個大境界起修得動第一層 */
const artStart = ({ from, basic }: Art): number => from ?? (basic ? 0 : 1);

/** 分層的功法目前修到第幾層，0 為境界未到、還修不動。一般功法固定為 1。 */
export function artLayer(life: Life, art: Art): number {
  if (!art.layers) return 1;
  return Math.min(Math.max(0, realmIndex(life.stage) - artStart(art) + 1), art.layers.length, life.artLimits[art.id] ?? Infinity);
}

export function describeArt(life: Life, art: Art): string {
  if (!art.layers) return art.description ?? '';
  const layer = artLayer(life, art);
  if (layer === 0) return `${realms[artStart(art)]!.name}後方可修習第一層`;
  const branch = artBranch(life, art);
  if (branch) return `第三層「${branch.name}」：${branch.description}`;
  return `第${['一', '二', '三', '四', '五', '六'][layer - 1]}層：${art.layers.slice(0, layer).map((l) => l.description).join('；')}`;
}

/** 這門功法此刻所在的那一層有沒有道統可選；離宗後被壓回低層的不算 */
const branchesOf = (life: Life, art: Art) => art.layers?.[artLayer(life, art) - 1]?.branches;

/** 已經選定、此刻生效的道統 */
export const artBranch = (life: Life, art: Art): ArtBranch | undefined =>
  branchesOf(life, art)?.find(({ id }) => id === life.artBranches[art.id]);

/** 修到第三層而還沒定下道統 */
export const canSettleArt = (life: Life, art: Art): boolean =>
  life.knownArts.includes(art.id) && canStudy(life, art) && branchesOf(life, art) !== undefined && !life.artBranches[art.id];

/** 二選一定下道統，這一世不能更改 */
export function chooseArtBranch(life: Life, artId: string, branchId: string): void {
  const art = byId(arts, artId);
  if (life.artBranches[artId]) throw new Error('這門功法的道統已經選定');
  if (!canSettleArt(life, art)) throw new Error('這門功法還不能定下道統');
  const branch = byId(branchesOf(life, art)!, branchId);
  life.artBranches[artId] = branch.id;
  addChronicle(life, `${art.name}修至第三層，承「${branch.name}」一脈。`, 'milestone');
}

const carries = (art: Art, tags: Resonance['tags'][0]): boolean => tags.some((tag) => (tag === 'sect' ? art.sect !== undefined : art.tags.includes(tag)));

/** 兩門功法一主一輔時的共鳴，不分先後 */
export const resonancesOf = (one: Art, other: Art): Resonance[] =>
  one.id === other.id ? [] : resonances.filter(({ tags: [left, right] }) => (carries(one, left) && carries(other, right)) || (carries(one, right) && carries(other, left)));

/** 主修與輔修都在生效時的共鳴 */
export function activeResonances(life: Life, loadout: Loadout = life.loadout): Resonance[] {
  if (!loadout.art || !loadout.second || !canStudySecond(life)) return [];
  const pair = [byId(arts, loadout.art), byId(arts, loadout.second)] as const;
  return pair.every((art) => canStudy(life, art) && artLayer(life, art) > 0) ? resonancesOf(...pair) : [];
}

export interface ActiveArt {
  art: Art;
  second: boolean;
  passive: Passive;
}

/** 從哪個階段起可以輔修；輪迴樹能提前 */
export function canStudySecond(life: Life): boolean {
  const realm = boonBest(life, 'secondRealm');
  return life.stage >= balance.secondArt.minStage || (realm > 0 && realmIndex(life.stage) >= realm - 1);
}

/** 合體之後兩門功法融為一體，輔修不再打折 */
export const isWhole = (life: Pick<Life, 'stage'>): boolean => realmIndex(life.stage) >= balance.secondArt.wholeRealm;

/** 輔修功法的效果。輪迴樹與共鳴各有各的折數，不疊加，取最高的一項 */
export function secondFactor(life: Life, loadout: Loadout = life.loadout): number {
  if (isWhole(life)) return 1;
  const echoes = activeResonances(life, loadout);
  const mature = life.stage >= balance.secondArt.minStage;
  return Math.max(
    balance.secondArt.factor,
    mature ? boonBest(life, 'secondRatio') : 0,
    mature && echoes.length > 0 ? boonBest(life, 'resonanceRatio') : 0,
    ...echoes.map((resonance) => resonance.secondFactor ?? 0),
  );
}

export const skillSlots = (life: Life): number => (boonSum(life, 'skillSlots') || realmOf(life.stage).skillSlots) + extraSkillSlots(life);

/** 體質與異寶另外多出的技法欄位 */
export const extraSkillSlots = (life: Pick<Life, 'physique' | 'bodyState' | 'treasures'>): number =>
  (traitsOf(life).extraSkillSlots ?? 0) + heldTreasures(life).reduce((sum, { skillSlots: more = 0 }) => sum + more, 0);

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
    const base = artBranch(life, art)?.passive ?? (art.layers ? art.layers[artLayer(life, art) - 1]?.passive : art.passive);
    if (!base) return [];
    // 魔氣入體：正派功法打折，魔道功法反而更順
    const tainted = art.sect && life.afflictions.some((a) => a.id === 'deviation');
    const factor = (second ? secondFactor(life, loadout) : 1) *
      (tainted ? balance.deviationArtFactor[byId(sects, art.sect!).faction] : 1);
    return [{ art, second, passive: factor === 1 ? base : scalePassive(base, factor) }];
  });
}

/** 主修功法已經入門，且與靈根相合 */
export const isAttuned = (life: Life): boolean => attunedRoot(life) !== null;

/** 主修功法合的是哪一種靈根 */
export function attunedRoot(life: Life): string | null {
  const main = activeArts(life).find(({ second }) => !second);
  const element = main && artElement(main.art);
  return element && life.roots.includes(element) ? element : null;
}

/** 沒有靈根就碰不得的技法；無相心法也幫不了無靈根的人 */
export const needsRoot = ({ element, anyRoot }: Skill): boolean => !anyRoot && elements.some(({ id }) => id === element);

/** 靈根相合、不拘靈根、出自體修或神識等流派，或以無相心法駕馭 */
export function canUseSkill(life: Life, skill: Skill, loadout: Loadout = life.loadout): boolean {
  if (!bodyAllowsSkill(life, skill)) return false;
  if (embracesAll(life) || life.bodyState.inherited === skill.id || life.relicState.copied === skill.id) return true;
  if (isRootless(life) && needsRoot(skill)) return false;
  return skill.element === 'none' || skill.anyRoot || (skill.element !== 'formless' && schools.some(({ id }) => id === skill.element)) || life.roots.includes(skill.element) ||
    activeArts(life, loadout).some(({ passive }) => passive.anyElement);
}
